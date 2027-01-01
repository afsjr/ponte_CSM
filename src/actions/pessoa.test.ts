import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPessoa, getPessoas, updatePessoa, getPessoaById, searchResponsaveis } from './pessoa'
import { db } from '@/db'
import { getUserPermissions } from '@/lib/auth/rbac'

// Mock do Drizzle ORM
vi.mock('@/db', () => ({
  db: {
    transaction: vi.fn(),
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  }
}))

// Mock do Supabase Auth Server Client
const mockGetUser = vi.fn().mockResolvedValue({
  data: { user: { id: 'mock-user-uuid', email: 'admin@csm.edu.br', app_metadata: { role: 'admin' } } }
})
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: () => mockGetUser()
    }
  })
}))

// Mock do RBAC (top-level)
vi.mock('@/lib/auth/rbac', () => ({
  invalidateUserPermissionsCache: vi.fn(),
  getUserPermissions: vi.fn().mockImplementation(async (_userId: string, email?: string) => {
    const isComum = email === 'comum@csm.edu.br' || email === 'adelinosantos.fs@gmail.com'
    return {
      isFuncionario: true,
      isAdmin: !isComum,
      isAluno: false,
      isResponsavel: false,
      situacao: 'ativo',
      perfilAcesso: isComum ? 'secretaria' : 'admin',
      canAccessCadastros: true,
      canAccessSecretaria: true,
      canAccessPedagogico: true,
      canAccessAee: true,
      canAccessFinanceiro: !isComum,
      canAccessRh: !isComum,
      canAccessConfiguracoes: !isComum,
    }
  })
}))

// Mock dos Guards delegando para mockGetUser + getUserPermissions
vi.mock('@/lib/auth/guards', () => ({
  requireUser: vi.fn().mockImplementation(async () => {
    const res = await mockGetUser()
    if (!res?.data?.user) throw new Error('Unauthorized')
    return res.data.user
  }),
  requirePermission: vi.fn().mockImplementation(async (perm: string) => {
    const res = await mockGetUser()
    const user = res?.data?.user
    if (!user) throw new Error('Unauthorized')
    const permissions = await getUserPermissions(user.id, user.email)
    if (!(permissions as any)[perm]) throw new Error('Forbidden')
    return { user, permissions }
  }),
}))

// Mock next/cache (top-level)
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn()
}))

const enderecoValido = {
  cep: '01310-100',
  logradouro: 'Avenida Paulista',
  numero: '1000',
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'SP',
}

const vinculoFinanceiroValido = [
  {
    responsavelId: 'resp-1',
    grauParentesco: 'Mãe',
    responsavelFinanceiro: true,
    responsavelPedagogico: true,
    autorizadoRetirada: true,
  },
]

describe('Pessoa Server Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'mock-user-uuid', email: 'admin@csm.edu.br', app_metadata: { role: 'admin' } } }
    })
  })

  it('deve criar uma pessoa com classificacoes e dados completos de aluno/responsável e retornar o ID', async () => {
    vi.mocked(db.transaction).mockImplementation(async () => 'mock-uuid-123')

    const payload = {
      nomeCompleto: 'João da Silva',
      cpf: '529.982.247-25',
      classificacoes: ['aluno', 'responsavel'] as any,
      endereco: enderecoValido,
      contatos: [{ tipo: 'whatsapp' as const, valor: '(11) 99999-8888' }],
      dadosAluno: {
        vinculos: vinculoFinanceiroValido,
      },
    }

    const result = await createPessoa(payload)

    expect(result.success).toBe(true)
    expect(result.id).toBe('mock-uuid-123')
    expect(db.transaction).toHaveBeenCalledTimes(1)
  })

  it('deve rejeitar CPF inválido antes de abrir transação no banco', async () => {
    const result = await createPessoa({
      nomeCompleto: 'CPF Inválido Teste',
      cpf: '123.456.789-00',
      classificacoes: ['interessado'],
    })

    expect(result.success).toBe(false)
    expect(result.error).toContain('CPF')
    expect(db.transaction).not.toHaveBeenCalled()
  })

  it('deve rejeitar cadastro de aluno sem responsável financeiro vinculado', async () => {
    const result = await createPessoa({
      nomeCompleto: 'Aluno Sem Responsável',
      classificacoes: ['aluno'],
      dadosAluno: {
        numeroMatricula: 'MAT-1',
      },
    })

    expect(result.success).toBe(false)
    expect(result.error).toContain('responsável financeiro')
    expect(db.transaction).not.toHaveBeenCalled()
  })

  it('deve rejeitar cadastro de responsável financeiro sem endereço ou telefone', async () => {
    const result = await createPessoa({
      nomeCompleto: 'Responsável Incompleto',
      cpf: '529.982.247-25',
      classificacoes: ['responsavel'],
    })

    expect(result.success).toBe(false)
    expect(db.transaction).not.toHaveBeenCalled()
  })

  it('deve lidar com erros ao criar pessoa', async () => {
    vi.mocked(db.transaction).mockRejectedValue(new Error('Erro no BD'))

    const result = await createPessoa({
      nomeCompleto: 'Erro Teste',
      classificacoes: ['interessado']
    })

    expect(result.success).toBe(false)
    expect(result.error).toBe('Erro no BD')
  })

  it('deve formatar paginação e metadados ao buscar pessoas', async () => {
    const mockSelect = {
      from: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      offset: vi.fn().mockResolvedValue([{ id: '1', nomeCompleto: 'Maria' }])
    }

    vi.mocked(db.select)
      .mockReturnValueOnce(mockSelect as any)
      .mockReturnValueOnce({
        from: vi.fn().mockReturnThis(),
        leftJoin: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        then: vi.fn().mockImplementation((onfulfilled) => {
          return Promise.resolve([{ value: 1 }]).then(onfulfilled)
        })
      } as any)

    const result = await getPessoas({ page: 2, limit: 10 })

    expect(result.success).toBe(true)
    if (result.success && 'metadata' in result && result.metadata) {
      expect(result.metadata.total).toBe(1)
      expect(result.metadata.page).toBe(2)
      expect(result.metadata.limit).toBe(10)
      expect(result.metadata.totalPages).toBe(1)
      expect(mockSelect.offset).toHaveBeenCalledWith(10)
    }
  })

  it('deve criar uma pessoa com dados complementares de Aluno', async () => {
    vi.mocked(db.transaction).mockImplementation(async () => 'mock-uuid-aluno')

    const payload = {
      nomeCompleto: 'Aluno de Teste',
      classificacoes: ['aluno'] as any,
      dadosAluno: {
        numeroMatricula: 'MAT-2026',
        ra: 'RA999',
        codigoBarras: '12345',
        loginPortal: 'alunoteste',
        senhaPortalHash: 'hash-password',
        cartaoCatraca: 'catraca-123',
        permitirBiblioteca: true,
        vinculos: vinculoFinanceiroValido,
      }
    }

    const result = await createPessoa(payload)

    expect(result.success).toBe(true)
    expect(result.id).toBe('mock-uuid-aluno')
  })

  it('deve criar uma pessoa com dados complementares de Funcionário', async () => {
    vi.mocked(db.transaction).mockImplementation(async () => 'mock-uuid-func')

    const payload = {
      nomeCompleto: 'Funcionário de Teste',
      classificacoes: ['funcionario'] as any,
      dadosFuncionario: {
        cargo: 'Professor',
        departamento: 'Pedagógico',
        salario: 450000,
        cargaHoraria: 40,
        registroProfissional: 'MEC-123'
      }
    }

    const result = await createPessoa(payload)

    expect(result.success).toBe(true)
    expect(result.id).toBe('mock-uuid-func')
  })

  it('deve buscar uma pessoa por ID com todos os detalhes incluindo dados complementares via getPessoaById', async () => {
    const selectMock = (rows: any[]) => ({
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(rows),
    }) as any

    vi.mocked(db.select)
      .mockReturnValueOnce(selectMock([{ id: 'mock-uuid-123', nomeCompleto: 'João Aluno' }]))
      .mockReturnValueOnce(selectMock([{ tipo: 'aluno' }]))
      .mockReturnValueOnce(selectMock([{ id: 'end-1', logradouro: 'Rua Principal' }]))
      .mockReturnValueOnce(selectMock([{ id: 'cont-1', valor: '99999-9999' }]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([{ id: 'aluno-1', numeroMatricula: '2026-001', ra: 'RA123' }]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))

    const result = await getPessoaById('mock-uuid-123')

    expect(result.success).toBe(true)
    expect(result.data).toEqual({
      id: 'mock-uuid-123',
      nomeCompleto: 'João Aluno',
      classificacoes: ['aluno'],
      endereco: { id: 'end-1', logradouro: 'Rua Principal' },
      contatos: [{ id: 'cont-1', valor: '99999-9999' }],
      anexos: [],
      dadosAluno: { id: 'aluno-1', numeroMatricula: '2026-001', ra: 'RA123', vinculos: [] },
      dadosFuncionario: null,
      habilitacoes: [],
    })
  })

  it('deve bloquear a criacao de funcionario por um usuario nao-admin', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'mock-user-uuid', email: 'comum@csm.edu.br' } }
    })

    const payload = {
      nomeCompleto: 'Funcionario Comum',
      classificacoes: ['funcionario'] as any,
      dadosFuncionario: {
        cargo: 'Portaria',
        departamento: 'Segurança',
      }
    }

    const result = await createPessoa(payload)

    expect(result.success).toBe(false)
    expect(result.error).toContain('Acesso não autorizado')
  })

  it('deve permitir a criacao de funcionario por um usuario admin', async () => {
    vi.mocked(db.transaction).mockImplementation(async () => 'mock-uuid-func-admin')

    const payload = {
      nomeCompleto: 'Funcionario Admin',
      classificacoes: ['funcionario'] as any,
      dadosFuncionario: {
        cargo: 'Portaria',
        departamento: 'Segurança',
      }
    }

    const result = await createPessoa(payload)

    expect(result.success).toBe(true)
    expect(result.id).toBe('mock-uuid-func-admin')
  })

  it('deve bloquear a atualizacao de funcionario por um usuario nao-admin', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'mock-user-uuid', email: 'comum@csm.edu.br' } }
    })

    vi.mocked(db.transaction).mockImplementation(async (callback) => {
      const mockTx = {
        select: vi.fn().mockReturnValue({
          from: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([
              {
                pessoaId: 'mock-uuid-123',
                cargo: 'Portaria',
                departamento: 'Segurança',
              }
            ])
          })
        })
      }
      return await callback(mockTx as any)
    })

    const payload = {
      nomeCompleto: 'Funcionario Editado',
      classificacoes: ['funcionario'] as any,
      dadosFuncionario: {
        cargo: 'Portaria',
        departamento: 'Segurança',
      }
    }

    const result = await updatePessoa('mock-uuid-123', payload)

    expect(result.success).toBe(false)
    expect(result.error).toContain('Acesso não autorizado')
  })

  it('não deve conceder privilégio especial a e-mail pessoal hardcoded sem perfil admin', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'mock-user-uuid', email: 'adelinosantos.fs@gmail.com' } }
    })

    const payload = {
      nomeCompleto: 'Funcionario Sem Privilegio',
      classificacoes: ['funcionario'] as any,
      dadosFuncionario: {
        cargo: 'Secretária',
        departamento: 'Secretaria',
      }
    }

    const result = await createPessoa(payload)

    expect(result.success).toBe(false)
    expect(result.error).toContain('Acesso não autorizado')
  })

  it('getPessoaById nunca deve retornar senhaPortalHash mesmo para admin', async () => {
    const selectMock = (rows: any[]) => ({
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(rows),
    }) as any

    vi.mocked(db.select)
      .mockReturnValueOnce(selectMock([{ id: 'aluno-uuid', nomeCompleto: 'Maria' }]))
      .mockReturnValueOnce(selectMock([{ tipo: 'aluno' }]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([{ id: 'da-1', ra: 'RA1', senhaPortalHash: 'secret-hash' }]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))

    const result = await getPessoaById('aluno-uuid')

    expect(result.success).toBe(true)
    expect(result.data?.dadosAluno).toBeTruthy()
    expect(result.data?.dadosAluno).not.toHaveProperty('senhaPortalHash')
  })

  it('getPessoaById deve omitir salário, banco, agência, conta e PIX para secretaria consultando professor', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'sec-uuid', email: 'comum@csm.edu.br' } }
    })

    const selectMock = (rows: any[]) => ({
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(rows),
    }) as any

    vi.mocked(db.select)
      .mockReturnValueOnce(selectMock([{ id: 'prof-uuid', nomeCompleto: 'Prof. Ana' }]))
      .mockReturnValueOnce(selectMock([{ tipo: 'funcionario' }]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([{
        id: 'df-1',
        cargo: 'Professor',
        departamento: 'Pedagógico',
        salario: 500000,
        banco: '001',
        agencia: '1234',
        conta: '56789-0',
        tipoConta: 'corrente',
        chavePix: '123.456.789-00',
        tipoChavePix: 'cpf',
        pisPasep: '123456',
        ctps: '9999',
      }]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))

    const result = await getPessoaById('prof-uuid')

    expect(result.success).toBe(true)
    expect(result.data?.dadosFuncionario?.cargo).toBe('Professor')
    expect(result.data?.dadosFuncionario).not.toHaveProperty('salario')
    expect(result.data?.dadosFuncionario).not.toHaveProperty('banco')
    expect(result.data?.dadosFuncionario).not.toHaveProperty('agencia')
    expect(result.data?.dadosFuncionario).not.toHaveProperty('conta')
    expect(result.data?.dadosFuncionario).not.toHaveProperty('chavePix')
  })

  it('getPessoaById deve bloquear secretaria consultando funcionário não-pedagógico', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'sec-uuid', email: 'comum@csm.edu.br' } }
    })

    const selectMock = (rows: any[]) => ({
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(rows),
    }) as any

    vi.mocked(db.select)
      .mockReturnValueOnce(selectMock([{ id: 'port-uuid', nomeCompleto: 'Carlos Portaria' }]))
      .mockReturnValueOnce(selectMock([{ tipo: 'funcionario' }]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([{
        id: 'df-2',
        cargo: 'Porteiro',
        departamento: 'Segurança',
        salario: 250000,
      }]))
      .mockReturnValueOnce(selectMock([]))
      .mockReturnValueOnce(selectMock([]))

    const result = await getPessoaById('port-uuid')

    expect(result.success).toBe(false)
    expect(result.error).toBe('Forbidden')
  })

  it('searchResponsaveis deve ignorar busca composta apenas por curingas LIKE', async () => {
    const result = await searchResponsaveis('%%%___')

    expect(result.success).toBe(true)
    expect(result.data).toEqual([])
    expect(db.select).not.toHaveBeenCalled()
  })
})
