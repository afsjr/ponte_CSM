import { describe, it, expect, vi, beforeEach } from 'vitest';
import { db } from '@/db';

const mockRequirePermission = vi.fn();

vi.mock('@/lib/auth/guards', () => ({
  requirePermission: (perm: string) => mockRequirePermission(perm),
}));

vi.mock('@/db', () => ({
  db: {
    select: vi.fn(),
  },
}));

import {
  getAuditoriaSecretaria,
  getAuditoriaPedagogica,
  getPendenciasRh,
} from './auditoria-operacional';

function makeChain(result: unknown[]) {
  const chain: Record<string, unknown> = {};
  chain.from = vi.fn().mockReturnValue(chain);
  chain.innerJoin = vi.fn().mockReturnValue(chain);
  chain.leftJoin = vi.fn().mockReturnValue(chain);
  chain.orderBy = vi.fn().mockReturnValue(chain);
  chain.limit = vi.fn().mockResolvedValue(result);
  chain.where = vi.fn().mockImplementation(() => {
    const p = Promise.resolve(result) as Promise<unknown[]> & {
      orderBy: () => typeof chain;
      limit: () => Promise<unknown[]>;
    };
    p.orderBy = () => chain as unknown as typeof chain;
    p.limit = () => Promise.resolve(result);
    return p;
  });
  return chain;
}

describe('auditoria-operacional Server Actions (RBAC & happy path)', () => {
  const UNIDADE_ID = '00000000-0000-5000-8000-000000000001';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('nega getAuditoriaSecretaria quando falta canAccessSecretaria', async () => {
    mockRequirePermission.mockRejectedValue(new Error('Forbidden'));
    const res = await getAuditoriaSecretaria();
    expect(res).toEqual({ success: false, error: 'Forbidden' });
    expect(mockRequirePermission).toHaveBeenCalledWith('canAccessSecretaria');
    expect(db.select).not.toHaveBeenCalled();
  });

  it('nega getAuditoriaPedagogica para professor sem canManagePedagogico', async () => {
    mockRequirePermission.mockRejectedValue(new Error('Forbidden'));
    const res = await getAuditoriaPedagogica();
    expect(res).toEqual({ success: false, error: 'Forbidden' });
    expect(mockRequirePermission).toHaveBeenCalledWith('canManagePedagogico');
    expect(db.select).not.toHaveBeenCalled();
  });

  it('nega getPendenciasRh quando falta canAccessRh', async () => {
    mockRequirePermission.mockRejectedValue(new Error('Forbidden'));
    const res = await getPendenciasRh();
    expect(res).toEqual({ success: false, error: 'Forbidden' });
    expect(mockRequirePermission).toHaveBeenCalledWith('canAccessRh');
    expect(db.select).not.toHaveBeenCalled();
  });

  it('getAuditoriaSecretaria retorna pendências de censo e turmas sem grade', async () => {
    mockRequirePermission.mockResolvedValue({ unidadeId: UNIDADE_ID, user: { id: 'u1' } });
    vi.mocked(db.select)
      .mockReturnValueOnce(makeChain([{ id: 'ano-1', ano: 2026 }]) as never)
      .mockReturnValueOnce(
        makeChain([
          {
            alunoId: 'a1',
            nomeCompleto: 'Maria Silva',
            cpf: null,
            dataNascimento: new Date('2018-03-10'),
            turmaNome: '1º Ano',
          },
        ]) as never
      )
      .mockReturnValueOnce(makeChain([]) as never) // enderecos
      .mockReturnValueOnce(makeChain([]) as never) // vinculos
      .mockReturnValueOnce(makeChain([{ id: 't1', nome: '1º Ano', serieId: 's1' }]) as never) // turmas
      .mockReturnValueOnce(makeChain([]) as never); // grades

    const res = await getAuditoriaSecretaria();
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.censo.totalComPendencia).toBe(1);
      expect(res.data.censo.resumo.semCpf).toBe(1);
      expect(res.data.censo.resumo.semEnderecoCep).toBe(1);
      expect(res.data.censo.resumo.semResponsavel).toBe(1);
      expect(res.data.turmasSemGrade).toEqual([{ id: 't1', nome: '1º Ano' }]);
    }
  });

  it('getAuditoriaPedagogica retorna estrutura vazia segura quando não há ano letivo ativo', async () => {
    mockRequirePermission.mockResolvedValue({ unidadeId: UNIDADE_ID, user: { id: 'u1' } });
    vi.mocked(db.select).mockReturnValueOnce(makeChain([]) as never);

    const res = await getAuditoriaPedagogica();
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.anoLetivo).toBeNull();
      expect(res.data.notasEmAberto.totalPendencias).toBe(0);
      expect(res.data.riscoAcademico.totalEmRisco).toBe(0);
      expect(res.data.conflitosHorario.conflitosProfessor).toEqual([]);
    }
  });

  it('getPendenciasRh retorna alertas sem expor dados sensíveis', async () => {
    mockRequirePermission.mockResolvedValue({ unidadeId: UNIDADE_ID, user: { id: 'u1' } });
    vi.mocked(db.select)
      .mockReturnValueOnce(
        makeChain([
          {
            pessoaId: 'c1',
            nomeCompleto: 'Ana Professora',
            situacao: 'ativo',
            dossieId: null,
            dataAdmissao: null,
          },
        ]) as never
      )
      .mockReturnValueOnce(makeChain([]) as never)
      .mockReturnValueOnce(makeChain([]) as never);

    const res = await getPendenciasRh();
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.totalAlertas).toBe(1);
      expect(res.data.itens[0].codigo).toBe('sem_dossie');
    }
  });

  it('rejeita Unauthorized e sanitiza erros inesperados de banco', async () => {
    mockRequirePermission.mockRejectedValueOnce(new Error('Unauthorized'));
    expect(await getAuditoriaSecretaria()).toEqual({ success: false, error: 'Unauthorized' });

    mockRequirePermission.mockResolvedValueOnce({ unidadeId: UNIDADE_ID, user: { id: 'u1' } });
    vi.mocked(db.select).mockImplementationOnce(() => {
      throw new Error('relation "secret_table" does not exist');
    });
    const res = await getPendenciasRh();
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error).not.toContain('secret_table');
      expect(res.error).toBe('Erro ao buscar pendências de RH.');
    }
  });
});
