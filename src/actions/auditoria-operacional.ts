'use server';

import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '@/db';
import {
  anoLetivo,
  avaliacao,
  dadosFuncionario,
  diarioClasse,
  disciplina,
  endereco,
  frequenciaAluno,
  gradeCurricular,
  matricula,
  nivelEnsino,
  nota,
  periodoAvaliativo,
  pessoa,
  pessoaClassificacao,
  quadroHorario,
  rhDocumentoColaborador,
  rhFerias,
  serie,
  turma,
  usuarioUnidade,
  vinculoResponsavelAluno,
} from '@/db/schema';
import { requirePermission } from '@/lib/auth/guards';
import {
  auditarNotasEmAberto,
  auditarPendenciasCenso,
  auditarPendenciasRh,
  disciplinaCompoeMediaOficial,
  identificarRiscoAcademico,
  type AuditoriaCensoResult,
  type AuditoriaNotasResult,
  type AuditoriaRhResult,
  type RiscoAcademicoResult,
} from '@/lib/academico/auditoria-operacional';
import {
  detectarConflitosHorario,
  type ConflitoProfessor,
  type ConflitoTurma,
  type HorarioSlot,
} from '@/lib/academico/horario-validator';

function sanitizeActionError(error: unknown, fallback: string): string {
  if (error instanceof Error && (error.message === 'Unauthorized' || error.message === 'Forbidden')) {
    return error.message;
  }
  return fallback;
}

async function getAnoLetivoAtivo(unidadeId: string) {
  const [ano] = await db
    .select({
      id: anoLetivo.id,
      ano: anoLetivo.ano,
    })
    .from(anoLetivo)
    .where(and(eq(anoLetivo.unidadeId, unidadeId), eq(anoLetivo.ativo, true)))
    .orderBy(desc(anoLetivo.ano))
    .limit(1);

  return ano ?? null;
}

export type AuditoriaSecretariaData = {
  anoLetivo: { id: string; ano: number } | null;
  censo: AuditoriaCensoResult;
  turmasSemGrade: Array<{ id: string; nome: string }>;
};

export async function getAuditoriaSecretaria(): Promise<
  { success: true; data: AuditoriaSecretariaData } | { success: false; error: string }
> {
  try {
    const { unidadeId } = await requirePermission('canAccessSecretaria');
    const ano = await getAnoLetivoAtivo(unidadeId);

    const matriculasRows = await db
      .select({
        alunoId: matricula.alunoId,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
        dataNascimento: pessoa.dataNascimento,
        turmaNome: turma.nome,
      })
      .from(matricula)
      .innerJoin(pessoa, eq(matricula.alunoId, pessoa.id))
      .innerJoin(turma, and(eq(matricula.turmaId, turma.id), eq(turma.unidadeId, unidadeId)))
      .where(
        and(
          eq(matricula.unidadeId, unidadeId),
          eq(matricula.status, 'ativo'),
          ...(ano ? [eq(matricula.anoLetivoId, ano.id)] : [])
        )
      );

    // Deduplica por alunoId caso haja mais de uma matrícula ativa
    const alunosMap = new Map<
      string,
      {
        alunoId: string;
        nomeCompleto: string;
        turmaNome: string;
        cpf: string | null;
        dataNascimento: Date | null;
      }
    >();
    for (const row of matriculasRows) {
      if (!alunosMap.has(row.alunoId)) {
        alunosMap.set(row.alunoId, row);
      }
    }

    const alunoIds = Array.from(alunosMap.keys());
    let alunosComCep = new Set<string>();
    let alunosComResponsavel = new Set<string>();

    if (alunoIds.length > 0) {
      const [enderecos, vinculos] = await Promise.all([
        db
          .select({ pessoaId: endereco.pessoaId, cep: endereco.cep })
          .from(endereco)
          .where(inArray(endereco.pessoaId, alunoIds)),
        db
          .select({ alunoId: vinculoResponsavelAluno.alunoId })
          .from(vinculoResponsavelAluno)
          .where(
            and(
              eq(vinculoResponsavelAluno.unidadeId, unidadeId),
              inArray(vinculoResponsavelAluno.alunoId, alunoIds)
            )
          ),
      ]);

      alunosComCep = new Set(
        enderecos.filter((e) => e.cep && e.cep.trim().length > 0).map((e) => e.pessoaId)
      );
      alunosComResponsavel = new Set(vinculos.map((v) => v.alunoId));
    }

    const censo = auditarPendenciasCenso(
      Array.from(alunosMap.values()).map((a) => ({
        alunoId: a.alunoId,
        nomeCompleto: a.nomeCompleto,
        turmaNome: a.turmaNome,
        cpf: a.cpf,
        dataNascimento: a.dataNascimento,
        possuiEnderecoComCep: alunosComCep.has(a.alunoId),
        possuiResponsavel: alunosComResponsavel.has(a.alunoId),
      }))
    );

    // Turmas ativas sem grade curricular vinculada
    const turmasAtivas = await db
      .select({
        id: turma.id,
        nome: turma.nome,
        serieId: turma.serieId,
      })
      .from(turma)
      .where(
        and(
          eq(turma.unidadeId, unidadeId),
          inArray(turma.situacao, ['aberta', 'em_andamento']),
          ...(ano ? [eq(turma.anoLetivoId, ano.id)] : [])
        )
      );

    const gradesUnidade = await db
      .select({
        serieId: gradeCurricular.serieId,
        anoLetivoId: gradeCurricular.anoLetivoId,
      })
      .from(gradeCurricular)
      .where(eq(gradeCurricular.unidadeId, unidadeId));

    const seriesComGrade = new Set(
      gradesUnidade
        .filter((g) => !ano || g.anoLetivoId === ano.id || g.anoLetivoId === null)
        .map((g) => g.serieId)
    );

    const turmasSemGrade = turmasAtivas
      .filter((t) => !t.serieId || !seriesComGrade.has(t.serieId))
      .map((t) => ({ id: t.id, nome: t.nome }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

    return {
      success: true,
      data: {
        anoLetivo: ano,
        censo,
        turmasSemGrade,
      },
    };
  } catch (error: unknown) {
    console.error('Erro ao executar auditoria da secretaria:', error);
    return { success: false, error: sanitizeActionError(error, 'Erro ao executar auditoria da secretaria.') };
  }
}

export type AuditoriaPedagogicaData = {
  anoLetivo: { id: string; ano: number } | null;
  notasEmAberto: AuditoriaNotasResult;
  riscoAcademico: RiscoAcademicoResult;
  conflitosHorario: {
    conflitosProfessor: ConflitoProfessor[];
    conflitosTurma: ConflitoTurma[];
  };
};

export async function getAuditoriaPedagogica(): Promise<
  { success: true; data: AuditoriaPedagogicaData } | { success: false; error: string }
> {
  try {
    const { unidadeId } = await requirePermission('canManagePedagogico');
    const ano = await getAnoLetivoAtivo(unidadeId);

    if (!ano) {
      return {
        success: true,
        data: {
          anoLetivo: null,
          notasEmAberto: { totalPendencias: 0, itens: [] },
          riscoAcademico: { totalEmRisco: 0, criticos: 0, emAtencao: 0, itens: [] },
          conflitosHorario: { conflitosProfessor: [], conflitosTurma: [] },
        },
      };
    }

    const [
      turmasRows,
      gradesRows,
      periodosRows,
      matriculasRows,
      avaliacoesRows,
      quadroRows,
    ] = await Promise.all([
      db
        .select({
          id: turma.id,
          nome: turma.nome,
          serieId: turma.serieId,
          ehInfantil: nivelEnsino.ehInfantil,
        })
        .from(turma)
        .leftJoin(serie, and(eq(turma.serieId, serie.id), eq(serie.unidadeId, unidadeId)))
        .leftJoin(nivelEnsino, and(eq(serie.nivelEnsinoId, nivelEnsino.id), eq(nivelEnsino.unidadeId, unidadeId)))
        .where(
          and(
            eq(turma.unidadeId, unidadeId),
            eq(turma.anoLetivoId, ano.id),
            inArray(turma.situacao, ['aberta', 'em_andamento'])
          )
        ),
      db
        .select({
          serieId: gradeCurricular.serieId,
          anoLetivoId: gradeCurricular.anoLetivoId,
          disciplinaId: gradeCurricular.disciplinaId,
          disciplinaNome: disciplina.nome,
          obrigatoria: gradeCurricular.obrigatoria,
          compoeMedia: gradeCurricular.compoeMedia,
          tipoBase: disciplina.tipoBase,
          formaAvaliacaoGrade: gradeCurricular.formaAvaliacao,
          formaAvaliacaoDisc: disciplina.formaAvaliacao,
        })
        .from(gradeCurricular)
        .innerJoin(disciplina, and(eq(gradeCurricular.disciplinaId, disciplina.id), eq(disciplina.unidadeId, unidadeId)))
        .where(eq(gradeCurricular.unidadeId, unidadeId)),
      db
        .select({
          id: periodoAvaliativo.id,
          nome: periodoAvaliativo.nome,
          numero: periodoAvaliativo.numero,
          dataInicio: periodoAvaliativo.dataInicio,
        })
        .from(periodoAvaliativo)
        .where(
          and(
            eq(periodoAvaliativo.unidadeId, unidadeId),
            eq(periodoAvaliativo.anoLetivoId, ano.id)
          )
        ),
      db
        .select({
          matriculaId: matricula.id,
          alunoId: matricula.alunoId,
          turmaId: matricula.turmaId,
          nomeCompleto: pessoa.nomeCompleto,
          turmaNome: turma.nome,
        })
        .from(matricula)
        .innerJoin(pessoa, eq(matricula.alunoId, pessoa.id))
        .innerJoin(turma, and(eq(matricula.turmaId, turma.id), eq(turma.unidadeId, unidadeId)))
        .where(
          and(
            eq(matricula.unidadeId, unidadeId),
            eq(matricula.anoLetivoId, ano.id),
            eq(matricula.status, 'ativo')
          )
        ),
      db
        .select({
          avaliacaoId: avaliacao.id,
          turmaId: avaliacao.turmaId,
          disciplinaId: avaliacao.disciplinaId,
          periodoAvaliativoId: avaliacao.periodoAvaliativoId,
        })
        .from(avaliacao)
        .where(and(eq(avaliacao.unidadeId, unidadeId), eq(avaliacao.ativo, true))),
      db
        .select({
          id: quadroHorario.id,
          turmaId: quadroHorario.turmaId,
          turmaNome: turma.nome,
          disciplinaId: quadroHorario.disciplinaId,
          disciplinaNome: disciplina.nome,
          funcionarioId: quadroHorario.funcionarioId,
          professorNome: pessoa.nomeCompleto,
          diaSemana: quadroHorario.diaSemana,
          horarioInicio: quadroHorario.horarioInicio,
          horarioFim: quadroHorario.horarioFim,
          ehIntervalo: quadroHorario.ehIntervalo,
          quantidadeAulas: quadroHorario.quantidadeAulas,
        })
        .from(quadroHorario)
        .innerJoin(turma, and(eq(quadroHorario.turmaId, turma.id), eq(turma.unidadeId, unidadeId)))
        .leftJoin(disciplina, and(eq(quadroHorario.disciplinaId, disciplina.id), eq(disciplina.unidadeId, unidadeId)))
        .leftJoin(pessoa, eq(quadroHorario.funcionarioId, pessoa.id))
        .where(
          and(
            eq(quadroHorario.unidadeId, unidadeId),
            eq(turma.anoLetivoId, ano.id),
            inArray(turma.situacao, ['aberta', 'em_andamento'])
          )
        ),
    ]);

    // Conta alunos ativos por turma
    const alunosPorTurma = new Map<string, number>();
    for (const m of matriculasRows) {
      alunosPorTurma.set(m.turmaId, (alunosPorTurma.get(m.turmaId) ?? 0) + 1);
    }

    // Seleciona grade versionada do ano; fallback para grade sem anoLetivoId
    const seriesComGradeDoAno = new Set(
      gradesRows.filter((g) => g.anoLetivoId === ano.id).map((g) => g.serieId)
    );
    const gradesEfetivas = gradesRows.filter((g) =>
      seriesComGradeDoAno.has(g.serieId) ? g.anoLetivoId === ano.id : g.anoLetivoId === null
    );

    const matriculaIds = matriculasRows.map((m) => m.matriculaId);
    const turmaIds = turmasRows.map((t) => t.id);

    const [notasRows, freqRows] = await Promise.all([
      matriculaIds.length > 0
        ? db
            .select({
              avaliacaoId: nota.avaliacaoId,
              matriculaId: nota.matriculaId,
              valor: nota.valor,
              observacao: nota.observacao,
            })
            .from(nota)
            .where(and(eq(nota.unidadeId, unidadeId), inArray(nota.matriculaId, matriculaIds)))
        : Promise.resolve([]),
      matriculaIds.length > 0 && turmaIds.length > 0
        ? db
            .select({
              matriculaId: frequenciaAluno.matriculaId,
              presente: frequenciaAluno.presente,
              aulasDadas: diarioClasse.aulasDadas,
            })
            .from(frequenciaAluno)
            .innerJoin(diarioClasse, and(eq(frequenciaAluno.diarioClasseId, diarioClasse.id), eq(diarioClasse.unidadeId, unidadeId)))
            .where(
              and(
                eq(frequenciaAluno.unidadeId, unidadeId),
                inArray(frequenciaAluno.matriculaId, matriculaIds),
                inArray(diarioClasse.turmaId, turmaIds)
              )
            )
        : Promise.resolve([]),
    ]);

    const avaliacaoMap = new Map(avaliacoesRows.map((a) => [a.avaliacaoId, a]));
    const periodoById = new Map(periodosRows.map((p) => [p.id, p]));
    const turmaById = new Map(turmasRows.map((t) => [t.id, t]));

    // Mapeia (serieId|disciplinaId) -> regra oficial
    const gradeRuleMap = new Map<
      string,
      { obrigatoria: boolean; compoeMedia: boolean; tipoBase: string }
    >();
    for (const g of gradesEfetivas) {
      gradeRuleMap.set(`${g.serieId}|${g.disciplinaId}`, {
        obrigatoria: g.obrigatoria,
        compoeMedia: g.compoeMedia,
        tipoBase: g.tipoBase,
      });
    }

    // 1) Lançamentos por (turma, disciplina, período) — conta alunos distintos com nota ou conceito
    const lancamentosSets = new Map<string, Set<string>>();
    // 2) Médias oficiais por (matricula, período) — somente disciplinas que satisfazem disciplinaCompoeMediaOficial
    const notasOficiaisAcc = new Map<string, Map<string, { soma: number; count: number }>>();

    for (const n of notasRows) {
      const av = avaliacaoMap.get(n.avaliacaoId);
      if (!av) continue;
      if (!periodoById.has(av.periodoAvaliativoId)) continue;

      const temLancamento = n.valor !== null || Boolean(n.observacao && n.observacao.trim());
      if (temLancamento) {
        const key = `${av.turmaId}|${av.disciplinaId}|${av.periodoAvaliativoId}`;
        const set = lancamentosSets.get(key) ?? new Set<string>();
        set.add(n.matriculaId);
        lancamentosSets.set(key, set);
      }

      if (n.valor !== null) {
        const t = turmaById.get(av.turmaId);
        if (!t || t.ehInfantil || !t.serieId) continue;
        const regra = gradeRuleMap.get(`${t.serieId}|${av.disciplinaId}`);
        if (!regra || !disciplinaCompoeMediaOficial(regra)) continue;

        const porPeriodo =
          notasOficiaisAcc.get(n.matriculaId) ?? new Map<string, { soma: number; count: number }>();
        const acc = porPeriodo.get(av.periodoAvaliativoId) ?? { soma: 0, count: 0 };
        acc.soma += n.valor / 100;
        acc.count += 1;
        porPeriodo.set(av.periodoAvaliativoId, acc);
        notasOficiaisAcc.set(n.matriculaId, porPeriodo);
      }
    }

    const notasEmAberto = auditarNotasEmAberto({
      turmas: turmasRows.map((t) => ({
        turmaId: t.id,
        turmaNome: t.nome,
        serieId: t.serieId,
        ehInfantil: Boolean(t.ehInfantil),
        totalAlunosAtivos: alunosPorTurma.get(t.id) ?? 0,
      })),
      grades: gradesEfetivas.map((g) => ({
        serieId: g.serieId,
        disciplinaId: g.disciplinaId,
        disciplinaNome: g.disciplinaNome,
        obrigatoria: g.obrigatoria,
        tipoBase: g.tipoBase,
        formaAvaliacaoEfetiva: g.formaAvaliacaoGrade ?? g.formaAvaliacaoDisc,
      })),
      periodos: periodosRows,
      lancamentos: Array.from(lancamentosSets.entries()).map(([key, set]) => {
        const [turmaId, disciplinaId, periodoAvaliativoId] = key.split('|');
        return {
          turmaId,
          disciplinaId,
          periodoAvaliativoId,
          alunosComNota: set.size,
        };
      }),
    });

    // Frequência por matrícula
    const freqAcc = new Map<string, { totalAulas: number; presencas: number }>();
    for (const f of freqRows) {
      const aulas = Math.max(1, f.aulasDadas ?? 1);
      const acc = freqAcc.get(f.matriculaId) ?? { totalAulas: 0, presencas: 0 };
      acc.totalAulas += aulas;
      if (f.presente) acc.presencas += aulas;
      freqAcc.set(f.matriculaId, acc);
    }

    const riscoAcademico = identificarRiscoAcademico(
      matriculasRows.map((m) => {
        const freq = freqAcc.get(m.matriculaId) ?? { totalAulas: 0, presencas: 0 };
        const porPeriodo = notasOficiaisAcc.get(m.matriculaId);
        const notasOficiaisPorPeriodo: Array<{
          periodoNumero: number;
          periodoNome: string;
          media0a10: number;
        }> = [];

        if (porPeriodo) {
          for (const [periodoId, acc] of porPeriodo.entries()) {
            const p = periodoById.get(periodoId);
            if (!p || acc.count === 0) continue;
            notasOficiaisPorPeriodo.push({
              periodoNumero: p.numero,
              periodoNome: p.nome,
              media0a10: acc.soma / acc.count,
            });
          }
        }

        return {
          matriculaId: m.matriculaId,
          alunoId: m.alunoId,
          nomeCompleto: m.nomeCompleto,
          turmaNome: m.turmaNome,
          totalAulasRegistradas: freq.totalAulas,
          totalPresencas: freq.presencas,
          notasOficiaisPorPeriodo,
        };
      })
    );

    const slots: HorarioSlot[] = quadroRows.map((q) => ({
      id: q.id,
      turmaId: q.turmaId,
      turmaNome: q.turmaNome,
      disciplinaId: q.disciplinaId,
      disciplinaNome: q.disciplinaNome,
      funcionarioId: q.funcionarioId,
      professorNome: q.professorNome,
      diaSemana: q.diaSemana,
      horarioInicio: q.horarioInicio,
      horarioFim: q.horarioFim,
      ehIntervalo: q.ehIntervalo,
      quantidadeAulas: q.quantidadeAulas,
    }));

    const conflitosHorario = detectarConflitosHorario(slots);

    return {
      success: true,
      data: {
        anoLetivo: ano,
        notasEmAberto,
        riscoAcademico,
        conflitosHorario,
      },
    };
  } catch (error: unknown) {
    console.error('Erro ao executar auditoria pedagógica:', error);
    return { success: false, error: sanitizeActionError(error, 'Erro ao executar auditoria pedagógica.') };
  }
}

export async function getPendenciasRh(): Promise<
  { success: true; data: AuditoriaRhResult } | { success: false; error: string }
> {
  try {
    const { unidadeId } = await requirePermission('canAccessRh');

    // Seleciona apenas metadados não sensíveis (nunca salário, banco, agência, conta ou chavePix)
    const [colaboradoresRows, documentosRows, feriasRows] = await Promise.all([
      db
        .select({
          pessoaId: pessoa.id,
          nomeCompleto: pessoa.nomeCompleto,
          situacao: usuarioUnidade.situacao,
          dossieId: dadosFuncionario.id,
          dataAdmissao: dadosFuncionario.dataAdmissao,
        })
        .from(pessoa)
        .innerJoin(pessoaClassificacao, eq(pessoa.id, pessoaClassificacao.pessoaId))
        .innerJoin(
          usuarioUnidade,
          and(eq(usuarioUnidade.pessoaId, pessoa.id), eq(usuarioUnidade.unidadeId, unidadeId))
        )
        .leftJoin(dadosFuncionario, eq(pessoa.id, dadosFuncionario.pessoaId))
        .where(eq(pessoaClassificacao.tipo, 'funcionario')),
      db
        .select({
          id: rhDocumentoColaborador.id,
          pessoaId: rhDocumentoColaborador.pessoaId,
          tipoDocumento: rhDocumentoColaborador.tipoDocumento,
          dataValidade: rhDocumentoColaborador.dataValidade,
        })
        .from(rhDocumentoColaborador)
        .where(
          and(
            eq(rhDocumentoColaborador.unidadeId, unidadeId),
            isNotNull(rhDocumentoColaborador.dataValidade)
          )
        ),
      db
        .select({
          id: rhFerias.id,
          pessoaId: rhFerias.pessoaId,
          periodoAquisitivoInicio: rhFerias.periodoAquisitivoInicio,
          periodoAquisitivoFim: rhFerias.periodoAquisitivoFim,
          dataInicioGozo: rhFerias.dataInicioGozo,
          dataFimGozo: rhFerias.dataFimGozo,
          status: rhFerias.status,
        })
        .from(rhFerias)
        .where(eq(rhFerias.unidadeId, unidadeId)),
    ]);

    const data = auditarPendenciasRh({
      colaboradores: colaboradoresRows.map((c) => ({
        pessoaId: c.pessoaId,
        nomeCompleto: c.nomeCompleto,
        situacao: c.situacao,
        possuiDossie: Boolean(c.dossieId),
        dataAdmissao: c.dataAdmissao,
      })),
      documentos: documentosRows,
      ferias: feriasRows,
    });

    return { success: true, data };
  } catch (error: unknown) {
    console.error('Erro ao buscar pendências de RH:', error);
    return { success: false, error: sanitizeActionError(error, 'Erro ao buscar pendências de RH.') };
  }
}
