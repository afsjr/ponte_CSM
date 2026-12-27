'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import {
  getAuditoriaSecretaria,
  type AuditoriaSecretariaData,
} from '@/actions/auditoria-operacional'

type FiltroPendencia = 'todos' | 'CPF ausente' | 'Data de nascimento ausente' | 'Endereço/CEP ausente' | 'Sem responsável vinculado'

export function AuditoriaSecretariaTab() {
  const [data, setData] = useState<AuditoriaSecretariaData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<FiltroPendencia>('todos')

  const loadData = async () => {
    setLoading(true)
    setError(null)
    const res = await getAuditoriaSecretaria()
    if (res.success) {
      setData(res.data)
    } else {
      setError(res.error)
    }
    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [])

  const itensFiltrados = useMemo(() => {
    if (!data) return []
    if (filtro === 'todos') return data.censo.itens
    return data.censo.itens.filter((i) => i.pendencias.includes(filtro))
  }, [data, filtro])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-slate-500 gap-2 text-sm">
        <Loader2 className="animate-spin" size={18} />
        Auditando cadastros e Censo Escolar...
      </div>
    )
  }

  if (error) {
    return (
      <div role="alert" className="p-4 bg-red-50 border border-red-200 text-red-700 dark:bg-red-950/40 dark:border-red-900/50 dark:text-red-300 rounded-lg text-sm flex items-center justify-between gap-3 flex-wrap">
        <span>{error}</span>
        <button
          type="button"
          onClick={loadData}
          className="px-3 py-1.5 text-xs font-semibold rounded-md border border-red-300 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40"
        >
          Tentar novamente
        </button>
      </div>
    )
  }

  if (!data) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Auditoria de Cadastros / Censo Escolar
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {data.anoLetivo
              ? `Ano letivo ${data.anoLetivo.ano} • ${data.censo.totalAlunosAnalisados} aluno(s) ativo(s) verificado(s)`
              : `${data.censo.totalAlunosAnalisados} aluno(s) ativo(s) verificado(s)`}
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <RefreshCw size={15} />
          Atualizar
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Sem CPF', value: data.censo.resumo.semCpf, key: 'CPF ausente' as FiltroPendencia },
          { label: 'Sem Data Nasc.', value: data.censo.resumo.semDataNascimento, key: 'Data de nascimento ausente' as FiltroPendencia },
          { label: 'Sem Endereço/CEP', value: data.censo.resumo.semEnderecoCep, key: 'Endereço/CEP ausente' as FiltroPendencia },
          { label: 'Sem Responsável', value: data.censo.resumo.semResponsavel, key: 'Sem responsável vinculado' as FiltroPendencia },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setFiltro((prev) => (prev === card.key ? 'todos' : card.key))}
            className={`text-left p-4 rounded-xl border transition-colors ${
              filtro === card.key
                ? 'border-[var(--color-csm-red)] bg-red-50/40 dark:bg-red-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
            }`}
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
            <p className={`text-2xl font-bold mt-1 ${card.value > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {card.value}
            </p>
          </button>
        ))}
      </div>

      {/* Turmas sem grade */}
      {data.turmasSemGrade.length > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-950/40 dark:border-amber-900/50 dark:text-amber-200 rounded-xl text-sm">
          <div className="font-semibold flex items-center gap-2 mb-1">
            <AlertTriangle size={16} aria-hidden="true" />
            Turmas ativas sem Grade Curricular vinculada ({data.turmasSemGrade.length})
          </div>
          <p className="text-xs text-amber-800 dark:text-amber-300">
            {data.turmasSemGrade.map((t) => t.nome).join(', ')}
          </p>
        </div>
      )}

      {/* Tabela de pendências */}
      {data.censo.totalComPendencia === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center bg-emerald-50/60 border border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900/50 rounded-xl">
          <CheckCircle2 size={32} className="text-emerald-600 dark:text-emerald-400 mb-2" aria-hidden="true" />
          <p className="font-semibold text-emerald-900 dark:text-emerald-200">Nenhuma pendência cadastral encontrada</p>
          <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-1">
            Todos os alunos ativos possuem CPF, data de nascimento, endereço/CEP e responsável vinculado.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtro !== 'todos' && (
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
              <span>
                Filtrando por: <strong>{filtro}</strong> ({itensFiltrados.length})
              </span>
              <button
                type="button"
                onClick={() => setFiltro('todos')}
                className="text-blue-600 hover:underline font-medium"
              >
                Limpar filtro
              </button>
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="px-4 py-3 font-semibold">Aluno(a)</th>
                  <th className="px-4 py-3 font-semibold">Turma</th>
                  <th className="px-4 py-3 font-semibold">Pendências</th>
                  <th className="px-4 py-3 font-semibold text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {itensFiltrados.map((item) => (
                  <tr key={item.alunoId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {item.nomeCompleto}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{item.turmaNome}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {item.pendencias.map((p) => (
                          <span
                            key={p}
                            className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900/50"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={
                          item.pendencias.length === 1 && item.pendencias[0] === 'Sem responsável vinculado'
                            ? `/secretaria?tab=vinculos&alunoId=${item.alunoId}`
                            : `/cadastros/pessoas/${item.alunoId}/editar`
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        {item.pendencias.length === 1 && item.pendencias[0] === 'Sem responsável vinculado'
                          ? 'Vincular'
                          : 'Corrigir'}
                        <ArrowRight size={12} aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
