import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import {
  createQuadroHorario,
  getQuadroHorarioTurma,
  getQuadroHorarioProfessor,
  removeQuadroHorario,
  validarQuadroHorarioTurma,
} from './pedagogico';
import { db } from '@/db';

const mockRequirePermission = vi.fn();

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
  requirePermission: (...args: unknown[]) => mockRequirePermission(...args),
}));

const UNIDADE_ID = '00000000-0000-5000-8000-000000000001';
const TURMA_UUID = '11111111-1111-4111-8111-111111111111';

function makeSelectLimitChain(rows: unknown[]) {
  return {
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue(rows),
  };
}

describe('Quadro de Horários (Professor, Início/Fim, Intervalo e Multi-Unidade)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequirePermission.mockResolvedValue({
      user: { id: 'user-1' },
      permissions: {
        isFuncionario: true,
        isAdmin: true,
        canAccessPedagogico: true,
        canManagePedagogico: true,
      },
      unidadeId: UNIDADE_ID,
    });
  });

  it('cria aula com professor, horário de início/fim e grava audit_log', async () => {
    vi.mocked(db.select)
      .mockReturnValueOnce(makeSelectLimitChain([{ id: 'turma-1' }]) as never)
      .mockReturnValueOnce(makeSelectLimitChain([{ id: 'disc-1' }]) as never)
      .mockReturnValueOnce(makeSelectLimitChain([{ pessoaId: 'prof-1' }]) as never);

    const returningMock = vi.fn().mockResolvedValue([{ id: 'qh-1' }]);
    const valuesMock = vi.fn().mockReturnValue({ returning: returningMock });
    const auditValuesMock = vi.fn().mockResolvedValue(undefined);
    vi.mocked(db.insert)
      .mockReturnValueOnce({ values: vi.fn().mockReturnValue({}) } as never) // idempotency_key fallback
      .mockReturnValueOnce({ values: valuesMock } as never) // quadro_horario
      .mockReturnValueOnce({ values: auditValuesMock } as never); // audit_log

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
        unidadeId: UNIDADE_ID,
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
    expect(auditValuesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        unidadeId: UNIDADE_ID,
        usuarioId: 'user-1',
        tabela: 'quadro_horario',
        acao: 'insert',
        registroId: 'qh-1',
      })
    );
  });

  it('cria intervalo sem disciplina, sem professor e com quantidadeAulas=0', async () => {
    vi.mocked(db.select).mockReturnValueOnce(makeSelectLimitChain([{ id: 'turma-1' }]) as never);

    const returningMock = vi.fn().mockResolvedValue([{ id: 'qh-int' }]);
    const valuesMock = vi.fn().mockReturnValue({ returning: returningMock });
    const auditValuesMock = vi.fn().mockResolvedValue(undefined);
    vi.mocked(db.insert)
      .mockReturnValueOnce({ values: vi.fn().mockReturnValue({}) } as never)
      .mockReturnValueOnce({ values: valuesMock } as never)
      .mockReturnValueOnce({ values: auditValuesMock } as never);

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

  it('rejeita createQuadroHorario com turma, disciplina ou professor de outra unidade', async () => {
    // Turma de outra unidade
    vi.mocked(db.select).mockReturnValueOnce(makeSelectLimitChain([]) as never);
    const rTurma = await createQuadroHorario({
      turmaId: 'turma-outra-unidade',
      disciplinaId: 'disc-1',
      diaSemana: 'segunda',
    });
    expect(rTurma.success).toBe(false);
    if (!rTurma.success) expect(rTurma.error).toMatch(/turma/i);
    expect(db.insert).not.toHaveBeenCalled();

    // Disciplina de outra unidade
    vi.mocked(db.select)
      .mockReturnValueOnce(makeSelectLimitChain([{ id: 'turma-1' }]) as never)
      .mockReturnValueOnce(makeSelectLimitChain([]) as never);
    const rDisc = await createQuadroHorario({
      turmaId: 'turma-1',
      disciplinaId: 'disc-outra-unidade',
      diaSemana: 'segunda',
    });
    expect(rDisc.success).toBe(false);
    if (!rDisc.success) expect(rDisc.error).toMatch(/disciplina/i);

    // Professor de outra unidade
    vi.mocked(db.select)
      .mockReturnValueOnce(makeSelectLimitChain([{ id: 'turma-1' }]) as never)
      .mockReturnValueOnce(makeSelectLimitChain([{ id: 'disc-1' }]) as never)
      .mockReturnValueOnce(makeSelectLimitChain([]) as never);
    const rProf = await createQuadroHorario({
      turmaId: 'turma-1',
      disciplinaId: 'disc-1',
      funcionarioId: 'prof-outra-unidade',
      diaSemana: 'segunda',
    });
    expect(rProf.success).toBe(false);
    if (!rProf.success) expect(rProf.error).toMatch(/unidade/i);
  });

  it('retorna erro ao criar aula sem disciplinaId', async () => {
    const res = await createQuadroHorario({
      turmaId: 'turma-1',
      diaSemana: 'terca',
      horarioInicio: '07:30',
      horarioFim: '08:20',
    });

    expect(res.success).toBe(false);
    if (!res.success) expect(res.error).toMatch(/disciplina/i);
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
    if (!res.success) expect(res.error).toMatch(/término/i);
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('getQuadroHorarioTurma exige canAccessPedagogico e retorna aulas ordenadas', async () => {
    mockRequirePermission.mockRejectedValueOnce(new Error('Forbidden'));
    const negado = await getQuadroHorarioTurma('turma-1');
    expect(negado).toEqual({ success: false, error: 'Forbidden' });
    expect(mockRequirePermission).toHaveBeenCalledWith('canAccessPedagogico');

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

    const chain = {
      from: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue(mockRows),
    };
    vi.mocked(db.select).mockReturnValue(chain as never);

    const res = await getQuadroHorarioTurma('turma-1');
    expect(res.success).toBe(true);
    expect(res.data?.map((r) => r.id)).toEqual(['qh-1', 'qh-2', 'qh-3']);
    expect(res.data?.[0].professorNome).toBe('Profa. Maria');
    expect(res.data?.[1].ehIntervalo).toBe(true);
  });

  it('removeQuadroHorario filtra por unidadeId, audita em audit_log e rejeita item de outra unidade', async () => {
    const returningMock = vi.fn().mockResolvedValueOnce([{ id: 'qh-1', unidadeId: UNIDADE_ID }]);
    const whereMock = vi.fn().mockReturnValue({ returning: returningMock });
    vi.mocked(db.delete).mockReturnValueOnce({ where: whereMock } as never);
    const auditValuesMock = vi.fn().mockResolvedValue(undefined);
    vi.mocked(db.insert).mockReturnValueOnce({ values: auditValuesMock } as never);

    const ok = await removeQuadroHorario('qh-1');
    expect(ok).toEqual({ success: true });
    expect(auditValuesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        unidadeId: UNIDADE_ID,
        usuarioId: 'user-1',
        tabela: 'quadro_horario',
        acao: 'delete',
        registroId: 'qh-1',
      })
    );

    const returningEmpty = vi.fn().mockResolvedValueOnce([]);
    vi.mocked(db.delete).mockReturnValueOnce({
      where: vi.fn().mockReturnValue({ returning: returningEmpty }),
    } as never);
    const notFound = await removeQuadroHorario('qh-outra-unidade');
    expect(notFound.success).toBe(false);
    expect(notFound.error).toMatch(/unidade/i);
  });

  it('getQuadroHorarioProfessor exige canAccessPedagogico e força user.id para não-gestores', async () => {
    mockRequirePermission.mockResolvedValueOnce({
      user: { id: 'prof-logado' },
      permissions: {
        isFuncionario: true,
        canAccessPedagogico: true,
        canManagePedagogico: false,
      },
      unidadeId: UNIDADE_ID,
    });

    const whereMock = vi.fn().mockResolvedValue([]);
    vi.mocked(db.select).mockReturnValueOnce({
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: whereMock,
    } as never);

    const res = await getQuadroHorarioProfessor('outro-prof-id');
    expect(res.success).toBe(true);
    expect(mockRequirePermission).toHaveBeenCalledWith('canAccessPedagogico');
    // Verifica que o filtro where foi chamado com o id do próprio professor logado, não o de terceiros
    const { params } = new PgDialect().sqlToQuery(whereMock.mock.calls[0][0]);
    expect(params).toContain('prof-logado');
    expect(params).not.toContain('outro-prof-id');
  });

  it('validarQuadroHorarioTurma rejeita UUID inválido, Forbidden e turma de outra unidade', async () => {
    const invalido = await validarQuadroHorarioTurma('nao-e-uuid');
    expect(invalido).toEqual({ success: false, error: 'Identificador de turma inválido.' });
    expect(db.select).not.toHaveBeenCalled();

    mockRequirePermission.mockRejectedValueOnce(new Error('Forbidden'));
    const negado = await validarQuadroHorarioTurma(TURMA_UUID);
    expect(negado).toEqual({ success: false, error: 'Forbidden' });

    vi.mocked(db.select).mockReturnValueOnce(makeSelectLimitChain([]) as never);
    const outraUnidade = await validarQuadroHorarioTurma(TURMA_UUID);
    expect(outraUnidade).toEqual({ success: false, error: 'Turma não encontrada.' });
  });
});
