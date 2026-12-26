import { and, asc, desc, eq, inArray, or } from 'drizzle-orm';
import { db } from '@/db';
import {
  anoLetivo,
  avaliacao,
  contato,
  dadosAluno,
  dadosFuncionario,
  disciplina,
  frequenciaAluno,
  matricula,
  muralAviso,
  nota,
  pessoa,
  quadroHorario,
  rhFerias,
  serie,
  turma,
  turmaDocente,
  unidadeNegocio,
  usuarioUnidade,
  vinculoResponsavelAluno,
} from '@/db/schema';
import type { UserPermissions } from '@/lib/auth/rbac';
import { arredondarNotaEscolar, centesimosParaNota } from '@/lib/utils/pedagogico';
import {
  getPerfilLabel,
  type AssistenteResposta,
  type PerfilConsultaIntent,
} from './conhecimento';

const DIA_LABEL: Record<string, string> = {
  segunda: 'Segunda',
  terca: 'Terça',
  quarta: 'Quarta',
  quinta: 'Quinta',
  sexta: 'Sexta',
  sabado: 'Sábado',
  domingo: 'Domingo',
};

const DIA_ORDEM: Record<string, number> = {
  segunda: 1,
  terca: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
  domingo: 7,
};

const STATUS_FERIAS_LABEL: Record<string, string> = {
  programada: 'Programada',
  em_gozo: 'Em gozo',
  concluida: 'Concluída',
  cancelada: 'Cancelada',
};

const TURNO_LABEL: Record<string, string> = {
  manha: 'Manhã',
  tarde: 'Tarde',
  noite: 'Noite',
  integral: 'Integral',
};

export function maskCpf(cpf?: string | null): string | null {
  if (!cpf) return null;
  const digits = cpf.replace(/\D/g, '');
  if (digits.length !== 11) return null;
  return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
}

function formatDateBr(value?: Date | string | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = date.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function listarModulosPermitidos(permissions: UserPermissions): string[] {
  const modulos: string[] = [];
  if (permissions.canAccessPedagogico) {
    modulos.push(permissions.canManagePedagogico ? 'Pedagógico (gestão)' : 'Pedagógico (diário e consulta)');
  }
  if (permissions.canAccessSecretaria) modulos.push('Secretaria');
  if (permissions.canAccessCadastros) modulos.push('Cadastros');
  if (permissions.canAccessAee) {
    modulos.push(permissions.canManageAee ? 'AEE (gestão)' : 'AEE (consulta e evolução)');
  }
  if (permissions.canAccessFinanceiro) modulos.push('Financeiro');
  if (permissions.canAccessRh) modulos.push('RH');
  if (permissions.canAccessConfiguracoes) modulos.push('Configurações');
  if (permissions.isAluno) modulos.push('Portal do Aluno');
  if (permissions.isResponsavel) modulos.push('Portal do Responsável');
  return modulos;
}

async function consultarMeusDados(params: {
  userId: string;
  userEmail?: string | null;
  unidadeId: string;
  permissions: UserPermissions;
}): Promise<AssistenteResposta> {
  const { userId, userEmail, unidadeId, permissions } = params;

  const funcPromise = permissions.isFuncionario
    ? db
        .select({
          cargo: dadosFuncionario.cargo,
          departamento: dadosFuncionario.departamento,
          registroProfissional: dadosFuncionario.registroProfissional,
        })
        .from(dadosFuncionario)
        .where(eq(dadosFuncionario.pessoaId, userId))
        .limit(1)
    : Promise.resolve([]);

  const [pessoaRows, contatosRows, unidadesRows, funcRows] = await Promise.all([
    db
      .select({
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
        situacao: pessoa.situacao,
      })
      .from(pessoa)
      .where(eq(pessoa.id, userId))
      .limit(1),
    db
      .select({
        tipo: contato.tipo,
        valor: contato.valor,
        principal: contato.principal,
      })
      .from(contato)
      .where(eq(contato.pessoaId, userId)),
    db
      .select({
        unidadeId: unidadeNegocio.id,
        nome: unidadeNegocio.nome,
        situacao: usuarioUnidade.situacao,
      })
      .from(usuarioUnidade)
      .innerJoin(unidadeNegocio, eq(unidadeNegocio.id, usuarioUnidade.unidadeId))
      .where(and(eq(usuarioUnidade.pessoaId, userId), eq(unidadeNegocio.ativa, true))),
    funcPromise,
  ]);

  const p = pessoaRows[0];
  const func = funcRows[0];
  const emailContato =
    contatosRows.find((c) => c.tipo === 'email' && c.principal)?.valor ??
    contatosRows.find((c) => c.tipo === 'email')?.valor ??
    userEmail ??
    null;
  const telContato =
    contatosRows.find((c) => (c.tipo === 'celular' || c.tipo === 'whatsapp' || c.tipo === 'telefone_fixo') && c.principal)?.valor ??
    contatosRows.find((c) => c.tipo === 'celular' || c.tipo === 'whatsapp' || c.tipo === 'telefone_fixo')?.valor ??
    null;

  const cpfMascarado = maskCpf(p?.cpf);
  const unidadesAtivas = unidadesRows.filter((u) => u.situacao === 'ativo');
  const unidadeAtiva = unidadesAtivas.find((u) => u.unidadeId === unidadeId) ?? unidadesAtivas[0];
  const outrasUnidades = unidadesAtivas.filter((u) => u.unidadeId !== unidadeAtiva?.unidadeId);
  const modulos = listarModulosPermitidos(permissions);

  const linhas: string[] = [
    `Nome: ${p?.nomeCompleto ?? 'Não encontrado'}`,
    `Perfil: ${getPerfilLabel(permissions)}`,
    `Situação: ${permissions.situacao ?? p?.situacao ?? 'ativo'}`,
  ];

  if (unidadeAtiva) {
    linhas.push(`Unidade ativa: ${unidadeAtiva.nome}`);
  }
  if (outrasUnidades.length > 0) {
    linhas.push(`Outras unidades vinculadas: ${outrasUnidades.map((u) => u.nome).join(', ')}`);
  }
  if (emailContato) linhas.push(`E-mail: ${emailContato}`);
  if (telContato) linhas.push(`Telefone: ${telContato}`);
  if (cpfMascarado) linhas.push(`CPF: ${cpfMascarado}`);
  if (func?.cargo) linhas.push(`Cargo: ${func.cargo}`);
  if (func?.departamento) linhas.push(`Departamento: ${func.departamento}`);
  if (func?.registroProfissional) linhas.push(`Registro profissional: ${func.registroProfissional}`);
  if (modulos.length > 0) linhas.push(`Módulos liberados: ${modulos.join(', ')}`);

  return {
    status: 'ok',
    titulo: 'Meus Dados e Perfil',
    mensagem: linhas.join('\n'),
  };
}

async function consultarTurmasEHorarios(params: {
  intent: 'minhas_turmas' | 'meus_horarios' | 'minhas_turmas_e_horarios';
  userId: string;
  unidadeId: string;
}): Promise<AssistenteResposta> {
  const { intent, userId, unidadeId } = params;
  const incluirTurmas = intent === 'minhas_turmas' || intent === 'minhas_turmas_e_horarios';
  const incluirHorarios = intent === 'meus_horarios' || intent === 'minhas_turmas_e_horarios';

  const blocos: string[] = [];

  if (incluirTurmas) {
    const alocacoes = await db
      .select({
        turmaId: turma.id,
        turmaNome: turma.nome,
        turno: turma.turno,
        ano: anoLetivo.ano,
        anoAtivo: anoLetivo.ativo,
        disciplinaNome: disciplina.nome,
      })
      .from(turmaDocente)
      .innerJoin(turma, eq(turma.id, turmaDocente.turmaId))
      .innerJoin(disciplina, eq(disciplina.id, turmaDocente.disciplinaId))
      .innerJoin(anoLetivo, eq(anoLetivo.id, turma.anoLetivoId))
      .where(and(eq(turmaDocente.funcionarioId, userId), eq(turmaDocente.unidadeId, unidadeId)))
      .orderBy(desc(anoLetivo.ano), asc(turma.nome), asc(disciplina.nome));

    const temAnoAtivo = alocacoes.some((a) => a.anoAtivo);
    const filtradas = temAnoAtivo ? alocacoes.filter((a) => a.anoAtivo) : alocacoes;

    if (filtradas.length === 0) {
      blocos.push('Turmas alocadas: nenhuma alocação encontrada para o seu perfil nesta unidade.');
    } else {
      const porTurma = new Map<string, { label: string; disciplinas: string[] }>();
      for (const item of filtradas) {
        const key = item.turmaId;
        const turnoStr = TURNO_LABEL[item.turno] ?? item.turno;
        const existing = porTurma.get(key) ?? {
          label: `${item.turmaNome} (${item.ano} • ${turnoStr})`,
          disciplinas: [],
        };
        if (!existing.disciplinas.includes(item.disciplinaNome)) {
          existing.disciplinas.push(item.disciplinaNome);
        }
        porTurma.set(key, existing);
      }

      const entradas = Array.from(porTurma.values());
      const visiveis = entradas.slice(0, 15);
      const linhas = visiveis.map((t) => `- ${t.label}: ${t.disciplinas.join(', ')}`);
      if (entradas.length > 15) {
        linhas.push(`... e mais ${entradas.length - 15} turma(s).`);
      }
      blocos.push(`Turmas e disciplinas (${filtradas.length} alocação(ões)):\n${linhas.join('\n')}`);
    }
  }

  if (incluirHorarios) {
    const horarios = await db
      .select({
        diaSemana: quadroHorario.diaSemana,
        ordemAula: quadroHorario.ordemAula,
        horarioInicio: quadroHorario.horarioInicio,
        horarioFim: quadroHorario.horarioFim,
        turmaNome: turma.nome,
        disciplinaNome: disciplina.nome,
      })
      .from(quadroHorario)
      .innerJoin(turma, eq(turma.id, quadroHorario.turmaId))
      .leftJoin(disciplina, eq(disciplina.id, quadroHorario.disciplinaId))
      .where(
        and(
          eq(quadroHorario.funcionarioId, userId),
          eq(quadroHorario.unidadeId, unidadeId),
          eq(quadroHorario.ehIntervalo, false)
        )
      );

    if (horarios.length === 0) {
      blocos.push('Horários: nenhuma aula cadastrada no quadro de horários para você nesta unidade.');
    } else {
      const ordenados = [...horarios].sort((a, b) => {
        const diaDiff = (DIA_ORDEM[a.diaSemana] ?? 99) - (DIA_ORDEM[b.diaSemana] ?? 99);
        if (diaDiff !== 0) return diaDiff;
        const horaDiff = (a.horarioInicio ?? '').localeCompare(b.horarioInicio ?? '');
        if (horaDiff !== 0) return horaDiff;
        return (a.ordemAula ?? 99) - (b.ordemAula ?? 99);
      });

      const porDia = new Map<string, string[]>();
      for (const h of ordenados.slice(0, 20)) {
        const dia = DIA_LABEL[h.diaSemana] ?? h.diaSemana;
        const faixa =
          h.horarioInicio && h.horarioFim
            ? `${h.horarioInicio}-${h.horarioFim}`
            : h.ordemAula
              ? `${h.ordemAula}ª aula`
              : 'Horário';
        const disc = h.disciplinaNome ? ` • ${h.disciplinaNome}` : '';
        const list = porDia.get(dia) ?? [];
        list.push(`${faixa} (${h.turmaNome}${disc})`);
        porDia.set(dia, list);
      }

      const linhas = Array.from(porDia.entries()).map(([dia, itens]) => `- ${dia}: ${itens.join('; ')}`);
      if (ordenados.length > 20) {
        linhas.push(`... e mais ${ordenados.length - 20} aula(s) no quadro completo.`);
      }
      blocos.push(`Quadro de horários (${ordenados.length} aula(s)):\n${linhas.join('\n')}`);
    }
  }

  return {
    status: 'ok',
    titulo:
      intent === 'minhas_turmas'
        ? 'Minhas Turmas e Disciplinas'
        : intent === 'meus_horarios'
          ? 'Meus Horários'
          : 'Minhas Turmas e Horários',
    mensagem: blocos.join('\n\n'),
    atalho: { href: '/pedagogico', label: 'Abrir Diário de Classe' },
  };
}

async function consultarDadosFuncionais(params: {
  userId: string;
  unidadeId: string;
}): Promise<AssistenteResposta> {
  const { userId, unidadeId } = params;

  const [funcRows, feriasRows] = await Promise.all([
    db
      .select({
        cargo: dadosFuncionario.cargo,
        departamento: dadosFuncionario.departamento,
        dataAdmissao: dadosFuncionario.dataAdmissao,
        cargaHoraria: dadosFuncionario.cargaHoraria,
        registroProfissional: dadosFuncionario.registroProfissional,
        feriasProximasInicio: dadosFuncionario.feriasProximasInicio,
        feriasProximasFim: dadosFuncionario.feriasProximasFim,
        feriasUltimoPeriodo: dadosFuncionario.feriasUltimoPeriodo,
      })
      .from(dadosFuncionario)
      .where(eq(dadosFuncionario.pessoaId, userId))
      .limit(1),
    db
      .select({
        dataInicioGozo: rhFerias.dataInicioGozo,
        dataFimGozo: rhFerias.dataFimGozo,
        status: rhFerias.status,
      })
      .from(rhFerias)
      .where(and(eq(rhFerias.pessoaId, userId), eq(rhFerias.unidadeId, unidadeId)))
      .orderBy(desc(rhFerias.dataInicioGozo))
      .limit(3),
  ]);

  const func = funcRows[0];
  const linhas: string[] = [];

  if (func) {
    if (func.cargo) linhas.push(`Cargo: ${func.cargo}`);
    if (func.departamento) linhas.push(`Departamento: ${func.departamento}`);
    const admissao = formatDateBr(func.dataAdmissao);
    if (admissao) linhas.push(`Data de admissão: ${admissao}`);
    if (func.cargaHoraria !== null && func.cargaHoraria !== undefined) {
      linhas.push(`Carga horária: ${func.cargaHoraria}h`);
    }
    if (func.registroProfissional) {
      linhas.push(`Registro profissional: ${func.registroProfissional}`);
    }
    const proxIni = formatDateBr(func.feriasProximasInicio);
    const proxFim = formatDateBr(func.feriasProximasFim);
    if (proxIni && proxFim) {
      linhas.push(`Próximas férias previstas: ${proxIni} a ${proxFim}`);
    }
    if (func.feriasUltimoPeriodo) {
      linhas.push(`Último período de férias: ${func.feriasUltimoPeriodo}`);
    }
  } else {
    linhas.push('Dados funcionais complementares não encontrados.');
  }

  if (feriasRows.length > 0) {
    const feriasLinhas = feriasRows.map((f) => {
      const ini = formatDateBr(f.dataInicioGozo) ?? '-';
      const fim = formatDateBr(f.dataFimGozo) ?? '-';
      const st = STATUS_FERIAS_LABEL[f.status] ?? f.status;
      return `- ${ini} a ${fim} (${st})`;
    });
    linhas.push(`Histórico/programação de férias:\n${feriasLinhas.join('\n')}`);
  } else {
    linhas.push('Nenhuma programação de férias registrada no momento.');
  }

  return {
    status: 'ok',
    titulo: 'Meus Dados Funcionais e Férias',
    mensagem: linhas.join('\n'),
  };
}

async function montarResumoAcademicoAluno(params: {
  alunoId: string;
  unidadeId: string;
  incluirAvisos: boolean;
}): Promise<{ linhas: string[]; hasMatricula: boolean }> {
  const { alunoId, unidadeId, incluirAvisos } = params;

  const [dadosRows, matRows] = await Promise.all([
    db
      .select({
        numeroMatricula: dadosAluno.numeroMatricula,
        ra: dadosAluno.ra,
      })
      .from(dadosAluno)
      .where(eq(dadosAluno.pessoaId, alunoId))
      .limit(1),
    db
      .select({
        matriculaId: matricula.id,
        numeroMatricula: matricula.numeroMatricula,
        status: matricula.status,
        turmaId: turma.id,
        turmaNome: turma.nome,
        turno: turma.turno,
        serieId: turma.serieId,
        serieNome: serie.nome,
        ano: anoLetivo.ano,
        anoAtivo: anoLetivo.ativo,
      })
      .from(matricula)
      .innerJoin(turma, eq(turma.id, matricula.turmaId))
      .leftJoin(serie, eq(serie.id, turma.serieId))
      .innerJoin(anoLetivo, eq(anoLetivo.id, matricula.anoLetivoId))
      .where(and(eq(matricula.alunoId, alunoId), eq(matricula.unidadeId, unidadeId)))
      .orderBy(desc(anoLetivo.ano), desc(matricula.dataMatricula))
      .limit(3),
  ]);

  const mat = matRows.find((m) => m.status === 'ativo' && m.anoAtivo) ?? matRows[0];
  const linhas: string[] = [];

  if (dadosRows[0]?.ra) {
    linhas.push(`RA: ${dadosRows[0].ra}`);
  }

  if (!mat) {
    linhas.push('Nenhuma matrícula encontrada nesta unidade.');
    return { linhas, hasMatricula: false };
  }

  const turnoStr = TURNO_LABEL[mat.turno] ?? mat.turno;
  linhas.push(
    `Matrícula: ${mat.numeroMatricula} (${mat.status})`,
    `Turma: ${mat.turmaNome}${mat.serieNome ? ` • ${mat.serieNome}` : ''} — ${mat.ano} (${turnoStr})`
  );

  const [notasRows, freqRows] = await Promise.all([
    db
      .select({
        valor: nota.valor,
        observacao: nota.observacao,
        lancadaEm: nota.lancadaEm,
        disciplinaNome: disciplina.nome,
      })
      .from(nota)
      .innerJoin(avaliacao, eq(avaliacao.id, nota.avaliacaoId))
      .innerJoin(disciplina, eq(disciplina.id, avaliacao.disciplinaId))
      .where(and(eq(nota.matriculaId, mat.matriculaId), eq(avaliacao.ativo, true)))
      .orderBy(asc(disciplina.nome), desc(nota.lancadaEm)),
    db
      .select({
        presente: frequenciaAluno.presente,
      })
      .from(frequenciaAluno)
      .where(eq(frequenciaAluno.matriculaId, mat.matriculaId)),
  ]);

  if (notasRows.length === 0) {
    linhas.push('Notas: nenhum lançamento registrado até o momento.');
  } else {
    const porDisc = new Map<string, { valores: number[]; ultimoConceito: string | null }>();
    for (const n of notasRows) {
      const entry = porDisc.get(n.disciplinaNome) ?? { valores: [], ultimoConceito: null };
      if (n.valor !== null && n.valor !== undefined) {
        const val = centesimosParaNota(n.valor);
        if (val !== null) entry.valores.push(val);
      } else if (!entry.ultimoConceito && n.observacao) {
        entry.ultimoConceito = n.observacao;
      }
      porDisc.set(n.disciplinaNome, entry);
    }

    const discResumo: string[] = [];
    for (const [disc, data] of Array.from(porDisc.entries()).slice(0, 12)) {
      if (data.valores.length > 0) {
        const soma = data.valores.reduce((acc, v) => acc + v, 0);
        const media = arredondarNotaEscolar(soma / data.valores.length);
        discResumo.push(`${disc}: ${media !== null ? media.toFixed(1).replace('.', ',') : '-'}`);
      } else if (data.ultimoConceito) {
        discResumo.push(`${disc}: ${data.ultimoConceito}`);
      }
    }
    if (discResumo.length > 0) {
      linhas.push(`Resumo de notas/conceitos:\n${discResumo.map((d) => `- ${d}`).join('\n')}`);
    }
  }

  if (freqRows.length > 0) {
    const total = freqRows.length;
    const faltas = freqRows.filter((f) => !f.presente).length;
    const pct = Math.round(((total - faltas) / total) * 100);
    linhas.push(`Frequência: ${pct}% (${faltas} falta(s) em ${total} registro(s))`);
  } else {
    linhas.push('Frequência: sem registros lançados até o momento.');
  }

  if (incluirAvisos) {
    const condicoes = [
      eq(muralAviso.destinatarioTipo, 'geral'),
      and(eq(muralAviso.destinatarioTipo, 'turma'), eq(muralAviso.turmaId, mat.turmaId)),
      and(eq(muralAviso.destinatarioTipo, 'individual'), eq(muralAviso.alunoId, alunoId)),
    ];
    if (mat.serieId) {
      condicoes.push(and(eq(muralAviso.destinatarioTipo, 'serie'), eq(muralAviso.serieId, mat.serieId)));
    }

    const avisos = await db
      .select({
        titulo: muralAviso.titulo,
        dataPublicacao: muralAviso.dataPublicacao,
      })
      .from(muralAviso)
      .where(and(eq(muralAviso.unidadeId, unidadeId), or(...condicoes)))
      .orderBy(desc(muralAviso.dataPublicacao))
      .limit(3);

    if (avisos.length > 0) {
      const avisosLinhas = avisos.map((a) => {
        const dt = formatDateBr(a.dataPublicacao);
        return `- ${dt ? `${dt}: ` : ''}${a.titulo}`;
      });
      linhas.push(`Avisos recentes:\n${avisosLinhas.join('\n')}`);
    }
  }

  return { linhas, hasMatricula: true };
}

async function consultarMinhaVidaAcademica(params: {
  userId: string;
  unidadeId: string;
}): Promise<AssistenteResposta> {
  const { linhas } = await montarResumoAcademicoAluno({
    alunoId: params.userId,
    unidadeId: params.unidadeId,
    incluirAvisos: true,
  });

  return {
    status: 'ok',
    titulo: 'Minha Matrícula, Notas e Frequência',
    mensagem: linhas.join('\n'),
    atalho: { href: '/aluno', label: 'Abrir Portal do Aluno' },
  };
}

async function consultarMeusDependentes(params: {
  userId: string;
  unidadeId: string;
}): Promise<AssistenteResposta> {
  const { userId, unidadeId } = params;

  const vinculos = await db
    .select({
      alunoId: vinculoResponsavelAluno.alunoId,
      grauParentesco: vinculoResponsavelAluno.grauParentesco,
      nomeCompleto: pessoa.nomeCompleto,
    })
    .from(vinculoResponsavelAluno)
    .innerJoin(pessoa, eq(pessoa.id, vinculoResponsavelAluno.alunoId))
    .where(
      and(
        eq(vinculoResponsavelAluno.responsavelId, userId),
        eq(vinculoResponsavelAluno.unidadeId, unidadeId)
      )
    )
    .orderBy(asc(pessoa.nomeCompleto))
    .limit(5);

  if (vinculos.length === 0) {
    return {
      status: 'ok',
      titulo: 'Meus Dependentes',
      mensagem: 'Nenhum estudante vinculado ao seu perfil foi encontrado nesta unidade.',
      atalho: { href: '/responsavel', label: 'Abrir Portal do Responsável' },
    };
  }

  const alunoIds = vinculos.map((v) => v.alunoId);
  const resumos = await Promise.all(
    vinculos.map(async (v) => {
      const { linhas } = await montarResumoAcademicoAluno({
        alunoId: v.alunoId,
        unidadeId,
        incluirAvisos: false,
      });
      return `${v.nomeCompleto} (${v.grauParentesco})\n${linhas.join('\n')}`;
    })
  );

  // Busca até 3 avisos gerais ou direcionados aos dependentes vinculados
  const avisos = await db
    .select({
      titulo: muralAviso.titulo,
      dataPublicacao: muralAviso.dataPublicacao,
    })
    .from(muralAviso)
    .where(
      and(
        eq(muralAviso.unidadeId, unidadeId),
        or(
          eq(muralAviso.destinatarioTipo, 'geral'),
          and(eq(muralAviso.destinatarioTipo, 'individual'), inArray(muralAviso.alunoId, alunoIds))
        )
      )
    )
    .orderBy(desc(muralAviso.dataPublicacao))
    .limit(3);

  const blocos = [...resumos];
  if (avisos.length > 0) {
    blocos.push(
      `Avisos recentes:\n${avisos
        .map((a) => {
          const dt = formatDateBr(a.dataPublicacao);
          return `- ${dt ? `${dt}: ` : ''}${a.titulo}`;
        })
        .join('\n')}`
    );
  }

  return {
    status: 'ok',
    titulo: 'Dados e Notas dos Meus Dependentes',
    mensagem: blocos.join('\n\n'),
    atalho: { href: '/responsavel', label: 'Abrir Portal do Responsável' },
  };
}

export async function consultarDadosProprioPerfil(params: {
  intent: PerfilConsultaIntent;
  userId: string;
  userEmail?: string | null;
  unidadeId: string;
  permissions: UserPermissions;
}): Promise<AssistenteResposta> {
  const { intent, userId, userEmail, unidadeId, permissions } = params;

  switch (intent) {
    case 'meus_dados':
      return consultarMeusDados({ userId, userEmail, unidadeId, permissions });
    case 'minhas_turmas':
    case 'meus_horarios':
    case 'minhas_turmas_e_horarios':
      return consultarTurmasEHorarios({ intent, userId, unidadeId });
    case 'meus_dados_funcionais':
      return consultarDadosFuncionais({ userId, unidadeId });
    case 'minha_vida_academica':
      return consultarMinhaVidaAcademica({ userId, unidadeId });
    case 'meus_dependentes':
      return consultarMeusDependentes({ userId, unidadeId });
  }
}
