import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createPessoa } from './pessoa'
import { createContrato } from './secretaria'
import { getColaboradoresRh } from './rh'
import { createTituloFinanceiro } from './financeiro'
import { upsertNotasBoletim } from './coordenacao'
import { getMatriculasAtivasAluno } from './portal'
import { runSeedMock } from './seed'
import { getUserPermissions } from '@/lib/auth/rbac'

vi.mock('@/db', () => ({
  db: {
    transaction: vi.fn(),
    insert: vi.fn(),
    select: vi.fn(),
  }
}))

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}))

const mockGetUser = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: () => mockGetUser()
    }
  })
}))

vi.mock('@/lib/auth/rbac', () => ({
  getUserPermissions: vi.fn(),
}))

describe('Segurança, Autenticação e RBAC Real', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetUser.mockResolvedValue({ data: { user: null } })
    vi.mocked(getUserPermissions).mockResolvedValue({
      isFuncionario: false,
      isAdmin: false,
      isAluno: false,
      isResponsavel: false,
      situacao: null,
      perfilAcesso: null,
      canAccessCadastros: false,
      canAccessSecretaria: false,
      canAccessPedagogico: false,
      canManagePedagogico: false,
      canAccessAee: false,
      canManageAee: false,
      canAccessFinanceiro: false,
      canAccessRh: false,
      canAccessConfiguracoes: false,
    })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('deve bloquear usuário sem login (Unauthorized) mesmo em development nas actions críticas', async () => {
    vi.stubEnv('NODE_ENV', 'development')

    const resPessoa = await createPessoa({
      nomeCompleto: 'Test Auth',
      classificacoes: ['interessado']
    })
    expect(resPessoa.success).toBe(false)
    expect(resPessoa.error).toBe('Unauthorized')

    const resContrato = await createContrato({
      alunoId: 'aluno-1',
      responsavelFinanceiroId: 'resp-1',
      anoLetivoId: 'ano-1',
      dataVigenciaInicio: new Date(),
      dataVigenciaFim: new Date(),
      status: 'rascunho',
      valorMensalidade: 50000
    })
    expect(resContrato.success).toBe(false)
    expect(resContrato.error).toBe('Unauthorized')

    await expect(getColaboradoresRh()).rejects.toThrow('Unauthorized')
    await expect(
      createTituloFinanceiro({
        tipo: 'receita',
        descricao: 'Mensalidade',
        valorOriginalCentavos: 50000,
        dataVencimento: new Date(),
      })
    ).rejects.toThrow('Unauthorized')

    const resCoord = await upsertNotasBoletim({
      alunoId: 'aluno-1',
      anoLetivoId: 'ano-1',
      disciplinaId: 'disc-1',
    })
    expect(resCoord.success).toBe(false)
    expect(resCoord.error).toBe('Unauthorized')

    const resPortal = await getMatriculasAtivasAluno('aluno-1')
    expect(resPortal.success).toBe(false)
    expect(resPortal.error).toBe('Unauthorized')

    const resSeed = await runSeedMock()
    expect(resSeed.success).toBe(false)
    expect(resSeed.error).toBe('Unauthorized')
  })

  it('deve bloquear usuário com perfil errado (Forbidden) — ex: professor ou aluno tentando acessar RH, Financeiro e Cadastros', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: 'prof-user-id', email: 'professor@csm.edu.br' } }
    })
    vi.mocked(getUserPermissions).mockResolvedValue({
      isFuncionario: true,
      isAdmin: false,
      isAluno: false,
      isResponsavel: false,
      situacao: 'ativo',
      perfilAcesso: 'professor',
      canAccessCadastros: false,
      canAccessSecretaria: false,
      canAccessPedagogico: true,
      canManagePedagogico: false,
      canAccessAee: true,
      canManageAee: false,
      canAccessFinanceiro: false,
      canAccessRh: false,
      canAccessConfiguracoes: false,
    })

    await expect(getColaboradoresRh()).rejects.toThrow('Forbidden')
    await expect(
      createTituloFinanceiro({
        tipo: 'despesa',
        descricao: 'Despesa Teste',
        valorOriginalCentavos: 10000,
        dataVencimento: new Date(),
      })
    ).rejects.toThrow('Forbidden')

    const resPessoa = await createPessoa({
      nomeCompleto: 'Pessoa Sem Permissao',
      classificacoes: ['interessado']
    })
    expect(resPessoa.success).toBe(false)
    expect(resPessoa.error).toBe('Forbidden')

    const resContrato = await createContrato({
      alunoId: 'aluno-1',
      responsavelFinanceiroId: 'resp-1',
      anoLetivoId: 'ano-1',
      dataVigenciaInicio: new Date(),
      dataVigenciaFim: new Date(),
      status: 'rascunho',
      valorMensalidade: 50000
    })
    expect(resContrato.success).toBe(false)
    expect(resContrato.error).toBe('Forbidden')
  })
})
