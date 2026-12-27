export type HorarioSlot = {
  id: string;
  turmaId: string;
  turmaNome: string;
  disciplinaId: string | null;
  disciplinaNome: string | null;
  funcionarioId: string | null;
  professorNome: string | null;
  diaSemana: string;
  horarioInicio: string | null;
  horarioFim: string | null;
  ehIntervalo: boolean;
  quantidadeAulas: number;
};

export type GradePrevistaItem = {
  disciplinaId: string;
  disciplinaNome: string;
  aulasPorSemana: number;
};

export type ConflitoHorarioSlotResumo = {
  id: string;
  turmaId: string;
  turmaNome: string;
  disciplinaNome: string | null;
  horarioInicio: string;
  horarioFim: string;
};

export type ConflitoProfessor = {
  funcionarioId: string;
  professorNome: string;
  diaSemana: string;
  slotA: ConflitoHorarioSlotResumo;
  slotB: ConflitoHorarioSlotResumo;
};

export type ConflitoTurma = {
  turmaId: string;
  turmaNome: string;
  diaSemana: string;
  slotA: ConflitoHorarioSlotResumo;
  slotB: ConflitoHorarioSlotResumo;
};

export type DivergenciaCargaHorario = {
  disciplinaId: string;
  disciplinaNome: string;
  aulasPrevistas: number;
  aulasAlocadas: number;
  tipo: 'faltando' | 'excedente' | 'fora_da_grade';
};

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidTime(value: string | null): value is string {
  return typeof value === 'string' && TIME_HHMM_REGEX.test(value.trim());
}

/**
 * Retorna true somente quando todos os horários são HH:MM válidos e os intervalos se sobrepõem.
 * Horários adjacentes (ex.: 07:30–08:20 e 08:20–09:10) NÃO se sobrepõem.
 */
export function horariosSeSobrepoem(
  inicioA: string | null,
  fimA: string | null,
  inicioB: string | null,
  fimB: string | null
): boolean {
  if (!isValidTime(inicioA) || !isValidTime(fimA) || !isValidTime(inicioB) || !isValidTime(fimB)) {
    return false;
  }
  const aIni = inicioA.trim();
  const aFim = fimA.trim();
  const bIni = inicioB.trim();
  const bFim = fimB.trim();
  if (aFim <= aIni || bFim <= bIni) return false;
  return aIni < bFim && bIni < aFim;
}

function toResumo(slot: HorarioSlot): ConflitoHorarioSlotResumo {
  return {
    id: slot.id,
    turmaId: slot.turmaId,
    turmaNome: slot.turmaNome,
    disciplinaNome: slot.disciplinaNome,
    horarioInicio: slot.horarioInicio!.trim(),
    horarioFim: slot.horarioFim!.trim(),
  };
}

/**
 * Detecta choques de professor (mesmo docente em horários sobrepostos no mesmo dia)
 * e choques internos da mesma turma. Ignora intervalos e itens sem horário definido.
 */
export function detectarConflitosHorario(slots: HorarioSlot[]): {
  conflitosProfessor: ConflitoProfessor[];
  conflitosTurma: ConflitoTurma[];
} {
  const validos = slots.filter(
    (s) => !s.ehIntervalo && isValidTime(s.horarioInicio) && isValidTime(s.horarioFim)
  );

  const conflitosProfessor: ConflitoProfessor[] = [];
  const conflitosTurma: ConflitoTurma[] = [];
  const seenProf = new Set<string>();
  const seenTurma = new Set<string>();

  for (let i = 0; i < validos.length; i++) {
    const a = validos[i];
    for (let j = i + 1; j < validos.length; j++) {
      const b = validos[j];
      if (a.diaSemana !== b.diaSemana) continue;
      if (!horariosSeSobrepoem(a.horarioInicio, a.horarioFim, b.horarioInicio, b.horarioFim)) {
        continue;
      }

      const [first, second] = a.id < b.id ? [a, b] : [b, a];
      const pairKey = `${first.id}|${second.id}`;

      if (a.funcionarioId && a.funcionarioId === b.funcionarioId) {
        if (!seenProf.has(pairKey)) {
          seenProf.add(pairKey);
          conflitosProfessor.push({
            funcionarioId: a.funcionarioId,
            professorNome: a.professorNome || b.professorNome || 'Professor(a)',
            diaSemana: a.diaSemana,
            slotA: toResumo(first),
            slotB: toResumo(second),
          });
        }
      }

      if (a.turmaId === b.turmaId) {
        if (!seenTurma.has(pairKey)) {
          seenTurma.add(pairKey);
          conflitosTurma.push({
            turmaId: a.turmaId,
            turmaNome: a.turmaNome,
            diaSemana: a.diaSemana,
            slotA: toResumo(first),
            slotB: toResumo(second),
          });
        }
      }
    }
  }

  return { conflitosProfessor, conflitosTurma };
}

/**
 * Compara a quantidade semanal de aulas alocadas no quadro de horários com a grade curricular prevista.
 * Ignora intervalos. Retorna apenas divergências (faltando, excedente ou fora_da_grade).
 */
export function compararCargaComGrade(
  aulasTurma: HorarioSlot[],
  gradePrevista: GradePrevistaItem[]
): DivergenciaCargaHorario[] {
  const alocadasMap = new Map<string, { nome: string; total: number }>();
  for (const slot of aulasTurma) {
    if (slot.ehIntervalo || !slot.disciplinaId) continue;
    const prev = alocadasMap.get(slot.disciplinaId);
    const qtd = Math.max(0, slot.quantidadeAulas || 0);
    if (prev) {
      prev.total += qtd;
    } else {
      alocadasMap.set(slot.disciplinaId, {
        nome: slot.disciplinaNome || 'Disciplina',
        total: qtd,
      });
    }
  }

  const gradeIds = new Set(gradePrevista.map((g) => g.disciplinaId));
  const divergencias: DivergenciaCargaHorario[] = [];

  for (const item of gradePrevista) {
    const alocadas = alocadasMap.get(item.disciplinaId)?.total ?? 0;
    if (alocadas < item.aulasPorSemana) {
      divergencias.push({
        disciplinaId: item.disciplinaId,
        disciplinaNome: item.disciplinaNome,
        aulasPrevistas: item.aulasPorSemana,
        aulasAlocadas: alocadas,
        tipo: 'faltando',
      });
    } else if (alocadas > item.aulasPorSemana) {
      divergencias.push({
        disciplinaId: item.disciplinaId,
        disciplinaNome: item.disciplinaNome,
        aulasPrevistas: item.aulasPorSemana,
        aulasAlocadas: alocadas,
        tipo: 'excedente',
      });
    }
  }

  if (gradePrevista.length > 0) {
    for (const [discId, info] of alocadasMap.entries()) {
      if (!gradeIds.has(discId) && info.total > 0) {
        divergencias.push({
          disciplinaId: discId,
          disciplinaNome: info.nome,
          aulasPrevistas: 0,
          aulasAlocadas: info.total,
          tipo: 'fora_da_grade',
        });
      }
    }
  }

  return divergencias.sort((a, b) => a.disciplinaNome.localeCompare(b.disciplinaNome, 'pt-BR'));
}
