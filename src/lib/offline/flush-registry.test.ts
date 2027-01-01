import { describe, it, expect, vi } from 'vitest';
import {
  flushAllPendingDrafts,
  hasAnyPendingDrafts,
  registerFlushHandler,
} from './flush-registry';

describe('Flush Registry (shutdown / inatividade)', () => {
  it('reporta pendências, executa múltiplos handlers e isola erros', async () => {
    const okFlush = vi.fn().mockResolvedValue(undefined);
    const errFlush = vi.fn().mockRejectedValue(new Error('network down'));
    const idleFlush = vi.fn();

    const u1 = registerFlushHandler('ok', { hasPending: () => true, flush: okFlush });
    const u2 = registerFlushHandler('err', { hasPending: () => true, flush: errFlush });
    const u3 = registerFlushHandler('idle', { hasPending: () => false, flush: idleFlush });

    try {
      expect(hasAnyPendingDrafts()).toBe(true);
      await flushAllPendingDrafts(1000);
      expect(okFlush).toHaveBeenCalledTimes(1);
      expect(errFlush).toHaveBeenCalledTimes(1);
      expect(idleFlush).not.toHaveBeenCalled();
    } finally {
      u1();
      u2();
      u3();
    }
    expect(hasAnyPendingDrafts()).toBe(false);
  });

  it('respeita timeout para nunca travar o logout', async () => {
    const slowFlush = () => new Promise<void>(() => {});
    const unregister = registerFlushHandler('slow', {
      hasPending: () => true,
      flush: slowFlush,
    });

    try {
      const start = Date.now();
      await flushAllPendingDrafts(150);
      expect(Date.now() - start).toBeLessThan(1000);
    } finally {
      unregister();
    }
  });
});
