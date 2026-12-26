import {
  arredondarNotaEscolar,
  calcularMediaBimestral,
  calcularMediaComRecuperacao,
  calcularSituacaoFinal,
  centesimosParaNota,
} from '@/lib/utils/pedagogico';

export type FormaAvaliacaoDocumento = 'numerica' | 'conceitual';

export type SituacaoDisciplinaDocumento =
  | 'aprovado'
  | 'reprovado'
  | 'recuperacao'
  | 'em_andamento'
  | 'conceitual';

export type PeriodoDocumento = {
  id: string;
  nome: string;
};

export type BoletimDisciplinaDocumento = {
  disciplinaId: string;
  disciplinaNome: string;
  tipoBase: string;
  formaAvaliacao: FormaAvaliacaoDocumento;
  obrigatoria: boolean;
  compoeMedia: boolean;
  mediasPorPeriodo: Record<string, { media: number | null; conceito: string | null }>;
  mediaFinal: number | null;
  faltas: number;
  presencaPerc: number;
  situacao: SituacaoDisciplinaDocumento;
};

export function disciplinaCompoeMediaOficial(disc: {
  obrigatoria: boolean;
  compoeMedia: boolean;
  tipoBase?: string;
}): boolean {
  return disc.obrigatoria && disc.compoeMedia && (disc.tipoBase ?? 'basica') === 'basica';
}

export type BoletimDocumento = {
  periodos: PeriodoDocumento[];
  disciplinas: BoletimDisciplinaDocumento[];
};

export type HistoricoAnoDocumento = {
  id: string;
  ano: number;
  serieNome: string;
  mediaFinal: number;
  frequenciaFinal: number;
  resultado: string;
  observacoes: string | null;
  disciplinasNotas: Array<{
    disciplinaId: string;
    disciplinaNome: string;
    mediaFinal: number;
    frequencia: number;
    cargaHoraria: number;
  }>;
};

export type AvaliacaoBoletimInput = {
  id: string;
  disciplinaId: string;
  disciplinaNome: string;
  periodoAvaliativoId: string;
  peso: number | null;
  ehRecuperacao: boolean | null;
  ehRecuperacaoFinal: boolean | null;
  formaAvaliacaoDisciplina: string | null;
  tipoBaseDisciplina?: string | null;
};

export type NotaBoletimInput = {
  avaliacaoId: string;
  valor: number | null;
  observacao: string | null;
};

export type GradeConfigBoletimInput = {
  disciplinaId: string;
  obrigatoria: boolean;
  compoeMedia?: boolean;
  formaAvaliacao: string | null;
};

export type DiarioBoletimInput = {
  id: string;
  disciplinaId: string;
};

export type FrequenciaBoletimInput = {
  diarioClasseId: string;
  presente: boolean;
};

export type MontarBoletimParams = {
  periodos: PeriodoDocumento[];
  avaliacoes: AvaliacaoBoletimInput[];
  notas: NotaBoletimInput[];
  gradeConfig?: GradeConfigBoletimInput[];
  diarios?: DiarioBoletimInput[];
  frequencias?: FrequenciaBoletimInput[];
};

function normalizarFormaAvaliacao(valor: string | null | undefined): FormaAvaliacaoDocumento {
  return valor === 'conceitual' ? 'conceitual' : 'numerica';
}

function extrairTotalFaltasObservacao(observacoes: Array<string | null | undefined>): number {
  let maxFaltas = 0;
  for (const obs of observacoes) {
    if (!obs) continue;
    const match = obs.match(/TotalFaltas:\s*(\d+)/i);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxFaltas) {
        maxFaltas = parsed;
      }
    }
  }
  return maxFaltas;
}

export function montarBoletimDocumento(params: MontarBoletimParams): BoletimDocumento {
  const {
    periodos,
    avaliacoes,
    notas,
    gradeConfig = [],
    diarios = [],
    frequencias = [],
  } = params;

  const notaByAvaliacao = new Map<string, NotaBoletimInput>();
  for (const n of notas) {
    notaByAvaliacao.set(n.avaliacaoId, n);
  }

  const gradeByDisciplina = new Map<string, GradeConfigBoletimInput>();
  for (const g of gradeConfig) {
    gradeByDisciplina.set(g.disciplinaId, g);
  }

  const disciplinasMap = new Map<
    string,
    {
      disciplinaId: string;
      disciplinaNome: string;
      tipoBaseDisciplina: string | null;
      formaAvaliacaoDisciplina: string | null;
      avaliacoes: AvaliacaoBoletimInput[];
    }
  >();

  for (const av of avaliacoes) {
    const existing = disciplinasMap.get(av.disciplinaId);
    if (existing) {
      existing.avaliacoes.push(av);
    } else {
      disciplinasMap.set(av.disciplinaId, {
        disciplinaId: av.disciplinaId,
        disciplinaNome: av.disciplinaNome,
        tipoBaseDisciplina: av.tipoBaseDisciplina ?? null,
        formaAvaliacaoDisciplina: av.formaAvaliacaoDisciplina,
        avaliacoes: [av],
      });
    }
  }

  const disciplinasOrdenadas = Array.from(disciplinasMap.values()).sort((a, b) =>
    a.disciplinaNome.localeCompare(b.disciplinaNome, 'pt-BR')
  );

  const diariosPorDisciplina = new Map<string, Set<string>>();
  for (const d of diarios) {
    const set = diariosPorDisciplina.get(d.disciplinaId) ?? new Set<string>();
    set.add(d.id);
    diariosPorDisciplina.set(d.disciplinaId, set);
  }

  const disciplinas: BoletimDisciplinaDocumento[] = disciplinasOrdenadas.map((disc) => {
    const grade = gradeByDisciplina.get(disc.disciplinaId);
    const tipoBase = disc.tipoBaseDisciplina ?? 'basica';
    const formaAvaliacao = normalizarFormaAvaliacao(
      grade?.formaAvaliacao ?? disc.formaAvaliacaoDisciplina
    );
    const obrigatoria = grade?.obrigatoria ?? tipoBase === 'basica';
    const compoeMedia = grade?.compoeMedia ?? obrigatoria;

    const mediasPorPeriodo: Record<string, { media: number | null; conceito: string | null }> = {};
    const mediasNumericasPeriodos: number[] = [];
    let temAlgumConceito = false;
    let periodosNumericosCount = 0;

    for (const periodo of periodos) {
      const avsPeriodo = disc.avaliacoes.filter((av) => av.periodoAvaliativoId === periodo.id);
      const avsNormais = avsPeriodo.filter((av) => !av.ehRecuperacao && !av.ehRecuperacaoFinal);
      const avsRecPeriodo = avsPeriodo.filter((av) => av.ehRecuperacao && !av.ehRecuperacaoFinal);

      const itensNumericos = avsNormais.map((av) => {
        const n = notaByAvaliacao.get(av.id);
        return {
          valor: n ? centesimosParaNota(n.valor) : null,
          peso: av.peso ?? 1,
        };
      });

      const calc = calcularMediaBimestral(itensNumericos);
      let mediaPeriodo = calc.media;

      if (mediaPeriodo !== null && mediaPeriodo < 6.0 && avsRecPeriodo.length > 0) {
        const notasRec = avsRecPeriodo
          .map((av) => {
            const n = notaByAvaliacao.get(av.id);
            return n ? centesimosParaNota(n.valor) : null;
          })
          .filter((v): v is number => v !== null);

        if (notasRec.length > 0) {
          const mediaRec = notasRec.reduce((acc, v) => acc + v, 0) / notasRec.length;
          mediaPeriodo = calcularMediaComRecuperacao(mediaPeriodo, mediaRec).mediaFinal;
        }
      }

      let conceito: string | null = null;
      if (mediaPeriodo === null) {
        for (const av of avsNormais) {
          const n = notaByAvaliacao.get(av.id);
          if (n && n.valor === null && n.observacao && n.observacao.trim().length > 0) {
            conceito = n.observacao.trim();
            break;
          }
        }
      }

      if (mediaPeriodo !== null) {
        mediasNumericasPeriodos.push(mediaPeriodo);
        periodosNumericosCount += 1;
      } else if (conceito !== null) {
        temAlgumConceito = true;
      }

      mediasPorPeriodo[periodo.id] = { media: mediaPeriodo, conceito };
    }

    const ehConceitual =
      mediasNumericasPeriodos.length === 0 && (formaAvaliacao === 'conceitual' || temAlgumConceito);

    let mediaFinal: number | null = null;
    if (mediasNumericasPeriodos.length > 0) {
      const soma = mediasNumericasPeriodos.reduce((acc, v) => acc + v, 0);
      mediaFinal = arredondarNotaEscolar(soma / mediasNumericasPeriodos.length);
    }

    const avsRecFinal = disc.avaliacoes.filter((av) => av.ehRecuperacaoFinal);
    let notaRecFinal: number | null = null;
    if (avsRecFinal.length > 0) {
      const notasRecFinal = avsRecFinal
        .map((av) => {
          const n = notaByAvaliacao.get(av.id);
          return n ? centesimosParaNota(n.valor) : null;
        })
        .filter((v): v is number => v !== null);
      if (notasRecFinal.length > 0) {
        notaRecFinal = notasRecFinal.reduce((acc, v) => acc + v, 0) / notasRecFinal.length;
      }
    }

    const diarioIdsDisc = diariosPorDisciplina.get(disc.disciplinaId);
    const freqDisc = diarioIdsDisc
      ? frequencias.filter((f) => diarioIdsDisc.has(f.diarioClasseId))
      : [];
    const totalAulas = freqDisc.length;

    let faltas: number;
    let presencaPerc: number;
    if (totalAulas > 0) {
      faltas = freqDisc.filter((f) => !f.presente).length;
      presencaPerc = Math.round(((totalAulas - faltas) / totalAulas) * 100);
    } else {
      const observacoesDisc = disc.avaliacoes.map((av) => notaByAvaliacao.get(av.id)?.observacao);
      faltas = extrairTotalFaltasObservacao(observacoesDisc);
      presencaPerc = 100;
    }

    let situacao: SituacaoDisciplinaDocumento;
    if (ehConceitual) {
      situacao = 'conceitual';
    } else {
      const notasIncompletas = periodos.length > 0 && periodosNumericosCount < periodos.length;
      situacao = calcularSituacaoFinal({
        mediaFinal,
        percentualFrequencia: presencaPerc,
        notaRecuperacao: notaRecFinal,
        notasIncompletas,
      });

      if (mediaFinal !== null && mediaFinal < 7.0 && notaRecFinal !== null) {
        mediaFinal = calcularMediaComRecuperacao(mediaFinal, notaRecFinal).mediaFinal;
      }
    }

    return {
      disciplinaId: disc.disciplinaId,
      disciplinaNome: disc.disciplinaNome,
      tipoBase,
      formaAvaliacao: ehConceitual ? 'conceitual' : formaAvaliacao,
      obrigatoria,
      compoeMedia,
      mediasPorPeriodo,
      mediaFinal,
      faltas,
      presencaPerc,
      situacao,
    };
  });

  return {
    periodos,
    disciplinas,
  };
}

export type ConsolidacaoHistoricoCalculada = {
  mediaFinal: number;
  frequenciaFinal: number;
  resultado: 'aprovado' | 'reprovado' | 'recuperacao' | 'em_andamento';
  disciplinasNotas: Array<{
    disciplinaId: string;
    disciplinaNome: string;
    mediaFinal: number;
    frequencia: number;
    cargaHoraria: number;
    formaAvaliacao?: 'numerica' | 'conceitual';
    situacao?: SituacaoDisciplinaDocumento;
    obrigatoria?: boolean;
    compoeMedia?: boolean;
  }>;
};

export function calcularConsolidacaoHistorico(
  boletim: BoletimDocumento,
  cargaHorariaSemanalPorDisciplina?: Record<string, number>
): ConsolidacaoHistoricoCalculada {
  const disciplinasNotas = boletim.disciplinas.map((disc) => {
    const semanal = cargaHorariaSemanalPorDisciplina?.[disc.disciplinaId];
    const cargaHoraria = (semanal && semanal > 0 ? semanal : 1) * 40;
    return {
      disciplinaId: disc.disciplinaId,
      disciplinaNome: disc.disciplinaNome,
      mediaFinal: disc.mediaFinal ?? 0,
      frequencia: disc.presencaPerc,
      cargaHoraria,
      formaAvaliacao: disc.formaAvaliacao,
      situacao: disc.situacao,
      obrigatoria: disc.obrigatoria,
      compoeMedia: disc.compoeMedia,
    };
  });

  const oficiais = boletim.disciplinas.filter(disciplinaCompoeMediaOficial);
  const baseResultado = oficiais.length > 0 ? oficiais : boletim.disciplinas;

  const baseMedia = oficiais.length > 0 ? oficiais : boletim.disciplinas;
  const numericasComMedia = baseMedia.filter(
    (d) => d.formaAvaliacao === 'numerica' && d.mediaFinal !== null
  );
  const mediaFinal =
    numericasComMedia.length > 0
      ? (arredondarNotaEscolar(
          numericasComMedia.reduce((acc, d) => acc + (d.mediaFinal ?? 0), 0) /
            numericasComMedia.length
        ) ?? 0)
      : 0;

  const frequenciaFinal =
    baseResultado.length > 0
      ? Math.round(
          (baseResultado.reduce((acc, d) => acc + d.presencaPerc, 0) /
            baseResultado.length) *
            10
        ) / 10
      : 100;

  let resultado: ConsolidacaoHistoricoCalculada['resultado'] = 'aprovado';
  if (baseResultado.some((d) => d.situacao === 'reprovado')) {
    resultado = 'reprovado';
  } else if (baseResultado.some((d) => d.situacao === 'recuperacao')) {
    resultado = 'recuperacao';
  } else if (baseResultado.some((d) => d.situacao === 'em_andamento')) {
    resultado = 'em_andamento';
  }

  return {
    mediaFinal,
    frequenciaFinal,
    resultado,
    disciplinasNotas,
  };
}
