import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { canonicalizeJson } from './documento-hash';

export type AuditCategoria =
  | 'operacao'
  | 'autenticacao'
  | 'seguranca'
  | 'documento'
  | 'academico'
  | 'clinico';

export const AUDIT_CATEGORIAS = [
  'operacao',
  'autenticacao',
  'seguranca',
  'documento',
  'academico',
  'clinico',
] as const;

export const GENESIS_HASH = 'GENESIS';

const SENSITIVE_KEY_TOKENS = [
  'salario',
  'banco',
  'agencia',
  'conta',
  'chavepix',
  'tipochavepix',
  'pispasep',
  'ctps',
  'senha',
  'password',
  'token',
  'secret',
  'apikey',
];

export function maskCpfValue(cpf: string | null | undefined): string | null {
  if (!cpf) return null;
  const digits = cpf.replace(/\D/g, '');
  if (digits.length === 11) {
    return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
  }
  if (digits.length >= 4) {
    return `***${digits.slice(-2)}`;
  }
  return '***';
}

export function resolveAuditHmacSecret(): string {
  if (process.env.AUDIT_HMAC_SECRET) {
    return process.env.AUDIT_HMAC_SECRET;
  }
  if (process.env.DOCUMENTO_HMAC_SECRET) {
    return process.env.DOCUMENTO_HMAC_SECRET;
  }
  if (process.env.SUPABASE_JWT_SECRET) {
    return process.env.SUPABASE_JWT_SECRET;
  }
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return createHash('sha256')
      .update(`csm-audit-hmac:${process.env.SUPABASE_SERVICE_ROLE_KEY}`)
      .digest('hex');
  }
  if (process.env.NODE_ENV !== 'production') {
    return 'dev-only-audit-hmac-secret-not-for-prod';
  }
  throw new Error('AUDIT_HMAC_SECRET não configurado em produção.');
}

function isSensitiveKey(rawKey: string): boolean {
  const norm = rawKey.toLowerCase().replace(/[^a-z0-9]/g, '');
  return SENSITIVE_KEY_TOKENS.some((tok) => norm.includes(tok));
}

function isCpfKey(rawKey: string): boolean {
  const norm = rawKey.toLowerCase().replace(/[^a-z0-9]/g, '');
  return norm === 'cpf' || norm.endsWith('cpf');
}

export function redactSensitiveAuditData(data: unknown, depth = 0): unknown {
  if (data === null || data === undefined) return data;
  if (depth > 8) return '[MAX_DEPTH]';
  if (data instanceof Date) return data.toISOString();
  if (typeof data !== 'object') return data;

  if (Array.isArray(data)) {
    return data.map((item) => redactSensitiveAuditData(item, depth + 1));
  }

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (value === undefined) continue;
    if (isSensitiveKey(key)) {
      result[key] = '[REDACTED]';
    } else if (isCpfKey(key) && typeof value === 'string') {
      result[key] = maskCpfValue(value);
    } else {
      result[key] = redactSensitiveAuditData(value, depth + 1);
    }
  }
  return result;
}

export function hashIpAddress(ip: string | null | undefined, secret?: string): string | null {
  const clean = ip?.split(',')[0]?.trim();
  if (!clean) return null;
  const key = secret ?? resolveAuditHmacSecret();
  return createHmac('sha256', key).update(`ip:${clean}`).digest('hex');
}

export function maskEmailForAudit(email: string | null | undefined): string | null {
  const clean = email?.trim().toLowerCase();
  if (!clean) return null;
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return '***';
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex);
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visible}***${domain}`;
}

export function computeAuditChainHash(params: {
  unidadeId: string;
  usuarioId: string | null;
  acao: string;
  categoria: string;
  tabela: string;
  registroId: string;
  dadosAntigos: unknown;
  dadosNovos: unknown;
  motivo: string | null;
  hashAnterior: string;
  createdAtIso: string;
  secret?: string;
}): string {
  const key = params.secret ?? resolveAuditHmacSecret();
  const payload = canonicalizeJson({
    v: 1,
    unidadeId: params.unidadeId,
    usuarioId: params.usuarioId,
    acao: params.acao,
    categoria: params.categoria,
    tabela: params.tabela,
    registroId: params.registroId,
    dadosAntigos: params.dadosAntigos ?? null,
    dadosNovos: params.dadosNovos ?? null,
    motivo: params.motivo ?? null,
    hashAnterior: params.hashAnterior,
    createdAtIso: params.createdAtIso,
  });
  return createHmac('sha256', key).update(payload).digest('hex');
}

export type AuditChainEntry = {
  id: string;
  unidadeId: string;
  usuarioId: string | null;
  acao: string;
  categoria: string;
  tabela: string;
  registroId: string;
  dadosAntigos: unknown;
  dadosNovos: unknown;
  motivo: string | null;
  hashAnterior: string | null;
  hashAtual: string | null;
  createdAt: Date | string;
};

export function verifyAuditChain(
  entries: AuditChainEntry[],
  secret?: string
): {
  intact: boolean;
  checkedCount: number;
  legacyCount: number;
  brokenAtId?: string;
  reason?: 'broken_link' | 'hash_mismatch';
} {
  let expectedPrev = GENESIS_HASH;
  let checkedCount = 0;
  let legacyCount = 0;

  for (const entry of entries) {
    if (!entry.hashAtual) {
      legacyCount += 1;
      continue;
    }

    checkedCount += 1;
    if (entry.hashAnterior !== expectedPrev) {
      return {
        intact: false,
        checkedCount,
        legacyCount,
        brokenAtId: entry.id,
        reason: 'broken_link',
      };
    }

    const createdAtIso =
      entry.createdAt instanceof Date
        ? entry.createdAt.toISOString()
        : new Date(entry.createdAt).toISOString();

    const recomputed = computeAuditChainHash({
      unidadeId: entry.unidadeId,
      usuarioId: entry.usuarioId,
      acao: entry.acao,
      categoria: entry.categoria,
      tabela: entry.tabela,
      registroId: entry.registroId,
      dadosAntigos: entry.dadosAntigos,
      dadosNovos: entry.dadosNovos,
      motivo: entry.motivo,
      hashAnterior: entry.hashAnterior ?? GENESIS_HASH,
      createdAtIso,
      secret,
    });

    const a = Buffer.from(entry.hashAtual.toLowerCase(), 'utf8');
    const b = Buffer.from(recomputed.toLowerCase(), 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return {
        intact: false,
        checkedCount,
        legacyCount,
        brokenAtId: entry.id,
        reason: 'hash_mismatch',
      };
    }

    expectedPrev = entry.hashAtual;
  }

  return {
    intact: true,
    checkedCount,
    legacyCount,
  };
}
