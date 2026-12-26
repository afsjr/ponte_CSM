import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRequirePermission = vi.fn();
const mockTransaction = vi.fn();
const mockRevalidatePath = vi.fn();

vi.mock('@/lib/auth/guards', () => ({
  requirePermission: (...args: unknown[]) => mockRequirePermission(...args),
}));

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

vi.mock('@/db', () => ({
  db: {
    transaction: (...args: unknown[]) => mockTransaction(...args),
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
  },
}));

import { rematricularAluno } from './secretaria';
import { clonarMatrizCurricular } from './pedagogico';
import { db } from '@/db';

const UNIDADE_ID = '00000000-0000-5000-8000-000000000001';

describe('Rematrícula & Clonagem de Matriz Curricular', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequirePermission.mockResolvedValue({
      user: { id: 'sec-1' },
      permissions: { isAdmin: true },
      unidadeId: UNIDADE_ID,
    });
  });

  it('impede rematrícula quando aluno não possui responsável financeiro', async () => {
    mockTransaction.mockImplementation(async (cb: (tx: any) => unknown) =>
      cb({
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [], // sem responsável financeiro
            }),
          }),
        }),
      })
    );

    const res = await rematricularAluno({
      alunoId: 'aluno-1',
      anoOrigemId: 'ano-2026',
      anoDestinoId: 'ano-2027',
      turmaDestinoId: 'turma-2027',
    });

    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error).toMatch(/responsável financeiro/i);
    }
  });

  it('rematricula aluno, gera matrícula anual, atualiza turma_atual_id e renova contrato até 30/12', async () => {
    const queue = [
      [{ responsavelId: 'resp-1' }], // resp financeiro
      [], // não matriculado em 2027
      [{ id: 'ano-2027', ano: 2027, dataInicio: new Date('2027-02-01'), dataFim: new Date('2027-12-18'), dataEncerramentoContratos: null }],
      [{ pessoaId: 'aluno-1', numeroMatricula: '2026-0142' }], // dados_aluno
    ];
    const inserts: any[] = [];
    const updates: any[] = [];

    mockTransaction.mockImplementation(async (cb: (tx: any) => unknown) =>
      cb({
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => queue.shift() ?? [],
            }),
          }),
        }),
        insert: () => ({
          values: (vals: any) => {
            inserts.push(vals);
            return {
              returning: async () => [{ id: 'nova-mat-2027', ...vals }],
            };
          },
        }),
        update: () => ({
          set: (vals: any) => ({
            where: async () => {
              updates.push(vals);
              return [];
            },
          }),
        }),
      })
    );

    const res = await rematricularAluno({
      alunoId: 'aluno-1',
      anoOrigemId: 'ano-2026',
      anoDestinoId: 'ano-2027',
      turmaDestinoId: 'turma-6-2027',
      encerrarMatriculaAnterior: true,
      renovarContrato: true,
      valorMensalidadeCentavos: 85000,
    });

    expect(res.success).toBe(true);
    expect(inserts.some(i => i.numeroMatricula === '2027-0142' && i.turmaId === 'turma-6-2027')).toBe(true);
    expect(updates.some(u => u.status === 'concluido')).toBe(true);
    expect(updates.some(u => u.turmaAtualId === 'turma-6-2027')).toBe(true);
    expect(updates.some(u => u.status === 'renovado')).toBe(true);
    const novoContrato = inserts.find(i => i.valorMensalidade === 85000);
    expect(novoContrato).toBeDefined();
    expect(new Date(novoContrato.dataVigenciaFim).getUTCMonth()).toBe(11);
    expect(new Date(novoContrato.dataVigenciaFim).getUTCDate()).toBe(30);
  });

  it('impede clonagem de matriz para o mesmo ano letivo', async () => {
    const res = await clonarMatrizCurricular({
      anoOrigemId: 'ano-2026',
      anoDestinoId: 'ano-2026',
    });

    expect(res.success).toBe(false);
    if ('error' in res) {
      expect(res.error).toMatch(/diferentes/i);
    }
  });

  it('clona apenas itens ainda não existentes no ano de destino', async () => {
    vi.mocked(db.select)
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [
            { serieId: 's5', disciplinaId: 'mat', cargaHorariaSemanal: 5, aulasPorSemana: 5, obrigatoria: true, compoeMedia: true },
            { serieId: 's5', disciplinaId: 'rob', cargaHorariaSemanal: 2, aulasPorSemana: 2, obrigatoria: false, compoeMedia: false },
          ],
        }),
      } as any)
      .mockReturnValueOnce({
        from: () => ({
          where: async () => [{ serieId: 's5', disciplinaId: 'mat' }],
        }),
      } as any);

    const insertedValues: any[] = [];
    mockTransaction.mockImplementation(async (cb: (tx: any) => unknown) =>
      cb({
        insert: () => ({
          values: async (vals: any) => {
            insertedValues.push(vals);
            return [];
          },
        }),
      })
    );

    const res = await clonarMatrizCurricular({
      anoOrigemId: 'ano-2026',
      anoDestinoId: 'ano-2027',
    });

    expect(res).toEqual({ success: true, clonados: 1, ignorados: 1 });
    expect(insertedValues[0][0]).toMatchObject({
      anoLetivoId: 'ano-2027',
      disciplinaId: 'rob',
      obrigatoria: false,
      compoeMedia: false,
    });
  });
});
