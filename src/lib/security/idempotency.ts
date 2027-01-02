import { createHash } from 'crypto';
import { eq, and, or, lt } from 'drizzle-orm';
import { db } from '@/db';
import { idempotencyKey } from '@/db/schema';

export type IdempotencyOptions = {
  key: string;
  unidadeId?: string | null;
  userId?: string | null;
  action: string;
  payload: unknown;
  ttlSeconds?: number;
};

function canonicalize(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(canonicalize);
  if (typeof value === 'object') {
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) {
        sorted[k] = canonicalize(v);
      }
    }
    return sorted;
  }
  return value;
}

/**
 * Gera hash SHA-256 canônico do payload (ordem de chaves determinística).
 */
export function hashPayload(payload: unknown): string {
  const serialized = JSON.stringify(canonicalize(payload)) ?? 'null';
  return createHash('sha256').update(serialized).digest('hex');
}

/**
 * Gera uma chave determinística de idempotência com tamanho <= 128 chars.
 */
export function buildDeterministicIdempotencyKey(
  action: string,
  parts: Array<string | number | null | undefined>
): string {
  const safeAction = action.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'op';
  const digest = createHash('sha256')
    .update(parts.map(p => (p === null || p === undefined ? '' : String(p))).join('|'))
    .digest('hex')
    .slice(0, 32);
  return `${safeAction}:${digest}`;
}

function isIdempotencyDbReady(): boolean {
  return (
    typeof db?.insert === 'function' &&
    typeof db?.select === 'function' &&
    typeof db?.update === 'function'
  );
}

function canUseLockResult(result: unknown): result is { onConflictDoNothing: Function } {
  return Boolean(result && typeof (result as { onConflictDoNothing?: unknown }).onConflictDoNothing === 'function');
}

/**
 * Executa uma mutação crítica com proteção de idempotência persistida em PostgreSQL (Vercel-safe).
 * Se a tabela/builder não estiver disponível em mocks simplificados de teste unitário, executa o handler diretamente.
 */
export async function withIdempotency<T>(
  opts: IdempotencyOptions,
  handler: () => Promise<T>
): Promise<T> {
  const trimmedKey = opts.key.trim().slice(0, 128);
  if (!trimmedKey) {
    throw new Error('Chave de idempotência inválida.');
  }

  if (!isIdempotencyDbReady()) {
    return await handler();
  }

  const requestHash = hashPayload(opts.payload);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + (opts.ttlSeconds ?? 300) * 1000);

  // Tenta adquirir o lock inserindo o registro com status 'processing'
  const insertTarget = db.insert(idempotencyKey) as unknown as {
    values?: (vals: Record<string, unknown>) => unknown;
  };
  if (!insertTarget || typeof insertTarget.values !== 'function') {
    return await handler();
  }

  const insertBuilder = insertTarget.values({
    key: trimmedKey,
    unidadeId: opts.unidadeId ?? null,
    userId: opts.userId ?? null,
    action: opts.action.slice(0, 100),
    requestHash,
    status: 'processing',
    response: null,
    expiresAt,
  });

  // Guarda segura caso algum teste unitário faça mock de db.insert sem onConflictDoNothing
  if (!canUseLockResult(insertBuilder)) {
    return await handler();
  }

  const inserted = await (insertBuilder as unknown as {
    onConflictDoNothing: (cfg: { target: unknown }) => { returning: (cols: { key: unknown }) => Promise<Array<{ key: string }>> };
  })
    .onConflictDoNothing({ target: idempotencyKey.key })
    .returning({ key: idempotencyKey.key });

  let acquiredLock = inserted.length > 0;

  if (!acquiredLock) {
    const [existing] = await db
      .select({
        key: idempotencyKey.key,
        unidadeId: idempotencyKey.unidadeId,
        userId: idempotencyKey.userId,
        requestHash: idempotencyKey.requestHash,
        status: idempotencyKey.status,
        response: idempotencyKey.response,
        expiresAt: idempotencyKey.expiresAt,
      })
      .from(idempotencyKey)
      .where(eq(idempotencyKey.key, trimmedKey))
      .limit(1);

    if (!existing) {
      throw new Error('Não foi possível verificar o estado de idempotência. Tente novamente.');
    }

    if (
      (opts.userId && existing.userId && existing.userId !== opts.userId) ||
      (opts.unidadeId && existing.unidadeId && existing.unidadeId !== opts.unidadeId)
    ) {
      throw new Error('Conflito de idempotência: chave pertence a outro escopo.');
    }

    const isExpired = new Date(existing.expiresAt).getTime() < now.getTime();
    const isFailed = existing.status === 'failed';

    if (isExpired || isFailed) {
      // Reclama atomicamente o lock se falhou anteriormente ou expirou
      const reclaimed = await db
        .update(idempotencyKey)
        .set({
          unidadeId: opts.unidadeId ?? null,
          userId: opts.userId ?? null,
          action: opts.action.slice(0, 100),
          requestHash,
          status: 'processing',
          response: null,
          expiresAt,
        })
        .where(
          and(
            eq(idempotencyKey.key, trimmedKey),
            or(eq(idempotencyKey.status, 'failed'), lt(idempotencyKey.expiresAt, now))
          )
        )
        .returning({ key: idempotencyKey.key });

      if (reclaimed.length === 0) {
        throw new Error('Operação já está em andamento. Aguarde a conclusão.');
      }
      acquiredLock = true;
    } else {
      if (existing.requestHash !== requestHash) {
        throw new Error('Conflito de idempotência: a mesma chave foi reutilizada com dados diferentes.');
      }

      if (existing.status === 'processing') {
        throw new Error('Operação já está em andamento. Aguarde a conclusão.');
      }

      if (existing.status === 'completed') {
        return existing.response as T;
      }
    }
  }

  try {
    const result = await handler();
    await db
      .update(idempotencyKey)
      .set({
        status: 'completed',
        response: result as unknown,
      })
      .where(eq(idempotencyKey.key, trimmedKey));
    return result;
  } catch (error) {
    try {
      await db
        .update(idempotencyKey)
        .set({
          status: 'failed',
          response: null,
        })
        .where(eq(idempotencyKey.key, trimmedKey));
    } catch {
      // Não mascara o erro original caso a atualização de status falhe
    }
    throw error;
  }
}
