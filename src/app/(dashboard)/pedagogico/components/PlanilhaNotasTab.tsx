'use client'

import { useState, useEffect } from 'react'
import { getTurmas, getDisciplinas } from '@/actions/pedagogico'
import { getAnosLetivos } from '@/actions/secretaria'
import { getPlanilhaNotasTurma, upsertNotasBoletim } from '@/actions/coordenacao'
import { calcularMediaBimestral, parseNotaEscolar } from '@/lib/utils/pedagogico'
import { LucideLoader2, LucideSave, LucideCheckCircle } from 'lucide-react'

type DraftBimestres = {
  b1: string
  b2: string
  b3: string
  b4: string
}

export function PlanilhaNotasTab() {
  const [turmas, setTurmas] = useState<any[]>([])
  const [anosLetivos, setAnosLetivos] = useState<any[]>([])
  const [disciplinas, setDisciplinas] = useState<any[]>([])

  const [selectedTurmaId, setSelectedTurmaId] = useState<string>('')
  const [selectedAnoId, setSelectedAnoId] = useState<string>('')
  const [selectedDisciplinaId, setSelectedDisciplinaId] = useState<string>('')

  const [planilha, setPlanilha] = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  const [draftNotas, setDraftNotas] = useState<Record<string, DraftBimestres>>({})
  const [saving, setSaving] = useState(false)
  const [successMsg, setSuccessMsg] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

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
      setPlanilha(res.data)

      const newDrafts: Record<string, DraftBimestres> = {}
      res.data.forEach(aluno => {
        const notaDisc = aluno.notas.find((n: any) => n.disciplinaId === selectedDisciplinaId)
        newDrafts[aluno.id] = {
          b1: notaDisc && notaDisc.bimestre1 != null ? (notaDisc.bimestre1 / 100).toFixed(1) : '',
          b2: notaDisc && notaDisc.bimestre2 != null ? (notaDisc.bimestre2 / 100).toFixed(1) : '',
          b3: notaDisc && notaDisc.bimestre3 != null ? (notaDisc.bimestre3 / 100).toFixed(1) : '',
          b4: notaDisc && notaDisc.bimestre4 != null ? (notaDisc.bimestre4 / 100).toFixed(1) : '',
        }
      })
      setDraftNotas(newDrafts)
    }
    setLoading(false)
  }

  const handleNotaChange = (alunoId: string, bimestre: keyof DraftBimestres, val: string) => {
    const validVal = val.replace(/[^0-9.,]/g, '')
    setDraftNotas(prev => ({
      ...prev,
      [alunoId]: {
        ...(prev[alunoId] || { b1: '', b2: '', b3: '', b4: '' }),
        [bimestre]: validVal
      }
    }))
  }

  const handleSaveAll = async () => {
    setSaving(true)
    setSuccessMsg(false)
    setErrorMsg(null)

    try {
      for (const [, notas] of Object.entries(draftNotas)) {
        for (const campo of [notas.b1, notas.b2, notas.b3, notas.b4]) {
          const parsed = parseNotaEscolar(campo)
          if (!parsed.valid) {
            setErrorMsg(parsed.error)
            setSaving(false)
            return
          }
        }
      }

      const results = await Promise.all(
        Object.entries(draftNotas).map(([alunoId, notas]) => {
          const p1 = parseNotaEscolar(notas.b1)
          const p2 = parseNotaEscolar(notas.b2)
          const p3 = parseNotaEscolar(notas.b3)
          const p4 = parseNotaEscolar(notas.b4)

          return upsertNotasBoletim({
            alunoId,
            anoLetivoId: selectedAnoId,
            disciplinaId: selectedDisciplinaId,
            bimestre1: p1.valid ? p1.value : null,
            bimestre2: p2.valid ? p2.value : null,
            bimestre3: p3.valid ? p3.value : null,
            bimestre4: p4.valid ? p4.value : null,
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

  const calcularPreviaMedia = (draft: DraftBimestres): string => {
    const vals = [draft.b1, draft.b2, draft.b3, draft.b4].map(v => {
      const p = parseNotaEscolar(v)
      return p.valid ? p.value : null
    })
    const res = calcularMediaBimestral(vals.map(valor => ({ valor })))
    return res.media !== null ? res.media.toFixed(1) : '-'
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-medium text-slate-900 dark:text-white">Planilha de Notas (Coordenação)</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Lançamento e edição em lote das notas bimestrais (4 bimestres) por turma e disciplina.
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
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {errorMsg}
        </div>
      )}

      {selectedTurmaId && selectedDisciplinaId && selectedAnoId && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden flex flex-col">
          <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Alunos: {planilha.length}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {successMsg && (
                <span className="flex items-center gap-1 text-sm text-green-600 font-medium animate-in fade-in">
                  <LucideCheckCircle size={16} /> Salvo!
                </span>
              )}
              <button
                onClick={handleSaveAll}
                disabled={saving || loading || planilha.length === 0}
                className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 text-sm"
              >
                {saving ? <LucideLoader2 className="animate-spin" size={16} /> : <LucideSave size={16} />}
                Salvar Planilha
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="flex justify-center p-12">
                <LucideLoader2 className="animate-spin text-blue-600 h-8 w-8" />
              </div>
            ) : planilha.length === 0 ? (
              <div className="text-center p-12 text-slate-500">Nenhum aluno ativo nesta turma.</div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700">
                <thead className="bg-slate-100 dark:bg-slate-800">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider w-16">Nº</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Aluno</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider w-24">1º Bimestre</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider w-24">2º Bimestre</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider w-24">3º Bimestre</th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider w-24">4º Bimestre</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-blue-700 dark:text-blue-400 uppercase tracking-wider w-24 bg-blue-50/50 dark:bg-blue-900/20">Média</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                  {planilha.map((aluno, index) => {
                    const drafts = draftNotas[aluno.id] || { b1: '', b2: '', b3: '', b4: '' }
                    const prevMedia = calcularPreviaMedia(drafts)
                    const isAprovado = prevMedia !== '-' && parseFloat(prevMedia) >= 7.0

                    return (
                      <tr key={aluno.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-2 text-sm text-slate-500 dark:text-slate-400">{index + 1}</td>
                        <td className="px-4 py-2 text-sm font-medium text-slate-900 dark:text-white">
                          {aluno.nomeCompleto}
                        </td>
                        {(['b1', 'b2', 'b3', 'b4'] as const).map(bimKey => (
                          <td key={bimKey} className="px-4 py-2 text-center">
                            <input
                              type="text"
                              className="w-16 px-2 py-1 text-center border border-slate-300 rounded text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 bg-white dark:bg-slate-700"
                              placeholder="0.0"
                              value={drafts[bimKey]}
                              onChange={e => handleNotaChange(aluno.id, bimKey, e.target.value)}
                            />
                          </td>
                        ))}
                        <td className={`px-4 py-2 text-center font-bold text-base bg-blue-50/20 dark:bg-blue-900/10 ${prevMedia !== '-' ? (isAprovado ? 'text-green-600' : 'text-red-600') : 'text-slate-400'}`}>
                          {prevMedia}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
