import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  salvarNotas,
  salvarChamada,
  criarAvaliacao,
  removerAvaliacao,
  getNotasDaTurma,
  getTurmaMediaEStatus,
} from './diario';
import { db } from '@/db';
import { turma, turmaDocente, avaliacao, matricula, nota, diarioClasse } from '@/db/schema';
import { requirePermission } from '@/lib/auth/guards';

vi.mock('@/db', () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(async (cb: (tx: any) => any) => cb(db)),
  },
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth/guards', () => ({
  requireUser: vi.fn(),
  requirePermission: vi.fn(),
}));

function chainable(rows: any[]) {
  const obj: any = {};
  for (const m of ['from', 'innerJoin', 'leftJoin', 'where', 'orderBy', 'limit']) {
    obj[m] = vi.fn(() => obj);
  }
  obj.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve(rows).then(resolve, reject);
  return obj;
}

describe('Diário RBAC & Isolamento Multi-Unidade', () => {
  const PROF_ID = 'prof-1';
  const UNIDADE_A = 'unidade-a';
  const TURMA_A = 'turma-a';
  const DISC_A = 'disc-a';

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: PROF_ID, email: 'prof@escola.com' } as any,
      unidadeId: UNIDADE_A,
      permissions: {
        isFuncionario: true,
        isAdmin: false,
        canAccessPedagogico: true,
        canManagePedagogico: false,
      } as any,
    });
  });

  it('bloqueia professor sem vínculo em turma_docente em todas as ações críticas', async () => {
    vi.mocked(db.select).mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === turma) return chainable([{ id: TURMA_A }]);
        if (table === turmaDocente) return chainable([]);
        if (table === avaliacao) {
          return chainable([{ id: 'av-1', turmaId: TURMA_A, disciplinaId: DISC_A }]);
        }
        return chainable([]);
      },
    }) as any);

    const resNotas = await salvarNotas(TURMA_A, DISC_A, PROF_ID, [
      { matriculaId: 'mat-1', avaliacaoId: 'av-1', valorNumerico: 8, valorConceitual: null },
    ]);
    expect(resNotas).toEqual({ success: false, error: 'Forbidden' });

    const resChamada = await salvarChamada(
      {
        turmaId: TURMA_A,
        disciplinaId: DISC_A,
        docenteId: PROF_ID,
        data: '2027-01-01',
        conteudoMinistrado: 'Aula',
        aulasDadas: 1,
      },
      []
    );
    expect(resChamada).toEqual({ success: false, error: 'Forbidden' });

    const resCriar = await criarAvaliacao({
      turmaId: TURMA_A,
      disciplinaId: DISC_A,
      periodoAvaliativoId: 'per-1',
      titulo: 'P1',
      dataAvaliacao: new Date('2027-01-01'),
    });
    expect(resCriar).toEqual({ success: false, error: 'Forbidden' });

    const resRem = await removerAvaliacao('av-1');
    expect(resRem).toEqual({ success: false, error: 'Forbidden' });

    const resGetNotas = await getNotasDaTurma(TURMA_A, DISC_A, 'per-1');
    expect(resGetNotas).toEqual({ success: false, error: 'Forbidden' });

    const resStatus = await getTurmaMediaEStatus(TURMA_A, DISC_A);
    expect(resStatus).toEqual({ success: false, error: 'Forbidden' });
  });

  it('bloqueia professor tentando acessar turma de outra unidade', async () => {
    vi.mocked(db.select).mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === turma) return chainable([]); // turma não pertence à unidade ativa
        if (table === avaliacao) return chainable([]);
        return chainable([]);
      },
    }) as any);

    const res = await salvarNotas('turma-outra-unidade', DISC_A, PROF_ID, [
      { matriculaId: 'mat-1', avaliacaoId: 'av-1', valorNumerico: 9, valorConceitual: null },
    ]);
    expect(res).toEqual({ success: false, error: 'Forbidden' });

    const resRem = await removerAvaliacao('av-outra-unidade');
    expect(resRem).toEqual({ success: false, error: 'Forbidden' });
  });

  it('bloqueia salvarNotas quando avaliacaoId não pertence à turma/disciplina/unidade', async () => {
    vi.mocked(db.select).mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === turma) return chainable([{ id: TURMA_A }]);
        if (table === turmaDocente) return chainable([{ id: 'td-1' }]);
        if (table === avaliacao) return chainable([]); // avaliação forjada de outra turma
        if (table === matricula) return chainable([{ id: 'mat-1' }]);
        return chainable([]);
      },
    }) as any);

    const res = await salvarNotas(TURMA_A, DISC_A, PROF_ID, [
      { matriculaId: 'mat-1', avaliacaoId: 'av-forjada', valorNumerico: 10, valorConceitual: null },
    ]);
    expect(res).toEqual({ success: false, error: 'Forbidden' });
  });

  it('permite professor vinculado e força docenteId = user.id em salvarChamada', async () => {
    vi.mocked(db.select).mockImplementation(() => ({
      from: (table: unknown) => {
        if (table === turma) return chainable([{ id: TURMA_A }]);
        if (table === turmaDocente) return chainable([{ id: 'td-1' }]);
        if (table === avaliacao) return chainable([{ id: 'av-1' }]);
        if (table === matricula) return chainable([{ id: 'mat-1' }]);
        if (table === nota) return chainable([]);
        return chainable([]);
      },
    }) as any);

    const insertedDiarios: any[] = [];
    vi.mocked(db.insert).mockImplementation((table: unknown) => ({
      values: vi.fn().mockImplementation((v) => {
        if (table === diarioClasse) {
          insertedDiarios.push(v);
          return { returning: vi.fn().mockResolvedValue([{ id: 'diario-ok' }]) };
        }
        return Promise.resolve([v]);
      }),
    }) as any);

    const resNotas = await salvarNotas(TURMA_A, DISC_A, 'docente-forjado', [
      { matriculaId: 'mat-1', avaliacaoId: 'av-1', valorNumerico: 7.5, valorConceitual: null },
    ]);
    expect(resNotas.success).toBe(true);

    const resChamada = await salvarChamada(
      {
        turmaId: TURMA_A,
        disciplinaId: DISC_A,
        docenteId: 'docente-forjado',
        data: '2027-01-01',
        conteudoMinistrado: 'Revisão de frações',
        aulasDadas: 2,
      },
      []
    );
    expect(resChamada).toEqual({ success: true, diarioId: 'diario-ok' });
    expect(insertedDiarios[0].docenteId).toBe(PROF_ID);
    expect(insertedDiarios[0].unidadeId).toBe(UNIDADE_A);
  });
});
