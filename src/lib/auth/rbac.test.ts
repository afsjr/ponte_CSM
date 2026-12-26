import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { getUserPermissions } from './rbac'
import { db } from '@/db'

vi.mock('@/db', () => ({
  db: {
    select: vi.fn(),
  },
}))

function mockDbQueries(opts: {
  situacao?: string | null
  tipos?: string[]
  func?: { perfilAcesso: string | null; cargo: string | null; departamento: string | null } | null
}) {
  vi.mocked(db.select).mockReset()
  const situacaoRow = opts.situacao !== null ? [{ situacao: opts.situacao ?? 'ativo' }] : []
  const tipoRows = (opts.tipos ?? []).map(tipo => ({ tipo }))
  const funcRow = opts.func ? [opts.func] : []

  const chain = vi.mocked(db.select)
    .mockReturnValueOnce({
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(situacaoRow),
    } as any)
    .mockReturnValueOnce({
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(tipoRows),
    } as any)
    .mockReturnValueOnce({
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(funcRow),
    } as any)
}

describe('RBAC - getUserPermissions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('não deve conceder super admin por e-mail hardcoded ou NODE_ENV=development', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    mockDbQueries({ situacao: 'ativo', tipos: ['aluno'] })

    const perms = await getUserPermissions('user-1', 'adelinosantos.fs@gmail.com')
    expect(perms.isAdmin).toBe(false)
    expect(perms.isFuncionario).toBe(false)
    expect(perms.isAluno).toBe(true)
    expect(perms.canAccessCadastros).toBe(false)
    expect(perms.canAccessFinanceiro).toBe(false)
    expect(perms.canAccessRh).toBe(false)
  })

  it('deve bloquear todas as permissões de acesso se a pessoa estiver inativa ou suspensa', async () => {
    mockDbQueries({
      situacao: 'inativo',
      tipos: ['funcionario'],
      func: { perfilAcesso: 'admin', cargo: 'Diretor', departamento: 'Direção' },
    })

    const perms = await getUserPermissions('user-inativo')
    expect(perms.situacao).toBe('inativo')
    expect(perms.isAdmin).toBe(false)
    expect(perms.canAccessCadastros).toBe(false)
    expect(perms.canAccessSecretaria).toBe(false)
    expect(perms.canAccessFinanceiro).toBe(false)
  })

  it('deve respeitar cada perfil explícito em dadosFuncionario.perfilAcesso', async () => {
    // Professor
    mockDbQueries({
      situacao: 'ativo',
      tipos: ['funcionario'],
      func: { perfilAcesso: 'professor', cargo: 'Professor', departamento: 'Ensino' },
    })
    const prof = await getUserPermissions('prof-1')
    expect(prof.isFuncionario).toBe(true)
    expect(prof.isAdmin).toBe(false)
    expect(prof.canAccessPedagogico).toBe(true)
    expect(prof.canManagePedagogico).toBe(false)
    expect(prof.canAccessAee).toBe(true)
    expect(prof.canManageAee).toBe(false)
    expect(prof.canAccessFinanceiro).toBe(false)
    expect(prof.canAccessRh).toBe(false)
    expect(prof.canAccessSecretaria).toBe(false)

    // Coordenação
    mockDbQueries({
      situacao: 'ativo',
      tipos: ['funcionario'],
      func: { perfilAcesso: 'coordenacao', cargo: 'Coordenadora', departamento: 'Coordenação' },
    })
    const coord = await getUserPermissions('coord-1')
    expect(coord.canAccessPedagogico).toBe(true)
    expect(coord.canManagePedagogico).toBe(true)
    expect(coord.canAccessAee).toBe(true)
    expect(coord.canManageAee).toBe(true)

    // AEE
    mockDbQueries({
      situacao: 'ativo',
      tipos: ['funcionario'],
      func: { perfilAcesso: 'aee', cargo: 'Especialista AEE', departamento: 'Inclusão' },
    })
    const aee = await getUserPermissions('aee-1')
    expect(aee.canAccessAee).toBe(true)
    expect(aee.canManageAee).toBe(true)
    expect(aee.canManagePedagogico).toBe(false)

    // Admin
    mockDbQueries({
      situacao: 'ativo',
      tipos: ['funcionario'],
      func: { perfilAcesso: 'admin', cargo: 'Diretor', departamento: 'Direção' },
    })
    const admin = await getUserPermissions('admin-1')
    expect(admin.canManagePedagogico).toBe(true)
    expect(admin.canManageAee).toBe(true)

    // Financeiro
    mockDbQueries({
      situacao: 'ativo',
      tipos: ['funcionario'],
      func: { perfilAcesso: 'financeiro', cargo: 'Analista', departamento: 'Financeiro' },
    })
    const fin = await getUserPermissions('fin-1')
    expect(fin.canAccessFinanceiro).toBe(true)
    expect(fin.canAccessPedagogico).toBe(false)
    expect(fin.canAccessRh).toBe(false)

    // RH
    mockDbQueries({
      situacao: 'ativo',
      tipos: ['funcionario'],
      func: { perfilAcesso: 'rh', cargo: 'Analista de RH', departamento: 'Pessoas' },
    })
    const rh = await getUserPermissions('rh-1')
    expect(rh.canAccessRh).toBe(true)
    expect(rh.canAccessCadastros).toBe(true)
    expect(rh.canAccessFinanceiro).toBe(false)
  })

  it('não deve promover "Educação Infantil" ou "Logística" a admin pelo fallback legado de string', async () => {
    mockDbQueries({
      situacao: 'ativo',
      tipos: ['funcionario'],
      func: { perfilAcesso: null, cargo: 'Auxiliar', departamento: 'Educação Infantil' },
    })

    const perms = await getUserPermissions('inf-1')
    expect(perms.isAdmin).toBe(false)
    expect(perms.canAccessConfiguracoes).toBe(false)
  })
})
