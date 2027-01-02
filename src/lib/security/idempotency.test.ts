import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockInsertValues = vi.fn();
const mockOnConflict = vi.fn();
const mockInsertReturning = vi.fn();
const mockSelectFrom = vi.fn();
const mockSelectWhere = vi.fn();
const mockSelectLimit = vi.fn();
const mockUpdateSet = vi.fn();
const mockUpdateWhere = vi.fn();
const mockUpdateReturning = vi.fn();

vi.mock('@/db', () => ({
  db: {
    insert: () => ({ values: mockInsertValues }),
    select: () => ({ from: mockSelectFrom }),
    update: () => ({ set: mockUpdateSet }),
  },
}));

import { withIdempotency, hashPayload, buildDeterministicIdempotencyKey } from './idempotency';

describe('idempotency utilities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInsertValues.mockReturnValue({ onConflictDoNothing: mockOnConflict });
    mockOnConflict.mockReturnValue({ returning: mockInsertReturning });
    mockSelectFrom.mockReturnValue({ where: mockSelectWhere });
    mockSelectWhere.mockReturnValue({ limit: mockSelectLimit });
    mockUpdateSet.mockReturnValue({ where: mockUpdateWhere });
    mockUpdateWhere.mockReturnValue({ returning: mockUpdateReturning });
  });

  it('gera hash canônico independente da ordem das chaves', () => {
    const h1 = hashPayload({ a: 1, b: { c: 2, d: 3 }, dt: new Date('2026-01-01T00:00:00.000Z') });
    const h2 = hashPayload({ dt: new Date('2026-01-01T00:00:00.000Z'), b: { d: 3, c: 2 }, a: 1 });
    expect(h1).toBe(h2);
  });

  it('gera chave determinística <= 128 chars', () => {
    const k1 = buildDeterministicIdempotencyKey('create_matricula', ['aluno-1', 'turma-1', 2026]);
    const k2 = buildDeterministicIdempotencyKey('create_matricula', ['aluno-1', 'turma-1', 2026]);
    const k3 = buildDeterministicIdempotencyKey('create_matricula', ['aluno-2', 'turma-1', 2026]);
    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
    expect(k1.length).toBeLessThanOrEqual(128);
  });

  it('executa handler na 1ª chamada e marca status completed', async () => {
    mockInsertReturning.mockResolvedValue([{ key: 'k-1' }]);
    const handler = vi.fn().mockResolvedValue({ success: true, id: '123' });

    const res = await withIdempotency(
      { key: 'k-1', action: 'test', payload: { x: 1 }, userId: 'u-1' },
      handler
    );

    expect(res).toEqual({ success: true, id: '123' });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(mockUpdateSet).toHaveBeenCalledWith({
      status: 'completed',
      response: { success: true, id: '123' },
    });
  });

  it('retorna resposta em cache (replay) sem reexecutar handler quando já completed', async () => {
    const payload = { x: 1 };
    mockInsertReturning.mockResolvedValue([]);
    mockSelectLimit.mockResolvedValue([
      {
        key: 'k-2',
        requestHash: hashPayload(payload),
        status: 'completed',
        response: { success: true, id: 'cached' },
        expiresAt: new Date(Date.now() + 60_000),
      },
    ]);
    const handler = vi.fn();

    const res = await withIdempotency({ key: 'k-2', action: 'test', payload }, handler);

    expect(res).toEqual({ success: true, id: 'cached' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('lança erro de conflito quando mesma chave é reutilizada com payload diferente', async () => {
    mockInsertReturning.mockResolvedValue([]);
    mockSelectLimit.mockResolvedValue([
      {
        key: 'k-3',
        requestHash: hashPayload({ x: 1 }),
        status: 'completed',
        response: { success: true },
        expiresAt: new Date(Date.now() + 60_000),
      },
    ]);
    const handler = vi.fn();

    await expect(
      withIdempotency({ key: 'k-3', action: 'test', payload: { x: 2 } }, handler)
    ).rejects.toThrow(/Conflito de idempotência/i);
    expect(handler).not.toHaveBeenCalled();
  });

  it('lança erro quando operação concorrente está em processamento', async () => {
    const payload = { x: 1 };
    mockInsertReturning.mockResolvedValue([]);
    mockSelectLimit.mockResolvedValue([
      {
        key: 'k-4',
        requestHash: hashPayload(payload),
        status: 'processing',
        response: null,
        expiresAt: new Date(Date.now() + 60_000),
      },
    ]);

    await expect(
      withIdempotency({ key: 'k-4', action: 'test', payload }, vi.fn())
    ).rejects.toThrow(/já está em andamento/i);
  });

  it('permite nova tentativa quando registro anterior está failed', async () => {
    const payload = { x: 1 };
    mockInsertReturning.mockResolvedValue([]);
    mockSelectLimit.mockResolvedValue([
      {
        key: 'k-5',
        requestHash: hashPayload({ x: 99 }),
        status: 'failed',
        response: null,
        expiresAt: new Date(Date.now() + 60_000),
      },
    ]);
    mockUpdateReturning.mockResolvedValue([{ key: 'k-5' }]);
    const handler = vi.fn().mockResolvedValue({ success: true, retried: true });

    const res = await withIdempotency({ key: 'k-5', action: 'test', payload }, handler);
    expect(res).toEqual({ success: true, retried: true });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('marca status failed e relança erro se handler falhar', async () => {
    mockInsertReturning.mockResolvedValue([{ key: 'k-6' }]);
    const handler = vi.fn().mockRejectedValue(new Error('Falha DB'));

    await expect(
      withIdempotency({ key: 'k-6', action: 'test', payload: { x: 1 } }, handler)
    ).rejects.toThrow('Falha DB');

    expect(mockUpdateSet).toHaveBeenCalledWith({
      status: 'failed',
      response: null,
    });
  });

  it('bloqueia reuso cross-user e cross-unidade da mesma chave de idempotência', async () => {
    const payload = { x: 1 };
    mockInsertReturning.mockResolvedValue([]);
    mockSelectLimit.mockResolvedValueOnce([
      {
        key: 'k-cross-user',
        unidadeId: 'un-1',
        userId: 'user-a',
        requestHash: hashPayload(payload),
        status: 'completed',
        response: { ok: true },
        expiresAt: new Date(Date.now() + 60_000),
      },
    ]);

    await expect(
      withIdempotency(
        { key: 'k-cross-user', unidadeId: 'un-1', userId: 'user-b', action: 'test', payload },
        vi.fn()
      )
    ).rejects.toThrow(/outro escopo/i);

    mockSelectLimit.mockResolvedValueOnce([
      {
        key: 'k-cross-un',
        unidadeId: 'un-1',
        userId: 'user-a',
        requestHash: hashPayload(payload),
        status: 'completed',
        response: { ok: true },
        expiresAt: new Date(Date.now() + 60_000),
      },
    ]);

    await expect(
      withIdempotency(
        { key: 'k-cross-un', unidadeId: 'un-2', userId: 'user-a', action: 'test', payload },
        vi.fn()
      )
    ).rejects.toThrow(/outro escopo/i);
  });
});
