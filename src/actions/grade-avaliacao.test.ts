import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createGradeCurricular, getGradeCurricular } from './pedagogico';
import { upsertNotasBoletim, upsertNotasBoletimLote } from './coordenacao';
import { db } from '@/db';
import { requirePermission } from '@/lib/auth/guards';

vi.mock('@/db', () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

vi.mock('@/lib/auth/guards', () => ({
  requireUser: vi.fn().mockResolvedValue({ id: 'user-1' }),
  requirePermission: vi.fn().mockResolvedValue({
    user: { id: 'user-1' },
    permissions: { isFuncionario: true, isAdmin: true, canAccessPedagogico: true },
    unidadeId: '00000000-0000-5000-8000-000000000001',
  }),
}));

const chain = (finalValue: unknown) => {
  const obj: any = {};
  for (const m of ['from', 'innerJoin', 'leftJoin', 'where', 'orderBy', 'limit']) {
    obj[m] = vi.fn(() => obj);
  }
  obj.then = (resolve: (v: unknown) => unknown) => resolve(finalValue);
  return obj;
};

describe('Avaliação conceitual vs por nota em disciplinas não obrigatórias', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('salva disciplina não obrigatória com formaAvaliacao conceitual e numérica na grade', async () => {
    const returningMock = vi.fn().mockResolvedValue([{ id: 'gc-1' }]);
    const valuesMock = vi.fn().mockReturnValue({ returning: returningMock });
    vi.mocked(db.insert).mockReturnValue({ values: valuesMock } as any);

    const r1 = await createGradeCurricular({
      serieId: 'serie-9',
      anoLetivoId: 'ano-2026',
      disciplinaId: 'disc-opt',
      obrigatoria: false,
      compoeMedia: false,
      formaAvaliacao: 'conceitual',
    });
    expect(r1.success).toBe(true);
    expect(valuesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        obrigatoria: false,
        compoeMedia: false,
        formaAvaliacao: 'conceitual',
      })
    );

    const r2 = await createGradeCurricular({
      serieId: 'serie-9',
      anoLetivoId: 'ano-2026',
      disciplinaId: 'disc-opt-2',
      obrigatoria: false,
      compoeMedia: true,
      formaAvaliacao: 'numerica',
    });
    expect(r2.success).toBe(true);
    expect(valuesMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        obrigatoria: false,
        compoeMedia: true,
        formaAvaliacao: 'numerica',
      })
    );
  });

  it('getGradeCurricular aplica override formaAvaliacaoGrade ?? formaAvaliacaoDisciplina', async () => {
    vi.mocked(db.select).mockReturnValueOnce(
      chain([
        {
          id: 'gc-1',
          anoLetivoId: 'ano-2026',
          serieId: 'serie-9',
          disciplinaId: 'disc-1',
          cargaHorariaSemanal: 2,
          aulasPorSemana: 2,
          obrigatoria: false,
          compoeMedia: false,
          formaAvaliacaoGrade: 'conceitual',
          formaAvaliacaoDisciplina: 'numerica',
          disciplinaNome: 'Projeto de Vida',
          disciplinaSigla: 'PV',
          tipoBase: 'complementar',
          formaAvaliacao: 'numerica',
        },
        {
          id: 'gc-2',
          anoLetivoId: 'ano-2026',
          serieId: 'serie-9',
          disciplinaId: 'disc-2',
          cargaHorariaSemanal: 4,
          aulasPorSemana: 4,
          obrigatoria: true,
          compoeMedia: true,
          formaAvaliacaoGrade: null,
          formaAvaliacaoDisciplina: 'numerica',
          disciplinaNome: 'Matemática',
          disciplinaSigla: 'MAT',
          tipoBase: 'basica',
          formaAvaliacao: 'numerica',
        },
      ]) as any
    );

    const res = await getGradeCurricular('serie-9', 'ano-2026');
    expect(res.success).toBe(true);
    expect(res.data?.[0].formaAvaliacao).toBe('conceitual');
    expect(res.data?.[1].formaAvaliacao).toBe('numerica');
  });

  it('upsertNotasBoletim salva conceitosPorPeriodo com valor=null e observacao sanitizada', async () => {
    vi.mocked(db.select)
      .mockReturnValueOnce(chain([{ id: 'mat-1', turmaId: 'turma-1' }]) as any) // matricula
      .mockReturnValueOnce(chain([{ id: 'per-1', numero: 1, nome: '1º Bimestre', tipo: 'bimestre' }]) as any) // periodos
      .mockReturnValueOnce(chain([{ id: 'av-1' }]) as any) // avaliacao existente
      .mockReturnValueOnce(chain([]) as any); // nota existente

    const insertValues = vi.fn().mockResolvedValue([]);
    vi.mocked(db.insert).mockReturnValue({ values: insertValues } as any);

    const res = await upsertNotasBoletim({
      alunoId: 'aluno-1',
      anoLetivoId: 'ano-2026',
      disciplinaId: 'disc-opt',
      conceitosPorPeriodo: { 1: '  Satisfatório  ' },
    });

    expect(res.success).toBe(true);
    expect(insertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        avaliacaoId: 'av-1',
        matriculaId: 'mat-1',
        valor: null,
        observacao: 'Satisfatório',
        lancadaPorId: 'user-1',
      })
    );
  });

  it('upsertNotasBoletimLote salva notas numéricas em uma única transação com arredondamento 0.5', async () => {
    vi.mocked(db.select).mockReturnValueOnce(
      chain([
        { id: 'per-1', numero: 1, nome: '1º Bimestre', tipo: 'bimestre' },
        { id: 'per-2', numero: 2, nome: '2º Bimestre', tipo: 'bimestre' },
      ]) as any
    );

    const txUpdateWhere = vi.fn().mockResolvedValue([]);
    const txUpdateSet = vi.fn().mockReturnValue({ where: txUpdateWhere });
    const txInsertValues = vi.fn().mockResolvedValue([]);

    const txSelect = vi
      .fn()
      .mockReturnValueOnce(
        chain([
          { id: 'mat-1', alunoId: 'aluno-1' },
          { id: 'mat-2', alunoId: 'aluno-2' },
        ])
      )
      .mockReturnValueOnce(
        chain([
          { id: 'av-1', periodoAvaliativoId: 'per-1' },
          { id: 'av-2', periodoAvaliativoId: 'per-2' },
        ])
      )
      .mockReturnValueOnce(
        chain([
          { id: 'nota-existente-1', avaliacaoId: 'av-1', matriculaId: 'mat-1' },
        ])
      );

    const tx = {
      select: txSelect,
      insert: vi.fn().mockReturnValue({ values: txInsertValues }),
      update: vi.fn().mockReturnValue({ set: txUpdateSet }),
    };

    vi.mocked(db.transaction).mockImplementationOnce(async (cb: any) => cb(tx));

    const res = await upsertNotasBoletimLote({
      turmaId: 'turma-1',
      anoLetivoId: 'ano-2026',
      disciplinaId: 'disc-mat',
      modo: 'numerica',
      itens: [
        { alunoId: 'aluno-1', notasPorPeriodo: { 1: 7.3, 2: 6.7 } },
        { alunoId: 'aluno-2', notasPorPeriodo: { 1: '8,2' } },
      ],
    });

    expect(res).toEqual({ success: true, totalSalvos: 2 });
    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(txUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ valor: 750, lancadaPorId: 'user-1' })
    );
    expect(txInsertValues).toHaveBeenCalledTimes(1);
    expect(txInsertValues).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ avaliacaoId: 'av-2', matriculaId: 'mat-1', valor: 700 }),
        expect.objectContaining({ avaliacaoId: 'av-1', matriculaId: 'mat-2', valor: 850 }),
      ])
    );
  });

  it('upsertNotasBoletimLote rejeita nota inválida antes de abrir transação', async () => {
    const res = await upsertNotasBoletimLote({
      turmaId: 'turma-1',
      anoLetivoId: 'ano-2026',
      disciplinaId: 'disc-mat',
      modo: 'numerica',
      itens: [{ alunoId: 'aluno-1', notasPorPeriodo: { 1: 12 } }],
    });

    expect(res.success).toBe(false);
    expect(res.error).toContain('Período 1');
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('upsertNotasBoletimLote bloqueia usuário sem permissão canManagePedagogico', async () => {
    vi.mocked(requirePermission).mockRejectedValueOnce(new Error('Forbidden'));

    const res = await upsertNotasBoletimLote({
      turmaId: 'turma-1',
      anoLetivoId: 'ano-2026',
      disciplinaId: 'disc-mat',
      modo: 'numerica',
      itens: [{ alunoId: 'aluno-1', notasPorPeriodo: { 1: 7 } }],
    });

    expect(res).toEqual({ success: false, error: 'Forbidden' });
    expect(db.transaction).not.toHaveBeenCalled();
  });
});
