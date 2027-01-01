import { describe, it, expect, vi, beforeEach } from 'vitest';
import { listarAuditoria, verificarIntegridadeAuditoria } from './audit-admin';
import { requirePermission } from '@/lib/auth/guards';
import { db } from '@/db';
import { GENESIS_HASH, computeAuditChainHash } from '@/lib/security/audit-trail';

vi.mock('@/lib/auth/guards', () => ({
  requirePermission: vi.fn(),
}));

vi.mock('@/db', () => ({
  db: {
    select: vi.fn(),
  },
}));

function chainable(rows: any[]) {
  const obj: any = {};
  for (const m of ['from', 'leftJoin', 'where', 'orderBy', 'limit', 'offset']) {
    obj[m] = vi.fn(() => obj);
  }
  obj.then = (resolve: (v: unknown) => unknown) => resolve(rows);
  return obj;
}

describe('audit-admin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('bloqueia perfis sem canAccessConfiguracoes', async () => {
    vi.mocked(requirePermission).mockRejectedValue(new Error('Forbidden'));

    const resList = await listarAuditoria();
    expect(resList).toEqual({ success: false, error: 'Forbidden' });

    const resVerify = await verificarIntegridadeAuditoria();
    expect(resVerify).toEqual({ success: false, error: 'Forbidden' });
  });

  it('lista logs escopados por unidadeId para admin', async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: 'admin-1' } as any,
      permissions: { isAdmin: true, canAccessConfiguracoes: true } as any,
      unidadeId: 'un-1',
    });

    vi.mocked(db.select)
      .mockReturnValueOnce(
        chainable([
          {
            id: 'log-1',
            acao: 'update',
            categoria: 'documento',
            tabela: 'documento_gerado',
            registroId: 'doc-1',
            usuarioId: 'admin-1',
            usuarioNome: 'Admin',
            motivo: 'Revogação',
            dadosAntigos: null,
            dadosNovos: null,
            ipHash: 'abc',
            userAgent: 'UA',
            hashAnterior: GENESIS_HASH,
            hashAtual: 'h1',
            createdAt: new Date('2027-01-01T10:00:00.000Z'),
          },
        ]) as any
      )
      .mockReturnValueOnce(chainable([{ total: 1 }]) as any);

    const res = await listarAuditoria({ categoria: 'documento' });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.total).toBe(1);
      expect(res.logs[0].tabela).toBe('documento_gerado');
    }
  });

  it('verifica cadeia íntegra e detecta adulteração', async () => {
    vi.mocked(requirePermission).mockResolvedValue({
      user: { id: 'admin-1' } as any,
      permissions: { isAdmin: true, canAccessConfiguracoes: true } as any,
      unidadeId: 'un-1',
    });

    const createdAt = new Date('2027-01-01T10:00:00.000Z');
    const validHash = computeAuditChainHash({
      unidadeId: 'un-1',
      usuarioId: 'admin-1',
      acao: 'insert',
      categoria: 'documento',
      tabela: 'documento_gerado',
      registroId: 'doc-1',
      dadosAntigos: null,
      dadosNovos: { ok: true },
      motivo: 'Emissão',
      hashAnterior: GENESIS_HASH,
      createdAtIso: createdAt.toISOString(),
    });

    vi.mocked(db.select).mockReturnValueOnce(
      chainable([
        {
          id: 'log-1',
          unidadeId: 'un-1',
          usuarioId: 'admin-1',
          acao: 'insert',
          categoria: 'documento',
          tabela: 'documento_gerado',
          registroId: 'doc-1',
          dadosAntigos: null,
          dadosNovos: { ok: true },
          motivo: 'Emissão',
          hashAnterior: GENESIS_HASH,
          hashAtual: validHash,
          createdAt,
        },
      ]) as any
    );

    const ok = await verificarIntegridadeAuditoria();
    expect(ok).toEqual({ success: true, intact: true, checkedCount: 1, legacyCount: 0 });

    vi.mocked(db.select).mockReturnValueOnce(
      chainable([
        {
          id: 'log-1',
          unidadeId: 'un-1',
          usuarioId: 'admin-1',
          acao: 'insert',
          categoria: 'documento',
          tabela: 'documento_gerado',
          registroId: 'doc-1',
          dadosAntigos: null,
          dadosNovos: { ok: false }, // adulterado
          motivo: 'Emissão',
          hashAnterior: GENESIS_HASH,
          hashAtual: validHash,
          createdAt,
        },
      ]) as any
    );

    const bad = await verificarIntegridadeAuditoria();
    expect(bad).toMatchObject({ success: true, intact: false, brokenAtId: 'log-1', reason: 'hash_mismatch' });
  });
});
