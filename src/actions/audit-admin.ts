'use server';

import { db } from '@/db';
import { auditLog, pessoa } from '@/db/schema';
import { requirePermission } from '@/lib/auth/guards';
import { sanitizeSearchTerm, sanitizeText } from '@/lib/security/sanitize';
import {
  AUDIT_CATEGORIAS,
  verifyAuditChain,
} from '@/lib/security/audit-trail';
import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm';

const ACOES_VALIDAS = new Set(['insert', 'update', 'delete']);
const CATEGORIAS_VALIDAS = new Set<string>(AUDIT_CATEGORIAS);

export type AuditLogListItem = {
  id: string;
  acao: string;
  categoria: string;
  tabela: string;
  registroId: string;
  usuarioId: string | null;
  usuarioNome: string | null;
  motivo: string | null;
  dadosAntigos: unknown;
  dadosNovos: unknown;
  ipHash: string | null;
  userAgent: string | null;
  hashAnterior: string | null;
  hashAtual: string | null;
  createdAt: string;
};

export async function listarAuditoria(params?: {
  categoria?: string;
  acao?: string;
  busca?: string;
  limit?: number;
  offset?: number;
}): Promise<
  | { success: true; logs: AuditLogListItem[]; total: number }
  | { success: false; error: string }
> {
  try {
    const { unidadeId } = await requirePermission('canAccessConfiguracoes');
    const limit = Math.min(100, Math.max(1, Math.round(Number(params?.limit) || 25)));
    const offset = Math.max(0, Math.round(Number(params?.offset) || 0));

    const conditions = [eq(auditLog.unidadeId, unidadeId)];

    if (params?.categoria && CATEGORIAS_VALIDAS.has(params.categoria)) {
      conditions.push(eq(auditLog.categoria, params.categoria));
    }

    if (params?.acao && ACOES_VALIDAS.has(params.acao)) {
      conditions.push(eq(auditLog.acao, params.acao as 'insert' | 'update' | 'delete'));
    }

    const cleanBusca = params?.busca
      ? sanitizeText(params.busca, { maxLength: 100, allowNewlines: false })
      : '';
    if (cleanBusca && cleanBusca.replace(/[\\%_\s]/g, '').length > 0) {
      const term = `%${sanitizeSearchTerm(cleanBusca, 100)}%`;
      conditions.push(
        or(ilike(auditLog.tabela, term), ilike(auditLog.motivo, term))!
      );
    }

    const whereClause = and(...conditions);

    const [rows, totalRows] = await Promise.all([
      db
        .select({
          id: auditLog.id,
          acao: auditLog.acao,
          categoria: auditLog.categoria,
          tabela: auditLog.tabela,
          registroId: auditLog.registroId,
          usuarioId: auditLog.usuarioId,
          usuarioNome: pessoa.nomeCompleto,
          motivo: auditLog.motivo,
          dadosAntigos: auditLog.dadosAntigos,
          dadosNovos: auditLog.dadosNovos,
          ipHash: auditLog.ipHash,
          userAgent: auditLog.userAgent,
          hashAnterior: auditLog.hashAnterior,
          hashAtual: auditLog.hashAtual,
          createdAt: auditLog.createdAt,
        })
        .from(auditLog)
        .leftJoin(pessoa, eq(auditLog.usuarioId, pessoa.id))
        .where(whereClause)
        .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
        .limit(limit)
        .offset(offset),
      db
        .select({ total: count() })
        .from(auditLog)
        .where(whereClause),
    ]);

    return {
      success: true,
      logs: rows.map((r) => ({
        ...r,
        createdAt:
          r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
      })),
      total: Number(totalRows[0]?.total ?? 0),
    };
  } catch (error: any) {
    console.error('Erro ao listar trilha de auditoria:', error);
    const msg = error?.message;
    if (msg === 'Unauthorized' || msg === 'Forbidden') {
      return { success: false, error: msg };
    }
    return { success: false, error: 'Erro ao carregar trilha de auditoria.' };
  }
}

export async function verificarIntegridadeAuditoria(): Promise<
  | {
      success: true;
      intact: boolean;
      checkedCount: number;
      legacyCount: number;
      brokenAtId?: string;
      reason?: 'broken_link' | 'hash_mismatch';
    }
  | { success: false; error: string }
> {
  try {
    const { unidadeId } = await requirePermission('canAccessConfiguracoes');
    const rows = await db
      .select({
        id: auditLog.id,
        unidadeId: auditLog.unidadeId,
        usuarioId: auditLog.usuarioId,
        acao: auditLog.acao,
        categoria: auditLog.categoria,
        tabela: auditLog.tabela,
        registroId: auditLog.registroId,
        dadosAntigos: auditLog.dadosAntigos,
        dadosNovos: auditLog.dadosNovos,
        motivo: auditLog.motivo,
        hashAnterior: auditLog.hashAnterior,
        hashAtual: auditLog.hashAtual,
        createdAt: auditLog.createdAt,
      })
      .from(auditLog)
      .where(eq(auditLog.unidadeId, unidadeId))
      .orderBy(asc(auditLog.createdAt), asc(auditLog.id));

    return {
      success: true,
      ...verifyAuditChain(rows),
    };
  } catch (error: any) {
    console.error('Erro ao verificar integridade da auditoria:', error);
    const msg = error?.message;
    if (msg === 'Unauthorized' || msg === 'Forbidden') {
      return { success: false, error: msg };
    }
    return { success: false, error: 'Erro ao verificar integridade da auditoria.' };
  }
}
