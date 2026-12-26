'use client'

import { useState, useEffect } from 'react'
import { getTurmas, getDisciplinas } from '@/actions/pedagogico'
import { getAnosLetivos } from '@/actions/secretaria'
import { getPlanilhaNotasTurma, upsertNotasBoletim } from '@/actions/coordenacao'
import { calcularMediaBimestral, parseNotaEscolar } from '@/lib/utils/pedagogico'
import { LucideLoader2, LucideSave, LucideCheckCircle } from 'lucide-react'

type PeriodoCol = {
  id?: string
  numero: number
  nome: string
  tipo: string
}

const DEFAULT_PERIODOS: PeriodoCol[] = [
  { numero: 1, nome: '1º Bimestre', tipo: 'bimestre' },
  { numero: 2, nome: '2º Bimestre', tipo: 'bimestre' },
  { numero: 3, nome: '3º Bimestre', tipo: 'bimestre' },
  { numero: 4, nome: '4º Bimestre', tipo: 'bimestre' },
]

export function PlanilhaNotasTab() {
  const [turmas, setTurmas] = useState<any[]>([])
  const [anosLetivos, setAnosLetivos] = useState<any[]>([])
  const [disciplinas, setDisciplinas] = useState<any[]>([])

  const [selectedTurmaId, setSelectedTurmaId] = useState<string>('')
  const [selectedAnoId, setSelectedAnoId] = useState<string>('')
  const [selectedDisciplinaId, setSelectedDisciplinaId] = useState<string>('')

  const [periodos, setPeriodos] = useState<PeriodoCol[]>(DEFAULT_PERIODOS)
  const [planilha, setPlanilha] = useState<any[]>([])
  const [configPorDisciplina, setConfigPorDisciplina] = useState<Record<string, { obrigatoria: boolean; compoeMedia: boolean; formaAvaliacao: string }>>({})
  const [loading, setLoading] = useState(false)

  const [draftNotas, setDraftNotas] = useState<Record<string, Record<number, string>>>({})
  const [saving, setSaving] = useState(false)
  const [successMsg, setSuccessMsg] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const disciplinaSelecionada = disciplinas.find(d => d.id === selectedDisciplinaId)
  const configAtiva = selectedDisciplinaId ? configPorDisciplina[selectedDisciplinaId] : undefined
  const formaAvaliacaoAtiva = configAtiva?.formaAvaliacao ?? disciplinaSelecionada?.formaAvaliacao ?? 'numerica'
  const isConceitual = formaAvaliacaoAtiva === 'conceitual'
  const ehComplementar = configAtiva ? !configAtiva.obrigatoria : (disciplinaSelecionada?.tipoBase && disciplinaSelecionada.tipoBase !== 'basica')

  useEffect(() => {
    loadInitialData()
  }, [])

  useEffect(() => {
    if (selectedTurmaId && selectedAnoId && selectedDisciplinaId) {
      loadPlanilha()
    } else {
      setPlanilha([])
    }
  }, [selectedTurmaId, selectedAnoId, selectedDisciplinaId])

  const loadInitialData = async () => {
    const [resTurmas, resAnos, resDisc] = await Promise.all([
      getTurmas(),
      getAnosLetivos(),
      getDisciplinas()
    ])

    if (resTurmas.success) setTurmas(resTurmas.data || [])
    if (resAnos && Array.isArray(resAnos)) setAnosLetivos(resAnos)
    if (resDisc.success) setDisciplinas(resDisc.data || [])

    if (resAnos && Array.isArray(resAnos) && resAnos.length > 0) {
      setSelectedAnoId(resAnos[0].id)
    }
  }

  const loadPlanilha = async () => {
    setLoading(true)
    setErrorMsg(null)
    setDraftNotas({})
    const res = await getPlanilhaNotasTurma(selectedTurmaId, selectedAnoId)
    if (res.success && res.data) {
      const cols = res.periodos && res.periodos.length > 0 ? res.periodos : DEFAULT_PERIODOS
      const cfgMap = (res as any).configPorDisciplina ?? {}
      setPeriodos(cols)
      setConfigPorDisciplina(cfgMap)
      setPlanilha(res.data)

      const discSel = disciplinas.find(d => d.id === selectedDisciplinaId)
      const formaSel = cfgMap[selectedDisciplinaId]?.formaAvaliacao ?? discSel?.formaAvaliacao ?? 'numerica'
      const usarConceitual = formaSel === 'conceitual'

      const newDrafts: Record<string, Record<number, string>> = {}
      res.data.forEach(aluno => {
        const notaDisc = aluno.notas.find((n: any) => n.disciplinaId === selectedDisciplinaId)
        const mapa: Record<number, string> = {}
        for (const p of cols) {
          if (usarConceitual) {
            mapa[p.numero] = notaDisc?.conceitosPorPeriodo?.[p.numero] ?? ''
          } else {
            const val = notaDisc?.notasPorPeriodo?.[p.numero] ?? notaDisc?.[`bimestre${p.numero}`]
            mapa[p.numero] = val !== null && val !== undefined ? (val / 100).toFixed(1) : ''
          }
        }
        newDrafts[aluno.id] = mapa
      })
      setDraftNotas(newDrafts)
    }
    setLoading(false)
  }

  const handleNotaChange = (alunoId: string, numeroPeriodo: number, val: string) => {
    const nextVal = isConceitual ? val.slice(0, 250) : val.replace(/[^0-9.,]/g, '')
    setDraftNotas(prev => ({
      ...prev,
      [alunoId]: {
        ...(prev[alunoId] || {}),
        [numeroPeriodo]: nextVal
      }
    }))
  }

  const handleSaveAll = async () => {
    setSaving(true)
    setSuccessMsg(false)
    setErrorMsg(null)

    try {
      if (!isConceitual) {
        for (const [, notas] of Object.entries(draftNotas)) {
          for (const p of periodos) {
            const parsed = parseNotaEscolar(notas[p.numero] ?? '')
            if (!parsed.valid) {
              setErrorMsg(`${p.nome}: ${parsed.error}`)
              setSaving(false)
              return
            }
          }
        }
      }

      const results = await Promise.all(
        Object.entries(draftNotas).map(([alunoId, notas]) => {
          if (isConceitual) {
            const conceitosPorPeriodo: Record<number, string | null> = {}
            for (const p of periodos) {
              const txt = (notas[p.numero] ?? '').trim()
              conceitosPorPeriodo[p.numero] = txt.length > 0 ? txt : null
            }
            return upsertNotasBoletim({
              alunoId,
              anoLetivoId: selectedAnoId,
              disciplinaId: selectedDisciplinaId,
              conceitosPorPeriodo,
            })
          }

          const notasPorPeriodo: Record<number, number | null> = {}
          for (const p of periodos) {
            const parsed = parseNotaEscolar(notas[p.numero] ?? '')
            notasPorPeriodo[p.numero] = parsed.valid ? parsed.value : null
          }

          return upsertNotasBoletim({
            alunoId,
            anoLetivoId: selectedAnoId,
            disciplinaId: selectedDisciplinaId,
            notasPorPeriodo,
          })
        })
      )

      const failed = results.find(r => !r.success)
      if (failed) {
        setErrorMsg(failed.error || 'Erro ao salvar as notas')
      } else {
        setSuccessMsg(true)
        setTimeout(() => setSuccessMsg(false), 3000)
        loadPlanilha()
      }
    } catch (err) {
      console.error(err)
      setErrorMsg('Erro ao salvar as notas')
    } finally {
      setSaving(false)
    }
  }

  const calcularPreviaMedia = (draft: Record<number, string>): string => {
    const vals = periodos.map(p => {
      const parsed = parseNotaEscolar(draft[p.numero] ?? '')
      return parsed.valid ? parsed.value : null
    })
    const res = calcularMediaBimestral(vals.map(valor => ({ valor })))
    return res.media !== null ? res.media.toFixed(1) : '-'
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-medium text-slate-900 dark:text-white">Planilha de Notas (Coordenação)</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Lançamento e edição em lote dinâmico conforme os períodos do ano letivo ({periodos.length} período(s)).
        </p>
      </div>

      <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-lg border border-slate-200 dark:border-slate-700 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Ano Letivo</label>
            <select
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md shadow-sm focus:ring-blue-500 bg-white dark:bg-slate-700 dark:text-white"
              value={selectedAnoId}
              onChange={e => setSelectedAnoId(e.target.value)}
            >
              <option value="">Selecione...</option>
              {anosLetivos.map(a => (
                <option key={a.id} value={a.id}>{a.ano}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Turma</label>
            <select
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md shadow-sm focus:ring-blue-500 bg-white dark:bg-slate-700 dark:text-white"
              value={selectedTurmaId}
              onChange={e => setSelectedTurmaId(e.target.value)}
            >
              <option value="">Selecione...</option>
              {turmas.map(t => (
                <option key={t.id} value={t.id}>{t.nome}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Disciplina</label>
            <select
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md shadow-sm focus:ring-blue-500 bg-white dark:bg-slate-700 dark:text-white"
              value={selectedDisciplinaId}
              onChange={e => setSelectedDisciplinaId(e.target.value)}
            >
              <option value="">Selecione...</option>
              {disciplinas.map(d => (
                <option key={d.id} value={d.id}>{d.nome}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="p-3 bg-green-50 border border-green-200 text-green-700 rounded-lg text-sm flex items-center gap-2">
          <LucideCheckCircle className="w-4 h-4" />
          Notas salvas com sucesso!
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center p-12 text-slate-500">
          <LucideLoader2 className="w-6 h-6 animate-spin mr-2" />
          Carregando planilha...
        </div>
      ) : planilha.length > 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden shadow-sm">
          <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-2 text-xs">
            <span className={`px-2.5 py-0.5 rounded-full font-medium ${
              isConceitual
                ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300'
                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
            }`}>
              Avaliação: {isConceitual ? 'Conceitual' : 'Por Nota (0–10)'}
            </span>
            {ehComplementar && (
              <span className="px-2.5 py-0.5 rounded-full font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                Complementar / Não obrigatória
              </span>
            )}
          </div>
          {isConceitual && (
            <datalist id="conceitos-sugeridos">
              <option value="A" />
              <option value="B" />
              <option value="C" />
              <option value="D" />
              <option value="Satisfatório" />
              <option value="Parcialmente Satisfatório" />
              <option value="Em Desenvolvimento" />
            </datalist>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-4 py-3 font-medium">Aluno</th>
                  {periodos.map(p => (
                    <th key={p.numero} className="px-3 py-3 font-medium text-center">
                      {p.nome}
                    </th>
                  ))}
                  <th className="px-4 py-3 font-medium text-center">{isConceitual ? 'Resultado' : 'Média'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {planilha.map(aluno => {
                  const draft = draftNotas[aluno.id] || {}
                  return (
                    <tr key={aluno.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-white">{aluno.nomeCompleto}</div>
                        <div className="text-xs text-slate-500">Mat: {aluno.numeroMatricula}</div>
                      </td>
                      {periodos.map(p => (
                        <td key={p.numero} className="px-3 py-2 text-center">
                          {isConceitual ? (
                            <input
                              type="text"
                              list="conceitos-sugeridos"
                              className="w-32 px-2 py-1 text-center border border-purple-300 dark:border-purple-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
                              value={draft[p.numero] ?? ''}
                              onChange={e => handleNotaChange(aluno.id, p.numero, e.target.value)}
                              placeholder="A, B, Satisfatório..."
                            />
                          ) : (
                            <input
                              type="text"
                              inputMode="decimal"
                              className="w-16 px-2 py-1 text-center border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                              value={draft[p.numero] ?? ''}
                              onChange={e => handleNotaChange(aluno.id, p.numero, e.target.value)}
                              placeholder="-"
                            />
                          )}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-center font-semibold text-slate-800 dark:text-slate-200">
                        {isConceitual ? (
                          <span className="text-xs text-purple-700 dark:text-purple-300 font-medium">Conceitual</span>
                        ) : (
                          calcularPreviaMedia(draft)
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-700 flex justify-end">
            <button
              onClick={handleSaveAll}
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-medium disabled:opacity-50"
            >
              {saving ? <LucideLoader2 className="w-4 h-4 animate-spin" /> : <LucideSave className="w-4 h-4" />}
              {isConceitual ? 'Salvar Todos os Conceitos' : 'Salvar Todas as Notas'}
            </button>
          </div>
        </div>
      ) : (
        selectedTurmaId && selectedAnoId && selectedDisciplinaId && (
          <div className="text-center p-8 text-slate-500 bg-slate-50 dark:bg-slate-800/30 rounded-lg border border-dashed border-slate-300 dark:border-slate-700">
            Nenhum aluno matriculado nesta turma para o ano letivo selecionado.
          </div>
        )
      )}
    </div>
  )
}
