import { describe, it, expect } from 'vitest';
import { rateLimit, rateLimitDistributed } from './rateLimit';

describe('rateLimit', () => {
  it('permite até o limite e bloqueia tentativas excedentes', () => {
    const key = `test-sync-${Date.now()}`;
    expect(rateLimit(key, 2, 60_000)).toBe(true);
    expect(rateLimit(key, 2, 60_000)).toBe(true);
    expect(rateLimit(key, 2, 60_000)).toBe(false);
  });

  it('rateLimitDistributed respeita limite em ambiente de teste', async () => {
    const key = `test-dist-${Date.now()}`;
    expect(await rateLimitDistributed(key, 2, 60_000)).toBe(true);
    expect(await rateLimitDistributed(key, 2, 60_000)).toBe(true);
    expect(await rateLimitDistributed(key, 2, 60_000)).toBe(false);
  });
});
