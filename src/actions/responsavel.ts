'use server';

import { db } from '@/db';
import { 
  vinculoResponsavelAluno, 
  muralAviso, 
  avisoCiente, 
  pessoa, 
  pessoaClassificacao,
  matricula,
  turma,
  serie,
  diarioClasse,
  quadroHorario,
  disciplina,
  nota,
  frequenciaAluno,
  ocorrenciaAluno,
  periodoAvaliativo,
  auditLog,
  avaliacao,
  contato
} from '@/db/schema';
import { eq, and, desc, inArray, ilike } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { revalidatePath } from 'next/cache';
import { requirePermission, requireUser, requirePortalAccess } from '@/lib/auth/guards';
import { getUserPermissions } from '@/lib/auth/rbac';
import { arredondarNotaEscolar, centesimosParaNota } from '@/lib/utils/pedagogico';
import { sanitizeText } from '@/lib/security/sanitize';
import { withIdempotency, buildDeterministicIdempotencyKey } from '@/lib/security/idempotency';

// Alias para evitar colisões nos joins de pessoa
const pessoaAluno = alias(pessoa, 'pessoa_aluno');

async function checkAuth() {
  const { user, unidadeId } = await requirePermission('canAccessSecretaria');
  return { user, unidadeId };
}

export async function getResponsaveisList() {
  try {
    await checkAuth();
    const responsaveis = await db
      .select({
        id: pessoa.id,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
      })
      .from(pessoa)
      .innerJoin(pessoaClassificacao, and(
        eq(pessoaClassificacao.pessoaId, pessoa.id),
        eq(pessoaClassificacao.tipo, 'responsavel')
      ))
      .orderBy(pessoa.nomeCompleto);

    return responsaveis;
  } catch (error) {
    console.error('Erro ao buscar lista de responsáveis:', error);
    return [];
  }
}

export async function getLoggedResponsavelId() {
  try {
    const user = await requireUser();
    const userEmail = user.email;
    if (!userEmail) {
      return { success: false, error: 'User has no email' };
    }

    // Busca contato do tipo email
    const [emailContato] = await db
      .select({ pessoaId: contato.pessoaId })
      .from(contato)
      .where(and(eq(contato.tipo, 'email'), ilike(contato.valor, userEmail.trim())));

    if (!emailContato) {
      // Se não encontrar o contato, tenta ver se o ID é o mesmo
      const [directPessoa] = await db
        .select({ id: pessoa.id })
        .from(pessoa)
        .where(eq(pessoa.id, user.id));

      if (directPessoa) {
        return { success: true, id: directPessoa.id };
      }

      return { success: false, error: `Contato de email não cadastrado no sistema para o email: ${userEmail}` };
    }

    return { success: true, id: emailContato.pessoaId };
  } catch (error: any) {
    console.error('Erro ao resolver responsável logado:', error);
    return { success: false, error: error.message };
  }
}

// --- GESTÃO DE VÍNCULOS (SECRETARIA) ---

export async function vincularResponsavel(data: {
  responsavelId: string;
  alunoId: string;
  grauParentesco: string;
  responsavelFinanceiro: boolean;
  autorizadoRetirada: boolean;
}) {
  try {
    await checkAuth();
    
    // Validar se as pessoas existem e têm as classificações corretas
    const respClass = await db.select()
      .from(pessoaClassificacao)
      .where(and(eq(pessoaClassificacao.pessoaId, data.responsavelId), eq(pessoaClassificacao.tipo, 'responsavel')));
    if (respClass.length === 0) {
      throw new Error('Pessoa selecionada não possui a classificação de Responsável');
    }
    
    const alunoClass = await db.select()
      .from(pessoaClassificacao)
      .where(and(eq(pessoaClassificacao.pessoaId, data.alunoId), eq(pessoaClassificacao.tipo, 'aluno')));
    if (alunoClass.length === 0) {
      throw new Error('Pessoa selecionada não possui a classificação de Aluno');
    }

    const [vinculo] = await db.insert(vinculoResponsavelAluno)
      .values({
        responsavelId: data.responsavelId,
        alunoId: data.alunoId,
        grauParentesco: data.grauParentesco,
        responsavelFinanceiro: data.responsavelFinanceiro,
        autorizadoRetirada: data.autorizadoRetirada,
      })
      .returning();

    revalidatePath('/secretaria');
    return { success: true, data: vinculo };
  } catch (error: any) {
    console.error('Erro ao vincular responsável:', error);
    return { success: false, error: error.message || 'Erro ao vincular responsável' };
  }
}

export async function getVinculosAluno(alunoId: string) {
  try {
    await requirePortalAccess(alunoId);
    const vinculos = await db
      .select({
        id: vinculoResponsavelAluno.id,
        responsavelId: vinculoResponsavelAluno.responsavelId,
        alunoId: vinculoResponsavelAluno.alunoId,
        grauParentesco: vinculoResponsavelAluno.grauParentesco,
        responsavelFinanceiro: vinculoResponsavelAluno.responsavelFinanceiro,
        autorizadoRetirada: vinculoResponsavelAluno.autorizadoRetirada,
        nomeResponsavel: pessoa.nomeCompleto,
        cpfResponsavel: pessoa.cpf,
      })
      .from(vinculoResponsavelAluno)
      .innerJoin(pessoa, eq(vinculoResponsavelAluno.responsavelId, pessoa.id))
      .where(eq(vinculoResponsavelAluno.alunoId, alunoId));

    return { success: true, data: vinculos };
  } catch (error: any) {
    console.error('Erro ao buscar vínculos do aluno:', error);
    return { success: false, error: error.message || 'Erro ao buscar vínculos' };
  }
}

export async function removerVinculo(vinculoId: string, justificativa: string) {
  try {
    const { user, unidadeId } = await checkAuth();
    if (!justificativa || justificativa.trim() === '') {
      throw new Error('Justificativa de auditoria é obrigatória');
    }

    const [vinculoExistente] = await db.select()
      .from(vinculoResponsavelAluno)
      .where(eq(vinculoResponsavelAluno.id, vinculoId));

    if (!vinculoExistente) {
      throw new Error('Vínculo não encontrado');
    }

    await db.transaction(async (tx) => {
      // Exclui o vínculo
      await tx.delete(vinculoResponsavelAluno).where(eq(vinculoResponsavelAluno.id, vinculoId));

      // Salva no log de auditoria
      await tx.insert(auditLog).values({
        unidadeId,
        usuarioId: user.id === '00000000-0000-0000-0000-000000000000' ? null : user.id,
        acao: 'delete',
        tabela: 'vinculo_responsavel_aluno',
        registroId: vinculoId,
        dadosAntigos: vinculoExistente,
        motivo: justificativa,
      });
    });

    revalidatePath('/secretaria');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao remover vínculo:', error);
    return { success: false, error: error.message || 'Erro ao remover vínculo' };
  }
}

// --- GESTÃO DO MURAL (SECRETARIA) ---

export async function createAviso(data: {
  titulo: string;
  conteudo: string;
  destinatarioTipo: 'geral' | 'turma' | 'serie' | 'individual';
  turmaId?: string;
  serieId?: string;
  alunoId?: string;
}) {
  try {
    const { user, unidadeId } = await checkAuth();
    
    // Sanitização anti-XSS + bloqueio de links externos para mitigar phishing/injeção
    const sanitizarTexto = (txt: string, allowNewlines: boolean, maxLength: number) => {
      let cleaned = sanitizeText(txt, { allowNewlines, maxLength });
      cleaned = cleaned.replace(/https?:\/\/[^\s]+/g, '[conteúdo restrito]');
      cleaned = cleaned.replace(/www\.[^\s]+/g, '[conteúdo restrito]');
      return cleaned;
    };

    const tituloSanitizado = sanitizarTexto(data.titulo, false, 255);
    const conteudoSanitizado = sanitizarTexto(data.conteudo, true, 5000);

    const [aviso] = await db.insert(muralAviso)
      .values({
        unidadeId,
        titulo: tituloSanitizado,
        conteudo: conteudoSanitizado,
        destinatarioTipo: data.destinatarioTipo,
        turmaId: data.turmaId || null,
        serieId: data.serieId || null,
        alunoId: data.alunoId || null,
        criadoPorId: user.id,
      })
      .returning();

    revalidatePath('/secretaria');
    revalidatePath('/responsavel');
    return { success: true, data: aviso };
  } catch (error: any) {
    console.error('Erro ao criar aviso:', error);
    return { success: false, error: error.message || 'Erro ao criar aviso' };
  }
}

export async function getAvisosAdmin() {
  try {
    await checkAuth();
    const avisos = await db
      .select({
        id: muralAviso.id,
        titulo: muralAviso.titulo,
        conteudo: muralAviso.conteudo,
        dataPublicacao: muralAviso.dataPublicacao,
        destinatarioTipo: muralAviso.destinatarioTipo,
        turmaId: muralAviso.turmaId,
        serieId: muralAviso.serieId,
        alunoId: muralAviso.alunoId,
        criadoPorNome: pessoa.nomeCompleto,
        turmaNome: turma.nome,
        serieNome: serie.nome,
        alunoNome: pessoaAluno.nomeCompleto,
      })
      .from(muralAviso)
      .innerJoin(pessoa, eq(muralAviso.criadoPorId, pessoa.id))
      .leftJoin(turma, eq(muralAviso.turmaId, turma.id))
      .leftJoin(serie, eq(muralAviso.serieId, serie.id))
      .leftJoin(pessoaAluno, eq(muralAviso.alunoId, pessoaAluno.id))
      .orderBy(desc(muralAviso.dataPublicacao));

    return { success: true, data: avisos };
  } catch (error: any) {
    console.error('Erro ao buscar avisos (admin):', error);
    return { success: false, error: error.message || 'Erro ao buscar avisos' };
  }
}

export async function deleteAviso(avisoId: string, justificativa: string) {
  try {
    const { user, unidadeId } = await checkAuth();
    if (!justificativa || justificativa.trim() === '') {
      throw new Error('Justificativa de auditoria é obrigatória');
    }

    const [avisoExistente] = await db.select()
      .from(muralAviso)
      .where(eq(muralAviso.id, avisoId));

    if (!avisoExistente) {
      throw new Error('Aviso não encontrado');
    }

    await db.transaction(async (tx) => {
      // Exclui cientes vinculados primeiro
      await tx.delete(avisoCiente).where(eq(avisoCiente.avisoId, avisoId));
      
      // Exclui o aviso
      await tx.delete(muralAviso).where(eq(muralAviso.id, avisoId));

      // Salva no log de auditoria
      await tx.insert(auditLog).values({
        unidadeId,
        usuarioId: user.id === '00000000-0000-0000-0000-000000000000' ? null : user.id,
        acao: 'delete',
        tabela: 'mural_aviso',
        registroId: avisoId,
        dadosAntigos: avisoExistente,
        motivo: justificativa,
      });
    });

    revalidatePath('/secretaria');
    revalidatePath('/responsavel');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir aviso:', error);
    return { success: false, error: error.message || 'Erro ao excluir aviso' };
  }
}

export async function getAvisoEstatisticas(avisoId: string) {
  try {
    await checkAuth();

    // Busca os cientes vinculando nome do responsável e do aluno
    const cientes = await db
      .select({
        id: avisoCiente.id,
        cienteEm: avisoCiente.cienteEm,
        responsavelNome: pessoa.nomeCompleto,
        alunoNome: pessoaAluno.nomeCompleto,
      })
      .from(avisoCiente)
      .innerJoin(pessoa, eq(avisoCiente.responsavelId, pessoa.id))
      .innerJoin(pessoaAluno, eq(avisoCiente.alunoId, pessoaAluno.id))
      .where(eq(avisoCiente.avisoId, avisoId));

    return { success: true, data: cientes };
  } catch (error: any) {
    console.error('Erro ao buscar estatísticas do aviso:', error);
    return { success: false, error: error.message || 'Erro ao buscar estatísticas' };
  }
}

// --- PORTAL DO RESPONSÁVEL (CONSULTA) ---

export async function getFilhosVinculados(responsavelId: string) {
  try {
    const user = await requireUser();
    const permissions = await getUserPermissions(user.id, user.email);
    if (permissions.situacao && permissions.situacao !== 'ativo') {
      throw new Error('Forbidden');
    }
    if (user.id !== responsavelId) {
      if (!permissions.isAdmin && !permissions.canAccessSecretaria && !permissions.canAccessPedagogico) {
        throw new Error('Forbidden');
      }
    }
    const filhos = await db
      .select({
        vinculoId: vinculoResponsavelAluno.id,
        grauParentesco: vinculoResponsavelAluno.grauParentesco,
        responsavelFinanceiro: vinculoResponsavelAluno.responsavelFinanceiro,
        autorizadoRetirada: vinculoResponsavelAluno.autorizadoRetirada,
        alunoId: pessoa.id,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
        ra: matricula.numeroMatricula,
        turmaId: turma.id,
        turmaNome: turma.nome,
        serieNome: serie.nome,
        anoLetivoId: matricula.anoLetivoId,
        matriculaId: matricula.id,
      })
      .from(vinculoResponsavelAluno)
      .innerJoin(pessoa, eq(vinculoResponsavelAluno.alunoId, pessoa.id))
      .leftJoin(matricula, and(eq(matricula.alunoId, pessoa.id), eq(matricula.status, 'ativo')))
      .leftJoin(turma, eq(matricula.turmaId, turma.id))
      .leftJoin(serie, eq(turma.serieId, serie.id))
      .where(eq(vinculoResponsavelAluno.responsavelId, responsavelId));

    return { success: true, data: filhos };
  } catch (error: any) {
    console.error('Erro ao buscar filhos vinculados:', error);
    return { success: false, error: error.message || 'Erro ao buscar filhos vinculados' };
  }
}

export async function getBoletimEHorarioFilho(alunoId: string, matriculaId: string, _turmaId: string) {
  try {
    const { unidadeId } = await requirePortalAccess(alunoId);

    // Derivar turmaId da matrícula real no servidor (evita IDOR por turmaId/matriculaId forjado)
    const [matRow] = await db
      .select({ id: matricula.id, turmaId: matricula.turmaId })
      .from(matricula)
      .where(
        and(
          eq(matricula.id, matriculaId),
          eq(matricula.alunoId, alunoId),
          ...(unidadeId ? [eq(matricula.unidadeId, unidadeId)] : [])
        )
      )
      .limit(1);

    if (!matRow) {
      return { success: false, error: 'Forbidden' };
    }

    const safeTurmaId = matRow.turmaId;

    // 1. Ocorrências
    const ocorrencias = await db
      .select()
      .from(ocorrenciaAluno)
      .where(eq(ocorrenciaAluno.alunoId, alunoId))
      .orderBy(desc(ocorrenciaAluno.data));

    // 2. Quadro de horários (aulas tempo a tempo + intervalos + professor, sem sala)
    const horariosRaw = await db
      .select({
        id: quadroHorario.id,
        diaSemana: quadroHorario.diaSemana,
        ordemAula: quadroHorario.ordemAula,
        horarioInicio: quadroHorario.horarioInicio,
        horarioFim: quadroHorario.horarioFim,
        ehIntervalo: quadroHorario.ehIntervalo,
        rotuloIntervalo: quadroHorario.rotuloIntervalo,
        quantidadeAulas: quadroHorario.quantidadeAulas,
        disciplinaNome: disciplina.nome,
        disciplinaSigla: disciplina.sigla,
        professorNome: pessoa.nomeCompleto,
      })
      .from(quadroHorario)
      .leftJoin(disciplina, eq(quadroHorario.disciplinaId, disciplina.id))
      .leftJoin(pessoa, eq(quadroHorario.funcionarioId, pessoa.id))
      .where(eq(quadroHorario.turmaId, safeTurmaId));

    const horários = [...horariosRaw].sort((a, b) => {
      const ordemA = a.ordemAula ?? Number.MAX_SAFE_INTEGER;
      const ordemB = b.ordemAula ?? Number.MAX_SAFE_INTEGER;
      if (ordemA !== ordemB) return ordemA - ordemB;
      return (a.horarioInicio ?? '99:99').localeCompare(b.horarioInicio ?? '99:99');
    });

    // 3. Notas e frequências
    const avs = await db.select({
      id: avaliacao.id,
      descricao: avaliacao.descricao,
      peso: avaliacao.peso,
      disciplinaId: avaliacao.disciplinaId,
      disciplinaNome: disciplina.nome,
      formaAvaliacao: disciplina.formaAvaliacao,
      periodoId: avaliacao.periodoAvaliativoId,
      periodoNome: periodoAvaliativo.nome,
      ehRecuperacao: avaliacao.ehRecuperacao,
      ehRecuperacaoFinal: avaliacao.ehRecuperacaoFinal,
    })
    .from(avaliacao)
    .innerJoin(disciplina, eq(avaliacao.disciplinaId, disciplina.id))
    .innerJoin(periodoAvaliativo, eq(avaliacao.periodoAvaliativoId, periodoAvaliativo.id))
    .where(eq(avaliacao.turmaId, safeTurmaId));

    const avIds = avs.map(a => a.id);
    let notas: any[] = [];
    if (avIds.length > 0) {
      notas = await db.select().from(nota).where(eq(nota.matriculaId, matriculaId));
      notas = notas.filter(n => avIds.includes(n.avaliacaoId));
    }

    const diarios = await db.select().from(diarioClasse).where(eq(diarioClasse.turmaId, safeTurmaId));
    const diarioIds = diarios.map(d => d.id);
    let frequencias: any[] = [];
    if (diarioIds.length > 0) {
      frequencias = await db.select().from(frequenciaAluno).where(eq(frequenciaAluno.matriculaId, matriculaId));
      frequencias = frequencias.filter(f => diarioIds.includes(f.diarioClasseId));
    }

    const disciplinasSet = new Set(avs.map(a => a.disciplinaId));
    const boletim: any[] = [];

    for (const discId of disciplinasSet) {
      const avsDisc = avs.filter(a => a.disciplinaId === discId);
      const notasDisc = notas.filter(n => avsDisc.map(a => a.id).includes(n.avaliacaoId));
      const discNome = avsDisc[0]?.disciplinaNome || 'Disciplina';

      const diariosDisc = diarios.filter(d => d.disciplinaId === discId);
      const freqDisc = frequencias.filter(f => diariosDisc.map(d => d.id).includes(f.diarioClasseId));
      const totalFaltas = freqDisc.filter(f => !f.presente).length;
      const totalAulas = freqDisc.length;
      const presencaPerc = totalAulas > 0 ? Math.round(((totalAulas - totalFaltas) / totalAulas) * 100) : 100;

      const periodosMap: Record<string, { soma: number; qtd: number; conceito: string | null }> = {};
      avsDisc.forEach(av => {
        const n = notasDisc.find(n => n.avaliacaoId === av.id);
        const valorNota = n ? centesimosParaNota(n.valor) : null;
        if (valorNota !== null) {
          if (!periodosMap[av.periodoNome]) {
            periodosMap[av.periodoNome] = { soma: 0, qtd: 0, conceito: null };
          }
          periodosMap[av.periodoNome].soma += valorNota;
          periodosMap[av.periodoNome].qtd += 1;
        } else if (n?.observacao && String(n.observacao).trim().length > 0) {
          if (!periodosMap[av.periodoNome]) {
            periodosMap[av.periodoNome] = { soma: 0, qtd: 0, conceito: null };
          }
          periodosMap[av.periodoNome].conceito = String(n.observacao).trim();
        }
      });

      const mediasPeriodo = Object.keys(periodosMap).map(periodoNome => {
        const p = periodosMap[periodoNome];
        return {
          periodo: periodoNome,
          media: p.qtd > 0 ? (arredondarNotaEscolar(p.soma / p.qtd) ?? 0) : null,
          conceito: p.conceito,
        };
      });

      const mediasNumericas = mediasPeriodo.filter((m): m is { periodo: string; media: number; conceito: string | null } => m.media !== null);
      const mediaFinal = mediasNumericas.length > 0
        ? (arredondarNotaEscolar(mediasNumericas.reduce((acc, m) => acc + m.media, 0) / mediasNumericas.length) ?? 0)
        : null;

      boletim.push({
        disciplinaId: discId,
        disciplinaNome: discNome,
        formaAvaliacao: avsDisc[0]?.formaAvaliacao ?? 'numerica',
        mediasPeriodo,
        mediaFinal,
        totalFaltas,
        presencaPerc
      });
    }

    return {
      success: true,
      data: {
        ocorrencias,
        horarios: horários,
        boletim
      }
    };
  } catch (error: any) {
    console.error('Erro ao buscar boletim do filho:', error);
    return { success: false, error: error.message || 'Erro ao carregar dados pedagógicos' };
  }
}

export async function getMuralAvisosResponsavel(responsavelId: string, alunoId: string) {
  try {
    const { user, permissions } = await requirePortalAccess(alunoId);
    if (
      user.id !== responsavelId &&
      !permissions.isAdmin &&
      !permissions.canAccessSecretaria &&
      !permissions.canAccessPedagogico
    ) {
      throw new Error('Forbidden');
    }
    // 1. Achar a turma e a série atual do aluno
    const [mat] = await db
      .select({
        turmaId: matricula.turmaId,
        anoLetivoId: matricula.anoLetivoId,
        serieId: turma.serieId,
      })
      .from(matricula)
      .innerJoin(turma, eq(matricula.turmaId, turma.id))
      .where(and(eq(matricula.alunoId, alunoId), eq(matricula.status, 'ativo')));

    if (!mat) {
      // Se o aluno não estiver matriculado em turma ativa, apenas busca avisos gerais
      const avisosGerais = await db
        .select({
          id: muralAviso.id,
          titulo: muralAviso.titulo,
          conteudo: muralAviso.conteudo,
          dataPublicacao: muralAviso.dataPublicacao,
          destinatarioTipo: muralAviso.destinatarioTipo,
        })
        .from(muralAviso)
        .where(eq(muralAviso.destinatarioTipo, 'geral'))
        .orderBy(desc(muralAviso.dataPublicacao));

      const cientes = await db
        .select()
        .from(avisoCiente)
        .where(and(eq(avisoCiente.responsavelId, responsavelId), eq(avisoCiente.alunoId, alunoId)));

      const cientesIds = cientes.map(c => c.avisoId);

      const data = avisosGerais.map(av => ({
        ...av,
        ciente: cientesIds.includes(av.id),
        cienteEm: cientes.find(c => c.avisoId === av.id)?.cienteEm || null,
      }));

      return { success: true, data };
    }

    // 2. Busca avisos
    const avisos = await db
      .select({
        id: muralAviso.id,
        titulo: muralAviso.titulo,
        conteudo: muralAviso.conteudo,
        dataPublicacao: muralAviso.dataPublicacao,
        destinatarioTipo: muralAviso.destinatarioTipo,
        turmaId: muralAviso.turmaId,
        serieId: muralAviso.serieId,
        alunoId: muralAviso.alunoId,
      })
      .from(muralAviso)
      .where(
        inArray(muralAviso.destinatarioTipo, ['geral', 'turma', 'serie', 'individual'])
      )
      .orderBy(desc(muralAviso.dataPublicacao));

    // Filtra no código para evitar queries complexas
    const avisosFiltrados = avisos.filter(av => {
      if (av.destinatarioTipo === 'geral') return true;
      if (av.destinatarioTipo === 'turma' && av.turmaId === mat.turmaId) return true;
      if (av.destinatarioTipo === 'serie' && av.serieId === mat.serieId) return true;
      if (av.destinatarioTipo === 'individual' && av.alunoId === alunoId) return true;
      return false;
    });

    // 3. Busca cientes
    const cientes = await db
      .select()
      .from(avisoCiente)
      .where(and(eq(avisoCiente.responsavelId, responsavelId), eq(avisoCiente.alunoId, alunoId)));

    const cientesIds = cientes.map(c => c.avisoId);

    const data = avisosFiltrados.map(av => ({
      ...av,
      ciente: cientesIds.includes(av.id),
      cienteEm: cientes.find(c => c.avisoId === av.id)?.cienteEm || null,
    }));

    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar avisos para responsável:', error);
    return { success: false, error: error.message || 'Erro ao carregar mural de avisos' };
  }
}

export async function marcarCienteAviso(avisoId: string, responsavelId: string, alunoId: string) {
  try {
    const { user, permissions, unidadeId } = await requirePortalAccess(alunoId);
    if (
      user.id !== responsavelId &&
      !permissions.isAdmin &&
      !permissions.canAccessSecretaria
    ) {
      throw new Error('Forbidden');
    }

    const idemKey = buildDeterministicIdempotencyKey('ciente_aviso', [avisoId, responsavelId, alunoId]);

    return await withIdempotency(
      {
        key: idemKey,
        unidadeId,
        userId: user.id,
        action: 'marcar_ciente_aviso',
        payload: { avisoId, responsavelId, alunoId },
        ttlSeconds: 3600,
      },
      async () => {
        // Evita duplicados
        const [existente] = await db
          .select()
          .from(avisoCiente)
          .where(
            and(
              eq(avisoCiente.avisoId, avisoId),
              eq(avisoCiente.responsavelId, responsavelId),
              eq(avisoCiente.alunoId, alunoId)
            )
          );

        if (existente) {
          return { success: true, data: existente, error: undefined };
        }

        const [ciente] = await db
          .insert(avisoCiente)
          .values({
            avisoId,
            responsavelId,
            alunoId,
          })
          .returning();

        revalidatePath('/responsavel');
        revalidatePath('/secretaria');
        return { success: true, data: ciente, error: undefined };
      }
    );
  } catch (error: any) {
    console.error('Erro ao marcar ciente:', error);
    return { success: false, error: error.message || 'Erro ao marcar ciente' };
  }
}
