import { Sidebar } from '@/components/layout/Sidebar'
import { Header } from '@/components/layout/Header'
import { AssistenteFlutuante } from '@/components/layout/AssistenteFlutuante'
import { InactivityGuard } from '@/components/layout/InactivityGuard'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserPermissions } from '@/lib/auth/rbac'
import { getActiveUnidadeContext } from '@/lib/auth/unidade'
import { DEFAULT_UNIDADE_EB_ID, DEFAULT_UNIDADE_EB_NOME } from '@/lib/auth/unidade-constants'
import { getPerfilLabel, getSugestoesPorPerfil } from '@/lib/assistente/conhecimento'
import { getSugestoesContextuaisPorRota } from '@/lib/assistente/campos-guia'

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

  const { selection, unidades } = await getActiveUnidadeContext(user.id)

  if (selection.status === 'needs_selection') {
    redirect('/selecionar-unidade')
  }

  const activeUnidadeId =
    selection.status === 'selected' ? selection.unidade.unidadeId : DEFAULT_UNIDADE_EB_ID
  const activeUnidadeNome =
    selection.status === 'selected' ? selection.unidade.nome : DEFAULT_UNIDADE_EB_NOME

  const permissions = await getUserPermissions(user.id, user.email, activeUnidadeId)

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

  const unidadesAtivas = unidades
    .filter(u => u.situacao === 'ativo')
    .map(u => ({ unidadeId: u.unidadeId, nome: u.nome }))

  return (
    <div className="flex h-screen w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden transition-colors duration-200 print:block print:h-auto print:overflow-visible print:bg-white">
      {/* Sidebar (Desktop) */}
      <div className="hidden md:block print:hidden">
        <Sidebar permissions={permissions} />
      </div>

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 w-full overflow-hidden print:block print:overflow-visible">
        <Header
          userEmail={user.email ?? null}
          activeUnidadeId={activeUnidadeId}
          activeUnidadeNome={activeUnidadeNome}
          unidades={unidadesAtivas}
          permissions={permissions}
        />

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-6 print:overflow-visible print:p-0">
          <div className="max-w-7xl mx-auto w-full print:max-w-none print:m-0">
            {children}
          </div>
        </main>
      </div>

      <InactivityGuard />
      <AssistenteFlutuante
        perfilLabel={getPerfilLabel(permissions)}
        sugestoes={getSugestoesPorPerfil(permissions)}
        sugestoesPorRota={getSugestoesContextuaisPorRota(permissions)}
      />
    </div>
  )
}
