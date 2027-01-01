'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import dynamic from 'next/dynamic'
import { LucideGraduationCap, LucideLayers, LucideUsers, LucideBook, LucideHome, LucideListCollapse, LucideFileText, LucideAlertTriangle } from 'lucide-react'
import { NivelEnsinoTab } from './NivelEnsinoTab'

const TabFallback = () => (
  <div className="py-12 text-center text-sm text-gray-500 dark:text-slate-400">
    Carregando aba...
  </div>
)

const SerieTab = dynamic(() => import('./SerieTab').then(m => m.SerieTab), { loading: TabFallback })
const TurmaTab = dynamic(() => import('./TurmaTab').then(m => m.TurmaTab), { loading: TabFallback })
const DisciplinaTab = dynamic(() => import('./DisciplinaTab').then(m => m.DisciplinaTab), { loading: TabFallback })
const DiarioClasseTab = dynamic(() => import('./DiarioClasseTab').then(m => m.DiarioClasseTab), { loading: TabFallback })
const SalaTab = dynamic(() => import('./SalaTab').then(m => m.SalaTab), { loading: TabFallback })
const GradeCurricularTab = dynamic(() => import('./GradeCurricularTab').then(m => m.GradeCurricularTab), { loading: TabFallback })
const BoletimTab = dynamic(() => import('./BoletimTab').then(m => m.BoletimTab), { loading: TabFallback })
const PlanilhaNotasTab = dynamic(() => import('./PlanilhaNotasTab').then(m => m.PlanilhaNotasTab), { loading: TabFallback })
const CalendarioPedagogicoTab = dynamic(() => import('./CalendarioPedagogicoTab').then(m => m.CalendarioPedagogicoTab), { loading: TabFallback })
const AuditoriaPedagogicaTab = dynamic(() => import('./AuditoriaPedagogicaTab').then(m => m.AuditoriaPedagogicaTab), { loading: TabFallback })

const PEDAGOGICO_TABS_ALL = new Set([
  'niveis',
  'series',
  'grade_curricular',
  'turmas',
  'salas',
  'disciplinas',
  'diario',
  'boletins',
  'planilha_notas',
  'calendario',
  'auditoria',
])
const PEDAGOGICO_TABS_PROF = new Set(['diario', 'boletins', 'calendario'])

export function PedagogicoTabs({
  canManagePedagogico = false,
  currentUserId,
}: {
  canManagePedagogico?: boolean;
  currentUserId?: string;
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const allowedTabs = canManagePedagogico ? PEDAGOGICO_TABS_ALL : PEDAGOGICO_TABS_PROF
  const defaultTab = canManagePedagogico ? 'niveis' : 'diario'
  const tabParam = searchParams.get('tab')
  const [activeTab, setActiveTabState] = useState(
    tabParam && allowedTabs.has(tabParam) ? tabParam : defaultTab
  )

  useEffect(() => {
    if (tabParam && allowedTabs.has(tabParam) && tabParam !== activeTab) {
      setActiveTabState(tabParam)
    }
  }, [tabParam, allowedTabs, activeTab])

  const setActiveTab = (tab: string) => {
    setActiveTabState(tab)
    const params = new URLSearchParams(searchParams.toString())
    params.set('tab', tab)
    router.replace(`?${params.toString()}`, { scroll: false })
  }

  return (
    <div className="flex flex-col flex-1 bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-gray-200 dark:border-slate-800 overflow-hidden transition-colors duration-200">
      {/* Abas */}
      <div
        role="tablist"
        aria-label="Seções do Pedagógico"
        className="flex border-b border-gray-200 dark:border-slate-800 overflow-x-auto bg-gray-50/50 dark:bg-slate-900/50"
      >
        {canManagePedagogico && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('niveis')}
              className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'niveis' 
                  ? 'border-blue-600 text-blue-600 bg-white dark:bg-slate-900 dark:text-blue-400 dark:border-blue-500' 
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LucideLayers size={18} />
              Níveis de Ensino
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('series')}
              className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'series' 
                  ? 'border-blue-600 text-blue-600 bg-white dark:bg-slate-900 dark:text-blue-400 dark:border-blue-500' 
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LucideGraduationCap size={18} />
              Séries
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('grade_curricular')}
              className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'grade_curricular' 
                  ? 'border-blue-600 text-blue-600 bg-white dark:bg-slate-900 dark:text-blue-400 dark:border-blue-500' 
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LucideListCollapse size={18} />
              Grades Curriculares
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('turmas')}
              className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'turmas' 
                  ? 'border-blue-600 text-blue-600 bg-white dark:bg-slate-900 dark:text-blue-400 dark:border-blue-500' 
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LucideUsers size={18} />
              Turmas
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('salas')}
              className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'salas' 
                  ? 'border-blue-600 text-blue-600 bg-white dark:bg-slate-900 dark:text-blue-400 dark:border-blue-500' 
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LucideHome size={18} />
              Salas
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('disciplinas')}
              className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === 'disciplinas' 
                  ? 'border-blue-600 text-blue-600 bg-white dark:bg-slate-900 dark:text-blue-400 dark:border-blue-500' 
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <LucideBook size={18} />
              Disciplinas
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('diario')}
          className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'diario' 
              ? 'border-blue-600 text-blue-600 bg-white dark:bg-slate-900 dark:text-blue-400 dark:border-blue-500' 
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <LucideBook size={18} />
          Diário de Classe
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('boletins')}
          className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'boletins' 
              ? 'border-blue-600 text-blue-600 bg-white dark:bg-slate-900 dark:text-blue-400 dark:border-blue-500' 
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <LucideFileText size={18} />
          Boletins Individuais
        </button>
        {canManagePedagogico && (
          <button
            type="button"
            onClick={() => setActiveTab('planilha_notas')}
            className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'planilha_notas' 
                ? 'border-blue-600 text-blue-600 bg-white dark:bg-slate-900 dark:text-blue-400 dark:border-blue-500' 
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <LucideListCollapse size={18} />
            Planilha de Coordenação (Notas)
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('calendario')}
          className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'calendario' 
              ? 'border-blue-600 text-blue-600 bg-white dark:bg-slate-900 dark:text-blue-400 dark:border-blue-500' 
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          <LucideListCollapse size={18} />
          Calendário Pedagógico
        </button>
        {canManagePedagogico && (
          <button
            type="button"
            onClick={() => setActiveTab('auditoria')}
            className={`flex items-center gap-2 px-6 py-4 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'auditoria' 
                ? 'border-blue-600 text-blue-600 bg-white dark:bg-slate-900 dark:text-blue-400 dark:border-blue-500' 
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <LucideAlertTriangle size={18} />
            Auditoria & Alertas
          </button>
        )}
      </div>

      <div className="p-3 sm:p-6">
        {canManagePedagogico && activeTab === 'niveis' && <NivelEnsinoTab />}
        {canManagePedagogico && activeTab === 'series' && <SerieTab />}
        {canManagePedagogico && activeTab === 'grade_curricular' && <GradeCurricularTab />}
        {canManagePedagogico && activeTab === 'turmas' && <TurmaTab />}
        {canManagePedagogico && activeTab === 'salas' && <SalaTab />}
        {canManagePedagogico && activeTab === 'disciplinas' && <DisciplinaTab />}
        {activeTab === 'diario' && <DiarioClasseTab currentUserId={currentUserId} />}
        {activeTab === 'boletins' && <BoletimTab />}
        {canManagePedagogico && activeTab === 'planilha_notas' && <PlanilhaNotasTab />}
        {activeTab === 'calendario' && <CalendarioPedagogicoTab readOnly={!canManagePedagogico} />}
        {canManagePedagogico && activeTab === 'auditoria' && <AuditoriaPedagogicaTab />}
      </div>
    </div>
  )
}

