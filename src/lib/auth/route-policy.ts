import { redirect } from 'next/navigation';
import { getUserPermissions, type UserPermissions } from './rbac';
import { requireUser, type PermissionKey } from './guards';
import { getActiveUnidadeContext } from './unidade';

/**
 * Fonte única da verdade para autorização de rotas de módulo do Dashboard.
 * Todo módulo em `src/app/(dashboard)/<modulo>/` deve estar listado aqui
 * e possuir um `layout.tsx` chamando `assertDashboardModuleAccess('<modulo>')`.
 */
export const DASHBOARD_MODULE_PERMISSIONS = {
  cadastros: 'canAccessCadastros',
  pedagogico: 'canAccessPedagogico',
  secretaria: 'canAccessSecretaria',
  financeiro: 'canAccessFinanceiro',
  rh: 'canAccessRh',
  aee: 'canAccessAee',
  configuracoes: 'canAccessConfiguracoes',
} as const satisfies Record<string, PermissionKey>;

export type DashboardModuleKey = keyof typeof DASHBOARD_MODULE_PERMISSIONS;
export type PortalRouteKey = 'aluno' | 'responsavel';

export function hasAnyDashboardModuleAccess(permissions: UserPermissions): boolean {
  return (Object.values(DASHBOARD_MODULE_PERMISSIONS) as PermissionKey[]).some(
    key => permissions[key]
  );
}

export function canAccessDashboardModule(
  permissions: UserPermissions,
  moduleKey: DashboardModuleKey
): boolean {
  if (permissions.situacao && permissions.situacao !== 'ativo') {
    return false;
  }
  if (!permissions.isFuncionario) {
    return false;
  }
  return Boolean(permissions[DASHBOARD_MODULE_PERMISSIONS[moduleKey]]);
}

export function canAccessPortalAluno(permissions: UserPermissions): boolean {
  if (permissions.situacao && permissions.situacao !== 'ativo') {
    return false;
  }
  return (
    permissions.isAluno ||
    permissions.isAdmin ||
    permissions.canAccessSecretaria ||
    permissions.canManagePedagogico
  );
}

export function canAccessPortalResponsavel(permissions: UserPermissions): boolean {
  if (permissions.situacao && permissions.situacao !== 'ativo') {
    return false;
  }
  return (
    permissions.isResponsavel ||
    permissions.isAdmin ||
    permissions.canAccessSecretaria ||
    permissions.canManagePedagogico
  );
}

export function getDefaultHomeForPermissions(permissions: UserPermissions): string {
  if (permissions.situacao === 'inativo') {
    return '/em-analise';
  }
  if (permissions.situacao && permissions.situacao !== 'ativo') {
    return '/acesso-bloqueado';
  }
  if (!permissions.isFuncionario) {
    if (permissions.isAluno) return '/aluno';
    if (permissions.isResponsavel) return '/responsavel';
    return '/acesso-bloqueado';
  }
  if (!hasAnyDashboardModuleAccess(permissions)) {
    return '/acesso-bloqueado';
  }
  return '/';
}

async function resolveSessionAndPermissions() {
  let user;
  try {
    user = await requireUser();
  } catch {
    redirect('/login');
  }

  let permissions: UserPermissions;
  if (process.env.VITEST) {
    permissions = await getUserPermissions(user.id, user.email);
  } else {
    const { selection } = await getActiveUnidadeContext(user.id);
    if (selection.status === 'needs_selection') {
      redirect('/selecionar-unidade');
    }
    const activeUnidadeId =
      selection.status === 'selected' ? selection.unidade.unidadeId : selection.unidadeId;
    permissions = await getUserPermissions(user.id, user.email, activeUnidadeId);
  }

  if (permissions.situacao === 'inativo') {
    redirect('/em-analise');
  }
  if (permissions.situacao && permissions.situacao !== 'ativo') {
    redirect('/acesso-bloqueado');
  }

  return { user, permissions };
}

export async function assertDashboardModuleAccess(moduleKey: DashboardModuleKey) {
  const { user, permissions } = await resolveSessionAndPermissions();

  if (!canAccessDashboardModule(permissions, moduleKey)) {
    redirect('/acesso-bloqueado');
  }

  return { user, permissions };
}

export async function assertPortalBaseAccess() {
  return await resolveSessionAndPermissions();
}

export async function assertPortalRouteAccess(portal: PortalRouteKey) {
  const { user, permissions } = await assertPortalBaseAccess();

  const allowed =
    portal === 'aluno'
      ? canAccessPortalAluno(permissions)
      : canAccessPortalResponsavel(permissions);

  if (!allowed) {
    const fallback = getDefaultHomeForPermissions(permissions);
    redirect(fallback === `/${portal}` ? '/acesso-bloqueado' : fallback);
  }

  return { user, permissions };
}
