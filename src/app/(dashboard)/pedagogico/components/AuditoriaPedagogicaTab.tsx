'use client'

import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import {
  getAuditoriaPedagogica,
  type AuditoriaPedagogicaData,
} from '@/actions/auditoria-operacional'

const DIA_LABEL: Record<string, string> = {
  segunda: 'Seg',
  terca: 'Ter',
  quarta: 'Qua',
  quinta: 'Qui',
  sexta: 'Sex',
  sabado: 'Sáb',
  domingo: 'Dom',
}

export function AuditoriaPedagogicaTab() {
  const [data, setData] = useState<AuditoriaPedagogicaData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<'risco' | 'notas' | 'horarios'>('risco')

  const loadData = async () => {
    setLoading(true)
    setError(null)
    const res = await getAuditoriaPedagogica()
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

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-slate-500 gap-2 text-sm">
        <Loader2 className="animate-spin" size={18} />
        Calculando alertas pedagógicos...
      </div>
    )
  }

  if (error) {
    return (
      <div role="alert" className="p-4 bg-red-50 border border-red-200 text-red-700 dark:bg-red-950/40 dark:border-red-900/50 dark:text-red-300 rounded-lg text-sm">
        {error}
      </div>
    )
  }

  if (!data) return null

  const totalChoques =
    data.conflitosHorario.conflitosProfessor.length +
    data.conflitosHorario.conflitosTurma.length

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Auditoria & Alertas Pedagógicos
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {data.anoLetivo
              ? `Ano letivo ${data.anoLetivo.ano} • Indicadores calculados de forma determinística (somente disciplinas oficiais)`
              : 'Nenhum ano letivo ativo configurado.'}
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

      {/* Sub-pills */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setView('risco')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
            view === 'risco'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle size={15} />
          Risco Acadêmico ({data.riscoAcademico.totalEmRisco})
        </button>
        <button
          type="button"
          onClick={() => setView('notas')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
            view === 'notas'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
          }`}
        >
          <ClipboardList size={15} />
          Notas em Aberto ({data.notasEmAberto.totalPendencias})
        </button>
        <button
          type="button"
          onClick={() => setView('horarios')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
            view === 'horarios'
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
          }`}
        >
          <Clock size={15} />
          Choques de Horário ({totalChoques})
        </button>
      </div>

      {/* View 1: Risco Acadêmico */}
      {view === 'risco' && (
        data.riscoAcademico.totalEmRisco === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 bg-emerald-50/60 border border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900/50 rounded-xl text-center">
            <CheckCircle2 size={28} className="text-emerald-600 dark:text-emerald-400 mb-2" aria-hidden="true" />
            <p className="font-semibold text-emerald-900 dark:text-emerald-200">Nenhum aluno em alerta de risco</p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-1">
              Frequência acima de 80% e médias oficiais estáveis nos registros atuais.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="px-4 py-3 font-semibold">Aluno(a)</th>
                  <th className="px-4 py-3 font-semibold">Turma</th>
                  <th className="px-4 py-3 font-semibold">Frequência</th>
                  <th className="px-4 py-3 font-semibold">Média Oficial</th>
                  <th className="px-4 py-3 font-semibold">Alertas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.riscoAcademico.itens.map((item) => (
                  <tr key={item.matriculaId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {item.nomeCompleto}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{item.turmaNome}</td>
                    <td className="px-4 py-3 font-medium">
                      {item.percentualFrequencia !== null ? `${item.percentualFrequencia.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {item.mediaGeralOficial !== null ? item.mediaGeralOficial.toFixed(1) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {item.flags.map((f, idx) => (
                          <span
                            key={`${item.matriculaId}-${f.codigo}-${idx}`}
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
                              f.severidade === 'critico'
                                ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/50'
                                : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900/50'
                            }`}
                          >
                            {f.mensagem}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* View 2: Notas em Aberto */}
      {view === 'notas' && (
        data.notasEmAberto.totalPendencias === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 bg-emerald-50/60 border border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900/50 rounded-xl text-center">
            <CheckCircle2 size={28} className="text-emerald-600 dark:text-emerald-400 mb-2" aria-hidden="true" />
            <p className="font-semibold text-emerald-900 dark:text-emerald-200">Nenhuma nota obrigatória em aberto</p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-1">
              Todas as disciplinas obrigatórias dos períodos iniciados estão completas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  <th className="px-4 py-3 font-semibold">Período</th>
                  <th className="px-4 py-3 font-semibold">Turma</th>
                  <th className="px-4 py-3 font-semibold">Disciplina</th>
                  <th className="px-4 py-3 font-semibold text-right">Lançados</th>
                  <th className="px-4 py-3 font-semibold text-right">Faltantes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.notasEmAberto.itens.map((item) => (
                  <tr
                    key={`${item.periodoId}-${item.turmaId}-${item.disciplinaId}`}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                  >
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{item.periodoNome}</td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{item.turmaNome}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{item.disciplinaNome}</td>
                    <td className="px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                      {item.alunosComNota}/{item.totalAlunos}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900/50">
                        {item.faltantes}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* View 3: Choques de Horário */}
      {view === 'horarios' && (
        totalChoques === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 bg-emerald-50/60 border border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900/50 rounded-xl text-center">
            <CheckCircle2 size={28} className="text-emerald-600 dark:text-emerald-400 mb-2" aria-hidden="true" />
            <p className="font-semibold text-emerald-900 dark:text-emerald-200">Sem choques de horário na unidade</p>
            <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-1">
              Nenhum professor ou turma possui aulas sobrepostas no ano letivo atual.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {data.conflitosHorario.conflitosProfessor.length > 0 && (
              <div className="border border-red-200 dark:border-red-900/50 rounded-xl overflow-hidden">
                <div className="bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs font-semibold text-red-800 dark:text-red-200">
                  Conflitos de Professor ({data.conflitosHorario.conflitosProfessor.length})
                </div>
                <ul className="divide-y divide-red-100 dark:divide-red-900/40 text-sm bg-white dark:bg-slate-900">
                  {data.conflitosHorario.conflitosProfessor.map((c, idx) => (
                    <li key={`prof-${idx}`} className="px-4 py-3 text-slate-700 dark:text-slate-200">
                      <strong>{c.professorNome}</strong> ({DIA_LABEL[c.diaSemana] ?? c.diaSemana}):{' '}
                      {c.slotA.turmaNome} [{c.slotA.horarioInicio}–{c.slotA.horarioFim}] ×{' '}
                      {c.slotB.turmaNome} [{c.slotB.horarioInicio}–{c.slotB.horarioFim}]
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data.conflitosHorario.conflitosTurma.length > 0 && (
              <div className="border border-amber-200 dark:border-amber-900/50 rounded-xl overflow-hidden">
                <div className="bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Sobreposições na Mesma Turma ({data.conflitosHorario.conflitosTurma.length})
                </div>
                <ul className="divide-y divide-amber-100 dark:divide-amber-900/40 text-sm bg-white dark:bg-slate-900">
                  {data.conflitosHorario.conflitosTurma.map((c, idx) => (
                    <li key={`turma-${idx}`} className="px-4 py-3 text-slate-700 dark:text-slate-200">
                      <strong>{c.turmaNome}</strong> ({DIA_LABEL[c.diaSemana] ?? c.diaSemana}):{' '}
                      {c.slotA.disciplinaNome || 'Aula'} [{c.slotA.horarioInicio}–{c.slotA.horarioFim}] ×{' '}
                      {c.slotB.disciplinaNome || 'Aula'} [{c.slotB.horarioInicio}–{c.slotB.horarioFim}]
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )
      )}
    </div>
  )
}
