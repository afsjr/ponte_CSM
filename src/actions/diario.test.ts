import { describe, it, expect, vi, beforeEach } from 'vitest'
import { getTurmaMediaEStatus, getNotasDaTurma, salvarNotas, salvarChamada, criarAvaliacao } from './diario'
import { db } from '@/db'
import { avaliacao, nota, diarioClasse, frequenciaAluno } from '@/db/schema'

// Mock Drizzle
vi.mock('@/db', () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  }
}))

// Mock next/cache
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}))

// Mock Supabase
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: 'mock-user-uuid' } }
      })
    }
  })
}))

// Mock Guards
vi.mock('@/lib/auth/guards', () => ({
  requireUser: vi.fn().mockResolvedValue({ id: 'mock-user-uuid' }),
  requirePermission: vi.fn().mockResolvedValue({
    user: { id: 'mock-user-uuid' },
    permissions: { isFuncionario: true, isAdmin: true, canAccessPedagogico: true },
  }),
}))

describe('Diário de Classe Server Actions - getTurmaMediaEStatus', () => {
  let mockAvaliacoesList: any[] = []
  let mockNotasList: any[] = []
  let mockDiariosList: any[] = []
  let mockFrequenciasList: any[] = []

  beforeEach(() => {
    vi.clearAllMocks()
    mockAvaliacoesList = []
    mockNotasList = []
    mockDiariosList = []
    mockFrequenciasList = []

    vi.mocked(db.select).mockImplementation(() => {
      return {
        from: vi.fn().mockImplementation((table) => {
          const getChain = (val: any) => {
            const chain: any = {
              where: vi.fn().mockImplementation(() => {
                const subChain: any = {
                  orderBy: vi.fn().mockResolvedValue(val),
                  limit: vi.fn().mockResolvedValue(val),
                }
                subChain.then = (onfulfilled: any) => Promise.resolve(val).then(onfulfilled)
                return subChain
              }),
              orderBy: vi.fn().mockImplementation(() => {
                const subChain: any = {}
                subChain.then = (onfulfilled: any) => Promise.resolve(val).then(onfulfilled)
                return subChain
              })
            }
            chain.then = (onfulfilled: any) => Promise.resolve(val).then(onfulfilled)
            return chain
          }

          if (table === avaliacao) return getChain(mockAvaliacoesList)
          if (table === nota) return getChain(mockNotasList)
          if (table === diarioClasse) return getChain(mockDiariosList)
          if (table === frequenciaAluno) return getChain(mockFrequenciasList)
          return getChain([])
        })
      } as any
    })
  })

  it('deve calcular status de aprovado com 100% de frequencia e nota >= 7', async () => {
    mockAvaliacoesList = [
      { id: 'av-1', turmaId: 'turma-1', disciplinaId: 'disc-1', ehRecuperacao: false, ehRecuperacaoFinal: false }
    ]
    mockNotasList = [
      { avaliacaoId: 'av-1', matriculaId: 'aluno-1', valor: 800 }
    ]
    mockDiariosList = [
      { id: 'diario-1', turmaId: 'turma-1', disciplinaId: 'disc-1', aulasDadas: 2 }
    ]
    mockFrequenciasList = [
      { diarioClasseId: 'diario-1', matriculaId: 'aluno-1', presente: true }
    ]

    const result = await getTurmaMediaEStatus('turma-1', 'disc-1')
    expect(result.success).toBe(true)
    expect(result.data).toBeDefined()
    expect(result.data!['aluno-1']).toEqual({
      freqPercentage: 100,
      mediaFinal: 8.0,
      status: 'Aprovado'
    })
  })

  it('deve reprovar por falta caso frequencia seja < 75%', async () => {
    mockAvaliacoesList = [
      { id: 'av-1', turmaId: 'turma-1', disciplinaId: 'disc-1', ehRecuperacao: false, ehRecuperacaoFinal: false }
    ]
    mockNotasList = [
      { avaliacaoId: 'av-1', matriculaId: 'aluno-1', valor: 900 }
    ]
    mockDiariosList = [
      { id: 'diario-1', turmaId: 'turma-1', disciplinaId: 'disc-1', aulasDadas: 4 }
    ]
    // 1 presente de 4 aulas (25% frequencia)
    mockFrequenciasList = [
      { diarioClasseId: 'diario-1', matriculaId: 'aluno-1', presente: true },
      { diarioClasseId: 'diario-1', matriculaId: 'aluno-1', presente: false },
      { diarioClasseId: 'diario-1', matriculaId: 'aluno-1', presente: false },
      { diarioClasseId: 'diario-1', matriculaId: 'aluno-1', presente: false }
    ]

    const result = await getTurmaMediaEStatus('turma-1', 'disc-1')
    expect(result.success).toBe(true)
    expect(result.data!['aluno-1'].freqPercentage).toBe(25)
    expect(result.data!['aluno-1'].status).toBe('Reprovado por Falta')
  })

  it('deve colocar aluno em recuperacao caso media seja < 7.0 e nao tenha recuperacao lancada', async () => {
    mockAvaliacoesList = [
      { id: 'av-1', turmaId: 'turma-1', disciplinaId: 'disc-1', ehRecuperacao: false, ehRecuperacaoFinal: false }
    ]
    mockNotasList = [
      { avaliacaoId: 'av-1', matriculaId: 'aluno-1', valor: 550 }
    ]
    mockDiariosList = []
    mockFrequenciasList = []

    const result = await getTurmaMediaEStatus('turma-1', 'disc-1')
    expect(result.success).toBe(true)
    expect(result.data!['aluno-1'].status).toBe('Recuperação')
  })

  it('deve calcular media final e status usando recuperacao final', async () => {
    mockAvaliacoesList = [
      { id: 'av-1', turmaId: 'turma-1', disciplinaId: 'disc-1', ehRecuperacao: false, ehRecuperacaoFinal: false },
      { id: 'av-rec', turmaId: 'turma-1', disciplinaId: 'disc-1', ehRecuperacao: false, ehRecuperacaoFinal: true }
    ]
    mockNotasList = [
      { avaliacaoId: 'av-1', matriculaId: 'aluno-1', valor: 500 },
      { avaliacaoId: 'av-rec', matriculaId: 'aluno-1', valor: 700 } // Média final: (5.0 + 7.0)/2 = 6.0
    ]
    mockDiariosList = []
    mockFrequenciasList = []

    const result = await getTurmaMediaEStatus('turma-1', 'disc-1')
    expect(result.success).toBe(true)
    expect(result.data!['aluno-1'].mediaFinal).toBe(6.0)
    expect(result.data!['aluno-1'].status).toBe('Aprovado por Conselho/Recuperacao')
  })

  it('deve converter notas de centésimos para 0–10 em getNotasDaTurma (preservando zero)', async () => {
    mockAvaliacoesList = [{ id: 'av-1' }]
    mockNotasList = [
      { id: 'n-1', avaliacaoId: 'av-1', matriculaId: 'mat-1', valor: 750 },
      { id: 'n-2', avaliacaoId: 'av-1', matriculaId: 'mat-2', valor: 0 },
      { id: 'n-3', avaliacaoId: 'av-1', matriculaId: 'mat-3', valor: null },
    ]

    const result = await getNotasDaTurma('turma-1', 'disc-1', 'per-1')
    expect(result.success).toBe(true)
    expect(result.data?.map((n: any) => n.valor)).toEqual([7.5, 0, null])
  })

  it('deve arredondar e gravar notas em centésimos inteiros em salvarNotas (insert e update)', async () => {
    const insertedValues: any[] = []
    const updatedSets: any[] = []

    vi.mocked(db.insert).mockReturnValue({
      values: vi.fn().mockImplementation((v) => {
        insertedValues.push(v)
        return Promise.resolve([v])
      })
    } as any)

    vi.mocked(db.update).mockReturnValue({
      set: vi.fn().mockImplementation((s) => {
        updatedSets.push(s)
        return { where: vi.fn().mockResolvedValue([s]) }
      })
    } as any)

    // Caso 1: registro não existe -> INSERT
    mockNotasList = []
    const resInsert = await salvarNotas('turma-1', 'disc-1', 'doc-1', [
      { matriculaId: 'mat-1', avaliacaoId: 'av-1', valorNumerico: 7.3, valorConceitual: null },
      { matriculaId: 'mat-2', avaliacaoId: 'av-1', valorNumerico: 0, valorConceitual: null },
      { matriculaId: 'mat-3', avaliacaoId: 'av-1', valorNumerico: null, valorConceitual: null },
    ])
    expect(resInsert.success).toBe(true)
    expect(insertedValues).toHaveLength(2)
    expect(insertedValues[0].valor).toBe(750)
    expect(insertedValues[1].valor).toBe(0)

    // Caso 2: registro existe -> UPDATE
    mockNotasList = [{ id: 'nota-existente' }]
    const resUpdate = await salvarNotas('turma-1', 'disc-1', 'doc-1', [
      { matriculaId: 'mat-1', avaliacaoId: 'av-1', valorNumerico: '6,8', valorConceitual: null },
    ])
    expect(resUpdate.success).toBe(true)
    expect(updatedSets).toHaveLength(1)
    expect(updatedSets[0].valor).toBe(700)
  })

  it('deve calcular médias ponderadas por período e aplicar recuperação bimestral', async () => {
    mockAvaliacoesList = [
      { id: 'av-p1', turmaId: 'turma-1', disciplinaId: 'disc-1', periodoAvaliativoId: 'per-1', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false },
      { id: 'av-p2', turmaId: 'turma-1', disciplinaId: 'disc-1', periodoAvaliativoId: 'per-1', peso: 2, ehRecuperacao: false, ehRecuperacaoFinal: false },
      { id: 'av-r1', turmaId: 'turma-1', disciplinaId: 'disc-1', periodoAvaliativoId: 'per-1', peso: 1, ehRecuperacao: true, ehRecuperacaoFinal: false },
      { id: 'av-b2', turmaId: 'turma-1', disciplinaId: 'disc-1', periodoAvaliativoId: 'per-2', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false },
    ]
    mockNotasList = [
      // per-1 parcial: (4*1 + 6*2) / 3 = 5.33 -> 5.5; rec 7.0 -> (5.5 + 7.0)/2 = 6.25 -> 6.5
      { avaliacaoId: 'av-p1', matriculaId: 'aluno-1', valor: 400 },
      { avaliacaoId: 'av-p2', matriculaId: 'aluno-1', valor: 600 },
      { avaliacaoId: 'av-r1', matriculaId: 'aluno-1', valor: 700 },
      // per-2: 7.5
      { avaliacaoId: 'av-b2', matriculaId: 'aluno-1', valor: 750 },
    ]

    const result = await getTurmaMediaEStatus('turma-1', 'disc-1')
    expect(result.success).toBe(true)
    expect(result.mediasPorPeriodo?.['aluno-1']?.['per-1']).toMatchObject({
      mediaParcial: 5.5,
      notaRecuperacao: 7.0,
      mediaPeriodo: 6.5,
      temRecuperacaoLancada: true,
    })
    expect(result.mediasPorPeriodo?.['aluno-1']?.['per-2']?.mediaPeriodo).toBe(7.5)
    // Média anual: (6.5 + 7.5) / 2 = 7.0 -> Aprovado
    expect(result.resumoAnual?.['aluno-1']?.mediaFinal).toBe(7.0)
    expect(result.data?.['aluno-1']).toEqual({
      freqPercentage: 100,
      mediaFinal: 7.0,
      status: 'Aprovado',
    })
  })

  it('deve validar título e forçar tipo recuperacao em criarAvaliacao', async () => {
    const insertedValues: any[] = []
    vi.mocked(db.insert).mockReturnValue({
      values: vi.fn().mockImplementation((v) => {
        insertedValues.push(v)
        return { returning: vi.fn().mockResolvedValue([v]) }
      })
    } as any)

    const resVazio = await criarAvaliacao({
      turmaId: 'turma-1',
      disciplinaId: 'disc-1',
      periodoAvaliativoId: 'per-1',
      titulo: '   ',
      dataAvaliacao: new Date('2026-04-10'),
    })
    expect(resVazio.success).toBe(false)

    const resRecBim = await criarAvaliacao({
      turmaId: 'turma-1',
      disciplinaId: 'disc-1',
      periodoAvaliativoId: 'per-1',
      titulo: 'Recuperação 1º Bimestre',
      tipo: 'prova',
      ehRecuperacao: true,
      dataAvaliacao: new Date('2026-04-28'),
    })
    expect(resRecBim.success).toBe(true)
    expect(insertedValues[0].tipo).toBe('recuperacao')
    expect(insertedValues[0].ehRecuperacao).toBe(true)
    expect(insertedValues[0].ehRecuperacaoFinal).toBe(false)

    const resRecFinal = await criarAvaliacao({
      turmaId: 'turma-1',
      disciplinaId: 'disc-1',
      periodoAvaliativoId: 'per-4',
      titulo: 'Recuperação Final',
      ehRecuperacao: true,
      ehRecuperacaoFinal: true,
      dataAvaliacao: new Date('2026-12-10'),
    })
    expect(resRecFinal.success).toBe(true)
    expect(insertedValues[1].tipo).toBe('recuperacao')
    expect(insertedValues[1].ehRecuperacao).toBe(false)
    expect(insertedValues[1].ehRecuperacaoFinal).toBe(true)
  })

  it('deve detectar conflito otimista por célula sem sobrescrever nota alterada por outro usuário', async () => {
    const updatedSets: any[] = []
    vi.mocked(db.update).mockReturnValue({
      set: vi.fn().mockImplementation((s) => {
        updatedSets.push(s)
        return { where: vi.fn().mockResolvedValue([s]) }
      })
    } as any)

    mockNotasList = [
      {
        id: 'n-conflito',
        matriculaId: 'mat-1',
        avaliacaoId: 'av-1',
        valor: 900, // Coordenação alterou para 9.0
        observacao: null,
        updatedAt: new Date('2027-01-01T12:05:00.000Z'),
      },
      {
        id: 'n-ok',
        matriculaId: 'mat-2',
        avaliacaoId: 'av-1',
        valor: 600,
        observacao: null,
        updatedAt: new Date('2027-01-01T12:00:00.000Z'),
      },
    ]

    const res = await salvarNotas('turma-1', 'disc-1', 'doc-1', [
      {
        matriculaId: 'mat-1',
        avaliacaoId: 'av-1',
        valorNumerico: 7.0,
        valorConceitual: null,
        expectedUpdatedAt: '2027-01-01T12:00:00.000Z',
      },
      {
        matriculaId: 'mat-2',
        avaliacaoId: 'av-1',
        valorNumerico: 8.5,
        valorConceitual: null,
        expectedUpdatedAt: '2027-01-01T12:00:00.000Z',
      },
    ])

    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.savedCount).toBe(1)
      expect(res.conflicts).toHaveLength(1)
      expect(res.conflicts[0]).toMatchObject({
        matriculaId: 'mat-1',
        avaliacaoId: 'av-1',
        serverValor: 9,
      })
      expect(res.updatedTimestamps['mat-2::av-1']).toBeDefined()
    }
    expect(updatedSets).toHaveLength(1)
    expect(updatedSets[0].valor).toBe(850)
  })

  it('deve validar conteúdo obrigatório, sanitizar e normalizar data UTC em salvarChamada', async () => {
    const resVazio = await salvarChamada(
      {
        turmaId: 'turma-1',
        disciplinaId: 'disc-1',
        docenteId: 'doc-1',
        data: '2027-01-01',
        conteudoMinistrado: '   <script>alert(1)</script>  ',
        aulasDadas: 2,
      },
      []
    )
    expect(resVazio.success).toBe(false)

    const insertedDiarios: any[] = []
    vi.mocked(db.insert).mockReturnValue({
      values: vi.fn().mockImplementation((v) => {
        insertedDiarios.push(v)
        return { returning: vi.fn().mockResolvedValue([{ id: 'diario-novo' }]) }
      })
    } as any)
    vi.mocked(db.delete).mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    } as any)

    const resOk = await salvarChamada(
      {
        turmaId: 'turma-1',
        disciplinaId: 'disc-1',
        docenteId: 'doc-1',
        data: '2027-01-01',
        conteudoMinistrado: 'Frações equivalentes <b>parte 1</b>',
        aulasDadas: 2,
      },
      [{ matriculaId: 'mat-1', presente: false, justificativa: 'Atestado' }],
      { skipRevalidate: true }
    )
    expect(resOk).toEqual({ success: true, diarioId: 'diario-novo' })
    expect(insertedDiarios[0].data.toISOString()).toBe('2027-01-01T00:00:00.000Z')
    expect(insertedDiarios[0].conteudoMinistrado).toBe('Frações equivalentes parte 1')
  })
})
