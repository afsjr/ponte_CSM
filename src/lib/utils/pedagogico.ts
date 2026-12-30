/**
 * Regra Inegociável:
 * Notas Numéricas variam de 0 a 10. Devem ser arredondadas para cima em incrementos de 0.5.
 * Ex:
 * - 7.1 a 7.4 -> 7.5
 * - 7.6 a 7.9 -> 8.0
 * - 6.1 a 6.4 -> 6.5
 * - 6.6 a 6.9 -> 7.0
 * - 7.0 -> 7.0 (mesmo com deriva de ponto flutuante ex: 7.000000000000001)
 */
export function arredondarNotaEscolar(nota: number | string | null | undefined): number | null {
  if (nota === null || nota === undefined || nota === '') return null;
  const num = typeof nota === 'string' ? parseFloat(nota.trim().replace(',', '.')) : nota;
  if (!Number.isFinite(num)) return null;

  // Garantir limites 0 a 10
  if (num < 0) return 0;
  if (num > 10) return 10;

  // Proteção contra deriva de ponto flutuante (ex: 0.1 + 0.2 = 0.30000000000000004, ou 3.5*2 = 7.000000000000001)
  const scaled = Number((num * 2).toFixed(6));
  return Math.ceil(scaled) / 2;
}

export type ParseNotaResult =
  | { valid: true; value: number | null }
  | { valid: false; error: string };

/**
 * Faz parsing estrito de nota escolar (0 a 10) sem fazer clamp silencioso.
 * Valores null, undefined ou string vazia representam nota ainda não lançada (null).
 */
export function parseNotaEscolar(input: number | string | null | undefined): ParseNotaResult {
  if (input === null || input === undefined) {
    return { valid: true, value: null };
  }

  let num: number;
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (trimmed === '') {
      return { valid: true, value: null };
    }
    const normalized = trimmed.replace(',', '.');
    if (!/^[+-]?\d+(\.\d+)?$/.test(normalized)) {
      return { valid: false, error: 'Formato de nota inválido' };
    }
    num = Number(normalized);
  } else {
    num = input;
  }

  if (!Number.isFinite(num)) {
    return { valid: false, error: 'Nota inválida' };
  }

  if (num < 0 || num > 10) {
    return { valid: false, error: 'Nota deve estar entre 0 e 10' };
  }

  return {
    valid: true,
    value: num,
  };
}

/**
 * Calcula média bimestral ponderada ignorando notas não lançadas (null).
 * Nota 0 entra normalmente no cálculo.
 */
export function calcularMediaBimestral(
  itens: Array<{ valor: number | null; peso?: number | null }>
): {
  media: number | null;
  totalAvaliacoes: number;
  avaliacoesLancadas: number;
  incompleto: boolean;
} {
  const totalAvaliacoes = itens.length;
  if (totalAvaliacoes === 0) {
    return { media: null, totalAvaliacoes: 0, avaliacoesLancadas: 0, incompleto: true };
  }

  let somaPonderada = 0;
  let somaPesos = 0;
  let avaliacoesLancadas = 0;

  for (const item of itens) {
    if (item.valor === null || item.valor === undefined) continue;
    const peso = item.peso && item.peso > 0 ? item.peso : 1;
    somaPonderada += item.valor * peso;
    somaPesos += peso;
    avaliacoesLancadas += 1;
  }

  if (avaliacoesLancadas === 0 || somaPesos === 0) {
    return {
      media: null,
      totalAvaliacoes,
      avaliacoesLancadas: 0,
      incompleto: true,
    };
  }

  const mediaBruta = somaPonderada / somaPesos;
  return {
    media: arredondarNotaEscolar(mediaBruta),
    totalAvaliacoes,
    avaliacoesLancadas,
    incompleto: avaliacoesLancadas < totalAvaliacoes,
  };
}

/**
 * Calcula a situação do aluno após aplicar a recuperação.
 * Regra Inegociável:
 * (Média Anterior + Recuperação) / 2 = Nova Média.
 * Critério de aprovação cai de 7.0 para 6.0 após a recuperação.
 */
export function calcularMediaComRecuperacao(mediaBimestre: number, notaRecuperacao: number): { mediaFinal: number; aprovado: boolean } {
  const media = arredondarNotaEscolar((mediaBimestre + notaRecuperacao) / 2) ?? 0;
  return {
    mediaFinal: media,
    aprovado: media >= 6.0,
  };
}

export type SituacaoFinalAluno = 'aprovado' | 'reprovado' | 'recuperacao' | 'em_andamento';

export function calcularSituacaoFinal(params: {
  mediaFinal: number | null;
  percentualFrequencia: number;
  notaRecuperacao?: number | null;
  notasIncompletas?: boolean;
}): SituacaoFinalAluno {
  const { mediaFinal, percentualFrequencia, notaRecuperacao, notasIncompletas } = params;

  if (notasIncompletas || mediaFinal === null) {
    return 'em_andamento';
  }

  if (percentualFrequencia < 75) {
    return 'reprovado';
  }

  if (mediaFinal >= 7.0) {
    return 'aprovado';
  }

  if (notaRecuperacao !== null && notaRecuperacao !== undefined) {
    const rec = calcularMediaComRecuperacao(mediaFinal, notaRecuperacao);
    return rec.aprovado ? 'aprovado' : 'reprovado';
  }

  return 'recuperacao';
}

/**
 * Converte nota na escala 0–10 para inteiro em centésimos (ex.: 7.5 -> 750),
 * conforme convenção do schema (`nota.valor`, `avaliacao.valor_maximo`, `historico_escolar.media_final`).
 */
export function notaParaCentesimos(nota: number | null | undefined): number | null {
  if (nota === null || nota === undefined) return null;
  return Math.round(nota * 100);
}

/**
 * Converte valor inteiro em centésimos do banco para escala 0–10 (ex.: 750 -> 7.5).
 */
export function centesimosParaNota(valor: number | null | undefined): number | null {
  if (valor === null || valor === undefined) return null;
  return valor / 100;
}

export type AvaliacaoNotaItem = {
  valor: number | null;
  peso?: number | null;
  ehRecuperacao?: boolean | null;
  ehRecuperacaoFinal?: boolean | null;
};

export type ResultadoPeriodo = {
  mediaParcial: number | null;
  notaRecuperacao: number | null;
  mediaPeriodo: number | null;
  avaliacoesRegularesTotal: number;
  avaliacoesRegularesLancadas: number;
  temRecuperacaoLancada: boolean;
  incompleto: boolean;
};

/**
 * Calcula a média de um período avaliativo (bimestre/trimestre/etc.) aplicando:
 * 1) Média ponderada das avaliações regulares (ignorando null, contabilizando 0);
 * 2) Recuperação do período, se lançada: (Média Parcial + Recuperação) / 2 arredondado em 0.5.
 */
export function calcularMediaPeriodoComRecuperacao(itens: AvaliacaoNotaItem[]): ResultadoPeriodo {
  const regulares = itens.filter((item) => !item.ehRecuperacao && !item.ehRecuperacaoFinal);
  const recuperacoes = itens.filter((item) => Boolean(item.ehRecuperacao) && !item.ehRecuperacaoFinal);

  const calcReg = calcularMediaBimestral(regulares);
  const calcRec = calcularMediaBimestral(recuperacoes);

  const mediaParcial = calcReg.media;
  const notaRecuperacao = calcRec.media;

  let mediaPeriodo: number | null = null;
  if (mediaParcial !== null && notaRecuperacao !== null) {
    mediaPeriodo = calcularMediaComRecuperacao(mediaParcial, notaRecuperacao).mediaFinal;
  } else if (mediaParcial !== null) {
    mediaPeriodo = mediaParcial;
  } else if (notaRecuperacao !== null) {
    mediaPeriodo = notaRecuperacao;
  }

  return {
    mediaParcial,
    notaRecuperacao,
    mediaPeriodo,
    avaliacoesRegularesTotal: calcReg.totalAvaliacoes,
    avaliacoesRegularesLancadas: calcReg.avaliacoesLancadas,
    temRecuperacaoLancada: notaRecuperacao !== null,
    incompleto: calcReg.incompleto,
  };
}

export type AvaliacaoDisciplinaComNota = {
  periodoId?: string | null;
  valor: number | null;
  peso?: number | null;
  ehRecuperacao?: boolean | null;
  ehRecuperacaoFinal?: boolean | null;
};

export type ResumoAnualDisciplina = {
  mediasPorPeriodo: Record<string, ResultadoPeriodo>;
  mediaAnualBase: number | null;
  notaRecuperacaoFinal: number | null;
  mediaFinal: number | null;
  status: string;
};

/**
 * Calcula médias por período, média anual, recuperação final e situação textual da disciplina.
 */
export function calcularResumoAnualDisciplina(params: {
  itens: AvaliacaoDisciplinaComNota[];
  freqPercentage: number;
}): ResumoAnualDisciplina {
  const { itens, freqPercentage } = params;

  const porPeriodo = new Map<string, AvaliacaoNotaItem[]>();
  const recsFinais: Array<{ valor: number | null; peso?: number | null }> = [];

  for (const item of itens) {
    if (item.ehRecuperacaoFinal) {
      if (item.valor !== null && item.valor !== undefined) {
        recsFinais.push({ valor: item.valor, peso: item.peso });
      }
      continue;
    }

    const key = item.periodoId || '__unico__';
    const list = porPeriodo.get(key) ?? [];
    list.push({
      valor: item.valor,
      peso: item.peso,
      ehRecuperacao: item.ehRecuperacao,
      ehRecuperacaoFinal: false,
    });
    porPeriodo.set(key, list);
  }

  const mediasPorPeriodo: Record<string, ResultadoPeriodo> = {};
  const mediasBaseParaAnual: Array<{ valor: number | null }> = [];

  for (const [periodoKey, lista] of porPeriodo.entries()) {
    const resPeriodo = calcularMediaPeriodoComRecuperacao(lista);
    mediasPorPeriodo[periodoKey] = resPeriodo;
    if (resPeriodo.mediaPeriodo !== null) {
      mediasBaseParaAnual.push({ valor: resPeriodo.mediaPeriodo });
    }
  }

  const mediaAnualBase = calcularMediaBimestral(mediasBaseParaAnual).media;
  const notaRecuperacaoFinal = calcularMediaBimestral(recsFinais).media;

  let mediaFinal: number | null = null;
  if (mediaAnualBase !== null && notaRecuperacaoFinal !== null) {
    mediaFinal = calcularMediaComRecuperacao(mediaAnualBase, notaRecuperacaoFinal).mediaFinal;
  } else if (mediaAnualBase !== null) {
    mediaFinal = mediaAnualBase;
  } else if (notaRecuperacaoFinal !== null) {
    mediaFinal = notaRecuperacaoFinal;
  }

  let status: string;
  if (freqPercentage < 75) {
    status = 'Reprovado por Falta';
  } else if (mediaFinal === null) {
    status = 'Em andamento';
  } else if (mediaFinal >= 7.0) {
    status = 'Aprovado';
  } else if (mediaFinal >= 6.0 && notaRecuperacaoFinal !== null) {
    status = 'Aprovado por Conselho/Recuperacao';
  } else if (notaRecuperacaoFinal === null) {
    status = 'Recuperação';
  } else {
    status = 'Reprovado';
  }

  return {
    mediasPorPeriodo,
    mediaAnualBase,
    notaRecuperacaoFinal,
    mediaFinal,
    status,
  };
}
