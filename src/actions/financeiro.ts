'use server';

import { db } from '@/db';
import { 
  planoContas, 
  centroCusto, 
  tituloFinanceiro, 
  pessoa,
  auditLog
} from '@/db/schema';
import { eq, desc, and, gte, lte } from 'drizzle-orm';
import { requirePermission } from '@/lib/auth/guards';
import { createTituloSchema, baixaTituloSchema, podeBaixarTitulo } from '@/lib/validators/financeiro';
import { sanitizeText, sanitizeOptionalText } from '@/lib/security/sanitize';
import { withIdempotency, buildDeterministicIdempotencyKey } from '@/lib/security/idempotency';
import { revalidatePath } from 'next/cache';

async function checkAuth() {
  const { user, unidadeId } = await requirePermission('canAccessFinanceiro');
  return { user, unidadeId };
}

// --- PLANO DE CONTAS ---
export async function getPlanoContas() {
  const { unidadeId } = await checkAuth();
  return await db.select().from(planoContas).where(eq(planoContas.unidadeId, unidadeId)).orderBy(planoContas.codigo);
}

export async function createPlanoConta(data: { codigo: string; descricao: string; tipo: 'receita' | 'despesa' }) {
  const { user, unidadeId } = await checkAuth();
  
  const [novo] = await db.insert(planoContas).values({
    unidadeId,
    codigo: sanitizeText(data.codigo, { maxLength: 20 }),
    descricao: sanitizeText(data.descricao, { maxLength: 255 }),
    tipo: data.tipo,
  }).returning();

  await db.insert(auditLog).values({
    unidadeId,
    usuarioId: user.id,
    tabela: 'plano_contas',
    acao: 'insert',
    registroId: novo.id,
  });

  revalidatePath('/financeiro');
  return novo;
}

// --- CENTROS DE CUSTO ---
export async function getCentrosCusto() {
  const { unidadeId } = await checkAuth();
  return await db.select().from(centroCusto).where(eq(centroCusto.unidadeId, unidadeId)).orderBy(centroCusto.nome);
}

export async function createCentroCusto(data: { nome: string; descricao?: string }) {
  const { user, unidadeId } = await checkAuth();
  
  const [novo] = await db.insert(centroCusto).values({
    unidadeId,
    nome: sanitizeText(data.nome, { maxLength: 100 }),
    descricao: sanitizeOptionalText(data.descricao, { allowNewlines: true, maxLength: 1000 }),
  }).returning();

  await db.insert(auditLog).values({
    unidadeId,
    usuarioId: user.id,
    tabela: 'centro_custo',
    acao: 'insert',
    registroId: novo.id,
  });

  revalidatePath('/financeiro');
  return novo;
}

// --- TÍTULOS FINANCEIROS (CONTAS A PAGAR / RECEBER) ---
export async function getTitulosFinanceiros(filters?: { tipo?: 'receita' | 'despesa'; status?: 'pendente' | 'pago' | 'recebido' | 'atrasado' | 'cancelado'; centroCustoId?: string }) {
  const { unidadeId } = await checkAuth();
  
  const conditions = [eq(tituloFinanceiro.unidadeId, unidadeId)];
  if (filters?.tipo) conditions.push(eq(tituloFinanceiro.tipo, filters.tipo));
  if (filters?.status) conditions.push(eq(tituloFinanceiro.status, filters.status));
  if (filters?.centroCustoId) conditions.push(eq(tituloFinanceiro.centroCustoId, filters.centroCustoId));

  return await db
    .select({
      id: tituloFinanceiro.id,
      tipo: tituloFinanceiro.tipo,
      descricao: tituloFinanceiro.descricao,
      valorOriginal: tituloFinanceiro.valorOriginal,
      valorPago: tituloFinanceiro.valorPago,
      dataVencimento: tituloFinanceiro.dataVencimento,
      dataPagamento: tituloFinanceiro.dataPagamento,
      status: tituloFinanceiro.status,
      formaPagamento: tituloFinanceiro.formaPagamento,
      pessoaId: tituloFinanceiro.pessoaId,
      pessoaNome: pessoa.nomeCompleto,
      planoContaId: tituloFinanceiro.planoContaId,
      planoContaDescricao: planoContas.descricao,
      centroCustoId: tituloFinanceiro.centroCustoId,
      centroCustoNome: centroCusto.nome,
      createdAt: tituloFinanceiro.createdAt,
    })
    .from(tituloFinanceiro)
    .leftJoin(pessoa, eq(tituloFinanceiro.pessoaId, pessoa.id))
    .leftJoin(planoContas, eq(tituloFinanceiro.planoContaId, planoContas.id))
    .leftJoin(centroCusto, eq(tituloFinanceiro.centroCustoId, centroCusto.id))
    .where(and(...conditions))
    .orderBy(desc(tituloFinanceiro.dataVencimento));
}

export async function createTituloFinanceiro(data: {
  tipo: 'receita' | 'despesa';
  descricao: string;
  pessoaId?: string;
  planoContaId?: string;
  centroCustoId?: string;
  valorOriginalCentavos: number;
  dataVencimento: Date;
  idempotencyKey?: string;
}) {
  const { user, unidadeId } = await checkAuth();
  const { idempotencyKey: reqKey, ...tituloInput } = data;
  const parsed = createTituloSchema.parse(tituloInput);
  const cleanDescricao = sanitizeText(parsed.descricao, { maxLength: 255 });

  const execute = async () => {
    const [novo] = await db.insert(tituloFinanceiro).values({
      unidadeId,
      tipo: parsed.tipo,
      descricao: cleanDescricao,
      pessoaId: parsed.pessoaId || null,
      planoContaId: parsed.planoContaId || null,
      centroCustoId: parsed.centroCustoId || null,
      valorOriginal: parsed.valorOriginalCentavos,
      valorPago: 0,
      dataVencimento: parsed.dataVencimento,
      status: 'pendente',
    }).returning();

    await db.insert(auditLog).values({
      unidadeId,
      usuarioId: user.id,
      tabela: 'titulo_financeiro',
      acao: 'insert',
      registroId: novo.id,
    });

    revalidatePath('/financeiro');
    return novo;
  };

  if (reqKey) {
    return await withIdempotency(
      {
        key: reqKey,
        unidadeId,
        userId: user.id,
        action: 'create_titulo_financeiro',
        payload: { ...parsed, unidadeId, descricao: cleanDescricao },
      },
      execute
    );
  }

  return await execute();
}

export async function baixarTituloFinanceiro(id: string, data: {
  valorPagoCentavos: number;
  dataPagamento: Date;
  formaPagamento: string;
  idempotencyKey?: string;
}) {
  const { user, unidadeId } = await checkAuth();
  const { idempotencyKey: reqKey, ...baixaInput } = data;
  const parsed = baixaTituloSchema.parse(baixaInput);
  const cleanFormaPagamento = sanitizeText(parsed.formaPagamento, { maxLength: 50 });

  const effectiveKey =
    reqKey || buildDeterministicIdempotencyKey('baixa_titulo', [unidadeId, id]);

  return await withIdempotency(
    {
      key: effectiveKey,
      unidadeId,
      userId: user.id,
      action: 'baixa_titulo_financeiro',
      payload: {
        unidadeId,
        id,
        valorPagoCentavos: parsed.valorPagoCentavos,
        formaPagamento: cleanFormaPagamento,
      },
    },
    async () => {
      const [tituloAtual] = await db
        .select()
        .from(tituloFinanceiro)
        .where(and(eq(tituloFinanceiro.id, id), eq(tituloFinanceiro.unidadeId, unidadeId)));
      if (!tituloAtual) throw new Error('Título não encontrado');
      if (!podeBaixarTitulo(tituloAtual.status)) {
        throw new Error('Título já foi baixado ou está cancelado');
      }

      const novoStatus = tituloAtual.tipo === 'receita' ? 'recebido' : 'pago';

      const [atualizado] = await db.update(tituloFinanceiro)
        .set({
          valorPago: parsed.valorPagoCentavos,
          dataPagamento: parsed.dataPagamento ?? data.dataPagamento,
          formaPagamento: cleanFormaPagamento,
          status: novoStatus,
          updatedAt: new Date(),
        })
        .where(and(eq(tituloFinanceiro.id, id), eq(tituloFinanceiro.unidadeId, unidadeId)))
        .returning();

      await db.insert(auditLog).values({
        unidadeId,
        usuarioId: user.id,
        tabela: 'titulo_financeiro',
        acao: 'update',
        registroId: id,
        dadosAntigos: tituloAtual,
      });

      revalidatePath('/financeiro');
      return atualizado;
    }
  );
}

// --- DRE & CALENDÁRIO DE ALERTAS ---
export async function getDreRelatorio(centroCustoId?: string) {
  const { unidadeId } = await checkAuth();

  const titulos = await db.select().from(tituloFinanceiro).where(eq(tituloFinanceiro.unidadeId, unidadeId));
  
  let totalReceitasCentavos = 0;
  let totalDespesasCentavos = 0;

  for (const t of titulos) {
    if (centroCustoId && t.centroCustoId !== centroCustoId) continue;

    if (t.tipo === 'receita') {
      totalReceitasCentavos += t.valorOriginal;
    } else if (t.tipo === 'despesa') {
      totalDespesasCentavos += t.valorOriginal;
    }
  }

  const resultadoLiquidoCentavos = totalReceitasCentavos - totalDespesasCentavos;
  const margemPercentual = totalReceitasCentavos > 0 
    ? (resultadoLiquidoCentavos / totalReceitasCentavos) * 100 
    : 0;

  return {
    totalReceitasCentavos,
    totalDespesasCentavos,
    resultadoLiquidoCentavos,
    margemPercentual: parseFloat(margemPercentual.toFixed(2)),
  };
}

export async function getAlertasCalendarioFinanceiro() {
  const { unidadeId } = await checkAuth();

  const hoje = new Date();
  const em7Dias = new Date();
  em7Dias.setDate(hoje.getDate() + 7);

  const titulosAproximando = await db
    .select()
    .from(tituloFinanceiro)
    .where(
      and(
        eq(tituloFinanceiro.unidadeId, unidadeId),
        eq(tituloFinanceiro.status, 'pendente'),
        gte(tituloFinanceiro.dataVencimento, hoje),
        lte(tituloFinanceiro.dataVencimento, em7Dias)
      )
    )
    .orderBy(tituloFinanceiro.dataVencimento);

  const titulosAtrasados = await db
    .select()
    .from(tituloFinanceiro)
    .where(
      and(
        eq(tituloFinanceiro.unidadeId, unidadeId),
        eq(tituloFinanceiro.status, 'pendente'),
        lte(tituloFinanceiro.dataVencimento, hoje)
      )
    )
    .orderBy(tituloFinanceiro.dataVencimento);

  return {
    proximos7Dias: titulosAproximando,
    atrasados: titulosAtrasados,
  };
}
