export type MatriculaResumoVigencia = {
  id: string;
  turmaId: string;
  turmaNome: string;
  anoLetivoId: string;
  ano: number;
  status: string;
  dataFimAno: Date;
  dataEncerramentoContratos?: Date | null;
};

export type ContratoResumoVigencia = {
  id: string;
  anoLetivoId: string;
  status: string;
  dataVigenciaInicio: Date;
  dataVigenciaFim: Date;
};

export type StatusEstudanteDerivado = {
  codigo: 'matriculado' | 'nao_matriculado';
  label: string;
  turmaId: string | null;
  turmaNome: string | null;
  anoLetivo: number | null;
  display: string;
};

/**
 * Data padrão de encerramento dos contratos da Educação Básica: 30/12/<ano> às 23:59:59 UTC.
 */
export function defaultDataEncerramentoContratos(ano: number): Date {
  return new Date(Date.UTC(ano, 11, 30, 23, 59, 59));
}

/**
 * Regra de negócio da Educação Básica:
 * Independente do mês em que o estudante se matriculou (ex.: março/2027),
 * a vigência contratual se encerra no fim do ano letivo (padrão 30/12/2027).
 */
export function resolveVigenciaContratoEducacaoBasica(params: {
  dataInicio: Date;
  ano: number;
  dataEncerramentoContratos?: Date | null;
}): { dataVigenciaInicio: Date; dataVigenciaFim: Date } {
  const dataVigenciaInicio = new Date(params.dataInicio);
  const dataVigenciaFim = params.dataEncerramentoContratos
    ? new Date(params.dataEncerramentoContratos)
    : defaultDataEncerramentoContratos(params.ano);

  return { dataVigenciaInicio, dataVigenciaFim };
}

/**
 * Deriva o status acadêmico/contratual atual do estudante sem apagar nem inativar seu cadastro histórico.
 * - Se o contrato do ano expirou (ex.: 31/12/2027) e não há renovação -> "Não matriculado"
 * - Se há matrícula ativa/renovada vigente -> "Matriculado - [Turma] - Ativo"
 */
export function resolveStatusEstudante(params: {
  matriculas: MatriculaResumoVigencia[];
  contratos?: ContratoResumoVigencia[];
  referenciaData?: Date;
}): StatusEstudanteDerivado {
  const ref = params.referenciaData ?? new Date();
  const refMs = ref.getTime();
  const refYear = ref.getUTCFullYear();
  const contratos = params.contratos ?? [];

  const vigentes = params.matriculas.filter(mat => {
    if (mat.status !== 'ativo') return false;

    const contratoDoAno = contratos.find(c => c.anoLetivoId === mat.anoLetivoId);
    if (
      contratoDoAno &&
      (contratoDoAno.status === 'cancelado' || contratoDoAno.status === 'encerrado')
    ) {
      return false;
    }

    const fimVigencia =
      contratoDoAno?.dataVigenciaFim ??
      mat.dataEncerramentoContratos ??
      defaultDataEncerramentoContratos(mat.ano);

    return refMs <= new Date(fimVigencia).getTime();
  });

  if (vigentes.length === 0) {
    return {
      codigo: 'nao_matriculado',
      label: 'Não matriculado',
      turmaId: null,
      turmaNome: null,
      anoLetivo: null,
      display: 'Não matriculado',
    };
  }

  // Prefere o ano corrente ainda vigente; senão, o menor ano futuro já renovado
  vigentes.sort((a, b) => {
    const aCurrent = a.ano === refYear ? 0 : a.ano > refYear ? 1 : 2;
    const bCurrent = b.ano === refYear ? 0 : b.ano > refYear ? 1 : 2;
    if (aCurrent !== bCurrent) return aCurrent - bCurrent;
    return a.ano - b.ano;
  });

  const escolhida = vigentes[0];
  return {
    codigo: 'matriculado',
    label: 'Matriculado',
    turmaId: escolhida.turmaId,
    turmaNome: escolhida.turmaNome,
    anoLetivo: escolhida.ano,
    display: `Matriculado - ${escolhida.turmaNome} - Ativo`,
  };
}

/**
 * Sugere a próxima série pela ordem de exibição quando aprovado; mantém a mesma se reprovado ou última série.
 */
export function sugerirProximaSerie<
  T extends { id: string; nome: string; ordemExibicao: number | null }
>(series: T[], serieAtualId: string, aprovado: boolean): T | null {
  const ordered = [...series].sort(
    (a, b) => (a.ordemExibicao ?? 0) - (b.ordemExibicao ?? 0)
  );
  const idx = ordered.findIndex(s => s.id === serieAtualId);
  if (idx === -1) return null;
  if (!aprovado || idx === ordered.length - 1) return ordered[idx];
  return ordered[idx + 1];
}

/**
 * Gera um número de matrícula único por ano letivo mantendo o código institucional do estudante.
 * Ex.: ("2026-0142", 2027) -> "2027-0142"
 */
export function gerarNumeroMatriculaAnual(ano: number, codigoBase: string): string {
  const clean = codigoBase
    .trim()
    .replace(/^20\d{2}[-_/]/, '')
    .replace(/\s+/g, '')
    .slice(0, 44);
  const sufixo = clean || 'ALUNO';
  return `${ano}-${sufixo}`.slice(0, 50);
}
