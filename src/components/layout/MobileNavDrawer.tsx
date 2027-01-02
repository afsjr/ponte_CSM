'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { LucideGraduationCap, LucideMenu, LucideX } from 'lucide-react'
import type { UserPermissions } from '@/lib/auth/rbac'
import { SidebarNav } from './SidebarNav'
import { UnidadeSwitcher, type UnidadeSwitcherItem } from './UnidadeSwitcher'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function MobileNavDrawer({
  permissions,
  activeUnidadeId,
  activeUnidadeNome,
  unidades,
}: {
  permissions: UserPermissions
  activeUnidadeId: string
  activeUnidadeNome: string
  unidades: UnidadeSwitcherItem[]
}) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const prevPathnameRef = useRef(pathname)

  const closeDrawer = useCallback((restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus()
      })
    }
  }, [])

  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname
      if (open) {
        setOpen(false)
      }
    }
  }, [pathname, open])

  useEffect(() => {
    if (!open) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtnRef.current?.focus()

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeDrawer(true)
        return
      }

      if (e.key === 'Tab') {
        const container = drawerRef.current
        if (!container) return
        const focusable = Array.from(
          container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        )
        if (focusable.length === 0) return

        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        const active = document.activeElement as HTMLElement | null

        if (e.shiftKey) {
          if (!active || active === first || !container.contains(active)) {
            e.preventDefault()
            last.focus()
          }
        } else if (!active || active === last || !container.contains(active)) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, closeDrawer])

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir menu de navegação"
        aria-expanded={open}
        aria-controls="mobile-nav-drawer"
        className="md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] -ml-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
      >
        <LucideMenu size={22} aria-hidden="true" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 md:hidden print:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            aria-hidden="true"
            onClick={() => closeDrawer(true)}
          />

          <div
            id="mobile-nav-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu de navegação"
            className="relative z-10 flex flex-col w-72 max-w-[85vw] h-full bg-slate-900 text-slate-300 shadow-2xl border-r-4 border-[var(--color-csm-red)]"
          >
            <div className="h-16 flex items-center justify-between px-4 bg-slate-950 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2 font-bold text-white text-lg tracking-wide">
                <div className="bg-[var(--color-csm-red)] p-1.5 rounded-lg shadow-sm border border-[var(--color-csm-yellow)]">
                  <LucideGraduationCap size={20} className="text-white" aria-hidden="true" />
                </div>
                <span>PONTE CSM</span>
              </div>

              <button
                ref={closeBtnRef}
                type="button"
                onClick={() => closeDrawer(true)}
                aria-label="Fechar menu de navegação"
                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <LucideX size={20} aria-hidden="true" />
              </button>
            </div>

            <div className="px-4 py-3 border-b border-slate-800 bg-slate-950/60 shrink-0">
              <UnidadeSwitcher
                variant="drawer"
                activeUnidadeId={activeUnidadeId}
                activeUnidadeNome={activeUnidadeNome}
                unidades={unidades}
                onSwitched={() => closeDrawer(false)}
              />
            </div>

            <div className="flex-1 overflow-y-auto py-4">
              <SidebarNav
                permissions={permissions}
                onNavigate={() => closeDrawer(false)}
              />
            </div>

            <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-800 text-xs text-slate-400 text-center shrink-0">
              Colégio Santa Mônica &copy; 2026
            </div>
          </div>
        </div>
      )}
    </>
  )
}
