'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { Calendar, UserCheck, FileText, AlertTriangle, Award, Megaphone, Users, ShieldCheck } from 'lucide-react'
import { AnoLetivoTab } from './AnoLetivoTab'

const TabFallback = () => (
  <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
    Carregando aba...
  </div>
)

const MatriculaTab = dynamic(() => import('./MatriculaTab').then(m => m.MatriculaTab), { loading: TabFallback })
const DocumentosTab = dynamic(() => import('./DocumentosTab').then(m => m.DocumentosTab), { loading: TabFallback })
const OcorrenciaTab = dynamic(() => import('./OcorrenciaTab').then(m => m.OcorrenciaTab), { loading: TabFallback })
const HistoricoTab = dynamic(() => import('./HistoricoTab').then(m => m.HistoricoTab), { loading: TabFallback })
const AvisosTab = dynamic(() => import('./AvisosTab').then(m => m.AvisosTab), { loading: TabFallback })
const VinculosTab = dynamic(() => import('./VinculosTab').then(m => m.VinculosTab), { loading: TabFallback })
const AuditoriaSecretariaTab = dynamic(() => import('./AuditoriaSecretariaTab').then(m => m.AuditoriaSecretariaTab), { loading: TabFallback })

export function SecretariaTabs() {
  const [activeTab, setActiveTab] = useState('ano_letivo')

  return (
    <div className="flex flex-col flex-1 bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-gray-200 dark:border-slate-800 overflow-hidden">
      {/* Abas */}
      <div className="flex border-b border-gray-200 dark:border-slate-800 overflow-x-auto bg-gray-50/50 dark:bg-slate-850/50">
        <button
          type="button"
          onClick={() => setActiveTab('ano_letivo')}
          className={`flex items-center gap-2 px-6 py-4 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'ano_letivo' 
              ? 'border-[var(--color-csm-red)] text-[var(--color-csm-red)] bg-white dark:bg-slate-900' 
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:border-gray-305 dark:hover:border-slate-705'
          }`}
        >
          <Calendar size={18} />
          Ano Letivo
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('matriculas')}
          className={`flex items-center gap-2 px-6 py-4 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'matriculas' 
              ? 'border-[var(--color-csm-red)] text-[var(--color-csm-red)] bg-white dark:bg-slate-900' 
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:border-gray-350 dark:hover:border-slate-750'
          }`}
        >
          <UserCheck size={18} />
          Matrículas
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('documentos')}
          className={`flex items-center gap-2 px-6 py-4 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'documentos' 
              ? 'border-[var(--color-csm-red)] text-[var(--color-csm-red)] bg-white dark:bg-slate-900' 
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:border-gray-350 dark:hover:border-slate-750'
          }`}
        >
          <FileText size={18} />
          Emissão de Documentos
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ocorrencias')}
          className={`flex items-center gap-2 px-6 py-4 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'ocorrencias' 
              ? 'border-[var(--color-csm-red)] text-[var(--color-csm-red)] bg-white dark:bg-slate-900' 
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:border-gray-350 dark:hover:border-slate-750'
          }`}
        >
          <AlertTriangle size={18} />
          Ocorrências
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('historico')}
          className={`flex items-center gap-2 px-6 py-4 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'historico' 
              ? 'border-[var(--color-csm-red)] text-[var(--color-csm-red)] bg-white dark:bg-slate-900' 
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:border-gray-350 dark:hover:border-slate-750'
          }`}
        >
          <Award size={18} />
          Histórico Escolar
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('avisos')}
          className={`flex items-center gap-2 px-6 py-4 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'avisos' 
              ? 'border-[var(--color-csm-red)] text-[var(--color-csm-red)] bg-white dark:bg-slate-900' 
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:border-gray-350 dark:hover:border-slate-750'
          }`}
        >
          <Megaphone size={18} />
          Mural de Avisos
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('vinculos')}
          className={`flex items-center gap-2 px-6 py-4 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'vinculos' 
              ? 'border-[var(--color-csm-red)] text-[var(--color-csm-red)] bg-white dark:bg-slate-900' 
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:border-gray-350 dark:hover:border-slate-750'
          }`}
        >
          <Users size={18} />
          Vínculos Familiares
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('auditoria')}
          className={`flex items-center gap-2 px-6 py-4 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
            activeTab === 'auditoria' 
              ? 'border-[var(--color-csm-red)] text-[var(--color-csm-red)] bg-white dark:bg-slate-900' 
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:border-gray-350 dark:hover:border-slate-750'
          }`}
        >
          <ShieldCheck size={18} />
          Auditoria / Censo
        </button>
      </div>

      <div className="p-6">
        {activeTab === 'ano_letivo' && <AnoLetivoTab />}
        {activeTab === 'matriculas' && <MatriculaTab />}
        {activeTab === 'documentos' && <DocumentosTab />}
        {activeTab === 'ocorrencias' && <OcorrenciaTab />}
        {activeTab === 'historico' && <HistoricoTab />}
        {activeTab === 'avisos' && <AvisosTab />}
        {activeTab === 'vinculos' && <VinculosTab />}
        {activeTab === 'auditoria' && <AuditoriaSecretariaTab />}
      </div>
    </div>
  )
}
