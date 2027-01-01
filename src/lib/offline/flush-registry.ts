export type FlushHandler = {
  hasPending: () => boolean;
  flush: () => Promise<void> | void;
};

const handlers = new Map<string, FlushHandler>();

export function registerFlushHandler(id: string, handler: FlushHandler): () => void {
  handlers.set(id, handler);
  return () => {
    if (handlers.get(id) === handler) {
      handlers.delete(id);
    }
  };
}

export function hasAnyPendingDrafts(): boolean {
  for (const handler of handlers.values()) {
    try {
      if (handler.hasPending()) return true;
    } catch {
      // Ignora falha em handler isolado
    }
  }
  return false;
}

export async function flushAllPendingDrafts(timeoutMs: number = 2000): Promise<void> {
  const pendingTasks: Array<Promise<unknown>> = [];

  for (const handler of handlers.values()) {
    try {
      if (!handler.hasPending()) continue;
      pendingTasks.push(Promise.resolve().then(() => handler.flush()));
    } catch {
      // Ignora falha síncrona em handler isolado
    }
  }

  if (pendingTasks.length === 0) return;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.allSettled(pendingTasks),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, Math.max(100, timeoutMs));
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
