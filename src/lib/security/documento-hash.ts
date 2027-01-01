import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';

export const DOCUMENTO_TIPO_LABELS: Record<string, string> = {
  declaracao_matricula: 'Declaração de Matrícula',
  boletim: 'Boletim Escolar',
  historico_escolar: 'Histórico Escolar',
  declaracao_transferencia: 'Declaração de Transferência',
  declaracao_conclusao: 'Declaração de Conclusão',
};

function normalizeForCanonical(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'bigint') return value.toString();
  if (Array.isArray(value)) {
    return value.map((item) => normalizeForCanonical(item));
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(obj).sort()) {
      const v = obj[key];
      if (v !== undefined) {
        sorted[key] = normalizeForCanonical(v);
      }
    }
    return sorted;
  }
  return value;
}

export function canonicalizeJson(value: unknown): string {
  return JSON.stringify(normalizeForCanonical(value));
}

export function resolveDocumentHmacSecret(): string {
  if (process.env.DOCUMENTO_HMAC_SECRET) {
    return process.env.DOCUMENTO_HMAC_SECRET;
  }
  if (process.env.SUPABASE_JWT_SECRET) {
    return process.env.SUPABASE_JWT_SECRET;
  }
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return createHash('sha256')
      .update(`csm-doc-hmac:${process.env.SUPABASE_SERVICE_ROLE_KEY}`)
      .digest('hex');
  }
  if (process.env.NODE_ENV !== 'production') {
    return 'dev-only-documento-hmac-secret-not-for-prod';
  }
  throw new Error('DOCUMENTO_HMAC_SECRET não configurado em produção.');
}

export function generateDocumentNonce(): string {
  return randomBytes(16).toString('hex');
}

export function computeDocumentSignature(params: {
  unidadeId: string;
  pessoaId: string;
  tipo: string;
  nonce: string;
  payloadSnapshot: Record<string, unknown>;
  secret?: string;
}): string {
  const secret = params.secret ?? resolveDocumentHmacSecret();
  const payload = canonicalizeJson({
    v: 2,
    unidadeId: params.unidadeId,
    pessoaId: params.pessoaId,
    tipo: params.tipo,
    nonce: params.nonce,
    payloadSnapshot: params.payloadSnapshot,
  });
  return createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyDocumentSignature(params: {
  hashVerificacao: string;
  unidadeId: string;
  pessoaId: string;
  tipo: string;
  nonce: string | null;
  signatureVersion: number;
  payloadSnapshot: Record<string, unknown> | null;
  secret?: string;
}): { valid: boolean; legacy: boolean; reason?: 'missing_snapshot' | 'hash_mismatch' } {
  if (params.signatureVersion < 2) {
    return { valid: true, legacy: true };
  }
  if (!params.payloadSnapshot || !params.nonce) {
    return { valid: false, legacy: false, reason: 'missing_snapshot' };
  }

  const expected = computeDocumentSignature({
    unidadeId: params.unidadeId,
    pessoaId: params.pessoaId,
    tipo: params.tipo,
    nonce: params.nonce,
    payloadSnapshot: params.payloadSnapshot,
    secret: params.secret,
  });

  const a = Buffer.from(params.hashVerificacao.toLowerCase(), 'utf8');
  const b = Buffer.from(expected.toLowerCase(), 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { valid: false, legacy: false, reason: 'hash_mismatch' };
  }

  return { valid: true, legacy: false };
}

export function isSafeDocumentHashFormat(hash: string): boolean {
  return /^[a-f0-9]{64}$/i.test(hash.trim());
}

const PREPOSICOES = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

export function maskPersonNameForValidation(nomeCompleto: string): string {
  const parts = nomeCompleto
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return '—';
  if (parts.length === 1) {
    return `${parts[0][0]}***`;
  }

  const first = parts[0];
  const initials = parts
    .slice(1)
    .filter((p) => !PREPOSICOES.has(p.toLowerCase()))
    .map((p) => `${p[0].toUpperCase()}.`);

  if (initials.length === 0) {
    return `${first[0]}***`;
  }

  return `${first} ${initials.join(' ')}`;
}
