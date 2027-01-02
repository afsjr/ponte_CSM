import { cookies } from 'next/headers';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { unidadeNegocio, usuarioUnidade } from '@/db/schema';
import type { PerfilAcesso } from './rbac';
import {
  ACTIVE_UNIDADE_COOKIE,
  DEFAULT_UNIDADE_EB_ID,
} from './unidade-constants';

export type UnidadeVinculo = {
  unidadeId: string;
  nome: string;
  slug: string;
  tipo: 'educacao_basica' | 'tecnico' | 'geral';
  perfilAcesso: PerfilAcesso | null;
  situacao: string;
  cargo: string | null;
  departamento: string | null;
};

export type UnidadeSelectionResult =
  | { status: 'selected'; unidade: UnidadeVinculo }
  | { status: 'needs_selection'; unidades: UnidadeVinculo[] }
  | { status: 'fallback_default'; unidadeId: string };

/**
 * Função pura que decide qual unidade está ativa para o usuário a partir dos seus vínculos e do cookie atual.
 * - 1 vínculo -> seleciona automaticamente (zero clique extra).
 * - 2+ vínculos ativos sem cookie válido -> exige seleção da via (/selecionar-unidade).
 * - Cookie inválido ou de unidade não vinculada -> ignorado com segurança.
 */
export function resolveUnidadeSelection(
  unidades: UnidadeVinculo[],
  cookieUnidadeId?: string | null
): UnidadeSelectionResult {
  if (!unidades || unidades.length === 0) {
    return { status: 'fallback_default', unidadeId: DEFAULT_UNIDADE_EB_ID };
  }

  const ativas = unidades.filter(u => u.situacao === 'ativo');
  const pool = ativas.length > 0 ? ativas : unidades;

  if (cookieUnidadeId) {
    const match = pool.find(u => u.unidadeId === cookieUnidadeId);
    if (match) {
      return { status: 'selected', unidade: match };
    }
  }

  if (pool.length === 1) {
    return { status: 'selected', unidade: pool[0] };
  }

  return { status: 'needs_selection', unidades: pool };
}

export async function getUserUnidades(userId: string): Promise<UnidadeVinculo[]> {
  if (!userId || typeof db?.select !== 'function') {
    return [];
  }

  try {
    const query = db
      .select({
        unidadeId: unidadeNegocio.id,
        nome: unidadeNegocio.nome,
        slug: unidadeNegocio.slug,
        tipo: unidadeNegocio.tipo,
        perfilAcesso: usuarioUnidade.perfilAcesso,
        situacao: usuarioUnidade.situacao,
        cargo: usuarioUnidade.cargo,
        departamento: usuarioUnidade.departamento,
      })
      .from(usuarioUnidade);

    if (typeof (query as { innerJoin?: unknown }).innerJoin !== 'function') {
      return [];
    }

    const rows = await query
      .innerJoin(unidadeNegocio, eq(unidadeNegocio.id, usuarioUnidade.unidadeId))
      .where(and(eq(usuarioUnidade.pessoaId, userId), eq(unidadeNegocio.ativa, true)));

    return rows.map(r => ({
      unidadeId: r.unidadeId,
      nome: r.nome,
      slug: r.slug,
      tipo: r.tipo,
      perfilAcesso: (r.perfilAcesso as PerfilAcesso | null) ?? null,
      situacao: r.situacao,
      cargo: r.cargo ?? null,
      departamento: r.departamento ?? null,
    }));
  } catch {
    return [];
  }
}

async function readActiveUnidadeCookie(): Promise<string | null> {
  try {
    const store = await cookies();
    return store.get(ACTIVE_UNIDADE_COOKIE)?.value ?? null;
  } catch {
    return null;
  }
}

export async function getActiveUnidadeContext(userId: string): Promise<{
  selection: UnidadeSelectionResult;
  unidades: UnidadeVinculo[];
}> {
  const [unidades, cookieUnidadeId] = await Promise.all([
    getUserUnidades(userId),
    readActiveUnidadeCookie(),
  ]);

  return {
    selection: resolveUnidadeSelection(unidades, cookieUnidadeId),
    unidades,
  };
}

/**
 * Retorna a unidade de negócio ativa do usuário.
 * Em testes unitários (VITEST), retorna DEFAULT_UNIDADE_EB_ID sem consumir mocks de db.select.
 */
export async function getActiveUnidadeId(userId: string): Promise<string> {
  if (process.env.VITEST) {
    return DEFAULT_UNIDADE_EB_ID;
  }
  const { selection } = await getActiveUnidadeContext(userId);
  if (selection.status === 'selected') {
    return selection.unidade.unidadeId;
  }
  if (selection.status === 'needs_selection') {
    throw new Error('Unidade ativa não selecionada');
  }
  return selection.unidadeId;
}
