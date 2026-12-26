import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRequirePermission = vi.fn();
const mockInvalidateCache = vi.fn();
const mockRevalidatePath = vi.fn();
const mockTransaction = vi.fn();

vi.mock('@/lib/auth/guards', () => ({
  requirePermission: (...args: unknown[]) => mockRequirePermission(...args),
}));

vi.mock('@/lib/auth/rbac', () => ({
  invalidateUserPermissionsCache: (...args: unknown[]) => mockInvalidateCache(...args),
}));

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock('@/db', () => ({
  db: {
    transaction: (...args: unknown[]) => mockTransaction(...args),
  },
}));

import { liberarAcessoUsuario, revogarAcessoUsuario } from './acessos';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const PROF_ID = '22222222-2222-4222-8222-222222222222';

function createMockTx(responses: { selectQueue: unknown[][]; }) {
  const inserted: Array<{ table: unknown; values: unknown }> = [];
  const updated: Array<{ values: unknown }> = [];

  const tx = {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => responses.selectQueue.shift() ?? [],
        }),
      }),
    }),
    insert: (table: unknown) => ({
      values: async (values: unknown) => {
        inserted.push({ table, values });
        return [];
      },
    }),
    update: () => ({
      set: (values: unknown) => ({
        where: async () => {
          updated.push({ values });
          return [];
        },
      }),
    }),
  };

  return { tx, inserted, updated };
}

describe('Gestão de Acessos (Admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('bloqueia liberação de acesso quando usuário não tem canAccessConfiguracoes', async () => {
    mockRequirePermission.mockRejectedValue(new Error('Forbidden'));

    const res = await liberarAcessoUsuario({
      pessoaId: PROF_ID,
      perfilAcesso: 'professor',
    });

    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error).toContain('Forbidden');
    }
    expect(mockInvalidateCache).not.toHaveBeenCalled();
  });

  it('libera acesso de professor pendente, invalida cache e grava audit_log', async () => {
    mockRequirePermission.mockResolvedValue({ user: { id: ADMIN_ID } });
    const mockCtx = createMockTx({
      selectQueue: [
        [{ id: PROF_ID, situacao: 'inativo' }], // pessoaAtual
        [{ id: 'func-1', perfilAcesso: 'professor', cargo: 'Professor', departamento: 'Pedagógico' }], // funcAtual
        [{ id: 'classif-1' }], // já é funcionário
      ],
    });
    mockTransaction.mockImplementation(async (cb: (tx: unknown) => unknown) => cb(mockCtx.tx));

    const res = await liberarAcessoUsuario({
      pessoaId: PROF_ID,
      perfilAcesso: 'professor',
      cargo: 'Professor <script>x</script>',
    });

    expect(res).toEqual({ success: true });
    expect(mockInvalidateCache).toHaveBeenCalledWith(PROF_ID);
    expect(mockRevalidatePath).toHaveBeenCalledWith('/configuracoes');
    expect(mockCtx.updated.some(u => (u.values as { situacao?: string }).situacao === 'ativo')).toBe(true);
    expect(mockCtx.updated.some(u => (u.values as { cargo?: string }).cargo === 'Professor')).toBe(true);
    expect(mockCtx.inserted.length).toBe(2); // usuario_unidade + audit_log
  });

  it('bloqueia auto-revogação do próprio administrador', async () => {
    mockRequirePermission.mockResolvedValue({ user: { id: ADMIN_ID } });

    const res = await revogarAcessoUsuario({
      pessoaId: ADMIN_ID,
      situacao: 'suspenso',
      motivo: 'Tentativa acidental',
    });

    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error).toMatch(/própria conta/i);
    }
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it('revoga acesso de usuário com motivo válido, invalida cache e grava audit_log', async () => {
    mockRequirePermission.mockResolvedValue({ user: { id: ADMIN_ID } });
    const mockCtx = createMockTx({
      selectQueue: [[{ id: PROF_ID, situacao: 'ativo' }]],
    });
    mockTransaction.mockImplementation(async (cb: (tx: unknown) => unknown) => cb(mockCtx.tx));

    const res = await revogarAcessoUsuario({
      pessoaId: PROF_ID,
      situacao: 'suspenso',
      motivo: 'Fim de contrato temporário',
    });

    expect(res).toEqual({ success: true });
    expect(mockInvalidateCache).toHaveBeenCalledWith(PROF_ID);
    expect(mockCtx.updated[0].values).toMatchObject({ situacao: 'suspenso' });
    expect(mockCtx.inserted.length).toBe(1); // audit_log
  });
});
