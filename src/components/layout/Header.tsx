import { logout } from '@/app/login/actions'
import { LucideLogOut, LucideUserCircle, LucideHelpCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { Breadcrumbs } from './Breadcrumbs'
import { UnidadeSwitcher, type UnidadeSwitcherItem } from './UnidadeSwitcher'
import { DEFAULT_UNIDADE_EB_ID, DEFAULT_UNIDADE_EB_NOME } from '@/lib/auth/unidade-constants'

export async function Header({
  userEmail,
  activeUnidadeId = DEFAULT_UNIDADE_EB_ID,
  activeUnidadeNome = DEFAULT_UNIDADE_EB_NOME,
  unidades = [],
}: {
  userEmail?: string | null;
  activeUnidadeId?: string;
  activeUnidadeNome?: string;
  unidades?: UnidadeSwitcherItem[];
} = {}) {
  let resolvedEmail = userEmail;
  if (resolvedEmail === undefined) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    resolvedEmail = user?.email ?? null
  }

  return (
    <header className="h-16 bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 flex items-center justify-between px-6 shadow-sm z-10 transition-colors duration-200 print:hidden">
      <div className="flex items-center gap-4">
        <Breadcrumbs />
        <UnidadeSwitcher
          activeUnidadeId={activeUnidadeId}
          activeUnidadeNome={activeUnidadeNome}
          unidades={unidades}
        />
      </div>

      <div className="flex items-center gap-6">
        <Link 
          href="/apresentacao"
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[var(--color-csm-red)] dark:hover:text-red-400 transition-colors dark:text-slate-450"
        >
          <LucideHelpCircle size={14} />
          <span>Guia do Sistema</span>
        </Link>
        
        <div className="h-6 w-px bg-gray-200 dark:bg-slate-800"></div>

        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <LucideUserCircle size={20} className="text-slate-400 dark:text-slate-500" />
          <span className="font-medium hidden sm:inline-block text-slate-700 dark:text-slate-200">{resolvedEmail}</span>
        </div>
        
        <div className="h-6 w-px bg-gray-200 dark:bg-slate-800"></div>

        <form action={logout}>
          <button className="flex items-center gap-2 text-sm font-medium text-red-600 hover:text-red-700 transition-colors">
            <LucideLogOut size={16} />
            <span className="hidden sm:inline-block">Sair</span>
          </button>
        </form>
      </div>
    </header>
  )
}
