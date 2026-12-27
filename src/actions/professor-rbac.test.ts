import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRequirePermission = vi.fn();

vi.mock('@/lib/auth/guards', () => ({
  requirePermission: (...args: unknown[]) => mockRequirePermission(...args),
}));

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

import {
  createNivelEnsino,
  createDisciplina,
  createTurma,
  deleteTurma,
  createQuadroHorario,
  removeQuadroHorario,
  validarQuadroHorarioTurma,
  updateGradeCurricular,
  clonarMatrizCurricular,
} from './pedagogico';
import {
  upsertEventoCalendario,
  deleteEventoCalendario,
  upsertNotasBoletim,
} from './coordenacao';
import { configurarPeriodosAnoLetivo } from './diario';
import {
  upsertProntuarioAee,
  toggleNecessidadeEspecial,
  upsertPei,
} from './aee';

describe('Blindagem RBAC do perfil Professor (somente leitura fora do Diário)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequirePermission.mockImplementation(async (perm: string) => {
      if (perm === 'canManagePedagogico' || perm === 'canManageAee') {
        throw new Error('Forbidden');
      }
      return {
        user: { id: 'prof-1', email: 'professor@csmeducacao.com' },
        unidadeId: '00000000-0000-5000-8000-000000000001',
        permissions: {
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
        },
      };
    });
  });

  it('bloqueia professor nas mutações estruturais do módulo Pedagógico', async () => {
    const r1 = await createNivelEnsino({ nome: 'Teste' });
    expect(r1).toMatchObject({ success: false, error: 'Forbidden' });

    const r2 = await createDisciplina({ nome: 'Disciplina Indevida' });
    expect(r2).toMatchObject({ success: false, error: 'Forbidden' });

    const r3 = await createTurma({ nome: 'Turma X', anoLetivoId: 'ano-1', turno: 'manha' });
    expect(r3).toMatchObject({ success: false, error: 'Forbidden' });

    const r4 = await deleteTurma('turma-1', 'tentativa');
    expect(r4.success).toBe(false);

    const r5 = await createQuadroHorario({
      turmaId: 'turma-1',
      disciplinaId: 'disc-1',
      diaSemana: 'segunda',
    });
    expect(r5).toMatchObject({ success: false, error: 'Forbidden' });

    const r6 = await updateGradeCurricular('gc-1', { obrigatoria: false });
    expect(r6).toMatchObject({ success: false, error: 'Forbidden' });

    const r7 = await clonarMatrizCurricular({ anoOrigemId: 'ano-1', anoDestinoId: 'ano-2' });
    expect(r7).toMatchObject({ success: false, error: 'Forbidden' });

    const r8 = await removeQuadroHorario('qh-1');
    expect(r8).toMatchObject({ success: false, error: 'Forbidden' });

    const r9 = await validarQuadroHorarioTurma('11111111-1111-4111-8111-111111111111');
    expect(r9).toMatchObject({ success: false, error: 'Forbidden' });
  });

  it('bloqueia professor nas mutações de Coordenação e Períodos Avaliativos', async () => {
    const e1 = await upsertEventoCalendario({
      anoLetivoId: 'ano-1',
      titulo: 'Evento Indevido',
      dataInicio: new Date().toISOString(),
      dataFim: new Date().toISOString(),
      tipoEvento: 'feriado',
    });
    expect(e1).toMatchObject({ success: false, error: 'Forbidden' });

    const e2 = await deleteEventoCalendario('ev-1');
    expect(e2).toMatchObject({ success: false, error: 'Forbidden' });

    const n1 = await upsertNotasBoletim({
      alunoId: 'aluno-1',
      anoLetivoId: 'ano-1',
      disciplinaId: 'disc-1',
    });
    expect(n1).toMatchObject({ success: false, error: 'Forbidden' });

    const p1 = await configurarPeriodosAnoLetivo({
      anoLetivoId: 'ano-1',
      tipo: 'trimestre',
      periodos: [
        { numero: 1, nome: '1º Trimestre', dataInicio: new Date('2026-02-01'), dataFim: new Date('2026-05-01') },
      ],
    });
    expect(p1).toMatchObject({ success: false, error: 'Forbidden' });
  });

  it('bloqueia professor nas mutações clínicas e administrativas do módulo AEE', async () => {
    await expect(upsertProntuarioAee('aluno-1', { diagnostico: 'alterado' })).rejects.toThrow('Forbidden');
    await expect(toggleNecessidadeEspecial('aluno-1', false)).rejects.toThrow('Forbidden');

    const pei = await upsertPei('aluno-1', 'ano-1', {
      objetivosGerais: 'alterado',
      dataInicio: '2026-02-01',
      dataFim: '2026-12-15',
    });
    expect(pei).toMatchObject({ success: false, error: 'Forbidden' });
  });
});
