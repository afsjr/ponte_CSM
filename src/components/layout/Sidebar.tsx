import { LucideGraduationCap } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getUserPermissions, type UserPermissions } from '@/lib/auth/rbac'
import { SidebarNav } from './SidebarNav'

export async function Sidebar({ permissions: initialPermissions }: { permissions?: UserPermissions } = {}) {
  let permissions = initialPermissions;
  if (!permissions) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    permissions = await getUserPermissions(user?.id || '', user?.email);
  }

  return (
    <aside className="w-64 bg-slate-900 text-slate-300 flex flex-col h-full shadow-xl border-r-4 border-[var(--color-csm-red)]">
      <div className="h-16 flex items-center px-6 bg-slate-950 font-bold text-white text-lg tracking-wide border-b border-slate-800">
        <div className="flex items-center gap-2">
          <div className="bg-[var(--color-csm-red)] p-1.5 rounded-lg shadow-sm border border-[var(--color-csm-yellow)]">
            <LucideGraduationCap size={20} className="text-white" />
          </div>
          <span>PONTE CSM</span>
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto py-6">
        <SidebarNav permissions={permissions} />
      </div>
      
      <div className="p-4 border-t border-slate-800 text-xs text-slate-500 text-center">
        Colégio Santa Mônica &copy; 2026
      </div>
    </aside>
  )
}
