'use server';

import { db } from '@/db';
import { 
  periodoAvaliativo, 
  avaliacao, 
  nota, 
  diarioClasse, 
  frequenciaAluno,
  turma,
  disciplina,
  pessoa,
  matricula,
  anoLetivo,
  auditLog
} from '@/db/schema';
import { eq, and, desc, gte, lte, inArray } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { requirePermission } from '@/lib/auth/guards';
import { sanitizeText } from '@/lib/security/sanitize';
import {
  arredondarNotaEscolar,
  calcularResumoAnualDisciplina,
  centesimosParaNota,
  notaParaCentesimos,
  parseNotaEscolar,
  type ResultadoPeriodo,
} from '@/lib/utils/pedagogico';

const TIPOS_AVALIACAO_VALIDOS = new Set([
  'prova',
  'trabalho',
  'seminario',
  'recuperacao',
  'participacao',
  'outro',
]);

async function checkAuth() {
  const { user } = await requirePermission('canAccessPedagogico');
  return user;
}

// --- PERÍODO AVALIATIVO ---

export async function getPeriodosAvaliativos(anoLetivoId?: string) {
  try {
    const { permissions } = await requirePermission('canAccessPedagogico');
    let query = db.select().from(periodoAvaliativo);
    if (anoLetivoId) {
      query = query.where(eq(periodoAvaliativo.anoLetivoId, anoLetivoId)) as any;
    }
    let periodos = await query.orderBy(periodoAvaliativo.numero);

    if (periodos.length === 0 && anoLetivoId && permissions.canManagePedagogico) {
      const anoRes = await db.select().from(anoLetivo).where(eq(anoLetivo.id, anoLetivoId));
      if (anoRes.length > 0) {
        const anoObj = anoRes[0];
        const anoInt = anoObj.ano;
        
        const bimestres = [
          {
            anoLetivoId,
            nome: '1º Bimestre',
            numero: 1,
            dataInicio: new Date(`${anoInt}-02-01`),
            dataFim: new Date(`${anoInt}-04-30`),
            tipo: 'bimestre' as const,
          },
          {
            anoLetivoId,
            nome: '2º Bimestre',
            numero: 2,
            dataInicio: new Date(`${anoInt}-05-01`),
            dataFim: new Date(`${anoInt}-07-15`),
            tipo: 'bimestre' as const,
          },
          {
            anoLetivoId,
            nome: '3º Bimestre',
            numero: 3,
            dataInicio: new Date(`${anoInt}-08-01`),
            dataFim: new Date(`${anoInt}-09-30`),
            tipo: 'bimestre' as const,
          },
          {
            anoLetivoId,
            nome: '4º Bimestre',
            numero: 4,
            dataInicio: new Date(`${anoInt}-10-01`),
            dataFim: new Date(`${anoInt}-12-15`),
            tipo: 'bimestre' as const,
          },
        ];
        
        await db.insert(periodoAvaliativo).values(bimestres);
        periodos = await db.select().from(periodoAvaliativo).where(eq(periodoAvaliativo.anoLetivoId, anoLetivoId)).orderBy(periodoAvaliativo.numero);
      }
    }
    return periodos;
  } catch (error) {
    console.error('Erro ao buscar períodos avaliativos:', error);
    return [];
  }
}

export async function createPeriodoAvaliativo(data: {
  anoLetivoId: string;
  nome: string;
  numero: number;
  dataInicio: Date;
  dataFim: Date;
  tipo: 'bimestre' | 'trimestre' | 'semestre' | 'modulo';
}) {
  try {
    const { unidadeId } = await requirePermission('canManagePedagogico');
    const novoPeriodo = await db.insert(periodoAvaliativo).values({ ...data, unidadeId }).returning();
    revalidatePath('/pedagogico/avaliacoes');
    return { success: true, periodo: novoPeriodo[0] };
  } catch (error) {
    console.error('Erro ao criar período avaliativo:', error);
    return { success: false, error: 'Erro ao criar período avaliativo' };
  }
}

export async function configurarPeriodosAnoLetivo(input: {
  anoLetivoId: string;
  tipo: 'bimestre' | 'trimestre' | 'semestre' | 'modulo';
  periodos: Array<{ numero: number; nome: string; dataInicio: Date; dataFim: Date }>;
}) {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');
    if (!input.periodos || input.periodos.length === 0) {
      return { success: false, error: 'Informe ao menos um período avaliativo.' };
    }

    const sorted = [...input.periodos]
      .map(p => ({
        ...p,
        dataInicio: new Date(p.dataInicio),
        dataFim: new Date(p.dataFim),
      }))
      .sort((a, b) => a.dataInicio.getTime() - b.dataInicio.getTime());

    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i].dataInicio.getTime() > sorted[i].dataFim.getTime()) {
        return { success: false, error: `Período "${sorted[i].nome}" possui data de início posterior à data de término.` };
      }
      if (i > 0 && sorted[i].dataInicio.getTime() <= sorted[i - 1].dataFim.getTime()) {
        return { success: false, error: `Sobreposição de datas entre "${sorted[i - 1].nome}" e "${sorted[i].nome}".` };
      }
    }

    await db.transaction(async (tx) => {
      const existentes = await tx
        .select()
        .from(periodoAvaliativo)
        .where(
          and(
            eq(periodoAvaliativo.anoLetivoId, input.anoLetivoId),
            eq(periodoAvaliativo.unidadeId, unidadeId)
          )
        );

      for (const p of sorted) {
        const match = existentes.find(e => e.numero === p.numero);
        if (match) {
          await tx
            .update(periodoAvaliativo)
            .set({
              nome: p.nome,
              tipo: input.tipo,
              dataInicio: p.dataInicio,
              dataFim: p.dataFim,
              updatedAt: new Date(),
            })
            .where(eq(periodoAvaliativo.id, match.id));
        } else {
          await tx.insert(periodoAvaliativo).values({
            unidadeId,
            anoLetivoId: input.anoLetivoId,
            numero: p.numero,
            nome: p.nome,
            tipo: input.tipo,
            dataInicio: p.dataInicio,
            dataFim: p.dataFim,
          });
        }
      }

      await tx.insert(auditLog).values({
        unidadeId,
        usuarioId: user.id,
        acao: 'update',
        tabela: 'periodo_avaliativo',
        registroId: input.anoLetivoId,
        dadosAntigos: existentes,
        motivo: `Configuração de ${sorted.length} período(s) (${input.tipo})`,
      });
    });

    revalidatePath('/pedagogico');
    revalidatePath('/aluno');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao configurar períodos do ano letivo:', error);
    return { success: false, error: error?.message || 'Erro ao configurar períodos do ano letivo.' };
  }
}

// --- AVALIAÇÃO ---

export async function getAvaliacoes(turmaId?: string, disciplinaId?: string) {
  try {
    await checkAuth();
    let conditions = [eq(avaliacao.ativo, true)];
    if (turmaId) conditions.push(eq(avaliacao.turmaId, turmaId));
    if (disciplinaId) conditions.push(eq(avaliacao.disciplinaId, disciplinaId));

    let query = db
      .select({
        id: avaliacao.id,
        descricao: avaliacao.descricao,
        peso: avaliacao.peso,
        valorMaximo: avaliacao.valorMaximo,
        dataAplicacao: avaliacao.dataAplicacao,
        tipo: avaliacao.tipo,
        turmaNome: turma.nome,
        disciplinaNome: disciplina.nome,
        periodoNome: periodoAvaliativo.nome,
        periodoId: periodoAvaliativo.id,
      })
      .from(avaliacao)
      .innerJoin(turma, eq(avaliacao.turmaId, turma.id))
      .innerJoin(disciplina, eq(avaliacao.disciplinaId, disciplina.id))
      .innerJoin(periodoAvaliativo, eq(avaliacao.periodoAvaliativoId, periodoAvaliativo.id));

    if (conditions.length > 0) {
      query = query.where(and(...conditions)) as any;
    }

    const avaliacoes = await query.orderBy(desc(avaliacao.dataAplicacao));
    return avaliacoes;
  } catch (error) {
    console.error('Erro ao buscar avaliações:', error);
    return [];
  }
}

export async function getAvaliacoesPorTurmaPeriodo(turmaId: string, disciplinaId: string, periodoId: string) {
  try {
    await checkAuth();
    const avs = await db.select()
      .from(avaliacao)
      .where(and(
        eq(avaliacao.turmaId, turmaId),
        eq(avaliacao.disciplinaId, disciplinaId),
        eq(avaliacao.periodoAvaliativoId, periodoId),
        eq(avaliacao.ativo, true)
      ))
      .orderBy(avaliacao.dataAplicacao);

    const ordemCategoria = (av: typeof avs[number]) => {
      if (av.ehRecuperacaoFinal) return 2;
      if (av.ehRecuperacao || av.tipo === 'recuperacao') return 1;
      return 0;
    };

    const sorted = [...avs].sort((a, b) => {
      const catDiff = ordemCategoria(a) - ordemCategoria(b);
      if (catDiff !== 0) return catDiff;
      const da = a.dataAplicacao ? new Date(a.dataAplicacao).getTime() : 0;
      const dbTime = b.dataAplicacao ? new Date(b.dataAplicacao).getTime() : 0;
      return da - dbTime;
    });

    return { success: true, data: sorted };
  } catch (error) {
    console.error('Erro ao buscar avaliações por período:', error);
    return { success: false, error: 'Erro ao buscar avaliações' };
  }
}

export async function removerAvaliacao(id: string) {
  try {
    await checkAuth();
    await db
      .update(avaliacao)
      .set({ ativo: false, updatedAt: new Date() })
      .where(eq(avaliacao.id, id));
    revalidatePath('/pedagogico');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao inativar avaliação:', error);
    return { success: false, error: error.message || 'Erro ao inativar' };
  }
}

export async function criarAvaliacao(data: any) {
  try {
    const authRes = await requirePermission('canAccessPedagogico');
    const unidadeId = authRes?.unidadeId;
    const descricao = sanitizeText(String(data.descricao ?? data.titulo ?? ''), { maxLength: 255 });
    if (!descricao) {
      return { success: false, error: 'Informe o título da avaliação.' };
    }

    const rawValorMax = data.valorMaximo;
    const valorMaximo =
      rawValorMax === undefined || rawValorMax === null
        ? 1000
        : Number(rawValorMax) <= 10
          ? Math.round(Number(rawValorMax) * 100)
          : Math.round(Number(rawValorMax));

    const ehRecuperacaoFinal = Boolean(data.ehRecuperacaoFinal ?? false);
    const ehRecuperacao = !ehRecuperacaoFinal && Boolean(data.ehRecuperacao ?? false);
    const tipoInformado = String(data.tipo ?? 'prova');
    const tipoValido = TIPOS_AVALIACAO_VALIDOS.has(tipoInformado) ? tipoInformado : 'prova';
    const tipo = ehRecuperacao || ehRecuperacaoFinal ? 'recuperacao' : tipoValido;

    const payload = {
      ...(unidadeId ? { unidadeId } : {}),
      turmaId: data.turmaId,
      disciplinaId: data.disciplinaId,
      periodoAvaliativoId: data.periodoAvaliativoId,
      descricao,
      peso: Math.max(1, Math.round(Number(data.peso ?? 1))),
      valorMaximo,
      dataAplicacao: data.dataAplicacao ?? data.dataAvaliacao,
      tipo: tipo as 'prova' | 'trabalho' | 'seminario' | 'recuperacao' | 'participacao' | 'outro',
      ehRecuperacao,
      ehRecuperacaoFinal,
    };

    const [nova] = await db.insert(avaliacao).values(payload).returning();
    revalidatePath('/pedagogico');
    return { success: true, avaliacao: nova };
  } catch (error: any) {
    console.error('Erro ao criar avaliação:', error);
    return { success: false, error: error.message || 'Erro ao criar avaliação' };
  }
}

export async function createAvaliacao(data: {
  turmaId: string;
  disciplinaId: string;
  periodoAvaliativoId: string;
  descricao: string;
  peso: number;
  valorMaximo: number;
  dataAplicacao: Date;
  tipo: 'prova' | 'trabalho' | 'seminario' | 'recuperacao' | 'participacao' | 'outro';
}) {
  try {
    await checkAuth();
    const novaAvaliacao = await db.insert(avaliacao).values(data).returning();
    revalidatePath('/pedagogico');
    return { success: true, avaliacao: novaAvaliacao[0] };
  } catch (error) {
    console.error('Erro ao criar avaliação:', error);
    return { success: false, error: 'Erro ao criar avaliação' };
  }
}

// --- NOTA ---

export async function lancarNota(data: {
  avaliacaoId: string;
  matriculaId: string;
  valor?: number | string | null;
  observacao?: string;
  lancadaPorId?: string;
}) {
  try {
    const user = await checkAuth();
    const parsed = parseNotaEscolar(data.valor);
    if (!parsed.valid) {
      return { success: false, error: parsed.error };
    }

    const valorArredondado = parsed.value !== null
      ? (arredondarNotaEscolar(parsed.value) ?? 0)
      : null;

    const novaNota = await db.insert(nota)
      .values({
        avaliacaoId: data.avaliacaoId,
        matriculaId: data.matriculaId,
        observacao: data.observacao,
        valor: notaParaCentesimos(valorArredondado),
        lancadaPorId: user.id,
      })
      .returning();
      
    revalidatePath('/pedagogico');
    return {
      success: true,
      nota: {
        ...novaNota[0],
        valor: centesimosParaNota(novaNota[0].valor),
      },
    };
  } catch (error: any) {
    console.error('Erro ao lançar nota:', error);
    return { success: false, error: error?.message || 'Erro ao lançar nota' };
  }
}

// --- DIÁRIO DE CLASSE E FREQUÊNCIA ---

export async function createDiarioClasse(data: {
  turmaId: string;
  disciplinaId: string;
  docenteId: string;
  data: Date;
  conteudoMinistrado: string;
  observacoes?: string;
  aulasDadas: number;
}) {
  try {
    await checkAuth();
    const novoDiario = await db.insert(diarioClasse).values(data).returning();
    revalidatePath('/pedagogico/diarios');
    return { success: true, diario: novoDiario[0] };
  } catch (error) {
    console.error('Erro ao criar diário de classe:', error);
    return { success: false, error: 'Erro ao criar diário de classe' };
  }
}

export async function registrarFrequencia(frequencias: {
  diarioClasseId: string;
  matriculaId: string;
  presente: boolean;
  justificativa?: string;
}[]) {
  try {
    await checkAuth();
    const registros = await db.insert(frequenciaAluno).values(frequencias).returning();
    revalidatePath('/pedagogico/diarios');
    return { success: true, frequencias: registros };
  } catch (error) {
    console.error('Erro ao registrar frequência:', error);
    return { success: false, error: 'Erro ao registrar frequência' };
  }
}

export async function getEstudantesTurma(turmaId: string) {
  try {
    await checkAuth();
    const estudantes = await db
      .select({
        matriculaId: matricula.id,
        alunoId: pessoa.id,
        nomeCompleto: pessoa.nomeCompleto,
        numeroMatricula: matricula.numeroMatricula,
      })
      .from(matricula)
      .innerJoin(pessoa, eq(matricula.alunoId, pessoa.id))
      .where(
        and(
          eq(matricula.turmaId, turmaId),
          eq(matricula.status, 'ativo')
        )
      )
      .orderBy(pessoa.nomeCompleto);
    return { success: true, data: estudantes };
  } catch (error) {
    console.error('Erro ao buscar estudantes da turma:', error);
    return { success: false, error: 'Erro ao buscar estudantes da turma' };
  }
}

export async function getDiarioClassePorFiltro(turmaId: string, disciplinaId: string, data: Date) {
  try {
    await checkAuth();
    const start = new Date(data);
    start.setHours(0, 0, 0, 0);
    const end = new Date(data);
    end.setHours(23, 59, 59, 999);

    const diarios = await db
      .select()
      .from(diarioClasse)
      .where(
        and(
          eq(diarioClasse.turmaId, turmaId),
          eq(diarioClasse.disciplinaId, disciplinaId),
          gte(diarioClasse.data, start),
          lte(diarioClasse.data, end)
        )
      );

    return { success: true, data: diarios[0] || null };
  } catch (error) {
    console.error('Erro ao buscar diário de classe por filtro:', error);
    return { success: false, error: 'Erro ao buscar diário de classe por filtro' };
  }
}

export async function getFrequenciasDiario(diarioClasseId: string) {
  try {
    await checkAuth();
    const freq = await db
      .select()
      .from(frequenciaAluno)
      .where(eq(frequenciaAluno.diarioClasseId, diarioClasseId));
    return { success: true, data: freq };
  } catch (error) {
    console.error('Erro ao buscar frequências do diário:', error);
    return { success: false, error: 'Erro ao buscar frequências do diário' };
  }
}

export async function salvarChamada(
  diarioData: {
    id?: string;
    turmaId: string;
    disciplinaId: string;
    docenteId: string;
    data: Date;
    conteudoMinistrado: string;
    observacoes?: string;
    aulasDadas: number;
  },
  frequencias: {
    matriculaId: string;
    presente: boolean;
    justificativa?: string;
  }[]
) {
  try {
    await checkAuth();
    let diarioId = diarioData.id;

    if (diarioId) {
      // Atualiza diário existente
      await db
        .update(diarioClasse)
        .set({
          conteudoMinistrado: diarioData.conteudoMinistrado,
          observacoes: diarioData.observacoes,
          aulasDadas: diarioData.aulasDadas,
          updatedAt: new Date(),
        })
        .where(eq(diarioClasse.id, diarioId));
    } else {
      // Cria novo diário
      const [inserted] = await db
        .insert(diarioClasse)
        .values({
          turmaId: diarioData.turmaId,
          disciplinaId: diarioData.disciplinaId,
          docenteId: diarioData.docenteId,
          data: diarioData.data,
          conteudoMinistrado: diarioData.conteudoMinistrado,
          observacoes: diarioData.observacoes,
          aulasDadas: diarioData.aulasDadas,
        })
        .returning();
      diarioId = inserted.id;
    }

    // Exclui frequências antigas
    await db.delete(frequenciaAluno).where(eq(frequenciaAluno.diarioClasseId, diarioId));

    // Insere novas frequências se houver
    if (frequencias.length > 0) {
      const recordsToInsert = frequencias.map(f => ({
        diarioClasseId: diarioId!,
        matriculaId: f.matriculaId,
        presente: f.presente,
        justificativa: f.justificativa || null,
      }));
      await db.insert(frequenciaAluno).values(recordsToInsert);
    }

    revalidatePath('/pedagogico');
    return { success: true, diarioId };
  } catch (error: any) {
    console.error('Erro ao salvar chamada:', error);
    return { success: false, error: error.message || 'Erro ao salvar chamada' };
  }
}

export async function getNotasAvaliacao(avaliacaoId: string) {
  try {
    await checkAuth();
    const notas = await db
      .select()
      .from(nota)
      .where(eq(nota.avaliacaoId, avaliacaoId));
    return {
      success: true,
      data: notas.map(n => ({ ...n, valor: centesimosParaNota(n.valor) })),
    };
  } catch (error) {
    console.error('Erro ao buscar notas da avaliação:', error);
    return { success: false, error: 'Erro ao buscar notas da avaliação' };
  }
}

export async function getNotasDaTurma(turmaId: string, disciplinaId: string, periodoId: string) {
  try {
    await checkAuth();
    const avs = await db.select({ id: avaliacao.id })
      .from(avaliacao)
      .where(and(
        eq(avaliacao.turmaId, turmaId),
        eq(avaliacao.disciplinaId, disciplinaId),
        eq(avaliacao.periodoAvaliativoId, periodoId),
        eq(avaliacao.ativo, true)
      ));
    
    const avIds = avs.map(a => a.id);
    if (avIds.length === 0) return { success: true, data: [] };

    const notas = await db
      .select()
      .from(nota)
      .where(inArray(nota.avaliacaoId, avIds));
    const filteredNotas = notas
      .filter(n => avIds.includes(n.avaliacaoId))
      .map(n => ({ ...n, valor: centesimosParaNota(n.valor) }));

    return { success: true, data: filteredNotas };
  } catch (error: any) {
    console.error('Erro ao buscar notas da turma:', error);
    return { success: false, error: error.message };
  }
}

export async function salvarNotas(
  turmaId: string,
  disciplinaId: string,
  docenteId: string,
  notas: {
    matriculaId: string;
    avaliacaoId: string;
    valorNumerico: number | string | null;
    valorConceitual: string | null;
  }[]
) {
  try {
    const user = await checkAuth();

    for (const n of notas) {
      const parsed = parseNotaEscolar(n.valorNumerico);
      if (!parsed.valid) {
        return { success: false, error: parsed.error };
      }

      const valorArredondado = parsed.value !== null
        ? (arredondarNotaEscolar(parsed.value) ?? 0)
        : null;
      const valorCentesimos = notaParaCentesimos(valorArredondado);

      const [existente] = await db
        .select({ id: nota.id })
        .from(nota)
        .where(
          and(
            eq(nota.avaliacaoId, n.avaliacaoId),
            eq(nota.matriculaId, n.matriculaId)
          )
        )
        .limit(1);

      if (existente) {
        await db
          .update(nota)
          .set({
            valor: valorCentesimos,
            observacao: n.valorConceitual,
            lancadaPorId: user.id,
            lancadaEm: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(nota.id, existente.id));
      } else if (valorCentesimos !== null || n.valorConceitual !== null) {
        await db.insert(nota).values({
          avaliacaoId: n.avaliacaoId,
          matriculaId: n.matriculaId,
          valor: valorCentesimos,
          observacao: n.valorConceitual,
          lancadaPorId: user.id,
        });
      }
    }
    revalidatePath('/pedagogico');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao salvar notas:', error);
    return { success: false, error: error.message || 'Erro ao salvar notas' };
  }
}

export async function getTurmaMediaEStatus(turmaId: string, disciplinaId: string) {
  try {
    await checkAuth();
    // 1. Fetch avaliações to identify recoveries and regular tests
    const avs = await db.select().from(avaliacao)
      .where(and(eq(avaliacao.turmaId, turmaId), eq(avaliacao.disciplinaId, disciplinaId), eq(avaliacao.ativo, true)));
    
    // 2. Fetch all notas for this class/discipline
    const avIds = avs.map(a => a.id);
    let allNotas: any[] = [];
    if (avIds.length > 0) {
      allNotas = await db
        .select()
        .from(nota)
        .where(inArray(nota.avaliacaoId, avIds));
      allNotas = allNotas.filter(n => avIds.includes(n.avaliacaoId));
    }

    // 3. Fetch frequencias and diarios
    const diarios = await db.select().from(diarioClasse)
      .where(and(eq(diarioClasse.turmaId, turmaId), eq(diarioClasse.disciplinaId, disciplinaId)));
    
    const diarioIds = diarios.map(d => d.id);
    let allFrequencias: any[] = [];
    if (diarioIds.length > 0) {
      allFrequencias = await db
        .select()
        .from(frequenciaAluno)
        .where(inArray(frequenciaAluno.diarioClasseId, diarioIds));
      allFrequencias = allFrequencias.filter(f => diarioIds.includes(f.diarioClasseId));
    }

    const totalAulasDadas = diarios.reduce((acc, d) => acc + d.aulasDadas, 0);

    // Grouping by student
    const studentStats: Record<string, { freqPercentage: number; mediaFinal: number; status: string }> = {};
    const mediasPorPeriodo: Record<string, Record<string, ResultadoPeriodo>> = {};
    const resumoAnual: Record<
      string,
      { mediaAnualBase: number | null; notaRecuperacaoFinal: number | null; mediaFinal: number | null }
    > = {};

    const matriculaIds = [...new Set([...allNotas.map(n => n.matriculaId), ...allFrequencias.map(f => f.matriculaId)])];

    for (const matriculaId of matriculaIds) {
      // Calc Attendance
      const freqAluno = allFrequencias.filter(f => f.matriculaId === matriculaId);
      const aulasPresente = freqAluno.reduce((acc, f) => acc + (f.presente ? 1 : 0), 0);
      const freqPercentage = freqAluno.length > 0 ? (aulasPresente / freqAluno.length) * 100 : 100;

      // Calc Grades using shared pedagogical rules (weighted, period rec, final rec, 0.5 rounding)
      const notasAluno = allNotas.filter(n => n.matriculaId === matriculaId);
      const notaByAvId = new Map(notasAluno.map(n => [n.avaliacaoId, centesimosParaNota(n.valor)]));

      const itensDisciplina = avs.map(av => ({
        periodoId: av.periodoAvaliativoId,
        valor: notaByAvId.has(av.id) ? (notaByAvId.get(av.id) ?? null) : null,
        peso: av.peso,
        ehRecuperacao: av.ehRecuperacao,
        ehRecuperacaoFinal: av.ehRecuperacaoFinal,
      }));

      const resumo = calcularResumoAnualDisciplina({
        itens: itensDisciplina,
        freqPercentage,
      });

      studentStats[matriculaId] = {
        freqPercentage: Math.round(freqPercentage),
        mediaFinal: resumo.mediaFinal ?? 0,
        status: resumo.status,
      };
      mediasPorPeriodo[matriculaId] = resumo.mediasPorPeriodo;
      resumoAnual[matriculaId] = {
        mediaAnualBase: resumo.mediaAnualBase,
        notaRecuperacaoFinal: resumo.notaRecuperacaoFinal,
        mediaFinal: resumo.mediaFinal,
      };
    }

    return {
      success: true,
      data: studentStats,
      mediasPorPeriodo,
      resumoAnual,
    };
  } catch (error: any) {
    console.error('Erro ao calcular status da turma:', error);
    return { success: false, error: error.message };
  }
}
