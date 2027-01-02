import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getProntuarioAee, getPeiAluno, upsertProntuarioAee, saveDocumento } from './aee';
import { db } from '@/db';
import { turmaDocente, matricula, aeeProntuario } from '@/db/schema';
import { requirePermission } from '@/lib/auth/guards';

vi.mock('@/db', () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth/guards', () => ({
  requirePermission: vi.fn(),
}));

vi.mock('@/actions/audit', () => ({
  registrarAuditoria: vi.fn().mockResolvedValue({ success: true }),
}));

function chainable(rows: any[]) {
  const obj: any = {};
  for (const m of ['from', 'innerJoin', 'leftJoin', 'where', 'orderBy', 'limit']) {
    obj[m] = vi.fn(() => obj);
  }
  obj.then = (resolve: (v: unknown) => unknown) => resolve(rows);
  return obj;
}

describe('AEE RBAC & Anti-Mass-Assignment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('bloqueia professor acessando prontuário ou PEI de aluno fora de suas turmas', async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: 'prof-1' } as any,
      unidadeId: 'un-1',
      permissions: {
        isAdmin: false,
        canAccessAee: true,
        canManageAee: false,
      } as any,
    });

    vi.mocked(db.select).mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === turmaDocente) return chainable([{ turmaId: 'turma-prof' }]);
        if (table === matricula) return chainable([]); // aluno não está na turma do professor
        return chainable([]);
      },
    }) as any);

    await expect(getProntuarioAee('aluno-outro')).rejects.toThrow('Forbidden');

    const resPei = await getPeiAluno('aluno-outro', 'ano-2026');
    expect(resPei).toEqual({ success: false, error: 'Forbidden' });
  });

  it('upsertProntuarioAee ignora campos injetados (unidadeId/alunoId) e sanitiza textos', async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: 'aee-1' } as any,
      unidadeId: 'un-real',
      permissions: {
        isAdmin: false,
        canAccessAee: true,
        canManageAee: true,
      } as any,
    });

    vi.mocked(db.select).mockReturnValueOnce(chainable([]) as any);

    const inserted: any[] = [];
    vi.mocked(db.update).mockReturnValue({
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([]),
    } as any);
    vi.mocked(db.insert).mockReturnValue({
      values: vi.fn().mockImplementation((v: any) => {
        inserted.push(v);
        return { returning: vi.fn().mockResolvedValue([{ id: 'pront-1' }]) };
      }),
    } as any);

    const res = await upsertProntuarioAee('aluno-1', {
      unidadeId: 'un-forjada',
      alunoId: 'aluno-forjado',
      diagnostico: 'TEA <script>alert(1)</script>',
      campoInvalido: 'hack',
    });

    expect(res.success).toBe(true);
    expect(inserted[0].unidadeId).toBe('un-real');
    expect(inserted[0].alunoId).toBe('aluno-1');
    expect(inserted[0].diagnostico).toBe('TEA');
    expect(inserted[0]).not.toHaveProperty('campoInvalido');
  });

  it('saveDocumento rejeita URL com esquema javascript:', async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: 'aee-1' } as any,
      unidadeId: 'un-real',
      permissions: {
        isAdmin: false,
        canAccessAee: true,
        canManageAee: true,
      } as any,
    });

    const res = await saveDocumento({
      alunoId: 'aluno-1',
      tipoDocumento: 'Laudo',
      profissionalEmissor: 'Dra. Ana',
      urlArquivo: 'javascript:alert(1)',
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain('URL');
  });
});
