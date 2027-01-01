import { describe, it, expect, vi, beforeEach } from 'vitest';
import { requirePortalAccess } from './guards';
import { getUserPermissions } from './rbac';

const mockGetUser = vi.fn();

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: () => mockGetUser(),
      signOut: vi.fn(),
    },
  }),
}));

vi.mock('./unidade', () => ({
  getActiveUnidadeId: vi.fn().mockResolvedValue('unidade-eb'),
}));

vi.mock('./rbac', () => ({
  getUserPermissions: vi.fn(),
}));

vi.mock('@/db', () => ({
  db: {
    select: vi.fn().mockReturnValue({
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([{ id: 'vinculo-1' }]),
    }),
  },
}));

describe('guards.requirePortalAccess', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('bloqueia aluno suspenso ou inativo mesmo acessando o próprio alunoId', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'aluno-1', email: 'aluno@escola.com' } } });

    vi.mocked(getUserPermissions).mockResolvedValueOnce({
      isFuncionario: false,
      isAdmin: false,
      isAluno: true,
      isResponsavel: false,
      situacao: 'suspenso',
      canAccessSecretaria: false,
      canAccessPedagogico: false,
    } as any);
    await expect(requirePortalAccess('aluno-1')).rejects.toThrow('Forbidden');

    vi.mocked(getUserPermissions).mockResolvedValueOnce({
      isFuncionario: false,
      isAdmin: false,
      isAluno: true,
      isResponsavel: false,
      situacao: 'inativo',
      canAccessSecretaria: false,
      canAccessPedagogico: false,
    } as any);
    await expect(requirePortalAccess('aluno-1')).rejects.toThrow('Forbidden');
  });

  it('bloqueia responsável suspenso ou inativo mesmo com vínculo existente', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'resp-1', email: 'resp@escola.com' } } });

    vi.mocked(getUserPermissions).mockResolvedValueOnce({
      isFuncionario: false,
      isAdmin: false,
      isAluno: false,
      isResponsavel: true,
      situacao: 'suspenso',
      canAccessSecretaria: false,
      canAccessPedagogico: false,
    } as any);
    await expect(requirePortalAccess('aluno-1')).rejects.toThrow('Forbidden');
  });

  it('permite aluno ativo acessando o próprio alunoId', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'aluno-1', email: 'aluno@escola.com' } } });

    vi.mocked(getUserPermissions).mockResolvedValueOnce({
      isFuncionario: false,
      isAdmin: false,
      isAluno: true,
      isResponsavel: false,
      situacao: 'ativo',
      canAccessSecretaria: false,
      canAccessPedagogico: false,
    } as any);

    const res = await requirePortalAccess('aluno-1');
    expect(res.user.id).toBe('aluno-1');
  });
});
