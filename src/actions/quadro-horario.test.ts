import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createQuadroHorario, getQuadroHorarioTurma } from './pedagogico';
import { db } from '@/db';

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

describe('Quadro de Horários (Professor, Início/Fim e Intervalo)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cria aula com professor e horário de início/fim', async () => {
    const returningMock = vi.fn().mockResolvedValue([{ id: 'qh-1' }]);
    const valuesMock = vi.fn().mockReturnValue({ returning: returningMock });
    vi.mocked(db.insert).mockReturnValue({ values: valuesMock } as any);

    const res = await createQuadroHorario({
      turmaId: 'turma-1',
      disciplinaId: 'disc-1',
      funcionarioId: 'prof-1',
      diaSemana: 'segunda',
      ordemAula: 1,
      horarioInicio: '07:30',
      horarioFim: '08:20',
      quantidadeAulas: 1,
    });

    expect(res).toEqual({ success: true, id: 'qh-1' });
    expect(valuesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        turmaId: 'turma-1',
        disciplinaId: 'disc-1',
        funcionarioId: 'prof-1',
        diaSemana: 'segunda',
        ordemAula: 1,
        horarioInicio: '07:30',
        horarioFim: '08:20',
        ehIntervalo: false,
        rotuloIntervalo: null,
        quantidadeAulas: 1,
      })
    );
  });

  it('cria intervalo sem disciplina, sem professor e com quantidadeAulas=0', async () => {
    const returningMock = vi.fn().mockResolvedValue([{ id: 'qh-int' }]);
    const valuesMock = vi.fn().mockReturnValue({ returning: returningMock });
    vi.mocked(db.insert).mockReturnValue({ values: valuesMock } as any);

    const res = await createQuadroHorario({
      turmaId: 'turma-1',
      disciplinaId: 'disc-ignorada',
      funcionarioId: 'prof-ignorado',
      diaSemana: 'segunda',
      ordemAula: 4,
      horarioInicio: '10:00',
      horarioFim: '10:20',
      ehIntervalo: true,
      rotuloIntervalo: 'Recreio',
    });

    expect(res).toEqual({ success: true, id: 'qh-int' });
    expect(valuesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        disciplinaId: null,
        funcionarioId: null,
        ehIntervalo: true,
        rotuloIntervalo: 'Recreio',
        quantidadeAulas: 0,
      })
    );
  });

  it('retorna erro ao criar aula sem disciplinaId', async () => {
    const res = await createQuadroHorario({
      turmaId: 'turma-1',
      diaSemana: 'terca',
      horarioInicio: '07:30',
      horarioFim: '08:20',
    });

    expect(res.success).toBe(false);
    expect(res.error).toMatch(/disciplina/i);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('retorna erro quando horarioFim <= horarioInicio', async () => {
    const res = await createQuadroHorario({
      turmaId: 'turma-1',
      disciplinaId: 'disc-1',
      diaSemana: 'terca',
      horarioInicio: '09:00',
      horarioFim: '08:20',
    });

    expect(res.success).toBe(false);
    expect(res.error).toMatch(/término/i);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('getQuadroHorarioTurma retorna aulas e intervalos ordenados com nome do professor', async () => {
    const mockRows = [
      {
        id: 'qh-2',
        disciplinaId: null,
        disciplinaNome: null,
        funcionarioId: null,
        professorNome: null,
        diaSemana: 'segunda',
        ordemAula: 2,
        horarioInicio: '10:00',
        horarioFim: '10:20',
        ehIntervalo: true,
        rotuloIntervalo: 'Intervalo',
        quantidadeAulas: 0,
      },
      {
        id: 'qh-3',
        disciplinaId: 'disc-2',
        disciplinaNome: 'Ciências',
        funcionarioId: 'prof-2',
        professorNome: 'Profa. Ana',
        diaSemana: 'terca',
        ordemAula: 1,
        horarioInicio: '07:30',
        horarioFim: '08:20',
        ehIntervalo: false,
        rotuloIntervalo: null,
        quantidadeAulas: 1,
      },
      {
        id: 'qh-1',
        disciplinaId: 'disc-1',
        disciplinaNome: 'Português',
        funcionarioId: 'prof-1',
        professorNome: 'Profa. Maria',
        diaSemana: 'segunda',
        ordemAula: 1,
        horarioInicio: '07:30',
        horarioFim: '08:20',
        ehIntervalo: false,
        rotuloIntervalo: null,
        quantidadeAulas: 1,
      },
    ];

    const chain: any = {
      from: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(mockRows),
    };
    vi.mocked(db.select).mockReturnValue(chain);

    const res = await getQuadroHorarioTurma('turma-1');
    expect(res.success).toBe(true);
    expect(res.data?.map(r => r.id)).toEqual(['qh-1', 'qh-2', 'qh-3']);
    expect(res.data?.[0].professorNome).toBe('Profa. Maria');
    expect(res.data?.[1].ehIntervalo).toBe(true);
  });
});
