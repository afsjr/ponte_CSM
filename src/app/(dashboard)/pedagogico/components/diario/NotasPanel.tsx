'use client'

import React, { useState, useEffect, useCallback } from 'react'
import {
  LucideAward,
  LucidePlus,
  LucideTrash2,
  LucideLoader2,
  LucideSave,
  LucideInfo,
  LucideTable,
  LucideLayoutList,
} from 'lucide-react'
import { useDiario } from './DiarioContext'
import {
  getAvaliacoesPorTurmaPeriodo,
  getNotasDaTurma,
  criarAvaliacao,
  removerAvaliacao,
  salvarNotas,
  getTurmaMediaEStatus,
} from '@/actions/diario'
import {
  calcularMediaPeriodoComRecuperacao,
  type ResultadoPeriodo,
} from '@/lib/utils/pedagogico'

const NOTA_KEY_SEP = '::'
const makeNotaKey = (matriculaId: string, avaliacaoId: string) =>
  `${matriculaId}${NOTA_KEY_SEP}${avaliacaoId}`

type CategoriaAvaliacao = 'parcial' | 'rec_bimestral' | 'rec_final'
type TipoParcial = 'prova' | 'trabalho' | 'seminario' | 'participacao' | 'outro'

type ResumoAnualEntry = {
  mediaAnualBase: number | null
  notaRecuperacaoFinal: number | null
  mediaFinal: number | null
}

const TIPO_LABEL: Record<string, string> = {
  prova: 'Prova',
  trabalho: 'Trabalho',
  seminario: 'Seminário',
  participacao: 'Participação',
  recuperacao: 'Recuperação',
  outro: 'Parcial',
}

function isNotaConsolidada(av: any): boolean {
  return String(av?.descricao ?? av?.titulo ?? '').trim().toLowerCase() === 'nota bimestral'
}

function isRecuperacaoBimestral(av: any): boolean {
  return !av?.ehRecuperacaoFinal && (Boolean(av?.ehRecuperacao) || av?.tipo === 'recuperacao')
}

function getBadgeAvaliacao(av: any): { label: string; className: string } {
  if (av?.ehRecuperacaoFinal) {
    return {
      label: 'Rec. Final',
      className: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
    }
  }
  if (isRecuperacaoBimestral(av)) {
    return {
      label: 'Rec. Bimestral',
      className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    }
  }
  if (isNotaConsolidada(av)) {
    return {
      label: 'Nota Consolidada',
      className: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
    }
  }
  return {
    label: TIPO_LABEL[String(av?.tipo ?? '')] ?? 'Parcial',
    className: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
  }
}

function formatShortDate(raw: Date | string | null | undefined): string | null {
  if (!raw) return null
  const date = raw instanceof Date ? raw : new Date(raw)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  })
}

function formatShortPeriodo(nome: string | undefined): string {
  if (!nome) return 'Período'
  return nome
    .replace(/Bimestre/i, 'Bim.')
    .replace(/Trimestre/i, 'Trim.')
    .replace(/Semestre/i, 'Sem.')
}

function getNotaColorClass(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) {
    return 'text-slate-400 dark:text-slate-500'
  }
  if (valor >= 7.0) {
    return 'text-emerald-700 dark:text-emerald-400'
  }
  if (valor >= 6.0) {
    return 'text-amber-700 dark:text-amber-400'
  }
  return 'text-red-700 dark:text-red-400'
}

function getStatusBadgeClass(status: string): string {
  if (status.includes('Aprovado')) {
    return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
  }
  if (status.includes('Recuperação')) {
    return 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
  }
  if (status.includes('andamento')) {
    return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
  }
  return 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
}

export function NotasPanel() {
  const {
    selectedTurma,
    selectedDisciplina,
    selectedDocente,
    selectedPeriodo,
    setSelectedPeriodo,
    periodos,
    estudantes,
    disciplinaAtiva,
    showToast,
  } = useDiario()

  const [viewMode, setViewMode] = useState<'parciais' | 'resumo'>('parciais')
  const [avaliacoes, setAvaliacoes] = useState<any[]>([])
  const [notas, setNotas] = useState<Map<string, string | number>>(new Map())
  const [studentStats, setStudentStats] = useState<Record<string, any>>({})
  const [mediasPorPeriodo, setMediasPorPeriodo] = useState<
    Record<string, Record<string, ResultadoPeriodo>>
  >({})
  const [resumoAnual, setResumoAnual] = useState<Record<string, ResumoAnualEntry>>({})

  const [novaAvaliacaoModal, setNovaAvaliacaoModal] = useState(false)
  const [newAvCategoria, setNewAvCategoria] = useState<CategoriaAvaliacao>('parcial')
  const [newAvTipo, setNewAvTipo] = useState<TipoParcial>('prova')
  const [newAvTitle, setNewAvTitle] = useState('')
  const [newAvDate, setNewAvDate] = useState('')
  const [newAvWeight, setNewAvWeight] = useState(1)
  const [isCreatingAv, setIsCreatingAv] = useState(false)
  const [isSavingNotas, setIsSavingNotas] = useState(false)

  const isConceitual = disciplinaAtiva?.formaAvaliacao === 'conceitual'
  const periodoAtivoObj = periodos.find(p => p.id === selectedPeriodo)
  const somenteConsolidada =
    !isConceitual && avaliacoes.length === 1 && isNotaConsolidada(avaliacoes[0])

  const loadStats = useCallback(async () => {
    if (!selectedTurma || !selectedDisciplina) return
    const statsRes = await getTurmaMediaEStatus(selectedTurma, selectedDisciplina)
    if (statsRes.success && statsRes.data) {
      setStudentStats(statsRes.data)
      setMediasPorPeriodo(statsRes.mediasPorPeriodo ?? {})
      setResumoAnual(statsRes.resumoAnual ?? {})
    } else {
      setStudentStats({})
      setMediasPorPeriodo({})
      setResumoAnual({})
    }
  }, [selectedTurma, selectedDisciplina])

  useEffect(() => {
    if (!selectedTurma || !selectedDisciplina || !selectedPeriodo) return

    async function loadNotas() {
      try {
        const resAvs = await getAvaliacoesPorTurmaPeriodo(
          selectedTurma,
          selectedDisciplina,
          selectedPeriodo
        )
        if (resAvs.success && resAvs.data) {
          setAvaliacoes(resAvs.data)
        } else {
          setAvaliacoes([])
        }

        const resNotas = await getNotasDaTurma(selectedTurma, selectedDisciplina, selectedPeriodo)
        if (resNotas.success && resNotas.data) {
          const m = new Map<string, string | number>()
          resNotas.data.forEach((n: any) => {
            const key = makeNotaKey(n.matriculaId, n.avaliacaoId)
            m.set(key, isConceitual ? (n.observacao ?? '') : (n.valor ?? ''))
          })
          setNotas(m)
        } else {
          setNotas(new Map())
        }

        await loadStats()
      } catch (error) {
        console.error('Erro ao buscar avaliações/notas', error)
      }
    }

    loadNotas()
  }, [selectedTurma, selectedDisciplina, selectedPeriodo, isConceitual, loadStats])

  function abrirModalNovaAvaliacao() {
    setNewAvCategoria('parcial')
    setNewAvTipo('prova')
    setNewAvTitle('')
    setNewAvWeight(1)
    setNewAvDate(new Date().toISOString().split('T')[0])
    setNovaAvaliacaoModal(true)
  }

  function handleCategoriaChange(cat: CategoriaAvaliacao) {
    setNewAvCategoria(cat)
    const nomePeriodo = periodoAtivoObj?.nome ?? 'Período'
    if (cat === 'rec_bimestral' && (!newAvTitle.trim() || newAvTitle === 'Recuperação Final')) {
      setNewAvTitle(`Recuperação ${nomePeriodo}`)
    } else if (
      cat === 'rec_final' &&
      (!newAvTitle.trim() || newAvTitle.startsWith('Recuperação '))
    ) {
      setNewAvTitle('Recuperação Final')
    } else if (cat === 'parcial' && newAvTitle.startsWith('Recuperação')) {
      setNewAvTitle('')
    }
  }

  async function handleCreateAvaliacao(e: React.FormEvent) {
    e.preventDefault()
    if (!newAvTitle.trim() || !newAvDate) return

    setIsCreatingAv(true)
    try {
      const ehRecBim = newAvCategoria === 'rec_bimestral'
      const ehRecFinal = newAvCategoria === 'rec_final'
      const res = await criarAvaliacao({
        turmaId: selectedTurma,
        disciplinaId: selectedDisciplina,
        periodoAvaliativoId: selectedPeriodo,
        titulo: newAvTitle.trim(),
        dataAvaliacao: new Date(`${newAvDate}T12:00:00Z`),
        peso: ehRecBim || ehRecFinal ? 1 : Number(newAvWeight),
        tipo: ehRecBim || ehRecFinal ? 'recuperacao' : newAvTipo,
        ehRecuperacao: ehRecBim,
        ehRecuperacaoFinal: ehRecFinal,
      })

      if (res.success) {
        showToast('Avaliação criada com sucesso!')
        setNovaAvaliacaoModal(false)
        setNewAvTitle('')
        setNewAvWeight(1)

        const resAvs = await getAvaliacoesPorTurmaPeriodo(
          selectedTurma,
          selectedDisciplina,
          selectedPeriodo
        )
        if (resAvs.success && resAvs.data) setAvaliacoes(resAvs.data)
        await loadStats()
      } else {
        showToast(res.error || 'Erro ao criar avaliação.', 'error')
      }
    } catch (error: any) {
      showToast(error.message || 'Erro inesperado', 'error')
    } finally {
      setIsCreatingAv(false)
    }
  }

  async function handleDeleteAvaliacao(id: string) {
    if (!confirm('Deseja realmente excluir esta avaliação e TODAS as notas atreladas a ela?')) return
    try {
      const res = await removerAvaliacao(id)
      if (res.success) {
        showToast('Avaliação removida com sucesso!')
        setAvaliacoes(prev => prev.filter(a => a.id !== id))

        const newMap = new Map(notas)
        for (const key of newMap.keys()) {
          if (key.endsWith(`${NOTA_KEY_SEP}${id}`)) {
            newMap.delete(key)
          }
        }
        setNotas(newMap)
        await loadStats()
      } else {
        showToast(res.error || 'Erro ao excluir.', 'error')
      }
    } catch {
      showToast('Erro inesperado ao excluir.', 'error')
    }
  }

  const handleNotaChange = (matriculaId: string, avaliacaoId: string, val: string) => {
    setNotas(prev => {
      const nm = new Map(prev)
      const key = makeNotaKey(matriculaId, avaliacaoId)
      if (val === '') {
        nm.delete(key)
      } else if (isConceitual) {
        nm.set(key, val)
      } else {
        nm.set(key, Number(val))
      }
      return nm
    })
  }

  async function handleSalvarNotas() {
    setIsSavingNotas(true)
    try {
      const notasArray: any[] = []
      for (const [key, val] of notas.entries()) {
        const [matriculaId, avaliacaoId] = key.split(NOTA_KEY_SEP)
        if (!matriculaId || !avaliacaoId) continue
        notasArray.push({
          matriculaId,
          avaliacaoId,
          valorNumerico: !isConceitual ? val : null,
          valorConceitual: isConceitual ? val : null,
        })
      }

      const res = await salvarNotas(
        selectedTurma,
        selectedDisciplina,
        selectedDocente,
        notasArray
      )

      if (res.success) {
        showToast('Notas salvas com sucesso!')
        await loadStats()
      } else {
        showToast(res.error || 'Erro ao salvar notas.', 'error')
      }
    } catch (error: any) {
      showToast(error.message || 'Erro inesperado.', 'error')
    } finally {
      setIsSavingNotas(false)
    }
  }

  function calcularMediaPeriodoAoVivo(matriculaId: string): ResultadoPeriodo {
    const itens = avaliacoes.map(av => {
      const raw = notas.get(makeNotaKey(matriculaId, av.id))
      const valor =
        raw === undefined || raw === null || raw === '' || Number.isNaN(Number(raw))
          ? null
          : Number(raw)
      return {
        valor,
        peso: av.peso,
        ehRecuperacao: av.ehRecuperacao || av.tipo === 'recuperacao',
        ehRecuperacaoFinal: av.ehRecuperacaoFinal,
      }
    })
    return calcularMediaPeriodoComRecuperacao(itens)
  }

  if (disciplinaAtiva?.formaAvaliacao === 'sem_avaliacao') {
    return (
      <div className="py-12 text-center bg-gray-50 dark:bg-slate-900 rounded-xl border border-dashed border-gray-200 dark:border-slate-800">
        <LucideAward size={40} className="mx-auto text-slate-300 dark:text-slate-600 mb-4" />
        <h4 className="text-lg font-bold text-slate-800 dark:text-slate-200">Avaliação Desativada</h4>
        <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-2 text-sm">
          A disciplina <strong>{disciplinaAtiva.nome}</strong> está configurada para não possuir avaliação de notas, segundo as configurações curriculares.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center border-b border-gray-100 dark:border-slate-800 pb-4 gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <LucideAward className="text-emerald-600 dark:text-emerald-400" size={22} />
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Lançamento de Notas
            </h3>
          </div>

          {!isConceitual && periodos.length > 0 && (
            <div
              role="group"
              aria-label="Modo de visualização de notas"
              className="inline-flex rounded-lg border border-gray-200 dark:border-slate-700 bg-gray-100 dark:bg-slate-800 p-0.5 text-xs font-semibold"
            >
              <button
                type="button"
                onClick={() => setViewMode('parciais')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors ${
                  viewMode === 'parciais'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LucideLayoutList size={14} aria-hidden="true" />
                Lançamento do Período
              </button>
              <button
                type="button"
                onClick={() => setViewMode('resumo')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-colors ${
                  viewMode === 'resumo'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LucideTable size={14} aria-hidden="true" />
                Resumo dos Bimestres
              </button>
            </div>
          )}
        </div>

        {(viewMode === 'parciais' || isConceitual) && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Período Avaliativo:
              </label>
              <select
                value={selectedPeriodo}
                onChange={e => setSelectedPeriodo(e.target.value)}
                className="px-3 py-1.5 border border-gray-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-emerald-500 outline-none font-medium"
              >
                <option value="" className="dark:bg-slate-800">
                  Selecione o período...
                </option>
                {periodos.map(p => (
                  <option key={p.id} value={p.id} className="dark:bg-slate-800">
                    {p.nome}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={abrirModalNovaAvaliacao}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white font-medium text-sm rounded-lg shadow-sm transition-colors"
            >
              <LucidePlus size={16} />
              Nova Avaliação
            </button>
          </div>
        )}
      </div>

      {/* MODO RESUMO DOS BIMESTRES */}
      {!isConceitual && viewMode === 'resumo' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-300">
            <LucideInfo size={18} className="text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              Clique no nome de um período no cabeçalho para abrir e editar suas avaliações parciais ou recuperação.
            </span>
          </div>

          <div className="border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-slate-800">
              <thead className="bg-gray-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider min-w-[200px]">
                    Aluno
                  </th>
                  {periodos.map(p => (
                    <th key={p.id} className="px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider min-w-[96px]">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPeriodo(p.id)
                          setViewMode('parciais')
                        }}
                        className="text-blue-700 dark:text-blue-400 hover:underline font-bold"
                      >
                        {formatShortPeriodo(p.nome)}
                      </button>
                    </th>
                  ))}
                  <th className="px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider min-w-[88px]">
                    Rec. Final
                  </th>
                  <th className="px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider bg-blue-50/70 dark:bg-blue-950/30 min-w-[96px]">
                    Média Anual
                  </th>
                  <th className="px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider min-w-[72px]">
                    Freq.
                  </th>
                  <th className="px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider min-w-[130px]">
                    Situação
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-slate-900 divide-y divide-gray-200 dark:divide-slate-800">
                {estudantes.map(est => {
                  const stat = studentStats[est.matriculaId]
                  const mapaPer = mediasPorPeriodo[est.matriculaId] ?? {}
                  const resumo = resumoAnual[est.matriculaId]
                  const mediaAnualVal = resumo?.mediaFinal ?? null

                  return (
                    <tr
                      key={est.matriculaId}
                      className="hover:bg-gray-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {est.nomeCompleto}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Mat: {est.numeroMatricula}
                        </div>
                      </td>
                      {periodos.map(p => {
                        const rp = mapaPer[p.id]
                        const val = rp?.mediaPeriodo ?? null
                        return (
                          <td key={p.id} className="px-3 py-3 text-center">
                            <div className="flex flex-col items-center">
                              <span className={`text-sm font-bold ${getNotaColorClass(val)}`}>
                                {val !== null ? val.toFixed(1) : '—'}
                              </span>
                              {rp?.temRecuperacaoLancada && (
                                <span className="text-[10px] font-medium text-amber-700 dark:text-amber-400">
                                  c/ Rec.
                                </span>
                              )}
                            </div>
                          </td>
                        )
                      })}
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`text-sm font-semibold ${getNotaColorClass(
                            resumo?.notaRecuperacaoFinal
                          )}`}
                        >
                          {resumo?.notaRecuperacaoFinal !== null &&
                          resumo?.notaRecuperacaoFinal !== undefined
                            ? resumo.notaRecuperacaoFinal.toFixed(1)
                            : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center bg-blue-50/40 dark:bg-blue-950/20">
                        <span className={`text-sm font-bold ${getNotaColorClass(mediaAnualVal)}`}>
                          {mediaAnualVal !== null ? mediaAnualVal.toFixed(1) : '—'}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        {stat ? (
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded ${
                              stat.freqPercentage < 75
                                ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            }`}
                          >
                            {stat.freqPercentage}%
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {stat ? (
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${getStatusBadgeClass(
                              stat.status
                            )}`}
                          >
                            {stat.status}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 p-4 bg-emerald-50 dark:bg-emerald-950/20 rounded-xl border border-emerald-200 dark:border-emerald-900/50 text-sm text-emerald-800 dark:text-emerald-300 font-medium">
            <LucideInfo size={20} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              Formato de Avaliação:
              <strong>
                {' '}
                {isConceitual ? 'Conceitual (Ex: A, B, C, D, F)' : 'Numérica (0 a 10, arredondada em 0,5)'}
              </strong>
              . Use esta aba para lançar avaliações parciais, recuperações do período e acompanhar a média ao vivo.
            </div>
          </div>

          {somenteConsolidada && (
            <div
              role="status"
              className="flex items-start gap-3 p-4 bg-blue-50 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900/60 text-sm text-blue-900 dark:text-blue-200"
            >
              <LucideInfo size={18} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <p>
                Este período contém a <strong>nota bimestral consolidada</strong> (importada ou lançada pela coordenação). Para registrar provas/trabalhos parciais ou recuperação do bimestre, clique em <strong>Nova Avaliação</strong>.
              </p>
            </div>
          )}

          {avaliacoes.length === 0 ? (
            <div className="py-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-gray-200 dark:border-slate-800 rounded-xl bg-gray-50/50 dark:bg-slate-900/30">
              Nenhuma avaliação cadastrada neste período para esta disciplina.
              <br />Clique no botão &quot;Nova Avaliação&quot; para começar.
            </div>
          ) : (
            <div className="border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-slate-800">
                <thead className="bg-gray-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  <tr>
                    <th className="px-3 sm:px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider md:sticky md:left-0 bg-gray-50 dark:bg-slate-800 z-10 min-w-[140px] sm:min-w-[200px] md:w-64">
                      Aluno
                    </th>
                    {avaliacoes.map(av => {
                      const badge = getBadgeAvaliacao(av)
                      const dataCurta = formatShortDate(av.dataAplicacao)
                      const ehRec = Boolean(av.ehRecuperacaoFinal) || isRecuperacaoBimestral(av)
                      return (
                        <th key={av.id} className="px-3 sm:px-4 py-3 text-center min-w-[125px]">
                          <div className="flex flex-col items-center justify-center gap-1">
                            <span
                              className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase">
                              {av.descricao || av.titulo}
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                              {dataCurta && <span>{dataCurta}</span>}
                              {!ehRec && (
                                <span className="bg-gray-100 dark:bg-slate-700 px-1.5 py-0.5 rounded-full">
                                  Peso: {av.peso}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteAvaliacao(av.id)}
                              title="Excluir Avaliação"
                              aria-label={`Excluir avaliação ${av.descricao || av.titulo}`}
                              className="p-1.5 min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-md text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 mt-0.5"
                            >
                              <LucideTrash2 size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </th>
                      )
                    })}
                    {!isConceitual && (
                      <>
                        <th className="px-3 sm:px-4 py-3 text-center text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider bg-emerald-50/60 dark:bg-emerald-950/20 min-w-[115px]">
                          Média {formatShortPeriodo(periodoAtivoObj?.nome)}
                        </th>
                        <th className="px-3 sm:px-4 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-300 uppercase tracking-wider bg-gray-50/80 dark:bg-slate-800/80 min-w-[125px]">
                          Média Anual / Situação
                        </th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-slate-900 divide-y divide-gray-200 dark:divide-slate-800">
                  {estudantes.map(est => {
                    const stat = studentStats[est.matriculaId]
                    const resumo = resumoAnual[est.matriculaId]
                    const mediaAoVivo = !isConceitual
                      ? calcularMediaPeriodoAoVivo(est.matriculaId)
                      : null

                    return (
                      <tr
                        key={est.matriculaId}
                        className="hover:bg-gray-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-3 sm:px-4 py-3 md:whitespace-nowrap md:sticky md:left-0 bg-white dark:bg-slate-900 z-10 border-r border-gray-100 dark:border-slate-800 shadow-[2px_0_4px_rgba(0,0,0,0.02)] max-w-[180px] sm:max-w-[240px]">
                          <div
                            className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate"
                            title={est.nomeCompleto}
                          >
                            {est.nomeCompleto}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span>Mat: {est.numeroMatricula}</span>
                            {stat && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                                  stat.freqPercentage < 75
                                    ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                }`}
                              >
                                Freq: {stat.freqPercentage}%
                              </span>
                            )}
                          </div>
                        </td>
                        {avaliacoes.map(av => {
                          const val = notas.get(makeNotaKey(est.matriculaId, av.id)) ?? ''
                          return (
                            <td
                              key={makeNotaKey(est.matriculaId, av.id)}
                              className="px-3 sm:px-4 py-3 text-center"
                            >
                              {isConceitual ? (
                                <textarea
                                  value={val}
                                  onChange={e =>
                                    handleNotaChange(est.matriculaId, av.id, e.target.value)
                                  }
                                  aria-label={`Conceito de ${est.nomeCompleto} em ${av.descricao || av.titulo}`}
                                  className="w-full min-w-[180px] h-16 px-2 py-1.5 text-sm border border-gray-300 dark:border-slate-700 rounded-md focus:ring-2 focus:ring-emerald-500 outline-none text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 resize-y"
                                  placeholder="Insira as observações/impressões conceituais..."
                                />
                              ) : (
                                <input
                                  type="number"
                                  min="0"
                                  max="10"
                                  step="0.5"
                                  value={val}
                                  onChange={e =>
                                    handleNotaChange(est.matriculaId, av.id, e.target.value)
                                  }
                                  aria-label={`Nota de ${est.nomeCompleto} em ${av.descricao || av.titulo}`}
                                  className="w-20 min-h-[38px] px-2 py-1.5 text-center text-sm font-bold border border-gray-300 dark:border-slate-700 rounded-md focus:ring-2 focus:ring-emerald-500 outline-none text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-800"
                                  placeholder="-"
                                />
                              )}
                            </td>
                          )
                        })}
                        {!isConceitual && mediaAoVivo && (
                          <>
                            <td className="px-3 sm:px-4 py-3 text-center bg-emerald-50/40 dark:bg-emerald-950/15 border-l border-emerald-100 dark:border-emerald-900/40">
                              <div className="flex flex-col items-center gap-0.5">
                                <span
                                  className={`text-sm font-bold ${getNotaColorClass(
                                    mediaAoVivo.mediaPeriodo
                                  )}`}
                                >
                                  {mediaAoVivo.mediaPeriodo !== null
                                    ? mediaAoVivo.mediaPeriodo.toFixed(1)
                                    : '-'}
                                </span>
                                {mediaAoVivo.temRecuperacaoLancada &&
                                mediaAoVivo.mediaParcial !== null ? (
                                  <span className="text-[10px] font-medium text-amber-700 dark:text-amber-400">
                                    Parcial {mediaAoVivo.mediaParcial.toFixed(1)} → c/ Rec.
                                  </span>
                                ) : mediaAoVivo.avaliacoesRegularesTotal > 1 &&
                                  mediaAoVivo.avaliacoesRegularesLancadas <
                                    mediaAoVivo.avaliacoesRegularesTotal ? (
                                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                    {mediaAoVivo.avaliacoesRegularesLancadas}/
                                    {mediaAoVivo.avaliacoesRegularesTotal} lanç.
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-3 sm:px-4 py-3 text-center bg-gray-50/50 dark:bg-slate-800/40 border-l border-gray-100 dark:border-slate-800">
                              {stat ? (
                                <div className="flex flex-col items-center gap-1">
                                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                    {stat.status === 'Em andamento' && resumo?.mediaFinal === null
                                      ? '—'
                                      : stat.mediaFinal?.toFixed(1)}
                                  </span>
                                  <span
                                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${getStatusBadgeClass(
                                      stat.status
                                    )}`}
                                  >
                                    {stat.status}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-500 text-xs">-</span>
                              )}
                            </td>
                          </>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {avaliacoes.length > 0 && (
            <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-slate-800">
              <button
                onClick={handleSalvarNotas}
                disabled={isSavingNotas}
                className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white font-semibold rounded-lg shadow-md hover:shadow-lg transition-all disabled:opacity-50 text-sm"
              >
                {isSavingNotas ? (
                  <>
                    <LucideLoader2 size={18} className="animate-spin" />
                    Salvando Notas...
                  </>
                ) : (
                  <>
                    <LucideSave size={18} />
                    Salvar Todas as Notas
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}

      {/* MODAL NOVA AVALIAÇÃO */}
      {novaAvaliacaoModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 border border-gray-200 dark:border-slate-800">
            <div className="px-6 py-4 border-b border-gray-100 dark:border-slate-800 flex justify-between items-center bg-gray-50/50 dark:bg-slate-800/50">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-lg">
                Cadastrar Avaliação
              </h3>
              <button
                type="button"
                onClick={() => setNovaAvaliacaoModal(false)}
                aria-label="Fechar modal"
                className="text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateAvaliacao} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Categoria
                </label>
                <select
                  value={newAvCategoria}
                  onChange={e => handleCategoriaChange(e.target.value as CategoriaAvaliacao)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm"
                >
                  <option value="parcial">Avaliação Parcial (Regular)</option>
                  <option value="rec_bimestral">Recuperação do Bimestre</option>
                  <option value="rec_final">Recuperação Final (Anual)</option>
                </select>
              </div>

              {(newAvCategoria === 'rec_bimestral' || newAvCategoria === 'rec_final') && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200">
                  Cálculo automático aplicado:{' '}
                  <strong>(Média Anterior + Nota Recuperação) / 2</strong>, arredondado no 0,5 mais próximo.
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Título da Avaliação
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Prova Bimestral, Trabalho Prático..."
                  value={newAvTitle}
                  onChange={e => setNewAvTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              {newAvCategoria === 'parcial' && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tipo
                    </label>
                    <select
                      value={newAvTipo}
                      onChange={e => setNewAvTipo(e.target.value as TipoParcial)}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm"
                    >
                      <option value="prova">Prova</option>
                      <option value="trabalho">Trabalho</option>
                      <option value="seminario">Seminário</option>
                      <option value="participacao">Participação</option>
                      <option value="outro">Outro</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Peso
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={newAvWeight}
                      onChange={e => setNewAvWeight(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Data
                </label>
                <input
                  type="date"
                  required
                  value={newAvDate}
                  onChange={e => setNewAvDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-gray-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setNovaAvaliacaoModal(false)}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isCreatingAv}
                  className="flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg shadow-sm disabled:opacity-50 transition-colors"
                >
                  {isCreatingAv ? (
                    <LucideLoader2 size={16} className="animate-spin" />
                  ) : (
                    <LucidePlus size={16} />
                  )}
                  Criar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
