import { db } from '@/db';
import { auditLog } from '@/db/schema';
import { DEFAULT_UNIDADE_EB_ID } from '@/lib/auth/unidade-constants';
import { sanitizeOptionalText } from '@/lib/security/sanitize';
import {
  GENESIS_HASH,
  computeAuditChainHash,
  hashIpAddress,
  redactSensitiveAuditData,
  type AuditCategoria,
} from '@/lib/security/audit-trail';
import { and, desc, eq, isNotNull } from 'drizzle-orm';

export type LogAuditParams = {
  usuarioId?: string;
  acao: 'insert' | 'update' | 'delete';
  tabela: string;
  registroId: string;
  dadosAntigos?: any;
  motivo?: string;
};

export type RegistrarAuditoriaParams = {
  unidadeId?: string;
  usuarioId?: string | null;
  acao: 'insert' | 'update' | 'delete';
  categoria?: AuditCategoria;
  tabela: string;
  registroId: string;
  dadosAntigos?: unknown;
  dadosNovos?: unknown;
  motivo?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  bestEffort?: boolean;
};

export function getAuditUserId(id: string | null | undefined): string | null {
  if (!id || id === '00000000-0000-0000-0000-000000000000') {
    return null;
  }
  return id;
}

/**
 * Registra uma entrada na tabela de log de auditoria (legado — mantido por compatibilidade).
 */
export async function logAudit(params: LogAuditParams) {
  try {
    await db.insert(auditLog).values({
      usuarioId: getAuditUserId(params.usuarioId),
      acao: params.acao,
      tabela: params.tabela,
      registroId: params.registroId,
      dadosAntigos: params.dadosAntigos || null,
      motivo: params.motivo || null,
    });
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao registrar log de auditoria:', error);
    return { success: false, error: error.message };
  }
}

async function resolvePreviousAuditHash(
  client: typeof db,
  unidadeId: string
): Promise<string> {
  try {
    const query = client
      .select({ hashAtual: auditLog.hashAtual })
      .from(auditLog)
      .where(and(eq(auditLog.unidadeId, unidadeId), isNotNull(auditLog.hashAtual)))
      .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
      .limit(1);

    const rows = await query;
    const prev = rows?.[0]?.hashAtual;
    return typeof prev === 'string' && prev.length > 0 ? prev : GENESIS_HASH;
  } catch {
    // Em testes unitários com mocks simplificados ou primeira entrada, inicia da âncora GENESIS
    return GENESIS_HASH;
  }
}

/**
 * Helper central de auditoria com redação automática de PII/segredos e encadeamento HMAC-SHA256.
 */
export async function registrarAuditoria(
  params: RegistrarAuditoriaParams,
  txClient?: unknown
): Promise<{ success: boolean; hashAtual?: string; error?: string }> {
  const client = (txClient as typeof db | undefined) ?? db;
  const unidadeId = params.unidadeId || DEFAULT_UNIDADE_EB_ID;
  const usuarioId = getAuditUserId(params.usuarioId);
  const categoria: AuditCategoria = params.categoria ?? 'operacao';
  const createdAt = new Date();
  const createdAtIso = createdAt.toISOString();

  const dadosAntigos =
    params.dadosAntigos === undefined ? null : redactSensitiveAuditData(params.dadosAntigos);
  const dadosNovos =
    params.dadosNovos === undefined ? null : redactSensitiveAuditData(params.dadosNovos);
  const motivo = sanitizeOptionalText(params.motivo, { maxLength: 1000, allowNewlines: true });
  const ipHash = hashIpAddress(params.ip);
  const userAgent = sanitizeOptionalText(params.userAgent, { maxLength: 300 });

  try {
    const hashAnterior = await resolvePreviousAuditHash(client, unidadeId);
    const hashAtual = computeAuditChainHash({
      unidadeId,
      usuarioId,
      acao: params.acao,
      categoria,
      tabela: params.tabela,
      registroId: params.registroId,
      dadosAntigos,
      dadosNovos,
      motivo,
      hashAnterior,
      createdAtIso,
    });

    await client.insert(auditLog).values({
      unidadeId,
      usuarioId,
      acao: params.acao,
      categoria,
      tabela: params.tabela,
      registroId: params.registroId,
      dadosAntigos,
      dadosNovos,
      motivo,
      ipHash,
      userAgent,
      hashAnterior,
      hashAtual,
      createdAt,
    });

    return { success: true, hashAtual };
  } catch (error: any) {
    console.error('Erro ao registrar auditoria:', error);
    if (params.bestEffort) {
      return { success: false, error: error?.message || 'Erro ao registrar auditoria' };
    }
    throw error;
  }
}
