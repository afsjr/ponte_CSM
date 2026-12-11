import { Sidebar } from '@/components/layout/Sidebar'
import { Header } from '@/components/layout/Header'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserPermissions } from '@/lib/auth/rbac'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const permissions = await getUserPermissions(user.id, user.email)

  if (permissions.situacao === 'inativo') {
    redirect('/em-analise')
  }

  if (permissions.situacao && permissions.situacao !== 'ativo') {
    redirect('/acesso-bloqueado')
  }

  if (!permissions.isFuncionario) {
    if (permissions.isAluno) {
      redirect('/aluno')
    }
    if (permissions.isResponsavel) {
      redirect('/responsavel')
    }
    redirect('/acesso-bloqueado')
  }

  return (
    <div className="flex h-screen w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden transition-colors duration-200">
      {/* Sidebar (Desktop) */}
      <div className="hidden md:block">
        <Sidebar permissions={permissions} />
      </div>

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 w-full overflow-hidden">
        <Header userEmail={user.email ?? null} />

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-7xl mx-auto w-full">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
