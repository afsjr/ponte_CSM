'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LucideLayoutDashboard,
  LucideUsers,
  LucideGraduationCap,
  LucideFileText,
  LucideSettings,
  LucideBrain,
  LucideHelpCircle,
  LucideDollarSign,
  LucideBriefcase,
} from 'lucide-react'
import type { UserPermissions } from '@/lib/auth/rbac'

export function SidebarNav({
  permissions,
  onNavigate,
}: {
  permissions: UserPermissions
  onNavigate?: () => void
}) {
  const pathname = usePathname() || '/'

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/')

  const linkClass = (href: string, hoverClass: string) =>
    isActive(href)
      ? 'flex items-center gap-3 px-3 py-2.5 rounded-lg text-white bg-[var(--color-csm-red)] hover:opacity-90 transition-opacity'
      : `flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${hoverClass}`

  return (
    <nav className="flex flex-col gap-1 px-4">
      <Link href="/" onClick={onNavigate} aria-current={isActive('/') ? 'page' : undefined} className={linkClass('/', 'hover:bg-slate-800 hover:text-[var(--color-csm-yellow)]')}>
        <LucideLayoutDashboard size={18} />
        <span className="font-medium">Painel Inicial</span>
      </Link>

      {(permissions.canAccessCadastros || permissions.canAccessSecretaria || permissions.canAccessPedagogico || permissions.canAccessFinanceiro || permissions.canAccessRh) && (
        <div className="mt-4 mb-1 text-xs font-semibold text-slate-500 uppercase px-3">
          Administração
        </div>
      )}

      {permissions.canAccessCadastros && (
        <Link href="/cadastros/pessoas" onClick={onNavigate} aria-current={isActive('/cadastros/pessoas') ? 'page' : undefined} className={linkClass('/cadastros/pessoas', 'hover:bg-slate-800 hover:text-[var(--color-csm-yellow)]')}>
          <LucideUsers size={18} />
          <span className="font-medium">Cadastros</span>
        </Link>
      )}

      {permissions.canAccessPedagogico && (
        <Link href="/pedagogico" onClick={onNavigate} aria-current={isActive('/pedagogico') ? 'page' : undefined} className={linkClass('/pedagogico', 'hover:bg-slate-800 hover:text-[var(--color-csm-yellow)]')}>
          <LucideGraduationCap size={18} />
          <span className="font-medium">Pedagógico</span>
        </Link>
      )}

      {permissions.canAccessSecretaria && (
        <Link href="/secretaria" onClick={onNavigate} aria-current={isActive('/secretaria') ? 'page' : undefined} className={linkClass('/secretaria', 'hover:bg-slate-800 hover:text-[var(--color-csm-yellow)]')}>
          <LucideFileText size={18} />
          <span className="font-medium">Secretaria</span>
        </Link>
      )}

      {permissions.canAccessFinanceiro && (
        <Link href="/financeiro" onClick={onNavigate} aria-current={isActive('/financeiro') ? 'page' : undefined} className={linkClass('/financeiro', 'hover:bg-slate-800 hover:text-[var(--color-csm-yellow)]')}>
          <LucideDollarSign size={18} />
          <span className="font-medium">Financeiro</span>
        </Link>
      )}

      {permissions.canAccessRh && (
        <Link href="/rh" onClick={onNavigate} aria-current={isActive('/rh') ? 'page' : undefined} className={linkClass('/rh', 'hover:bg-slate-800 hover:text-[var(--color-csm-yellow)]')}>
          <LucideBriefcase size={18} />
          <span className="font-medium">RH</span>
        </Link>
      )}

      {permissions.canAccessAee && (
        <>
          <div className="mt-4 mb-1 text-xs font-semibold text-slate-500 uppercase px-3">
            Inclusão e Acessibilidade
          </div>
          <Link href="/aee" onClick={onNavigate} aria-current={isActive('/aee') ? 'page' : undefined} className={linkClass('/aee', 'hover:bg-slate-800 hover:text-[var(--color-csm-green)]')}>
            <LucideBrain size={18} />
            <span className="font-medium">AEE</span>
          </Link>
        </>
      )}

      {permissions.canAccessConfiguracoes && (
        <>
          <div className="mt-4 mb-1 text-xs font-semibold text-slate-500 uppercase px-3">
            Sistema
          </div>
          <Link href="/configuracoes" onClick={onNavigate} aria-current={isActive('/configuracoes') ? 'page' : undefined} className={linkClass('/configuracoes', 'hover:bg-slate-800 hover:text-white')}>
            <LucideSettings size={18} />
            <span className="font-medium">Configurações</span>
          </Link>
        </>
      )}

      <div className="mt-4 mb-1 text-xs font-semibold text-slate-500 uppercase px-3">
        Treinamento
      </div>
      <Link href="/apresentacao" onClick={onNavigate} aria-current={isActive('/apresentacao') ? 'page' : undefined} className={linkClass('/apresentacao', 'hover:bg-slate-800 hover:text-[var(--color-csm-yellow)]')}>
        <LucideHelpCircle size={18} />
        <span className="font-medium">Guias de Perfis</span>
      </Link>
    </nav>
  )
}
