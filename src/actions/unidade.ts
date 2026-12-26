'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { unidadeNegocio, usuarioUnidade } from '@/db/schema';
import { requireUser } from '@/lib/auth/guards';
import { invalidateUserPermissionsCache } from '@/lib/auth/rbac';
import { ACTIVE_UNIDADE_COOKIE } from '@/lib/auth/unidade-constants';

export async function selecionarUnidadeAtiva(unidadeId: string) {
  try {
    const user = await requireUser();

    if (!unidadeId || typeof unidadeId !== 'string') {
      return { success: false as const, error: 'Unidade inválida.' };
    }

    const [vinculo] = await db
      .select({
        unidadeId: unidadeNegocio.id,
        situacao: usuarioUnidade.situacao,
      })
      .from(usuarioUnidade)
      .innerJoin(unidadeNegocio, eq(unidadeNegocio.id, usuarioUnidade.unidadeId))
      .where(
        and(
          eq(usuarioUnidade.pessoaId, user.id),
          eq(usuarioUnidade.unidadeId, unidadeId),
          eq(unidadeNegocio.ativa, true)
        )
      )
      .limit(1);

    if (!vinculo) {
      return { success: false as const, error: 'Você não possui acesso a esta unidade.' };
    }

    if (vinculo.situacao === 'inativo') {
      return { success: false as const, error: 'Seu acesso nesta unidade ainda aguarda aprovação.' };
    }

    if (vinculo.situacao !== 'ativo') {
      return { success: false as const, error: 'Seu acesso nesta unidade está bloqueado.' };
    }

    const store = await cookies();
    store.set(ACTIVE_UNIDADE_COOKIE, vinculo.unidadeId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    invalidateUserPermissionsCache(user.id);
    revalidatePath('/', 'layout');
    return { success: true as const };
  } catch (error: any) {
    console.error('Erro ao selecionar unidade ativa:', error);
    return { success: false as const, error: error?.message || 'Erro ao selecionar unidade.' };
  }
}
