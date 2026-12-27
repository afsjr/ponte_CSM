import { disciplinaCompoeMediaOficial } from '@/lib/academico/documento-escolar';

// ===== 1. AUDITORIA CENSO / CADASTROS =====

export type AlunoCensoInput = {
  alunoId: string;
  nomeCompleto: string;
  turmaNome: string;
  cpf: string | null;
  dataNascimento: Date | null;
  possuiEnderecoComCep: boolean;
  possuiResponsavel: boolean;
};

export type PendenciaCensoItem = {
  alunoId: string;
  nomeCompleto: string;
  turmaNome: string;
  pendencias: string[];
};

export type AuditoriaCensoResult = {
  totalAlunosAnalisados: number;
  totalComPendencia: number;
  resumo: {
    semCpf: number;
    semDataNascimento: number;
    semEnderecoCep: number;
    semResponsavel: number;
  };
  itens: PendenciaCensoItem[];
};

export function auditarPendenciasCenso(alunos: AlunoCensoInput[]): AuditoriaCensoResult {
  const resumo = {
    semCpf: 0,
    semDataNascimento: 0,
    semEnderecoCep: 0,
    semResponsavel: 0,
  };
  const itens: PendenciaCensoItem[] = [];

  for (const aluno of alunos) {
    const pendencias: string[] = [];

    if (!aluno.cpf || aluno.cpf.trim().length === 0) {
      pendencias.push('CPF ausente');
      resumo.semCpf++;
    }
    if (!aluno.dataNascimento) {
      pendencias.push('Data de nascimento ausente');
      resumo.semDataNascimento++;
    }
    if (!aluno.possuiEnderecoComCep) {
      pendencias.push('Endereço/CEP ausente');
      resumo.semEnderecoCep++;
    }
    if (!aluno.possuiResponsavel) {
      pendencias.push('Sem responsável vinculado');
      resumo.semResponsavel++;
    }

    if (pendencias.length > 0) {
      itens.push({
        alunoId: aluno.alunoId,
        nomeCompleto: aluno.nomeCompleto,
        turmaNome: aluno.turmaNome,
        pendencias,
      });
    }
  }

  itens.sort((a, b) => {
    if (b.pendencias.length !== a.pendencias.length) {
      return b.pendencias.length - a.pendencias.length;
    }
    return a.nomeCompleto.localeCompare(b.nomeCompleto, 'pt-BR');
  });

  return {
    totalAlunosAnalisados: alunos.length,
    totalComPendencia: itens.length,
    resumo,
    itens,
  };
}

// ===== 2. AUDITORIA NOTAS EM ABERTO (PRÉ-BOLETIM) =====

export type TurmaAuditoriaNotasInput = {
  turmaId: string;
  turmaNome: string;
  serieId: string | null;
  ehInfantil: boolean;
  totalAlunosAtivos: number;
};

export type GradeAuditoriaNotasInput = {
  serieId: string;
  disciplinaId: string;
  disciplinaNome: string;
  obrigatoria: boolean;
  tipoBase: string;
  formaAvaliacaoEfetiva: string;
};

export type PeriodoAuditoriaNotasInput = {
  id: string;
  nome: string;
  numero: number;
  dataInicio: Date;
};

export type LancamentoAuditoriaNotasInput = {
  turmaId: string;
  disciplinaId: string;
  periodoAvaliativoId: string;
  alunosComNota: number;
};

export type PendenciaNotaItem = {
  turmaId: string;
  turmaNome: string;
  disciplinaId: string;
  disciplinaNome: string;
  periodoId: string;
  periodoNome: string;
  totalAlunos: number;
  alunosComNota: number;
  faltantes: number;
};

export type AuditoriaNotasResult = {
  totalPendencias: number;
  itens: PendenciaNotaItem[];
};

export function auditarNotasEmAberto(input: {
  turmas: TurmaAuditoriaNotasInput[];
  grades: GradeAuditoriaNotasInput[];
  periodos: PeriodoAuditoriaNotasInput[];
  lancamentos: LancamentoAuditoriaNotasInput[];
  referencia?: Date;
}): AuditoriaNotasResult {
  const ref = input.referencia ?? new Date();
  const periodosAtivos = input.periodos
    .filter((p) => p.dataInicio.getTime() <= ref.getTime())
    .sort((a, b) => a.numero - b.numero);

  const lancamentoMap = new Map<string, number>();
  for (const l of input.lancamentos) {
    const key = `${l.turmaId}|${l.disciplinaId}|${l.periodoAvaliativoId}`;
    lancamentoMap.set(key, Math.max(lancamentoMap.get(key) ?? 0, l.alunosComNota));
  }

  const periodoNumeroMap = new Map<string, number>();
  for (const p of periodosAtivos) periodoNumeroMap.set(p.id, p.numero);

  const itens: PendenciaNotaItem[] = [];

  for (const turma of input.turmas) {
    if (turma.ehInfantil || turma.totalAlunosAtivos <= 0 || !turma.serieId) continue;

    const gradesDaSerie = input.grades.filter(
      (g) =>
        g.serieId === turma.serieId &&
        g.obrigatoria &&
        g.formaAvaliacaoEfetiva !== 'sem_avaliacao'
    );

    for (const grade of gradesDaSerie) {
      for (const periodo of periodosAtivos) {
        const key = `${turma.turmaId}|${grade.disciplinaId}|${periodo.id}`;
        const comNota = Math.min(turma.totalAlunosAtivos, lancamentoMap.get(key) ?? 0);
        if (comNota < turma.totalAlunosAtivos) {
          itens.push({
            turmaId: turma.turmaId,
            turmaNome: turma.turmaNome,
            disciplinaId: grade.disciplinaId,
            disciplinaNome: grade.disciplinaNome,
            periodoId: periodo.id,
            periodoNome: periodo.nome,
            totalAlunos: turma.totalAlunosAtivos,
            alunosComNota: comNota,
            faltantes: turma.totalAlunosAtivos - comNota,
          });
        }
      }
    }
  }

  itens.sort((a, b) => {
    const pDiff = (periodoNumeroMap.get(a.periodoId) ?? 99) - (periodoNumeroMap.get(b.periodoId) ?? 99);
    if (pDiff !== 0) return pDiff;
    const tDiff = a.turmaNome.localeCompare(b.turmaNome, 'pt-BR');
    if (tDiff !== 0) return tDiff;
    return a.disciplinaNome.localeCompare(b.disciplinaNome, 'pt-BR');
  });

  return {
    totalPendencias: itens.length,
    itens,
  };
}

// ===== 3. RISCO ACADÊMICO DETERMINÍSTICO (< 75%, MÉDIA < 6,0, QUEDA >= 2,0) =====

export type AlunoDesempenhoInput = {
  matriculaId: string;
  alunoId: string;
  nomeCompleto: string;
  turmaNome: string;
  totalAulasRegistradas: number;
  totalPresencas: number;
  /** Apenas médias (0–10) de disciplinas que satisfazem disciplinaCompoeMediaOficial */
  notasOficiaisPorPeriodo: Array<{
    periodoNumero: number;
    periodoNome: string;
    media0a10: number;
  }>;
};

export type FlagRiscoAcademico = {
  codigo: 'frequencia_critica' | 'frequencia_alerta' | 'media_baixa' | 'queda_rendimento';
  severidade: 'critico' | 'alerta';
  mensagem: string;
};

export type RiscoAcademicoItem = {
  matriculaId: string;
  alunoId: string;
  nomeCompleto: string;
  turmaNome: string;
  percentualFrequencia: number | null;
  mediaGeralOficial: number | null;
  severidadeMaxima: 'critico' | 'alerta';
  flags: FlagRiscoAcademico[];
};

export type RiscoAcademicoResult = {
  totalEmRisco: number;
  criticos: number;
  emAtencao: number;
  itens: RiscoAcademicoItem[];
};

export { disciplinaCompoeMediaOficial };

export function identificarRiscoAcademico(alunos: AlunoDesempenhoInput[]): RiscoAcademicoResult {
  const itens: RiscoAcademicoItem[] = [];
  let criticos = 0;
  let emAtencao = 0;

  for (const aluno of alunos) {
    const flags: FlagRiscoAcademico[] = [];
    let percentualFrequencia: number | null = null;
    let mediaGeralOficial: number | null = null;

    if (aluno.totalAulasRegistradas > 0) {
      percentualFrequencia =
        Math.round((aluno.totalPresencas / aluno.totalAulasRegistradas) * 1000) / 10;

      if (percentualFrequencia < 75) {
        flags.push({
          codigo: 'frequencia_critica',
          severidade: 'critico',
          mensagem: `Frequência crítica (${percentualFrequencia.toFixed(1)}%)`,
        });
      } else if (percentualFrequencia < 80) {
        flags.push({
          codigo: 'frequencia_alerta',
          severidade: 'alerta',
          mensagem: `Frequência em atenção (${percentualFrequencia.toFixed(1)}%)`,
        });
      }
    }

    if (aluno.notasOficiaisPorPeriodo.length > 0) {
      const ordenados = [...aluno.notasOficiaisPorPeriodo].sort(
        (a, b) => a.periodoNumero - b.periodoNumero
      );
      const soma = ordenados.reduce((acc, p) => acc + p.media0a10, 0);
      mediaGeralOficial = Math.round((soma / ordenados.length) * 10) / 10;

      if (mediaGeralOficial < 6.0) {
        flags.push({
          codigo: 'media_baixa',
          severidade: 'critico',
          mensagem: `Média oficial abaixo de 6,0 (${mediaGeralOficial.toFixed(1)})`,
        });
      }

      for (let i = 1; i < ordenados.length; i++) {
        const prev = ordenados[i - 1];
        const curr = ordenados[i];
        const queda = prev.media0a10 - curr.media0a10;
        if (queda >= 2.0) {
          flags.push({
            codigo: 'queda_rendimento',
            severidade: 'alerta',
            mensagem: `Queda de rendimento (${prev.periodoNome}: ${prev.media0a10.toFixed(1)} → ${curr.periodoNome}: ${curr.media0a10.toFixed(1)})`,
          });
        }
      }
    }

    if (flags.length > 0) {
      const severidadeMaxima: 'critico' | 'alerta' = flags.some((f) => f.severidade === 'critico')
        ? 'critico'
        : 'alerta';
      if (severidadeMaxima === 'critico') criticos++;
      else emAtencao++;

      itens.push({
        matriculaId: aluno.matriculaId,
        alunoId: aluno.alunoId,
        nomeCompleto: aluno.nomeCompleto,
        turmaNome: aluno.turmaNome,
        percentualFrequencia,
        mediaGeralOficial,
        severidadeMaxima,
        flags,
      });
    }
  }

  itens.sort((a, b) => {
    if (a.severidadeMaxima !== b.severidadeMaxima) {
      return a.severidadeMaxima === 'critico' ? -1 : 1;
    }
    return a.nomeCompleto.localeCompare(b.nomeCompleto, 'pt-BR');
  });

  return {
    totalEmRisco: itens.length,
    criticos,
    emAtencao,
    itens,
  };
}

// ===== 4. PENDÊNCIAS DE RH DETERMINÍSTICAS (SEM DADOS SALARIAIS/BANCÁRIOS) =====

export type ColaboradorRhAuditoriaInput = {
  pessoaId: string;
  nomeCompleto: string;
  situacao: string;
  possuiDossie: boolean;
  dataAdmissao: Date | null;
};

export type DocumentoRhAuditoriaInput = {
  id: string;
  pessoaId: string;
  tipoDocumento: string;
  dataValidade: Date | null;
};

export type FeriasRhAuditoriaInput = {
  id: string;
  pessoaId: string;
  periodoAquisitivoInicio: Date;
  periodoAquisitivoFim: Date;
  dataInicioGozo: Date;
  dataFimGozo: Date;
  status: string;
};

export type AlertaRhItem = {
  pessoaId: string;
  nomeCompleto: string;
  codigo: 'sem_dossie' | 'documento_vencido' | 'documento_vencendo' | 'ferias_proximas' | 'ferias_sem_programacao';
  severidade: 'critico' | 'alerta';
  mensagem: string;
};

export type AuditoriaRhResult = {
  totalAlertas: number;
  criticos: number;
  alertas: number;
  itens: AlertaRhItem[];
};

const DIA_MS = 24 * 60 * 60 * 1000;

function addMonths(base: Date, months: number): Date {
  const d = new Date(base.getTime());
  d.setMonth(d.getMonth() + months);
  return d;
}

export function auditarPendenciasRh(input: {
  colaboradores: ColaboradorRhAuditoriaInput[];
  documentos: DocumentoRhAuditoriaInput[];
  ferias: FeriasRhAuditoriaInput[];
  referencia?: Date;
}): AuditoriaRhResult {
  const ref = input.referencia ?? new Date();
  const refMs = ref.getTime();
  const limite30dMs = refMs + 30 * DIA_MS;

  const docsByPessoa = new Map<string, DocumentoRhAuditoriaInput[]>();
  for (const doc of input.documentos) {
    const list = docsByPessoa.get(doc.pessoaId) ?? [];
    list.push(doc);
    docsByPessoa.set(doc.pessoaId, list);
  }

  const feriasByPessoa = new Map<string, FeriasRhAuditoriaInput[]>();
  for (const f of input.ferias) {
    const list = feriasByPessoa.get(f.pessoaId) ?? [];
    list.push(f);
    feriasByPessoa.set(f.pessoaId, list);
  }

  const itens: AlertaRhItem[] = [];
  let criticos = 0;
  let alertas = 0;

  const pushAlerta = (item: AlertaRhItem) => {
    if (item.severidade === 'critico') criticos++;
    else alertas++;
    itens.push(item);
  };

  for (const colab of input.colaboradores) {
    if (colab.situacao !== 'ativo') continue;

    if (!colab.possuiDossie) {
      pushAlerta({
        pessoaId: colab.pessoaId,
        nomeCompleto: colab.nomeCompleto,
        codigo: 'sem_dossie',
        severidade: 'alerta',
        mensagem: 'Colaborador ativo sem dossiê funcional preenchido',
      });
    }

    const docs = docsByPessoa.get(colab.pessoaId) ?? [];
    for (const doc of docs) {
      if (!doc.dataValidade) continue;
      const valMs = doc.dataValidade.getTime();
      if (valMs < refMs) {
        pushAlerta({
          pessoaId: colab.pessoaId,
          nomeCompleto: colab.nomeCompleto,
          codigo: 'documento_vencido',
          severidade: 'critico',
          mensagem: `Documento vencido: ${doc.tipoDocumento} (${doc.dataValidade.toLocaleDateString('pt-BR')})`,
        });
      } else if (valMs <= limite30dMs) {
        pushAlerta({
          pessoaId: colab.pessoaId,
          nomeCompleto: colab.nomeCompleto,
          codigo: 'documento_vencendo',
          severidade: 'alerta',
          mensagem: `Documento vence em até 30 dias: ${doc.tipoDocumento} (${doc.dataValidade.toLocaleDateString('pt-BR')})`,
        });
      }
    }

    const feriasColab = feriasByPessoa.get(colab.pessoaId) ?? [];
    for (const f of feriasColab) {
      if (f.status === 'programada') {
        const iniMs = f.dataInicioGozo.getTime();
        if (iniMs >= refMs && iniMs <= limite30dMs) {
          pushAlerta({
            pessoaId: colab.pessoaId,
            nomeCompleto: colab.nomeCompleto,
            codigo: 'ferias_proximas',
            severidade: 'alerta',
            mensagem: `Férias programadas com início próximo (${f.dataInicioGozo.toLocaleDateString('pt-BR')})`,
          });
        }
      }
    }

    // Verifica se colaborador admitido há mais de 21 meses não possui férias cobrindo o último ciclo aquisitivo completo
    if (colab.dataAdmissao && addMonths(colab.dataAdmissao, 21).getTime() < refMs) {
      const anosCompletos = Math.floor((refMs - colab.dataAdmissao.getTime()) / (365.25 * DIA_MS));
      if (anosCompletos >= 1) {
        const inicioUltimoCiclo = addMonths(colab.dataAdmissao, (anosCompletos - 1) * 12);
        const fimUltimoCiclo = addMonths(colab.dataAdmissao, anosCompletos * 12);
        const temCobertura = feriasColab.some(
          (f) =>
            ['programada', 'em_gozo', 'concluida'].includes(f.status) &&
            f.periodoAquisitivoFim.getTime() >= inicioUltimoCiclo.getTime() &&
            f.periodoAquisitivoInicio.getTime() <= fimUltimoCiclo.getTime()
        );
        if (!temCobertura) {
          pushAlerta({
            pessoaId: colab.pessoaId,
            nomeCompleto: colab.nomeCompleto,
            codigo: 'ferias_sem_programacao',
            severidade: 'critico',
            mensagem: `Férias sem programação para o período aquisitivo encerrado em ${fimUltimoCiclo.toLocaleDateString('pt-BR')}`,
          });
        }
      }
    }
  }

  itens.sort((a, b) => {
    if (a.severidade !== b.severidade) {
      return a.severidade === 'critico' ? -1 : 1;
    }
    return a.nomeCompleto.localeCompare(b.nomeCompleto, 'pt-BR');
  });

  return {
    totalAlertas: itens.length,
    criticos,
    alertas,
    itens,
  };
}
