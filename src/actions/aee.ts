'use server';

import { db } from '@/db';
import {
  pessoa,
  aeeProntuario,
  aeeProntuarioEvolucao,
  aeePei,
  aeePeiMeta,
  aeeAtendimento,
  aeeDocumento,
  anoLetivo,
  matricula,
  turma,
  turmaDocente,
} from '@/db/schema';
import { eq, desc, and, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { requirePermission } from '@/lib/auth/guards';
import type { UserPermissions } from '@/lib/auth/rbac';
import { registrarAuditoria } from '@/actions/audit';
import { sanitizeOptionalText, sanitizeText } from '@/lib/security/sanitize';
import { revalidatePath } from 'next/cache';

const prontuarioAeeSchema = z.object({
  diagnostico: z.string().max(4000).nullable().optional(),
  medicacoesEmUso: z.string().max(2000).nullable().optional(),
  aspectosPositivos: z.string().max(4000).nullable().optional(),
  dificuldades: z.string().max(4000).nullable().optional(),
  adaptacoesAtividades: z.string().max(4000).nullable().optional(),
  relatoriosTexto: z.string().max(8000).nullable().optional(),
  horarioAtendimento: z.string().max(255).nullable().optional(),
  feedbackReunioes: z.string().max(4000).nullable().optional(),
});

async function checkAuth() {
  return await requirePermission('canAccessAee');
}

async function checkManageAee() {
  const { user, unidadeId } = await requirePermission('canManageAee');
  return { user, unidadeId };
}

async function getTurmasIdsProfessorAee(userId: string, unidadeId?: string): Promise<string[]> {
  const rows = await db
    .select({ turmaId: turmaDocente.turmaId })
    .from(turmaDocente)
    .where(
      and(
        eq(turmaDocente.funcionarioId, userId),
        ...(unidadeId ? [eq(turmaDocente.unidadeId, unidadeId)] : [])
      )
    );
  return Array.from(new Set(rows.map((r) => r.turmaId).filter(Boolean)));
}

async function assertAeeAlunoAccess(params: {
  userId: string;
  permissions: UserPermissions;
  unidadeId?: string;
  alunoId: string;
}) {
  if (params.permissions.canManageAee || params.permissions.isAdmin) {
    return;
  }

  const turmaIds = await getTurmasIdsProfessorAee(params.userId, params.unidadeId);
  if (turmaIds.length === 0) {
    throw new Error('Forbidden');
  }

  const [mat] = await db
    .select({ id: matricula.id })
    .from(matricula)
    .where(
      and(
        eq(matricula.alunoId, params.alunoId),
        eq(matricula.status, 'ativo'),
        inArray(matricula.turmaId, turmaIds),
        ...(params.unidadeId ? [eq(matricula.unidadeId, params.unidadeId)] : [])
      )
    )
    .limit(1);

  if (!mat) {
    throw new Error('Forbidden');
  }
}

// Retorna todos os alunos que estão marcados com necessidade especial (laudo) e seus dados de prontuário e turma
export async function getAlunosAee() {
  const { user, permissions, unidadeId } = await checkAuth();

  let allowedTurmaIds: string[] | null = null;
  if (!permissions.canManageAee && !permissions.isAdmin) {
    allowedTurmaIds = await getTurmasIdsProfessorAee(user.id, unidadeId);
    if (allowedTurmaIds.length === 0) {
      return [];
    }
  }

  const alunos = await db
    .select({
      id: pessoa.id,
      nomeCompleto: pessoa.nomeCompleto,
      cpf: pessoa.cpf,
      dataNascimento: pessoa.dataNascimento,
      situacao: pessoa.situacao,
      // Dados do Prontuário
      diagnostico: aeeProntuario.diagnostico,
      medicacoesEmUso: aeeProntuario.medicacoesEmUso,
      aspectosPositivos: aeeProntuario.aspectosPositivos,
      dificuldades: aeeProntuario.dificuldades,
      adaptacoesAtividades: aeeProntuario.adaptacoesAtividades,
      relatoriosTexto: aeeProntuario.relatoriosTexto,
      horarioAtendimento: aeeProntuario.horarioAtendimento,
      feedbackReunioes: aeeProntuario.feedbackReunioes,
      // Dados da Turma
      turmaNome: turma.nome,
    })
    .from(pessoa)
    .leftJoin(
      aeeProntuario,
      unidadeId
        ? and(eq(pessoa.id, aeeProntuario.alunoId), eq(aeeProntuario.unidadeId, unidadeId))
        : eq(pessoa.id, aeeProntuario.alunoId)
    )
    .leftJoin(
      matricula,
      unidadeId
        ? and(eq(pessoa.id, matricula.alunoId), eq(matricula.unidadeId, unidadeId))
        : eq(pessoa.id, matricula.alunoId)
    )
    .leftJoin(turma, eq(matricula.turmaId, turma.id))
    .where(
      and(
        eq(pessoa.necessidadeEspecial, true),
        ...(allowedTurmaIds
          ? [eq(matricula.status, 'ativo'), inArray(matricula.turmaId, allowedTurmaIds)]
          : [])
      )
    )
    .orderBy(pessoa.nomeCompleto);

  // Eliminar duplicatas caso haja múltiplas matrículas ativas/inativas e deixar apenas a primeira ou agrupar
  // Para simplificar, agruparemos por id do aluno
  const map = new Map<string, any>();
  for (const a of alunos) {
    if (!map.has(a.id)) {
      map.set(a.id, {
        ...a,
        situacao: CalcutateSituacao(a.situacao)
      });
    } else {
      // Se houver mais de uma turma, concatena
      if (a.turmaNome && !map.get(a.id).turmaNome?.includes(a.turmaNome)) {
        map.get(a.id).turmaNome += `, ${a.turmaNome}`;
      }
    }
  }

  return Array.from(map.values());
}

// Auxiliar para contornar problemas de tipo
function CalcutateSituacao(val: any) {
  return val;
}

// Retorna o prontuário de um aluno específico, ou null se ainda não existir
export async function getProntuarioAee(alunoId: string) {
  const { user, permissions, unidadeId } = await checkAuth();
  await assertAeeAlunoAccess({ userId: user.id, permissions, unidadeId, alunoId });

  const [prontuario] = await db
    .select()
    .from(aeeProntuario)
    .where(
      and(
        eq(aeeProntuario.alunoId, alunoId),
        ...(unidadeId ? [eq(aeeProntuario.unidadeId, unidadeId)] : [])
      )
    );

  return prontuario || null;
}

// Cria ou atualiza o prontuário AEE (sem mass assignment)
export async function upsertProntuarioAee(alunoId: string, data: unknown) {
  const { user, unidadeId } = await checkManageAee();

  const parsed = prontuarioAeeSchema.safeParse(data);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Dados do prontuário inválidos.',
    };
  }

  const sanitizedData = {
    ...(parsed.data.diagnostico !== undefined
      ? { diagnostico: sanitizeOptionalText(parsed.data.diagnostico, { maxLength: 4000, allowNewlines: true }) }
      : {}),
    ...(parsed.data.medicacoesEmUso !== undefined
      ? { medicacoesEmUso: sanitizeOptionalText(parsed.data.medicacoesEmUso, { maxLength: 2000, allowNewlines: true }) }
      : {}),
    ...(parsed.data.aspectosPositivos !== undefined
      ? { aspectosPositivos: sanitizeOptionalText(parsed.data.aspectosPositivos, { maxLength: 4000, allowNewlines: true }) }
      : {}),
    ...(parsed.data.dificuldades !== undefined
      ? { dificuldades: sanitizeOptionalText(parsed.data.dificuldades, { maxLength: 4000, allowNewlines: true }) }
      : {}),
    ...(parsed.data.adaptacoesAtividades !== undefined
      ? { adaptacoesAtividades: sanitizeOptionalText(parsed.data.adaptacoesAtividades, { maxLength: 4000, allowNewlines: true }) }
      : {}),
    ...(parsed.data.relatoriosTexto !== undefined
      ? { relatoriosTexto: sanitizeOptionalText(parsed.data.relatoriosTexto, { maxLength: 8000, allowNewlines: true }) }
      : {}),
    ...(parsed.data.horarioAtendimento !== undefined
      ? { horarioAtendimento: sanitizeOptionalText(parsed.data.horarioAtendimento, { maxLength: 255 }) }
      : {}),
    ...(parsed.data.feedbackReunioes !== undefined
      ? { feedbackReunioes: sanitizeOptionalText(parsed.data.feedbackReunioes, { maxLength: 4000, allowNewlines: true }) }
      : {}),
  };

  const existente = await getProntuarioAee(alunoId);
  let registroId = existente?.id ?? alunoId;

  if (existente) {
    await db
      .update(aeeProntuario)
      .set({
        ...sanitizedData,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(aeeProntuario.id, existente.id),
          ...(unidadeId ? [eq(aeeProntuario.unidadeId, unidadeId)] : [])
        )
      );
  } else {
    // Também garante que a flag necessidadeEspecial no aluno seja true
    await db
      .update(pessoa)
      .set({ necessidadeEspecial: true, updatedAt: new Date() })
      .where(eq(pessoa.id, alunoId));

    const inserted = await db.insert(aeeProntuario).values({
      ...(unidadeId ? { unidadeId } : {}),
      alunoId,
      ...sanitizedData,
    }).returning?.({ id: aeeProntuario.id });
    if (inserted?.[0]?.id) {
      registroId = inserted[0].id;
    }
  }

  await registrarAuditoria({
    unidadeId,
    usuarioId: user.id,
    categoria: 'clinico',
    acao: existente ? 'update' : 'insert',
    tabela: 'aee_prontuario',
    registroId,
    dadosNovos: { alunoId, camposAtualizados: Object.keys(sanitizedData) },
    motivo: existente ? 'Atualização de prontuário AEE' : 'Criação de prontuário AEE',
    bestEffort: true,
  });

  revalidatePath('/aee');
  return { success: true };
}

// Marca ou desmarca um aluno como AEE
export async function toggleNecessidadeEspecial(alunoId: string, flag: boolean) {
  await checkManageAee();

  await db
    .update(pessoa)
    .set({
      necessidadeEspecial: flag,
      updatedAt: new Date(),
    })
    .where(eq(pessoa.id, alunoId));

  revalidatePath('/aee');
  return { success: true };
}

// --- PEI / PLANO DE DESENVOLVIMENTO INDIVIDUALIZADO ---

export async function getPeiAluno(alunoId: string, anoLetivoId: string) {
  try {
    const { user, permissions, unidadeId } = await checkAuth();
    await assertAeeAlunoAccess({ userId: user.id, permissions, unidadeId, alunoId });

    const [pei] = await db
      .select()
      .from(aeePei)
      .where(
        and(
          eq(aeePei.alunoId, alunoId),
          eq(aeePei.anoLetivoId, anoLetivoId),
          ...(unidadeId ? [eq(aeePei.unidadeId, unidadeId)] : [])
        )
      );

    if (!pei) {
      return { success: true, data: null };
    }

    const metas = await db
      .select()
      .from(aeePeiMeta)
      .where(eq(aeePeiMeta.peiId, pei.id));

    return { success: true, data: { ...pei, metas } };
  } catch (error: any) {
    console.error('Erro ao buscar PEI:', error);
    return { success: false, error: error.message || 'Erro ao buscar PEI' };
  }
}

export async function upsertPei(alunoId: string, anoLetivoId: string, data: {
  objetivosGerais?: string;
  recursosNecessarios?: string;
  adaptacoesLaboratorio?: string;
  dataInicio: string;
  dataFim: string;
}) {
  try {
    const { user, unidadeId } = await checkManageAee();

    const existingPei = await db
      .select()
      .from(aeePei)
      .where(and(eq(aeePei.alunoId, alunoId), eq(aeePei.anoLetivoId, anoLetivoId)));

    let peiId = '';

    const valuesToSave = {
      alunoId,
      anoLetivoId,
      objetivosGerais: data.objetivosGerais || null,
      recursosNecessarios: data.recursosNecessarios || null,
      adaptacoesLaboratorio: data.adaptacoesLaboratorio || null,
      dataInicio: new Date(data.dataInicio),
      dataFim: new Date(data.dataFim),
      updatedAt: new Date(),
    };

    if (existingPei.length > 0) {
      const [updated] = await db
        .update(aeePei)
        .set(valuesToSave)
        .where(eq(aeePei.id, existingPei[0].id))
        .returning({ id: aeePei.id });
      peiId = updated.id;
    } else {
      const [inserted] = await db
        .insert(aeePei)
        .values({
          ...valuesToSave,
          createdAt: new Date(),
        })
        .returning({ id: aeePei.id });
      peiId = inserted.id;
    }

    await registrarAuditoria({
      unidadeId,
      usuarioId: user.id,
      categoria: 'clinico',
      acao: existingPei.length > 0 ? 'update' : 'insert',
      tabela: 'aee_pei',
      registroId: peiId,
      dadosNovos: { alunoId, anoLetivoId },
      motivo: existingPei.length > 0 ? 'Atualização de PEI no AEE' : 'Criação de PEI no AEE',
      bestEffort: true,
    });

    revalidatePath('/aee');
    return { success: true, id: peiId };
  } catch (error: any) {
    console.error('Erro ao salvar PEI:', error);
    return { success: false, error: error.message || 'Erro ao salvar PEI' };
  }
}

export async function addMetaPei(data: {
  peiId: string;
  area: 'pedagogica' | 'social' | 'motora' | 'tecnica' | 'autonomia';
  descricaoMeta: string;
  estrategiasPedagogicas?: string;
}) {
  try {
    await checkManageAee();

    const [meta] = await db
      .insert(aeePeiMeta)
      .values({
        peiId: data.peiId,
        area: data.area,
        descricaoMeta: data.descricaoMeta,
        estrategiasPedagogicas: data.estrategiasPedagogicas || null,
        status: 'nao_iniciado',
      })
      .returning();

    revalidatePath('/aee');
    return { success: true, data: meta };
  } catch (error: any) {
    console.error('Erro ao adicionar meta:', error);
    return { success: false, error: error.message || 'Erro ao adicionar meta' };
  }
}

export async function updateMetaPeiStatus(
  metaId: string, 
  status: 'nao_iniciado' | 'em_progresso' | 'alcancada' | 'nao_alcancada', 
  parecerFinal?: string
) {
  try {
    await checkManageAee();

    const [updated] = await db
      .update(aeePeiMeta)
      .set({
        status,
        parecerFinal: parecerFinal || null,
      })
      .where(eq(aeePeiMeta.id, metaId))
      .returning();

    revalidatePath('/aee');
    return { success: true, data: updated };
  } catch (error: any) {
    console.error('Erro ao atualizar meta:', error);
    return { success: false, error: error.message || 'Erro ao atualizar meta' };
  }
}

export async function deleteMetaPei(metaId: string) {
  try {
    const { user, unidadeId } = await checkManageAee();
    const whereClause = and(
      eq(aeePeiMeta.id, metaId),
      ...(unidadeId ? [eq(aeePeiMeta.unidadeId, unidadeId)] : [])
    );

    await registrarAuditoria({
      unidadeId,
      usuarioId: user.id,
      categoria: 'clinico',
      acao: 'delete',
      tabela: 'aee_pei_meta',
      registroId: metaId,
      motivo: 'Remoção de meta do PEI no AEE',
      bestEffort: true,
    });

    await db.delete(aeePeiMeta).where(whereClause);

    revalidatePath('/aee');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao remover meta:', error);
    return { success: false, error: error.message || 'Erro ao remover meta' };
  }
}

// --- ATENDIMENTOS DE SALA DE RECURSOS ---

export async function getAtendimentosAluno(alunoId: string) {
  try {
    const { user, permissions, unidadeId } = await checkAuth();
    await assertAeeAlunoAccess({ userId: user.id, permissions, unidadeId, alunoId });

    const atendimentos = await db
      .select({
        id: aeeAtendimento.id,
        alunoId: aeeAtendimento.alunoId,
        profissionalId: aeeAtendimento.profissionalId,
        profissionalNome: pessoa.nomeCompleto,
        dataAtendimento: aeeAtendimento.dataAtendimento,
        duracaoMinutos: aeeAtendimento.duracaoMinutos,
        registroSessao: aeeAtendimento.registroSessao,
        recursosUtilizados: aeeAtendimento.recursosUtilizados,
      })
      .from(aeeAtendimento)
      .innerJoin(pessoa, eq(aeeAtendimento.profissionalId, pessoa.id))
      .where(
        and(
          eq(aeeAtendimento.alunoId, alunoId),
          ...(unidadeId ? [eq(aeeAtendimento.unidadeId, unidadeId)] : [])
        )
      )
      .orderBy(desc(aeeAtendimento.dataAtendimento));

    return { success: true, data: atendimentos };
  } catch (error: any) {
    console.error('Erro ao buscar atendimentos:', error);
    return { success: false, error: error.message || 'Erro ao buscar atendimentos' };
  }
}

export async function saveAtendimento(data: {
  alunoId: string;
  dataAtendimento: string;
  duracaoMinutos: number;
  registroSessao: string;
  recursosUtilizados?: string;
}) {
  try {
    const { user, unidadeId } = await checkManageAee();

    const [atendimento] = await db
      .insert(aeeAtendimento)
      .values({
        ...(unidadeId ? { unidadeId } : {}),
        alunoId: data.alunoId,
        profissionalId: user.id,
        dataAtendimento: new Date(data.dataAtendimento),
        duracaoMinutos: data.duracaoMinutos,
        registroSessao: sanitizeText(data.registroSessao, { maxLength: 4000, allowNewlines: true }),
        recursosUtilizados: sanitizeOptionalText(data.recursosUtilizados, { maxLength: 2000, allowNewlines: true }),
      })
      .returning();

    revalidatePath('/aee');
    return { success: true, data: atendimento };
  } catch (error: any) {
    console.error('Erro ao salvar atendimento:', error);
    return { success: false, error: error.message || 'Erro ao salvar atendimento' };
  }
}

// --- DOCUMENTOS E LAUDOS CLÍNICOS ---

export async function getDocumentosAluno(alunoId: string) {
  try {
    const { user, permissions, unidadeId } = await checkAuth();
    await assertAeeAlunoAccess({ userId: user.id, permissions, unidadeId, alunoId });

    const documentos = await db
      .select()
      .from(aeeDocumento)
      .where(
        and(
          eq(aeeDocumento.alunoId, alunoId),
          ...(unidadeId ? [eq(aeeDocumento.unidadeId, unidadeId)] : [])
        )
      )
      .orderBy(desc(aeeDocumento.createdAt));

    return { success: true, data: documentos };
  } catch (error: any) {
    console.error('Erro ao buscar documentos:', error);
    return { success: false, error: error.message || 'Erro ao buscar documentos' };
  }
}

export async function saveDocumento(data: {
  alunoId: string;
  tipoDocumento: string;
  profissionalEmissor: string;
  registroProfissional?: string;
  urlArquivo: string;
  dataEmissao?: string;
}) {
  try {
    const { user, unidadeId } = await checkManageAee();
    const urlRaw = (data.urlArquivo || '').trim();
    if (urlRaw && !urlRaw.startsWith('/') && !urlRaw.startsWith('https://')) {
      return { success: false, error: 'URL de arquivo inválida. Use apenas https:// ou caminho interno.' };
    }

    const tipoDoc = sanitizeText(data.tipoDocumento, { maxLength: 100 });
    const profEmissor = sanitizeText(data.profissionalEmissor, { maxLength: 200 });
    if (!tipoDoc || !profEmissor) {
      return { success: false, error: 'Informe tipo de documento e profissional emissor.' };
    }

    const [documento] = await db
      .insert(aeeDocumento)
      .values({
        ...(unidadeId ? { unidadeId } : {}),
        alunoId: data.alunoId,
        tipoDocumento: tipoDoc,
        profissionalEmissor: profEmissor,
        registroProfissional: sanitizeOptionalText(data.registroProfissional, { maxLength: 100 }),
        urlArquivo: urlRaw,
        dataEmissao: data.dataEmissao ? new Date(data.dataEmissao) : null,
      })
      .returning();

    await registrarAuditoria({
      unidadeId,
      usuarioId: user.id,
      categoria: 'clinico',
      acao: 'insert',
      tabela: 'aee_documento',
      registroId: documento.id,
      dadosNovos: { alunoId: data.alunoId, tipoDocumento: tipoDoc },
      motivo: 'Registro de documento/laudo no AEE',
      bestEffort: true,
    });

    revalidatePath('/aee');
    return { success: true, data: documento };
  } catch (error: any) {
    console.error('Erro ao salvar documento:', error);
    return { success: false, error: error.message || 'Erro ao salvar documento' };
  }
}

export async function getAnosLetivos() {
  try {
    const { unidadeId } = await checkAuth();
    const baseQuery = db.select().from(anoLetivo);
    const anos = await (unidadeId
      ? baseQuery.where(eq(anoLetivo.unidadeId, unidadeId))
      : baseQuery
    ).orderBy(desc(anoLetivo.ano));
    return { success: true, data: anos };
  } catch (error: any) {
    console.error('Erro ao buscar anos letivos:', error);
    return { success: false, error: error.message || 'Erro ao buscar anos letivos' };
  }
}

export async function getAeeEvolucoes(prontuarioId: string) {
  try {
    const { user, permissions, unidadeId } = await checkAuth();
    const [pront] = await db
      .select({ alunoId: aeeProntuario.alunoId })
      .from(aeeProntuario)
      .where(
        and(
          eq(aeeProntuario.id, prontuarioId),
          ...(unidadeId ? [eq(aeeProntuario.unidadeId, unidadeId)] : [])
        )
      )
      .limit(1);

    if (!pront) {
      return { success: false, error: 'Forbidden' };
    }

    await assertAeeAlunoAccess({ userId: user.id, permissions, unidadeId, alunoId: pront.alunoId });

    const evolucoes = await db
      .select({
        id: aeeProntuarioEvolucao.id,
        prontuarioId: aeeProntuarioEvolucao.prontuarioId,
        papel: aeeProntuarioEvolucao.papel,
        descricao: aeeProntuarioEvolucao.descricao,
        createdAt: aeeProntuarioEvolucao.createdAt,
        autorNome: pessoa.nomeCompleto,
      })
      .from(aeeProntuarioEvolucao)
      .leftJoin(pessoa, eq(aeeProntuarioEvolucao.autorId, pessoa.id))
      .where(
        and(
          eq(aeeProntuarioEvolucao.prontuarioId, prontuarioId),
          ...(unidadeId ? [eq(aeeProntuarioEvolucao.unidadeId, unidadeId)] : [])
        )
      )
      .orderBy(desc(aeeProntuarioEvolucao.createdAt));

    return { success: true, data: evolucoes };
  } catch (error: any) {
    console.error('Erro ao buscar evoluções:', error);
    return { success: false, error: error.message || 'Erro ao buscar evoluções' };
  }
}

export async function addAeeEvolucao(data: {
  prontuarioId: string;
  papel: 'Professor' | 'Equipe AEE' | 'Família' | 'Profissional de Saúde' | 'Coordenação' | 'Outros';
  descricao: string;
}) {
  try {
    const { user, permissions, unidadeId } = await requirePermission('canAccessAee');
    const [pront] = await db
      .select({ alunoId: aeeProntuario.alunoId })
      .from(aeeProntuario)
      .where(
        and(
          eq(aeeProntuario.id, data.prontuarioId),
          ...(unidadeId ? [eq(aeeProntuario.unidadeId, unidadeId)] : [])
        )
      )
      .limit(1);

    if (!pront) {
      return { success: false, error: 'Forbidden' };
    }

    await assertAeeAlunoAccess({ userId: user.id, permissions, unidadeId, alunoId: pront.alunoId });

    const papelEfetivo = permissions.perfilAcesso === 'professor' ? 'Professor' : data.papel;
    const descricaoLimpa = sanitizeText(data.descricao, { maxLength: 4000, allowNewlines: true });
    if (!descricaoLimpa) {
      return { success: false, error: 'Informe o relato da evolução.' };
    }

    const [evolucao] = await db
      .insert(aeeProntuarioEvolucao)
      .values({
        ...(unidadeId ? { unidadeId } : {}),
        prontuarioId: data.prontuarioId,
        autorId: user.id,
        papel: papelEfetivo,
        descricao: descricaoLimpa,
      })
      .returning();

    revalidatePath('/aee');
    return { success: true, data: evolucao };
  } catch (error: any) {
    console.error('Erro ao adicionar evolução:', error);
    return { success: false, error: error.message || 'Erro ao adicionar evolução' };
  }
}
