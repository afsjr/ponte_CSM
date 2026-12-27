import { describe, it, expect } from 'vitest';
import {
  horariosSeSobrepoem,
  detectarConflitosHorario,
  compararCargaComGrade,
  type HorarioSlot,
} from './horario-validator';

function makeSlot(overrides: Partial<HorarioSlot> = {}): HorarioSlot {
  return {
    id: 's1',
    turmaId: 't1',
    turmaNome: '1º Ano A',
    disciplinaId: 'd1',
    disciplinaNome: 'Matemática',
    funcionarioId: 'p1',
    professorNome: 'Prof. Carlos',
    diaSemana: 'segunda',
    horarioInicio: '07:30',
    horarioFim: '08:20',
    ehIntervalo: false,
    quantidadeAulas: 1,
    ...overrides,
  };
}

describe('horario-validator', () => {
  it('detecta sobreposição apenas quando há intersecção real de horários', () => {
    expect(horariosSeSobrepoem('07:30', '08:20', '08:20', '09:10')).toBe(false);
    expect(horariosSeSobrepoem('07:30', '08:20', '08:00', '08:50')).toBe(true);
    expect(horariosSeSobrepoem('08:00', '09:00', '08:10', '08:30')).toBe(true);
    expect(horariosSeSobrepoem(null, '08:20', '07:30', '08:20')).toBe(false);
    expect(horariosSeSobrepoem('invalido', '08:20', '07:30', '08:20')).toBe(false);
  });

  it('detecta choque de professor entre turmas diferentes e ignora intervalos', () => {
    const slots: HorarioSlot[] = [
      makeSlot({ id: 'a', turmaId: 't1', turmaNome: '6º Ano', funcionarioId: 'p1', horarioInicio: '07:30', horarioFim: '08:20' }),
      makeSlot({ id: 'b', turmaId: 't2', turmaNome: '7º Ano', funcionarioId: 'p1', horarioInicio: '08:00', horarioFim: '08:50' }),
      makeSlot({ id: 'c', turmaId: 't3', turmaNome: '8º Ano', funcionarioId: 'p1', ehIntervalo: true, horarioInicio: '07:30', horarioFim: '08:20' }),
      makeSlot({ id: 'd', turmaId: 't2', turmaNome: '7º Ano', funcionarioId: 'p1', horarioInicio: '08:50', horarioFim: '09:40' }),
    ];

    const res = detectarConflitosHorario(slots);
    expect(res.conflitosProfessor).toHaveLength(1);
    expect(res.conflitosProfessor[0].funcionarioId).toBe('p1');
    expect(res.conflitosProfessor[0].slotA.id).toBe('a');
    expect(res.conflitosProfessor[0].slotB.id).toBe('b');
    expect(res.conflitosTurma).toHaveLength(0);
  });

  it('detecta choque interno na mesma turma', () => {
    const slots: HorarioSlot[] = [
      makeSlot({ id: 'a', turmaId: 't1', funcionarioId: 'p1', horarioInicio: '09:00', horarioFim: '09:50' }),
      makeSlot({ id: 'b', turmaId: 't1', funcionarioId: 'p2', horarioInicio: '09:30', horarioFim: '10:20' }),
    ];

    const res = detectarConflitosHorario(slots);
    expect(res.conflitosProfessor).toHaveLength(0);
    expect(res.conflitosTurma).toHaveLength(1);
    expect(res.conflitosTurma[0].turmaId).toBe('t1');
  });

  it('compara carga alocada com a grade prevista (faltando, excedente e fora da grade)', () => {
    const aulas: HorarioSlot[] = [
      makeSlot({ id: 'a', disciplinaId: 'mat', disciplinaNome: 'Matemática', quantidadeAulas: 2 }),
      makeSlot({ id: 'b', disciplinaId: 'por', disciplinaNome: 'Português', quantidadeAulas: 4 }),
      makeSlot({ id: 'c', disciplinaId: 'art', disciplinaNome: 'Artes', quantidadeAulas: 1 }),
      makeSlot({ id: 'd', disciplinaId: 'geo', disciplinaNome: 'Geografia', quantidadeAulas: 2 }),
      makeSlot({ id: 'e', disciplinaId: 'mat', disciplinaNome: 'Matemática', ehIntervalo: true, quantidadeAulas: 1 }),
    ];

    const grade = [
      { disciplinaId: 'mat', disciplinaNome: 'Matemática', aulasPorSemana: 4 },
      { disciplinaId: 'por', disciplinaNome: 'Português', aulasPorSemana: 3 },
      { disciplinaId: 'geo', disciplinaNome: 'Geografia', aulasPorSemana: 2 },
    ];

    const div = compararCargaComGrade(aulas, grade);
    expect(div).toEqual([
      { disciplinaId: 'art', disciplinaNome: 'Artes', aulasPrevistas: 0, aulasAlocadas: 1, tipo: 'fora_da_grade' },
      { disciplinaId: 'mat', disciplinaNome: 'Matemática', aulasPrevistas: 4, aulasAlocadas: 2, tipo: 'faltando' },
      { disciplinaId: 'por', disciplinaNome: 'Português', aulasPrevistas: 3, aulasAlocadas: 4, tipo: 'excedente' },
    ]);
  });
});
