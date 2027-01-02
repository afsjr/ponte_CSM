'use server'

import { db } from '@/db'
import { nivelEnsino, serie, turma, disciplina, turmaDocente, pessoa, pessoaClassificacao, auditLog, sala, gradeCurricular, matricula, usuarioUnidade } from '@/db/schema'
import { eq, desc, asc, count, and, inArray, isNull } from 'drizzle-orm'
import { requirePermission } from '@/lib/auth/guards'
import { registrarAuditoria } from '@/actions/audit'
import { getActiveUnidadeId } from '@/lib/auth/unidade'
import { sanitizeOptionalText } from '@/lib/security/sanitize'
import { withIdempotency, buildDeterministicIdempotencyKey } from '@/lib/security/idempotency'
import { detectarConflitosHorario, compararCargaComGrade, type HorarioSlot } from '@/lib/academico/horario-validator'
import { revalidatePath } from 'next/cache'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeActionError(error: unknown, fallback: string): string {
  if (error instanceof Error && (error.message === 'Unauthorized' || error.message === 'Forbidden')) {
    return error.message;
  }
  return fallback;
}

async function checkAuth() {
  const { user } = await requirePermission('canManagePedagogico')
  return user
}

async function checkStaff() {
  const { user } = await requirePermission('isFuncionario')
  return user
}

// --- NÍVEL DE ENSINO ---
export async function createNivelEnsino(data: { nome: string; descricao?: string; ordemExibicao?: number }) {
  try {
    await checkAuth();
    const [inserted] = await db.insert(nivelEnsino).values(data).returning({ id: nivelEnsino.id });
    return { success: true, id: inserted.id };
  } catch (error: any) {
    console.error('Erro ao criar Nível de Ensino:', error);
    return { success: false, error: error.message };
  }
}

export async function getNiveisEnsino() {
  try {
    await checkStaff();
    const data = await db.select().from(nivelEnsino).orderBy(asc(nivelEnsino.ordemExibicao));
    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar Níveis de Ensino:', error);
    return { success: false, error: error.message };
  }
}

export async function updateNivelEnsino(id: string, data: { nome?: string; descricao?: string; ordemExibicao?: number }) {
  try {
    await checkAuth();
    await db.update(nivelEnsino).set({ ...data, updatedAt: new Date() }).where(eq(nivelEnsino.id, id));
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao atualizar Nível de Ensino:', error);
    return { success: false, error: error.message };
  }
}

// --- SÉRIE ---
export async function createSerie(data: { nivelEnsinoId: string; nome: string; ordemExibicao?: number }) {
  try {
    await checkAuth();
    const [inserted] = await db.insert(serie).values(data).returning({ id: serie.id });
    return { success: true, id: inserted.id };
  } catch (error: any) {
    console.error('Erro ao criar Série:', error);
    return { success: false, error: error.message };
  }
}

export async function getSeries(nivelEnsinoId?: string) {
  try {
    await checkStaff();
    let query = db.select().from(serie);
    if (nivelEnsinoId) {
      query = query.where(eq(serie.nivelEnsinoId, nivelEnsinoId)) as any;
    }
    const data = await query.orderBy(asc(serie.ordemExibicao));
    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar Séries:', error);
    return { success: false, error: error.message };
  }
}

export async function updateSerie(id: string, data: { nivelEnsinoId?: string; nome?: string; ordemExibicao?: number }) {
  try {
    await checkAuth();
    await db.update(serie).set({ ...data, updatedAt: new Date() }).where(eq(serie.id, id));
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao atualizar Série:', error);
    return { success: false, error: error.message };
  }
}

// --- DISCIPLINA ---
export async function createDisciplina(data: { nome: string; sigla?: string; descricao?: string; tipoBase?: 'basica' | 'complementar' | 'tecnica' | 'livre'; formaAvaliacao?: 'numerica' | 'conceitual' | 'mista' | 'sem_avaliacao' }) {
  try {
    await checkAuth();
    const [inserted] = await db.insert(disciplina).values(data as any).returning({ id: disciplina.id });
    return { success: true, id: inserted.id };
  } catch (error: any) {
    console.error('Erro ao criar Disciplina:', error);
    return { success: false, error: error.message };
  }
}

export async function getDisciplinas() {
  try {
    await checkStaff();
    const data = await db.select().from(disciplina).where(eq(disciplina.ativo, true)).orderBy(asc(disciplina.nome));
    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar Disciplinas:', error);
    return { success: false, error: error.message };
  }
}

export async function updateDisciplina(id: string, data: { nome?: string; sigla?: string; descricao?: string; tipoBase?: 'basica' | 'complementar' | 'tecnica' | 'livre'; formaAvaliacao?: 'numerica' | 'conceitual' | 'mista' | 'sem_avaliacao' }) {
  try {
    await checkAuth();
    await db.update(disciplina).set({ ...data, updatedAt: new Date() } as any).where(eq(disciplina.id, id));
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao atualizar Disciplina:', error);
    return { success: false, error: error.message };
  }
}

// --- HABILITAÇÃO DO PROFESSOR ---
import { funcionarioHabilitacao, quadroHorario } from '@/db/schema'

export async function addHabilitacaoProfessor(data: { funcionarioId: string; disciplinaId: string }) {
  try {
    await checkAuth();
    const [inserted] = await db.insert(funcionarioHabilitacao).values(data).returning({ id: funcionarioHabilitacao.id });
    return { success: true, id: inserted.id };
  } catch (error: any) {
    console.error('Erro ao adicionar Habilitação:', error);
    return { success: false, error: error.message };
  }
}

export async function getHabilitacoesProfessor(funcionarioId: string) {
  try {
    await checkStaff();
    const data = await db
      .select({
        id: funcionarioHabilitacao.id,
        disciplinaId: funcionarioHabilitacao.disciplinaId,
        disciplinaNome: disciplina.nome,
        tipoBase: disciplina.tipoBase,
      })
      .from(funcionarioHabilitacao)
      .innerJoin(disciplina, eq(funcionarioHabilitacao.disciplinaId, disciplina.id))
      .where(eq(funcionarioHabilitacao.funcionarioId, funcionarioId));
    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar Habilitações:', error);
    return { success: false, error: error.message };
  }
}

export async function removeHabilitacaoProfessor(id: string) {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');
    const whereClause = and(
      eq(funcionarioHabilitacao.id, id),
      ...(unidadeId ? [eq(funcionarioHabilitacao.unidadeId, unidadeId)] : [])
    );
    await registrarAuditoria({
      unidadeId,
      usuarioId: user.id,
      categoria: 'academico',
      acao: 'delete',
      tabela: 'funcionario_habilitacao',
      registroId: id,
      motivo: 'Remoção de habilitação docente',
      bestEffort: true,
    });
    await db.delete(funcionarioHabilitacao).where(whereClause);
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao remover Habilitação:', error);
    return { success: false, error: error.message };
  }
}

// --- QUADRO DE HORÁRIO ---
const DIAS_SEMANA_ORDEM: Record<string, number> = {
  segunda: 1,
  terca: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
  domingo: 7,
};

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export type QuadroHorarioInput = {
  turmaId: string;
  disciplinaId?: string | null;
  funcionarioId?: string | null;
  diaSemana: 'segunda' | 'terca' | 'quarta' | 'quinta' | 'sexta' | 'sabado' | 'domingo';
  quantidadeAulas?: number;
  ordemAula?: number | null;
  horarioInicio?: string | null;
  horarioFim?: string | null;
  ehIntervalo?: boolean;
  rotuloIntervalo?: string | null;
};

export async function createQuadroHorario(
  data: QuadroHorarioInput
): Promise<{ success: true; id: string } | { success: false; error: string }> {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');
    const ehIntervalo = Boolean(data.ehIntervalo);

    if (!ehIntervalo && !data.disciplinaId) {
      return { success: false, error: 'Selecione a disciplina para cadastrar a aula.' };
    }

    const horarioInicio = data.horarioInicio ? data.horarioInicio.trim() : null;
    const horarioFim = data.horarioFim ? data.horarioFim.trim() : null;

    if (horarioInicio && !TIME_HHMM_REGEX.test(horarioInicio)) {
      return { success: false, error: 'Horário de início inválido. Use o formato HH:MM.' };
    }
    if (horarioFim && !TIME_HHMM_REGEX.test(horarioFim)) {
      return { success: false, error: 'Horário de término inválido. Use o formato HH:MM.' };
    }
    if (horarioInicio && horarioFim && horarioFim <= horarioInicio) {
      return { success: false, error: 'O horário de término deve ser maior que o horário de início.' };
    }

    // Validação de pertencimento multi-unidade antes de inserir
    const [turmaRow] = await db
      .select({ id: turma.id })
      .from(turma)
      .where(and(eq(turma.id, data.turmaId), eq(turma.unidadeId, unidadeId)))
      .limit(1);

    if (!turmaRow) {
      return { success: false, error: 'Turma não encontrada nesta unidade.' };
    }

    if (!ehIntervalo && data.disciplinaId) {
      const [discRow] = await db
        .select({ id: disciplina.id })
        .from(disciplina)
        .where(and(eq(disciplina.id, data.disciplinaId), eq(disciplina.unidadeId, unidadeId)))
        .limit(1);

      if (!discRow) {
        return { success: false, error: 'Disciplina não encontrada nesta unidade.' };
      }
    }

    if (!ehIntervalo && data.funcionarioId) {
      const [profRow] = await db
        .select({ pessoaId: usuarioUnidade.pessoaId })
        .from(usuarioUnidade)
        .where(and(eq(usuarioUnidade.pessoaId, data.funcionarioId), eq(usuarioUnidade.unidadeId, unidadeId)))
        .limit(1);

      if (!profRow) {
        return { success: false, error: 'Professor(a) não pertence a esta unidade.' };
      }
    }

    const payload = {
      unidadeId,
      turmaId: data.turmaId,
      disciplinaId: ehIntervalo ? null : (data.disciplinaId || null),
      funcionarioId: ehIntervalo ? null : (data.funcionarioId || null),
      diaSemana: data.diaSemana,
      ordemAula: data.ordemAula && data.ordemAula > 0 ? Math.round(data.ordemAula) : null,
      horarioInicio,
      horarioFim,
      ehIntervalo,
      rotuloIntervalo: ehIntervalo
        ? (sanitizeOptionalText(data.rotuloIntervalo || 'Intervalo', { maxLength: 60 }) || 'Intervalo')
        : null,
      quantidadeAulas: ehIntervalo ? 0 : Math.max(1, Math.round(data.quantidadeAulas ?? 1)),
    };

    const idempotencyKey = buildDeterministicIdempotencyKey('createQuadroHorario', [
      unidadeId,
      data.turmaId,
      data.diaSemana,
      horarioInicio,
      horarioFim,
      ehIntervalo ? 'int' : data.disciplinaId,
      ehIntervalo ? null : data.funcionarioId,
      data.ordemAula,
    ]);

    return await withIdempotency(
      { key: idempotencyKey, unidadeId, userId: user.id, action: 'createQuadroHorario', payload },
      async () => {
        const [inserted] = await db.insert(quadroHorario).values(payload).returning({ id: quadroHorario.id });
        await db.insert(auditLog).values({
          unidadeId,
          usuarioId: user.id,
          tabela: 'quadro_horario',
          acao: 'insert',
          registroId: inserted.id,
        });
        return { success: true as const, id: inserted.id };
      }
    );
  } catch (error: unknown) {
    console.error('Erro ao criar Quadro de Horário:', error);
    return { success: false, error: sanitizeActionError(error, 'Erro ao criar horário.') };
  }
}

export async function getQuadroHorarioTurma(turmaId: string) {
  try {
    const { unidadeId } = await requirePermission('canAccessPedagogico');
    const raw = await db
      .select({
        id: quadroHorario.id,
        disciplinaId: quadroHorario.disciplinaId,
        disciplinaNome: disciplina.nome,
        funcionarioId: quadroHorario.funcionarioId,
        professorNome: pessoa.nomeCompleto,
        diaSemana: quadroHorario.diaSemana,
        ordemAula: quadroHorario.ordemAula,
        horarioInicio: quadroHorario.horarioInicio,
        horarioFim: quadroHorario.horarioFim,
        ehIntervalo: quadroHorario.ehIntervalo,
        rotuloIntervalo: quadroHorario.rotuloIntervalo,
        quantidadeAulas: quadroHorario.quantidadeAulas,
      })
      .from(quadroHorario)
      .leftJoin(disciplina, and(eq(quadroHorario.disciplinaId, disciplina.id), eq(disciplina.unidadeId, unidadeId)))
      .leftJoin(pessoa, eq(quadroHorario.funcionarioId, pessoa.id))
      .where(and(eq(quadroHorario.unidadeId, unidadeId), eq(quadroHorario.turmaId, turmaId)));

    const data = [...raw].sort((a, b) => {
      const diaDiff = (DIAS_SEMANA_ORDEM[a.diaSemana] ?? 99) - (DIAS_SEMANA_ORDEM[b.diaSemana] ?? 99);
      if (diaDiff !== 0) return diaDiff;
      const ordemA = a.ordemAula ?? Number.MAX_SAFE_INTEGER;
      const ordemB = b.ordemAula ?? Number.MAX_SAFE_INTEGER;
      if (ordemA !== ordemB) return ordemA - ordemB;
      return (a.horarioInicio ?? '99:99').localeCompare(b.horarioInicio ?? '99:99');
    });

    return { success: true, data };
  } catch (error: unknown) {
    console.error('Erro ao buscar Quadro de Horário:', error);
    return { success: false, error: sanitizeActionError(error, 'Erro ao buscar quadro de horário.') };
  }
}

export async function getQuadroHorarioProfessor(funcionarioId: string) {
  try {
    const { user, permissions, unidadeId } = await requirePermission('canAccessPedagogico');
    const targetFuncionarioId = permissions.canManagePedagogico ? funcionarioId : user.id;

    const raw = await db
      .select({
        id: quadroHorario.id,
        turmaId: quadroHorario.turmaId,
        turmaNome: turma.nome,
        disciplinaId: quadroHorario.disciplinaId,
        disciplinaNome: disciplina.nome,
        diaSemana: quadroHorario.diaSemana,
        ordemAula: quadroHorario.ordemAula,
        horarioInicio: quadroHorario.horarioInicio,
        horarioFim: quadroHorario.horarioFim,
        quantidadeAulas: quadroHorario.quantidadeAulas,
      })
      .from(quadroHorario)
      .innerJoin(turma, and(eq(quadroHorario.turmaId, turma.id), eq(turma.unidadeId, unidadeId)))
      .leftJoin(disciplina, and(eq(quadroHorario.disciplinaId, disciplina.id), eq(disciplina.unidadeId, unidadeId)))
      .where(
        and(
          eq(quadroHorario.unidadeId, unidadeId),
          eq(quadroHorario.funcionarioId, targetFuncionarioId),
          eq(quadroHorario.ehIntervalo, false)
        )
      );

    const data = [...raw].sort((a, b) => {
      const diaDiff = (DIAS_SEMANA_ORDEM[a.diaSemana] ?? 99) - (DIAS_SEMANA_ORDEM[b.diaSemana] ?? 99);
      if (diaDiff !== 0) return diaDiff;
      const ordemA = a.ordemAula ?? Number.MAX_SAFE_INTEGER;
      const ordemB = b.ordemAula ?? Number.MAX_SAFE_INTEGER;
      if (ordemA !== ordemB) return ordemA - ordemB;
      return (a.horarioInicio ?? '99:99').localeCompare(b.horarioInicio ?? '99:99');
    });

    return { success: true, data };
  } catch (error: unknown) {
    console.error('Erro ao buscar Quadro de Horário do Professor:', error);
    return { success: false, error: sanitizeActionError(error, 'Erro ao buscar quadro de horário do professor.') };
  }
}

export async function removeQuadroHorario(id: string) {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');
    const [removed] = await db
      .delete(quadroHorario)
      .where(and(eq(quadroHorario.id, id), eq(quadroHorario.unidadeId, unidadeId)))
      .returning();

    if (!removed) {
      return { success: false, error: 'Horário não encontrado nesta unidade.' };
    }

    await db.insert(auditLog).values({
      unidadeId,
      usuarioId: user.id,
      tabela: 'quadro_horario',
      acao: 'delete',
      registroId: removed.id,
      dadosAntigos: removed,
    });

    return { success: true };
  } catch (error: unknown) {
    console.error('Erro ao remover Quadro de Horário:', error);
    return { success: false, error: sanitizeActionError(error, 'Erro ao remover horário.') };
  }
}

// --- TURMA ---
export async function createTurma(data: { 
  nome: string; 
  anoLetivoId: string;
  serieId?: string | null; 
  turno: 'manha' | 'tarde' | 'noite' | 'integral'; 
  capacidadeMaxima?: number; 
  situacao?: 'aberta' | 'em_andamento' | 'encerrada' | 'cancelada';
}) {
  try {
    await checkAuth();
    const [inserted] = await db.insert(turma).values({
      ...data,
      situacao: data.situacao || 'aberta',
      serieId: data.serieId || null,
    }).returning({ id: turma.id });
    return { success: true, id: inserted.id };
  } catch (error: any) {
    console.error('Erro ao criar Turma:', error);
    return { success: false, error: error.message };
  }
}

export async function getTurmas() {
  try {
    await checkStaff();
    const data = await db
      .select({
        id: turma.id,
        nome: turma.nome,
        anoLetivoId: turma.anoLetivoId,
        serieId: turma.serieId,
        turno: turma.turno,
        capacidadeMaxima: turma.capacidadeMaxima,
        situacao: turma.situacao,
        salaId: turma.salaId,
        createdAt: turma.createdAt,
        updatedAt: turma.updatedAt,
        qtdAlunos: count(matricula.id)
      })
      .from(turma)
      .leftJoin(matricula, and(
        eq(turma.id, matricula.turmaId),
        eq(matricula.status, 'ativo')
      ))
      .groupBy(turma.id)
      .orderBy(asc(turma.nome));
      
    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar Turmas:', error);
    return { success: false, error: error.message };
  }
}

export async function updateTurma(id: string, data: { 
  nome?: string; 
  anoLetivoId?: string;
  serieId?: string | null; 
  turno?: 'manha' | 'tarde' | 'noite' | 'integral'; 
  capacidadeMaxima?: number; 
  situacao?: 'aberta' | 'em_andamento' | 'encerrada' | 'cancelada';
}) {
  try {
    await checkAuth();
    await db.update(turma).set({ ...data, updatedAt: new Date() }).where(eq(turma.id, id));
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao atualizar Turma:', error);
    return { success: false, error: error.message };
  }
}

// --- TURMA DOCENTE ---
export async function alocarProfessorTurma(data: { turmaId: string; disciplinaId: string; funcionarioId: string; titular?: boolean }) {
  try {
    await checkAuth();
    const [inserted] = await db.insert(turmaDocente).values(data).returning({ id: turmaDocente.id });
    return { success: true, id: inserted.id };
  } catch (error: any) {
    console.error('Erro ao alocar Professor na Turma:', error);
    return { success: false, error: error.message };
  }
}

export async function getProfessoresTurma(turmaId: string) {
  try {
    await checkStaff();
    const data = await db
      .select({
        id: turmaDocente.id,
        turmaId: turmaDocente.turmaId,
        titular: turmaDocente.titular,
        disciplina: {
          id: disciplina.id,
          nome: disciplina.nome,
        },
        professor: {
          id: pessoa.id,
          nomeCompleto: pessoa.nomeCompleto,
        }
      })
      .from(turmaDocente)
      .innerJoin(disciplina, eq(turmaDocente.disciplinaId, disciplina.id))
      .innerJoin(pessoa, eq(turmaDocente.funcionarioId, pessoa.id))
      .where(eq(turmaDocente.turmaId, turmaId));

    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar Professores da Turma:', error);
    return { success: false, error: error.message };
  }
}

export async function removerProfessorTurma(id: string) {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');
    const whereClause = and(
      eq(turmaDocente.id, id),
      ...(unidadeId ? [eq(turmaDocente.unidadeId, unidadeId)] : [])
    );
    await registrarAuditoria({
      unidadeId,
      usuarioId: user.id,
      categoria: 'academico',
      acao: 'delete',
      tabela: 'turma_docente',
      registroId: id,
      motivo: 'Remoção de alocação docente na turma',
      bestEffort: true,
    });
    await db.delete(turmaDocente).where(whereClause);
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao remover Professor da Turma:', error);
    return { success: false, error: error.message };
  }
}

export async function getTodosProfessores() {
  try {
    await checkStaff();
    const data = await db
      .select({
        id: pessoa.id,
        nomeCompleto: pessoa.nomeCompleto,
      })
      .from(pessoa)
      .innerJoin(pessoaClassificacao, eq(pessoa.id, pessoaClassificacao.pessoaId))
      .where(eq(pessoaClassificacao.tipo, 'funcionario'))
      .orderBy(asc(pessoa.nomeCompleto));

    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar Professores:', error);
    return { success: false, error: error.message };
  }
}

// --- EXCLUSÕES AUDITADAS (PEDAGÓGICO) ---

export async function deleteTurma(id: string, motivo: string) {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');
    const whereClause = and(
      eq(turma.id, id),
      ...(unidadeId ? [eq(turma.unidadeId, unidadeId)] : [])
    );
    const [t] = await db.select().from(turma).where(whereClause);
    if (!t) {
      return { success: false, error: 'Turma não encontrada' };
    }
    
    await db.transaction(async (tx) => {
      await tx.update(turma)
        .set({ situacao: 'cancelada', updatedAt: new Date() })
        .where(whereClause);
      await registrarAuditoria(
        {
          unidadeId,
          usuarioId: user.id,
          categoria: 'academico',
          acao: 'update',
          tabela: 'turma',
          registroId: id,
          dadosAntigos: t,
          dadosNovos: { situacao: 'cancelada' },
          motivo: motivo || 'Cancelamento de turma',
        },
        tx
      );
    });
    
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir turma:', error);
    return { success: false, error: 'Não é possível excluir esta turma. Verifique se existem alunos matriculados ou professores alocados.' };
  }
}

export async function deleteDisciplina(id: string, motivo: string) {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');
    const whereClause = and(
      eq(disciplina.id, id),
      ...(unidadeId ? [eq(disciplina.unidadeId, unidadeId)] : [])
    );
    const [d] = await db.select().from(disciplina).where(whereClause);
    if (!d) {
      return { success: false, error: 'Disciplina não encontrada' };
    }
    
    await db.transaction(async (tx) => {
      await tx.update(disciplina)
        .set({ ativo: false, updatedAt: new Date() })
        .where(whereClause);
      await registrarAuditoria(
        {
          unidadeId,
          usuarioId: user.id,
          categoria: 'academico',
          acao: 'update',
          tabela: 'disciplina',
          registroId: id,
          dadosAntigos: d,
          dadosNovos: { ativo: false },
          motivo: motivo || 'Inativação de disciplina',
        },
        tx
      );
    });
    
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir disciplina:', error);
    return { success: false, error: 'Não é possível excluir esta disciplina devido a restrições de integridade.' };
  }
}

// --- SALAS ---
export async function createSala(data: { nome: string; capacidade: number; localizacao?: string; observacoes?: string }) {
  try {
    await checkAuth();
    const [inserted] = await db.insert(sala).values(data).returning({ id: sala.id });
    revalidatePath('/pedagogico');
    return { success: true, id: inserted.id };
  } catch (error: any) {
    console.error('Erro ao criar Sala:', error);
    return { success: false, error: error.message };
  }
}

export async function getSalas() {
  try {
    await checkStaff();
    const data = await db.select().from(sala).where(eq(sala.ativo, true)).orderBy(asc(sala.nome));
    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar Salas:', error);
    return { success: false, error: error.message };
  }
}

export async function updateSala(id: string, data: { nome?: string; capacidade?: number; localizacao?: string; observacoes?: string }) {
  try {
    await checkAuth();
    await db.update(sala).set({ ...data, updatedAt: new Date() }).where(eq(sala.id, id));
    revalidatePath('/pedagogico');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao atualizar Sala:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteSala(id: string, motivo: string) {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');
    const whereClause = and(
      eq(sala.id, id),
      ...(unidadeId ? [eq(sala.unidadeId, unidadeId)] : [])
    );
    const [s] = await db.select().from(sala).where(whereClause);
    if (!s) {
      return { success: false, error: 'Sala não encontrada' };
    }
    
    await db.transaction(async (tx) => {
      await tx.update(sala)
        .set({ ativo: false, updatedAt: new Date() })
        .where(whereClause);
      await registrarAuditoria(
        {
          unidadeId,
          usuarioId: user.id,
          categoria: 'academico',
          acao: 'update',
          tabela: 'sala',
          registroId: id,
          dadosAntigos: s,
          dadosNovos: { ativo: false },
          motivo: motivo || 'Inativação de sala',
        },
        tx
      );
    });
    
    revalidatePath('/pedagogico');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir sala:', error);
    return { success: false, error: 'Não é possível excluir esta sala. Verifique se há turmas vinculadas a ela.' };
  }
}

// --- GRADE CURRICULAR (VERSIONADA POR ANO LETIVO) ---
export async function createGradeCurricular(data: {
  serieId: string;
  disciplinaId: string;
  anoLetivoId?: string | null;
  cargaHorariaSemanal?: number;
  aulasPorSemana?: number;
  obrigatoria?: boolean;
  compoeMedia?: boolean;
  formaAvaliacao?: 'numerica' | 'conceitual' | 'mista' | 'sem_avaliacao' | null;
}) {
  try {
    const { unidadeId } = await requirePermission('canManagePedagogico');
    const [inserted] = await db
      .insert(gradeCurricular)
      .values({
        ...data,
        unidadeId,
        obrigatoria: data.obrigatoria ?? true,
        compoeMedia: data.compoeMedia ?? true,
        formaAvaliacao: data.formaAvaliacao ?? null,
      })
      .returning({ id: gradeCurricular.id });
    revalidatePath('/pedagogico');
    return { success: true, id: inserted.id };
  } catch (error: any) {
    console.error('Erro ao criar Grade Curricular:', error);
    return { success: false, error: error.message };
  }
}

export async function getGradeCurricular(serieId?: string, anoLetivoId?: string) {
  try {
    await checkStaff();
    const query = db
      .select({
        id: gradeCurricular.id,
        anoLetivoId: gradeCurricular.anoLetivoId,
        serieId: gradeCurricular.serieId,
        disciplinaId: gradeCurricular.disciplinaId,
        cargaHorariaSemanal: gradeCurricular.cargaHorariaSemanal,
        aulasPorSemana: gradeCurricular.aulasPorSemana,
        obrigatoria: gradeCurricular.obrigatoria,
        compoeMedia: gradeCurricular.compoeMedia,
        formaAvaliacaoGrade: gradeCurricular.formaAvaliacao,
        formaAvaliacaoDisciplina: disciplina.formaAvaliacao,
        disciplinaNome: disciplina.nome,
        disciplinaSigla: disciplina.sigla,
        tipoBase: disciplina.tipoBase,
        formaAvaliacao: disciplina.formaAvaliacao,
      })
      .from(gradeCurricular)
      .innerJoin(disciplina, eq(gradeCurricular.disciplinaId, disciplina.id));

    const conditions = [];
    if (serieId) conditions.push(eq(gradeCurricular.serieId, serieId));
    if (anoLetivoId) conditions.push(eq(gradeCurricular.anoLetivoId, anoLetivoId));

    if (conditions.length > 0) {
      query.where(conditions.length === 1 ? conditions[0] : and(...conditions));
    }

    const raw = await query.orderBy(asc(disciplina.nome));
    const data = raw.map(row => ({
      ...row,
      formaAvaliacao: row.formaAvaliacaoGrade ?? row.formaAvaliacaoDisciplina ?? row.formaAvaliacao,
    }));
    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar Grade Curricular:', error);
    return { success: false, error: error.message };
  }
}

export async function clonarMatrizCurricular(input: {
  anoOrigemId: string;
  anoDestinoId: string;
  serieId?: string;
  idempotencyKey?: string;
}) {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');

    if (input.anoOrigemId === input.anoDestinoId) {
      return { success: false, error: 'Ano de origem e ano de destino devem ser diferentes.' };
    }

    const effectiveKey =
      input.idempotencyKey ||
      buildDeterministicIdempotencyKey('clonar_matriz', [
        unidadeId,
        input.anoOrigemId,
        input.anoDestinoId,
        input.serieId ?? 'todas',
      ]);

    return await withIdempotency(
      {
        key: effectiveKey,
        unidadeId,
        userId: user.id,
        action: 'clonar_matriz_curricular',
        payload: { ...input, unidadeId },
        ttlSeconds: 300,
      },
      async () => {
        const condOrigem = [
          eq(gradeCurricular.unidadeId, unidadeId),
          eq(gradeCurricular.anoLetivoId, input.anoOrigemId),
        ];
        if (input.serieId) condOrigem.push(eq(gradeCurricular.serieId, input.serieId));

        const condDestino = [
          eq(gradeCurricular.unidadeId, unidadeId),
          eq(gradeCurricular.anoLetivoId, input.anoDestinoId),
        ];
        if (input.serieId) condDestino.push(eq(gradeCurricular.serieId, input.serieId));

        const [origemRows, destinoRows] = await Promise.all([
          db.select().from(gradeCurricular).where(and(...condOrigem)),
          db.select().from(gradeCurricular).where(and(...condDestino)),
        ]);

        const existentesDestino = new Set(
          destinoRows.map(d => `${d.serieId}:${d.disciplinaId}`)
        );

        const paraInserir = origemRows.filter(
          o => !existentesDestino.has(`${o.serieId}:${o.disciplinaId}`)
        );

        if (paraInserir.length > 0) {
          await db.transaction(async (tx) => {
            await tx.insert(gradeCurricular).values(
              paraInserir.map(item => ({
                unidadeId,
                anoLetivoId: input.anoDestinoId,
                serieId: item.serieId,
                disciplinaId: item.disciplinaId,
                cargaHorariaSemanal: item.cargaHorariaSemanal,
                aulasPorSemana: item.aulasPorSemana,
                obrigatoria: item.obrigatoria,
                compoeMedia: item.compoeMedia,
                formaAvaliacao: item.formaAvaliacao,
              }))
            );

            await tx.insert(auditLog).values({
              unidadeId,
              usuarioId: user.id,
              acao: 'insert',
              tabela: 'grade_curricular',
              registroId: input.anoDestinoId,
              motivo: `Clonagem de matriz curricular (${paraInserir.length} item(ns)) a partir do ano letivo ${input.anoOrigemId}`,
            });
          });
        }

        revalidatePath('/pedagogico');
        return {
          success: true,
          clonados: paraInserir.length,
          ignorados: origemRows.length - paraInserir.length,
        };
      }
    );
  } catch (error: any) {
    console.error('Erro ao clonar matriz curricular:', error);
    return { success: false, error: error?.message || 'Erro ao clonar matriz curricular.' };
  }
}

export async function updateGradeCurricular(
  id: string,
  data: {
    cargaHorariaSemanal?: number;
    aulasPorSemana?: number;
    obrigatoria?: boolean;
    compoeMedia?: boolean;
    formaAvaliacao?: 'numerica' | 'conceitual' | 'mista' | 'sem_avaliacao' | null;
  }
) {
  try {
    await checkAuth();
    await db.update(gradeCurricular).set({ ...data, updatedAt: new Date() }).where(eq(gradeCurricular.id, id));
    revalidatePath('/pedagogico');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao atualizar Grade Curricular:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteGradeCurricular(id: string, motivo: string) {
  try {
    const user = await checkAuth();
    const [gc] = await db.select().from(gradeCurricular).where(eq(gradeCurricular.id, id));
    if (!gc) {
      return { success: false, error: 'Item de grade curricular não encontrado' };
    }
    
    await db.transaction(async (tx) => {
      await tx.delete(gradeCurricular).where(eq(gradeCurricular.id, id));
      await tx.insert(auditLog).values({
        usuarioId: user.id === '00000000-0000-0000-0000-000000000000' ? null : user.id,
        acao: 'delete',
        tabela: 'grade_curricular',
        registroId: id,
        dadosAntigos: gc,
        motivo,
      });
    });
    
    revalidatePath('/pedagogico');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir item de grade curricular:', error);
    return { success: false, error: error.message };
  }
}

export async function getAlunosMatriculadosTurma(turmaId: string) {
  try {
    await checkStaff();
    const alunos = await db
      .select({
        alunoId: pessoa.id,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
        matriculaId: matricula.id,
        numeroMatricula: matricula.numeroMatricula,
        status: matricula.status,
      })
      .from(matricula)
      .innerJoin(pessoa, eq(matricula.alunoId, pessoa.id))
      .where(and(eq(matricula.turmaId, turmaId), eq(matricula.status, 'ativo')))
      .orderBy(pessoa.nomeCompleto);

    return { success: true, data: alunos };
  } catch (error: any) {
    console.error('Erro ao buscar alunos da turma:', error);
    return { success: false, error: error.message };
  }
}

export async function validarQuadroHorarioTurma(turmaId: string) {
  try {
    const { unidadeId } = await requirePermission('canManagePedagogico');

    if (!UUID_REGEX.test(turmaId)) {
      return { success: false, error: 'Identificador de turma inválido.' };
    }

    const [turmaAlvo] = await db
      .select({
        id: turma.id,
        nome: turma.nome,
        serieId: turma.serieId,
        anoLetivoId: turma.anoLetivoId,
      })
      .from(turma)
      .where(and(eq(turma.id, turmaId), eq(turma.unidadeId, unidadeId)))
      .limit(1);

    if (!turmaAlvo) {
      return { success: false, error: 'Turma não encontrada.' };
    }

    const rawSlots = await db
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
          eq(turma.anoLetivoId, turmaAlvo.anoLetivoId),
          inArray(turma.situacao, ['aberta', 'em_andamento'])
        )
      );

    const allSlots: HorarioSlot[] = rawSlots.map((s) => ({
      id: s.id,
      turmaId: s.turmaId,
      turmaNome: s.turmaNome,
      disciplinaId: s.disciplinaId,
      disciplinaNome: s.disciplinaNome,
      funcionarioId: s.funcionarioId,
      professorNome: s.professorNome,
      diaSemana: s.diaSemana,
      horarioInicio: s.horarioInicio,
      horarioFim: s.horarioFim,
      ehIntervalo: s.ehIntervalo,
      quantidadeAulas: s.quantidadeAulas,
    }));

    const { conflitosProfessor: allProf, conflitosTurma: allTurma } =
      detectarConflitosHorario(allSlots);

    const conflitosProfessor = allProf.filter(
      (c) => c.slotA.turmaId === turmaId || c.slotB.turmaId === turmaId
    );
    const conflitosTurma = allTurma.filter((c) => c.turmaId === turmaId);

    const turmaSlots = allSlots.filter((s) => s.turmaId === turmaId);

    let gradePrevista: Array<{ disciplinaId: string; disciplinaNome: string; aulasPorSemana: number }> = [];
    if (turmaAlvo.serieId) {
      let gradeRows = await db
        .select({
          disciplinaId: gradeCurricular.disciplinaId,
          disciplinaNome: disciplina.nome,
          aulasPorSemana: gradeCurricular.aulasPorSemana,
        })
        .from(gradeCurricular)
        .innerJoin(disciplina, and(eq(gradeCurricular.disciplinaId, disciplina.id), eq(disciplina.unidadeId, unidadeId)))
        .where(
          and(
            eq(gradeCurricular.unidadeId, unidadeId),
            eq(gradeCurricular.serieId, turmaAlvo.serieId),
            eq(gradeCurricular.anoLetivoId, turmaAlvo.anoLetivoId)
          )
        );

      if (gradeRows.length === 0) {
        gradeRows = await db
          .select({
            disciplinaId: gradeCurricular.disciplinaId,
            disciplinaNome: disciplina.nome,
            aulasPorSemana: gradeCurricular.aulasPorSemana,
          })
          .from(gradeCurricular)
          .innerJoin(disciplina, and(eq(gradeCurricular.disciplinaId, disciplina.id), eq(disciplina.unidadeId, unidadeId)))
          .where(
            and(
              eq(gradeCurricular.unidadeId, unidadeId),
              eq(gradeCurricular.serieId, turmaAlvo.serieId),
              isNull(gradeCurricular.anoLetivoId)
            )
          );
      }

      gradePrevista = gradeRows;
    }

    const divergenciasCarga = compararCargaComGrade(turmaSlots, gradePrevista);

    return {
      success: true,
      data: {
        conflitosProfessor,
        conflitosTurma,
        divergenciasCarga,
      },
    };
  } catch (error: unknown) {
    console.error('Erro ao validar Quadro de Horário:', error);
    return { success: false, error: sanitizeActionError(error, 'Erro ao validar quadro de horário.') };
  }
}

