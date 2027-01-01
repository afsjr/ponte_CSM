import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getContratos, createDocumentoGerado, deleteDocumentoGerado, deleteContrato, deleteMatricula, createMatricula } from './secretaria'
import { db } from '@/db'
import { contratoEscolar, documentoGerado, matricula, auditLog } from '@/db/schema'

// Mock Drizzle
vi.mock('@/db', () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  }
}))

// Mock next/cache
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}))

// Mock Supabase Auth
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: 'mock-auth-user-id' } }
      })
    }
  })
}))

// Mock Guards
vi.mock('@/lib/auth/guards', () => ({
  requireUser: vi.fn().mockResolvedValue({ id: 'mock-auth-user-id' }),
  requirePermission: vi.fn().mockResolvedValue({
    user: { id: 'mock-auth-user-id', email: 'sec@escola.com' },
    unidadeId: '00000000-0000-5000-8000-000000000001',
    permissions: { isFuncionario: true, isAdmin: true, canAccessSecretaria: true },
  }),
}))

describe('Secretaria Server Actions - Contratos e Lazy Evaluation', () => {
  let mockContratos: any[] = []

  beforeEach(() => {
    vi.clearAllMocks()
    mockContratos = []

    // Simular que db.transaction executa o callback imediatamente
    vi.mocked(db.transaction).mockImplementation(async (callback) => {
      const txMock = {
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([])
      }
      return callback(txMock as any)
    })
  })

  it('deve realizar lazy evaluation e atualizar status de contratos vencidos de ativo para encerrado', async () => {
    const dataFimPassada = new Date(Date.now() - 24 * 60 * 60 * 1000) // Ontem
    const dataFimFutura = new Date(Date.now() + 24 * 60 * 60 * 1000)  // Amanhã

    mockContratos = [
      { id: 'contrato-vencido', status: 'ativo', dataVigenciaFim: dataFimPassada },
      { id: 'contrato-valido', status: 'ativo', dataVigenciaFim: dataFimFutura }
    ]

    const mockSelectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(mockContratos),
      innerJoin: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue([])
    }

    vi.mocked(db.select).mockReturnValue(mockSelectChain as any)

    const result = await getContratos()

    // Como o primeiro contrato estava vencido, o Drizzle Transaction de update deve ter sido ativado
    expect(db.transaction).toHaveBeenCalledTimes(1)
  })
})

describe('Secretaria Server Actions - Assinatura HMAC-SHA256 e Snapshot Imutável', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('deve emitir documento v2 com snapshot imutável, nonce, HMAC-SHA256 e auditoria', async () => {
    const chain = (rows: any[]) => {
      const obj: any = {}
      for (const m of ['from', 'innerJoin', 'leftJoin', 'where', 'orderBy', 'limit']) {
        obj[m] = vi.fn(() => obj)
      }
      obj.then = (resolve: (v: unknown) => unknown) => resolve(rows)
      return obj
    }

    vi.mocked(db.select)
      .mockReturnValueOnce(chain([{ nomeCompleto: 'Maria Silva', cpf: '123.456.789-01' }]) as any)
      .mockReturnValueOnce(chain([{ nomeCompleto: 'Secretária Ana' }]) as any)
      .mockReturnValueOnce(chain([{ nome: 'CSM - Educação Básica', cnpj: '00.000.000/0001-00' }]) as any)
      .mockReturnValueOnce(chain([]) as any)

    const insertedDocValues: any[] = []
    const txMock = {
      select: vi.fn().mockReturnValue(chain([])),
      insert: vi.fn().mockImplementation((table: unknown) => ({
        values: vi.fn().mockImplementation((vals: any) => {
          if (table === documentoGerado) {
            insertedDocValues.push(vals)
            return {
              returning: vi.fn().mockResolvedValue([{ id: 'doc-uuid', ...vals }]),
            }
          }
          return Promise.resolve([vals])
        }),
      })),
    }

    vi.mocked(db.transaction).mockImplementation(async (callback) => callback(txMock as any))

    const payload = {
      pessoaId: 'aluno-123',
      tipo: 'declaracao_matricula' as const,
      titulo: 'Declaração de Matrícula Regular',
      urlArquivo: 'https://supabase.storage/doc.pdf'
    }

    const result = await createDocumentoGerado(payload)

    expect(result.success).toBe(true)
    expect(result.documento?.hashVerificacao).toMatch(/^[a-f0-9]{64}$/)
    expect(insertedDocValues[0].signatureVersion).toBe(2)
    expect(insertedDocValues[0].nonce).toMatch(/^[a-f0-9]{32}$/)
    expect(insertedDocValues[0].payloadSnapshot).toMatchObject({
      alunoNome: 'Maria Silva',
      titulo: 'Declaração de Matrícula Regular',
    })
    expect(txMock.insert).toHaveBeenCalledWith(documentoGerado)
    expect(txMock.insert).toHaveBeenCalledWith(auditLog)
  })

  it('deve exigir justificativa mínima de 5 caracteres para revogar documento', async () => {
    const res = await deleteDocumentoGerado('doc-uuid', 'abc')
    expect(res.success).toBe(false)
    expect(res.error).toContain('justificativa')
  })
})

describe('Secretaria Server Actions - Exclusões Auditadas', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    
    // Simular que db.transaction executa o callback
    vi.mocked(db.transaction).mockImplementation(async (callback) => {
      const txMock = {
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockResolvedValue([]),
        insert: vi.fn().mockReturnThis(),
        values: vi.fn().mockResolvedValue([]),
      }
      return callback(txMock as any)
    })
  })

  it('deve gravar logs de auditoria ao excluir contrato', async () => {
    // mock db.select().from(contratoEscolar).where() para encontrar o contrato a deletar
    const mockSelectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([{ id: 'contrato-123', valorMensalidade: 1000 }])
    }
    vi.mocked(db.select).mockReturnValue(mockSelectChain as any)

    const result = await deleteContrato('contrato-123', 'Inadimplência recorrente')

    expect(result.success).toBe(true)
    expect(db.transaction).toHaveBeenCalledTimes(1)
  })

  it('deve gravar logs de auditoria ao excluir matrícula', async () => {
    // mock db.select().from(matricula).where()
    const mockSelectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([{ id: 'matr-123', status: 'ativo' }])
    }
    vi.mocked(db.select).mockReturnValue(mockSelectChain as any)

    const result = await deleteMatricula('matr-123', 'Transferência de colégio')

    expect(result.success).toBe(true)
    expect(db.transaction).toHaveBeenCalledTimes(1)
  })

  it('deve bloquear criação de matrícula quando aluno não possui responsável financeiro vinculado', async () => {
    const mockSelectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
    }
    vi.mocked(db.select).mockReturnValue(mockSelectChain as any)

    const result = await createMatricula({
      alunoId: 'aluno-sem-resp',
      turmaId: 'turma-1',
      anoLetivoId: 'ano-1',
      numeroMatricula: 'MAT-999',
      dataMatricula: new Date(),
      status: 'ativo',
    })

    expect(result.success).toBe(false)
    expect(result.error).toContain('responsável financeiro')
  })
})
