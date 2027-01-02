import { sql } from 'drizzle-orm';
import { db } from '@/db';

const rateLimitMap = new Map<string, { count: number; expiresAt: number }>();

export function rateLimit(ip: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const record = rateLimitMap.get(ip);

  if (record && record.expiresAt < now) {
    rateLimitMap.delete(ip);
  }

  const currentRecord = rateLimitMap.get(ip);

  if (!currentRecord) {
    rateLimitMap.set(ip, { count: 1, expiresAt: now + windowMs });
    return true;
  }

  if (currentRecord.count >= limit) {
    return false;
  }

  currentRecord.count += 1;
  return true;
}

/**
 * Rate limiting distribuído em PostgreSQL (seguro para múltiplas instâncias serverless na Vercel).
 * Faz fallback seguro para memória em testes unitários ou em caso de indisponibilidade transitória do banco.
 */
export async function rateLimitDistributed(
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  const safeKey = key.trim().slice(0, 160);
  if (!safeKey) return false;

  if (process.env.VITEST || typeof (db as { execute?: unknown })?.execute !== 'function') {
    return rateLimit(safeKey, limit, windowMs);
  }

  const safeWindowMs = Math.max(1000, Math.round(windowMs));
  const expiresAt = new Date(Date.now() + safeWindowMs);

  try {
    const result = await db.execute(sql`
      INSERT INTO public.rate_limit_bucket (key, count, expires_at, updated_at)
      VALUES (${safeKey}, 1, ${expiresAt.toISOString()}::timestamp, NOW())
      ON CONFLICT (key) DO UPDATE SET
        count = CASE
          WHEN public.rate_limit_bucket.expires_at < NOW() THEN 1
          ELSE public.rate_limit_bucket.count + 1
        END,
        expires_at = CASE
          WHEN public.rate_limit_bucket.expires_at < NOW() THEN ${expiresAt.toISOString()}::timestamp
          ELSE public.rate_limit_bucket.expires_at
        END,
        updated_at = NOW()
      RETURNING count
    `);

    const rows = Array.isArray(result)
      ? result
      : ((result as { rows?: Array<{ count?: number | string }> })?.rows ?? []);
    const countValue = Number(rows[0]?.count ?? 1);
    return countValue <= limit;
  } catch (err) {
    console.warn('rateLimitDistributed fallback para memória:', err);
    return rateLimit(safeKey, limit, windowMs);
  }
}
