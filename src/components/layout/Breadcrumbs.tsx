'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const LABELS: Record<string, string> = {
  cadastros: 'Cadastros',
  pessoas: 'Pessoas',
  pedagogico: 'Pedagógico',
  secretaria: 'Secretaria',
  financeiro: 'Financeiro',
  rh: 'RH',
  aee: 'AEE',
  configuracoes: 'Configurações',
  apresentacao: 'Guias do Sistema',
  documentos: 'Documentos',
}

export function Breadcrumbs() {
  const pathname = usePathname() || '/'
  const segments = pathname.split('/').filter(Boolean)
  const items = segments.map((seg, i) => ({
    href: '/' + segments.slice(0, i + 1).join('/'),
    label: LABELS[seg] ?? decodeURIComponent(seg),
  }))

  return (
    <nav aria-label="Trilha de navegação" className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-sm font-medium">
      <Link href="/" className="hover:text-[var(--color-csm-red)] dark:hover:text-red-400 transition-colors">
        Início
      </Link>
      {items.length === 0 ? (
        <>
          <span aria-hidden>/</span>
          <span aria-current="page" className="text-slate-900 dark:text-white">Painel Inicial</span>
        </>
      ) : (
        items.map((item, i) => {
          const isLast = i === items.length - 1
          return (
            <span key={item.href} className="flex items-center gap-2">
              <span aria-hidden>/</span>
              {isLast ? (
                <span aria-current="page" className="text-slate-900 dark:text-white">{item.label}</span>
              ) : (
                <Link href={item.href} className="hover:text-[var(--color-csm-red)] dark:hover:text-red-400 transition-colors">
                  {item.label}
                </Link>
              )}
            </span>
          )
        })
      )}
    </nav>
  )
}
