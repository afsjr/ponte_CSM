import {
  LucideUsers,
  LucideGraduationCap,
  LucideFileText,
  LucideSettings,
  LucideUserCheck,
  LucideBookOpen,
  LucideBrain,
  AlertCircle,
  UserPlus,
  DollarSign,
} from 'lucide-react'
import Link from 'next/link'
import { db } from '@/db'
import { sql } from 'drizzle-orm'
import { requireUser } from '@/lib/auth/guards'
import { getUserPermissions } from '@/lib/auth/rbac'
import { getActiveUnidadeId } from '@/lib/auth/unidade'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default async function DashboardHome() {
  let user;
  try {
    user = await requireUser()
  } catch {
    redirect('/login')
  }

  const unidadeId = await getActiveUnidadeId(user.id)
  const permissions = await getUserPermissions(user.id, user.email, unidadeId)

  const canSeeAcademicKpis =
    permissions.isAdmin ||
    permissions.canAccessCadastros ||
    permissions.canAccessSecretaria ||
    permissions.canAccessPedagogico

  const canSeePendingBanner = permissions.canAccessConfiguracoes

  let totalAlunos = 0
  let totalFuncionarios = 0
  let turmasAtivas = 0
  let matriculasAtivas = 0
  let pendentesAprovacao = 0

  if (canSeeAcademicKpis || canSeePendingBanner) {
    // Consolida os KPIs da unidade ativa em uma única viagem ao banco
    const [kpis] = await db
      .select({
        totalAlunos: sql<number>`(SELECT count(DISTINCT m.aluno_id) FROM matricula m WHERE m.unidade_id = ${unidadeId})`,
        totalFuncionarios: sql<number>`(SELECT count(*) FROM usuario_unidade uu INNER JOIN pessoa_classificacao pc ON pc.pessoa_id = uu.pessoa_id AND pc.tipo = 'funcionario' WHERE uu.unidade_id = ${unidadeId})`,
        turmasAtivas: sql<number>`(SELECT count(*) FROM turma WHERE unidade_id = ${unidadeId} AND situacao IN ('aberta', 'em_andamento'))`,
        matriculasAtivas: sql<number>`(SELECT count(*) FROM matricula WHERE unidade_id = ${unidadeId} AND status = 'ativo')`,
        pendentesAprovacao: sql<number>`(SELECT count(*) FROM usuario_unidade WHERE unidade_id = ${unidadeId} AND situacao = 'inativo')`,
      })
      .from(sql`(SELECT 1) AS _kpi`)

    totalAlunos = Number(kpis?.totalAlunos || 0)
    totalFuncionarios = Number(kpis?.totalFuncionarios || 0)
    turmasAtivas = Number(kpis?.turmasAtivas || 0)
    matriculasAtivas = Number(kpis?.matriculasAtivas || 0)
    pendentesAprovacao = Number(kpis?.pendentesAprovacao || 0)
  }

  type QuickLink = {
    href: string;
    title: string;
    desc: string;
    iconBg: string;
    hoverBorder: string;
    icon: typeof LucideUsers;
  }

  const quickLinks: QuickLink[] = []
  if (permissions.canAccessCadastros) {
    quickLinks.push({
      href: '/cadastros/pessoas',
      title: 'Cadastros',
      desc: 'Gestão de alunos, funcionários, responsáveis e turmas.',
      iconBg: 'bg-blue-50 text-blue-600',
      hoverBorder: 'hover:border-blue-200',
      icon: LucideUsers,
    })
  }
  if (permissions.canAccessPedagogico) {
    quickLinks.push({
      href: '/pedagogico',
      title: 'Módulo Pedagógico',
      desc: 'Lançamento de notas, faltas, diário de classe e boletins.',
      iconBg: 'bg-green-50 text-green-600',
      hoverBorder: 'hover:border-green-200',
      icon: LucideGraduationCap,
    })
  }
  if (permissions.canAccessSecretaria) {
    quickLinks.push({
      href: '/secretaria',
      title: 'Secretaria',
      desc: 'Contratos, histórico escolar, atestados e ocorrências.',
      iconBg: 'bg-purple-50 text-purple-600',
      hoverBorder: 'hover:border-purple-200',
      icon: LucideFileText,
    })
  }
  if (permissions.canAccessAee) {
    quickLinks.push({
      href: '/aee',
      title: 'AEE',
      desc: 'Prontuário, PEI, metas, atendimentos e documentos de inclusão.',
      iconBg: 'bg-teal-50 text-teal-600',
      hoverBorder: 'hover:border-teal-200',
      icon: LucideBrain,
    })
  }
  if (permissions.canAccessFinanceiro) {
    quickLinks.push({
      href: '/financeiro',
      title: 'Financeiro',
      desc: 'Contas a pagar/receber, DRE, margens e calendário tributário.',
      iconBg: 'bg-emerald-50 text-emerald-600',
      hoverBorder: 'hover:border-emerald-200',
      icon: DollarSign,
    })
  }
  if (permissions.canAccessRh) {
    quickLinks.push({
      href: '/rh',
      title: 'Recursos Humanos',
      desc: 'Dossiê do colaborador, férias, ocorrências funcionais e folha.',
      iconBg: 'bg-indigo-50 text-indigo-600',
      hoverBorder: 'hover:border-indigo-200',
      icon: LucideUsers,
    })
  }
  if (permissions.canAccessConfiguracoes) {
    quickLinks.push({
      href: '/configuracoes',
      title: 'Configurações',
      desc: 'Aprovação de professores, perfis de acesso e parâmetros.',
      iconBg: 'bg-slate-100 text-slate-600',
      hoverBorder: 'hover:border-slate-300',
      icon: LucideSettings,
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Bem-vindo(a) ao CSM Gestão</h1>
        <p className="text-gray-500">
          Selecione um dos módulos liberados para o seu perfil abaixo.
        </p>
      </div>

      {canSeePendingBanner && pendentesAprovacao > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 shadow-sm flex items-start gap-4">
          <div className="bg-amber-100 text-amber-600 p-2 rounded-lg mt-1">
            <AlertCircle size={20} />
          </div>
          <div className="flex-1">
            <h3 className="text-amber-800 font-semibold mb-1">Atenção: Acessos Pendentes</h3>
            <p className="text-amber-700 text-sm">
              Existem <strong>{pendentesAprovacao} conta(s) inativa(s)</strong> aguardando análise e liberação da administração.
            </p>
          </div>
          <div>
            <Link
              href="/configuracoes"
              className="inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              <UserPlus size={16} />
              Revisar Acessos
            </Link>
          </div>
        </div>
      )}

      {canSeeAcademicKpis && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex items-center gap-4 hover:border-blue-200 transition-colors">
            <div className="bg-blue-50 text-blue-600 p-3 rounded-lg">
              <LucideUsers size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-500 font-medium">Alunos Cadastrados</p>
              <h3 className="text-2xl font-bold text-gray-900">{totalAlunos}</h3>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex items-center gap-4 hover:border-purple-200 transition-colors">
            <div className="bg-purple-50 text-purple-600 p-3 rounded-lg">
              <LucideUserCheck size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-500 font-medium">Matrículas Ativas</p>
              <h3 className="text-2xl font-bold text-gray-900">{matriculasAtivas}</h3>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex items-center gap-4 hover:border-green-200 transition-colors">
            <div className="bg-green-50 text-green-600 p-3 rounded-lg">
              <LucideBookOpen size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-500 font-medium">Turmas Ativas</p>
              <h3 className="text-2xl font-bold text-gray-900">{turmasAtivas}</h3>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex items-center gap-4 hover:border-amber-200 transition-colors">
            <div className="bg-amber-50 text-amber-600 p-3 rounded-lg">
              <LucideGraduationCap size={24} />
            </div>
            <div>
              <p className="text-sm text-gray-500 font-medium">Funcionários</p>
              <h3 className="text-2xl font-bold text-gray-900">{totalFuncionarios}</h3>
            </div>
          </div>
        </div>
      )}

      <h2 className="text-lg font-bold text-gray-900 mt-2">Acesso Rápido</h2>

      {quickLinks.length === 0 ? (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-600">
          Nenhum módulo foi liberado para o seu perfil ainda. Solicite a liberação ao administrador.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickLinks.map(item => {
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`bg-white border border-gray-200 rounded-xl p-6 hover:shadow-md ${item.hoverBorder} transition-all group`}
              >
                <div className={`${item.iconBg} w-12 h-12 rounded-lg flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                  <Icon size={24} />
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">{item.title}</h3>
                <p className="text-sm text-gray-500 line-clamp-2">{item.desc}</p>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
