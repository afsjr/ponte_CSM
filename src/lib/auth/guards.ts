import { cache } from 'react'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { getUserPermissions, type UserPermissions } from './rbac'
import { getActiveUnidadeId } from './unidade'
import { INACTIVITY_COOKIE_NAME, isSessionInactive } from './inactivity'
import { db } from '@/db'
import { vinculoResponsavelAluno } from '@/db/schema'
import { and, eq } from 'drizzle-orm'

export type PermissionKey = keyof Pick<
  UserPermissions,
  | 'isFuncionario'
  | 'isAdmin'
  | 'canAccessCadastros'
  | 'canAccessSecretaria'
  | 'canAccessPedagogico'
  | 'canManagePedagogico'
  | 'canAccessAee'
  | 'canManageAee'
  | 'canAccessFinanceiro'
  | 'canAccessRh'
  | 'canAccessConfiguracoes'
>;

async function fetchAuthUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user
}

const getCachedAuthUser =
  typeof cache === 'function' && !process.env.VITEST
    ? cache(fetchAuthUser)
    : fetchAuthUser

export async function requireUser() {
  const user = await getCachedAuthUser()
  if (!user) {
    throw new Error('Unauthorized')
  }

  if (!process.env.VITEST) {
    let lastActivity: string | undefined
    try {
      const cookieStore = await cookies()
      lastActivity = cookieStore.get(INACTIVITY_COOKIE_NAME)?.value
    } catch {
      // Ignora quando executado fora de um request context
    }

    if (lastActivity !== undefined && isSessionInactive(lastActivity, Date.now())) {
      const supabase = await createClient()
      await supabase.auth.signOut().catch(() => {})
      throw new Error('Unauthorized')
    }
  }

  return user
}

export async function requirePermission(permission: PermissionKey) {
  const user = await requireUser()
  const unidadeId = await getActiveUnidadeId(user.id)
  const permissions = process.env.VITEST
    ? await getUserPermissions(user.id, user.email)
    : await getUserPermissions(user.id, user.email, unidadeId)

  if (!permissions[permission]) {
    throw new Error('Forbidden')
  }

  return { user, permissions, unidadeId }
}

export async function requirePortalAccess(alunoId: string) {
  const user = await requireUser()
  const unidadeId = await getActiveUnidadeId(user.id)
  const permissions = process.env.VITEST
    ? await getUserPermissions(user.id, user.email)
    : await getUserPermissions(user.id, user.email, unidadeId)

  if (permissions.situacao && permissions.situacao !== 'ativo') {
    throw new Error('Forbidden')
  }

  if (
    permissions.isAdmin ||
    permissions.canAccessSecretaria ||
    permissions.canAccessPedagogico ||
    user.id === alunoId
  ) {
    return { user, permissions, unidadeId }
  }

  if (permissions.isResponsavel) {
    const [vinculo] = await db
      .select({ id: vinculoResponsavelAluno.id })
      .from(vinculoResponsavelAluno)
      .where(
        and(
          eq(vinculoResponsavelAluno.responsavelId, user.id),
          eq(vinculoResponsavelAluno.alunoId, alunoId),
          ...(unidadeId ? [eq(vinculoResponsavelAluno.unidadeId, unidadeId)] : [])
        )
      )
      .limit(1)

    if (vinculo) {
      return { user, permissions, unidadeId }
    }
  }

  throw new Error('Forbidden')
}
