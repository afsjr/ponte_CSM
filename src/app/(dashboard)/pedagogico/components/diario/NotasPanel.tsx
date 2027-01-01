'use client'

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import {
  LucideAward,
  LucidePlus,
  LucideTrash2,
  LucideLoader2,
  LucideSave,
  LucideInfo,
  LucideTable,
  LucideLayoutList,
  LucideWifi,
  LucideWifiOff,
  LucideAlertTriangle,
  LucideRotateCcw,
} from 'lucide-react'
import { useDiario } from './DiarioContext'
import {
  getAvaliacoesPorTurmaPeriodo,
  getNotasDaTurma,
  criarAvaliacao,
  removerAvaliacao,
  salvarNotas,
  getTurmaMediaEStatus,
  type NotaConflict,
} from '@/actions/diario'
import {
  calcularMediaPeriodoComRecuperacao,
  type ResultadoPeriodo,
} from '@/lib/utils/pedagogico'
import {
  deleteDraft,
  loadDraft,
  purgeExpiredDrafts,
  saveDraft,
  type DraftRecord,
} from '@/lib/offline/draft-store'
import { registerFlushHandler } from '@/lib/offline/flush-registry'

const NOTA_KEY_SEP = '::'
const makeNotaKey = (matriculaId: string, avaliacaoId: string) =>
  `${matriculaId}${NOTA_KEY_SEP}${avaliacaoId}`

const DRAFT_SAVE_DEBOUNCE_MS = 500
const IDLE_CHECKPOINT_MS = 45_000

type CategoriaAvaliacao = 'parcial' | 'rec_bimestral' | 'rec_final'
type TipoParcial = 'prova' | 'trabalho' | 'seminario' | 'participacao' | 'outro'

type ResumoAnualEntry = {
  mediaAnualBase: number | null
  notaRecuperacaoFinal: number | null
  mediaFinal: number | null
}

type CellSnapshot = {
  valor: string
  updatedAt: string | null
}

type NotasDraftPayload = Record<
  string,
  {
    valor: string | number | null
    expectedUpdatedAt: string | null
  }
>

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

function normalizeCellValue(val: string | number | null | undefined): string {
  if (val === null || val === undefined || val === '') return ''
  return String(val)
}

function createBatchId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `notas-${crypto.randomUUID()}`
  }
  return `notas-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

type NotaAlunoRowProps = {
  est: any
  avaliacoes: any[]
  rowValues: Record<string, string | number>
  dirtyAvIds: Record<string, boolean>
  conflictAvIds: Record<string, boolean>
  isConceitual: boolean
  stat: any
  resumo: ResumoAnualEntry | undefined
  onNotaChange: (matriculaId: string, avaliacaoId: string, val: string) => void
}

const NotaAlunoRow = React.memo(function NotaAlunoRow({
  est,
  avaliacoes,
  rowValues,
  dirtyAvIds,
  conflictAvIds,
  isConceitual,
  stat,
  resumo,
  onNotaChange,
}: NotaAlunoRowProps) {
  const mediaAoVivo = !isConceitual
    ? calcularMediaPeriodoComRecuperacao(
        avaliacoes.map((av) => {
          const raw = rowValues[av.id]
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
      )
    : null

  return (
    <tr className="hover:bg-gray-50 dark:hover:bg-slate-800/40 transition-colors">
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
      {avaliacoes.map((av) => {
        const val = rowValues[av.id] ?? ''
        const isDirty = Boolean(dirtyAvIds[av.id])
        const hasConflict = Boolean(conflictAvIds[av.id])
        return (
          <td key={makeNotaKey(est.matriculaId, av.id)} className="px-3 sm:px-4 py-3 text-center">
            {isConceitual ? (
              <textarea
                value={val}
                onChange={(e) => onNotaChange(est.matriculaId, av.id, e.target.value)}
                aria-label={`Conceito de ${est.nomeCompleto} em ${av.descricao || av.titulo}`}
                className={`w-full min-w-[180px] h-16 px-2 py-1.5 text-sm border rounded-md focus:ring-2 focus:ring-emerald-500 outline-none text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 resize-y ${
                  hasConflict
                    ? 'border-amber-500 ring-1 ring-amber-400'
                    : isDirty
                      ? 'border-blue-400 dark:border-blue-500'
                      : 'border-gray-300 dark:border-slate-700'
                }`}
                placeholder="Insira as observações/impressões conceituais..."
              />
            ) : (
              <input
                type="number"
                min="0"
                max="10"
                step="0.5"
                value={val}
                onChange={(e) => onNotaChange(est.matriculaId, av.id, e.target.value)}
                aria-label={`Nota de ${est.nomeCompleto} em ${av.descricao || av.titulo}`}
                className={`w-20 min-h-[38px] px-2 py-1.5 text-center text-sm font-bold border rounded-md focus:ring-2 focus:ring-emerald-500 outline-none text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-800 ${
                  hasConflict
                    ? 'border-amber-500 ring-1 ring-amber-400 bg-amber-50/50 dark:bg-amber-950/30'
                    : isDirty
                      ? 'border-blue-400 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-gray-300 dark:border-slate-700'
                }`}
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
              <span className={`text-sm font-bold ${getNotaColorClass(mediaAoVivo.mediaPeriodo)}`}>
                {mediaAoVivo.mediaPeriodo !== null ? mediaAoVivo.mediaPeriodo.toFixed(1) : '-'}
              </span>
              {mediaAoVivo.temRecuperacaoLancada && mediaAoVivo.mediaParcial !== null ? (
                <span className="text-[10px] font-medium text-amber-700 dark:text-amber-400">
                  Parcial {mediaAoVivo.mediaParcial.toFixed(1)} → c/ Rec.
                </span>
              ) : mediaAoVivo.avaliacoesRegularesTotal > 1 &&
                mediaAoVivo.avaliacoesRegularesLancadas < mediaAoVivo.avaliacoesRegularesTotal ? (
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  {mediaAoVivo.avaliacoesRegularesLancadas}/{mediaAoVivo.avaliacoesRegularesTotal}{' '}
                  lanç.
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
})

export function NotasPanel() {
  const {
    currentUserId,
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

  const [isOnline, setIsOnline] = useState(true)
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [pendingDraft, setPendingDraft] = useState<DraftRecord<NotasDraftPayload> | null>(null)
  const [conflicts, setConflicts] = useState<NotaConflict[]>([])
  const [dirtyVersion, setDirtyVersion] = useState(0)

  const [novaAvaliacaoModal, setNovaAvaliacaoModal] = useState(false)
  const [newAvCategoria, setNewAvCategoria] = useState<CategoriaAvaliacao>('parcial')
  const [newAvTipo, setNewAvTipo] = useState<TipoParcial>('prova')
  const [newAvTitle, setNewAvTitle] = useState('')
  const [newAvDate, setNewAvDate] = useState('')
  const [newAvWeight, setNewAvWeight] = useState(1)
  const [isCreatingAv, setIsCreatingAv] = useState(false)
  const [isSavingNotas, setIsSavingNotas] = useState(false)

  const serverSnapshotRef = useRef<Map<string, CellSnapshot>>(new Map())
  const notasRef = useRef<Map<string, string | number>>(notas)
  const savingRef = useRef(false)
  const lastEditAtRef = useRef(0)

  notasRef.current = notas

  const isConceitual = disciplinaAtiva?.formaAvaliacao === 'conceitual'
  const periodoAtivoObj = periodos.find((p) => p.id === selectedPeriodo)
  const somenteConsolidada =
    !isConceitual && avaliacoes.length === 1 && isNotaConsolidada(avaliacoes[0])

  const draftScope =
    selectedTurma && selectedDisciplina && selectedPeriodo
      ? `notas:${selectedTurma}:${selectedDisciplina}:${selectedPeriodo}`
      : ''

  const dirtyKeys = useMemo(() => {
    void dirtyVersion
    const snapshot = serverSnapshotRef.current
    const allKeys = new Set<string>([...snapshot.keys(), ...notas.keys()])
    const changed: string[] = []
    for (const key of allKeys) {
      const serverVal = snapshot.get(key)?.valor ?? ''
      const currentVal = normalizeCellValue(notas.get(key))
      if (currentVal !== serverVal) {
        changed.push(key)
      }
    }
    return changed
  }, [notas, dirtyVersion])

  const dirtyKeysRef = useRef<string[]>(dirtyKeys)
  dirtyKeysRef.current = dirtyKeys

  const conflictKeySet = useMemo(() => {
    const map: Record<string, Record<string, boolean>> = {}
    for (const c of conflicts) {
      if (!map[c.matriculaId]) map[c.matriculaId] = {}
      map[c.matriculaId][c.avaliacaoId] = true
    }
    return map
  }, [conflicts])

  const dirtyByMatricula = useMemo(() => {
    const map: Record<string, Record<string, boolean>> = {}
    for (const key of dirtyKeys) {
      const [matId, avId] = key.split(NOTA_KEY_SEP)
      if (!matId || !avId) continue
      if (!map[matId]) map[matId] = {}
      map[matId][avId] = true
    }
    return map
  }, [dirtyKeys])

  const valoresPorMatricula = useMemo(() => {
    const map: Record<string, Record<string, string | number>> = {}
    for (const [key, val] of notas.entries()) {
      const [matId, avId] = key.split(NOTA_KEY_SEP)
      if (!matId || !avId) continue
      if (!map[matId]) map[matId] = {}
      map[matId][avId] = val
    }
    return map
  }, [notas])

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

  // Monitorar status de conexão e limpar rascunhos expirados
  useEffect(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true)
    void purgeExpiredDrafts()

    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // Carregar avaliações, notas e snapshot do servidor + checar rascunho offline
  useEffect(() => {
    if (!selectedTurma || !selectedDisciplina || !selectedPeriodo) return
    let cancelled = false

    async function loadNotas() {
      try {
        const resAvs = await getAvaliacoesPorTurmaPeriodo(
          selectedTurma,
          selectedDisciplina,
          selectedPeriodo
        )
        if (!cancelled) {
          setAvaliacoes(resAvs.success && resAvs.data ? resAvs.data : [])
        }

        const resNotas = await getNotasDaTurma(selectedTurma, selectedDisciplina, selectedPeriodo)
        const snapshot = new Map<string, CellSnapshot>()
        const m = new Map<string, string | number>()

        if (resNotas.success && resNotas.data) {
          resNotas.data.forEach((n: any) => {
            const key = makeNotaKey(n.matriculaId, n.avaliacaoId)
            const rawVal = isConceitual ? (n.observacao ?? '') : (n.valor ?? '')
            m.set(key, rawVal)
            snapshot.set(key, {
              valor: normalizeCellValue(rawVal),
              updatedAt: n.updatedAt ? new Date(n.updatedAt).toISOString() : null,
            })
          })
        }

        if (!cancelled) {
          serverSnapshotRef.current = snapshot
          setNotas(m)
          setConflicts([])
          setLastSavedAt(null)
          setDirtyVersion((v) => v + 1)
        }

        if (!isConceitual && currentUserId && draftScope) {
          const draft = await loadDraft<NotasDraftPayload>(currentUserId, draftScope)
          if (!cancelled) {
            if (draft && Object.keys(draft.payload).length > 0) {
              setPendingDraft(draft)
            } else {
              setPendingDraft(null)
            }
          }
        } else if (!cancelled) {
          setPendingDraft(null)
        }

        await loadStats()
      } catch (error) {
        console.error('Erro ao buscar avaliações/notas', error)
      }
    }

    loadNotas()
    return () => {
      cancelled = true
    }
  }, [selectedTurma, selectedDisciplina, selectedPeriodo, isConceitual, currentUserId, draftScope, loadStats])

  // Salvar rascunho local (somente numéricas — zero PII!) com debounce de 500ms
  useEffect(() => {
    if (isConceitual || !currentUserId || !draftScope) return
    if (dirtyKeys.length === 0) return

    const timer = window.setTimeout(() => {
      const payload: NotasDraftPayload = {}
      const currentNotas = notasRef.current
      const snapshot = serverSnapshotRef.current

      for (const key of dirtyKeys) {
        const val = currentNotas.get(key)
        payload[key] = {
          valor: val === undefined || val === '' ? null : val,
          expectedUpdatedAt: snapshot.get(key)?.updatedAt ?? null,
        }
      }

      void saveDraft(currentUserId, draftScope, payload)
    }, DRAFT_SAVE_DEBOUNCE_MS)

    return () => window.clearTimeout(timer)
  }, [dirtyKeys, isConceitual, currentUserId, draftScope])

  const buildDiffPayload = useCallback(() => {
    const keys = dirtyKeysRef.current
    const currentNotas = notasRef.current
    const snapshot = serverSnapshotRef.current
    const items: Array<{
      matriculaId: string
      avaliacaoId: string
      valorNumerico: number | string | null
      valorConceitual: string | null
      expectedUpdatedAt: string | null
    }> = []

    for (const key of keys) {
      const [matriculaId, avaliacaoId] = key.split(NOTA_KEY_SEP)
      if (!matriculaId || !avaliacaoId) continue
      const val = currentNotas.get(key)
      items.push({
        matriculaId,
        avaliacaoId,
        valorNumerico: !isConceitual ? (val === undefined || val === '' ? null : val) : null,
        valorConceitual: isConceitual ? (val === undefined ? null : String(val)) : null,
        expectedUpdatedAt: snapshot.get(key)?.updatedAt ?? null,
      })
    }

    return items
  }, [isConceitual])

  const salvarAlteracoes = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (savingRef.current) return
      const diffPayload = buildDiffPayload()
      if (diffPayload.length === 0) {
        if (!opts?.silent) {
          showToast('Nenhuma alteração pendente para salvar.')
        }
        return
      }

      savingRef.current = true
      if (!opts?.silent) setIsSavingNotas(true)

      try {
        const res = await salvarNotas(
          selectedTurma,
          selectedDisciplina,
          selectedDocente,
          diffPayload,
          {
            idempotencyKey: createBatchId(),
            skipRevalidate: Boolean(opts?.silent),
          }
        )

        if (!res.success) {
          if (!opts?.silent) {
            showToast(res.error || 'Erro ao salvar notas.', 'error')
          }
          return
        }

        const nextSnapshot = new Map(serverSnapshotRef.current)
        const conflictMap = new Map<string, NotaConflict>()
        for (const c of res.conflicts ?? []) {
          conflictMap.set(makeNotaKey(c.matriculaId, c.avaliacaoId), c)
        }

        for (const item of diffPayload) {
          const key = makeNotaKey(item.matriculaId, item.avaliacaoId)
          if (conflictMap.has(key)) continue
          const updatedAt = res.updatedTimestamps?.[key] ?? nextSnapshot.get(key)?.updatedAt ?? null
          const newVal = isConceitual
            ? normalizeCellValue(item.valorConceitual)
            : normalizeCellValue(item.valorNumerico)
          nextSnapshot.set(key, { valor: newVal, updatedAt })
        }

        serverSnapshotRef.current = nextSnapshot
        setConflicts(res.conflicts ?? [])
        setDirtyVersion((v) => v + 1)

        const nowLabel = new Date().toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        })
        setLastSavedAt(nowLabel)

        if ((res.conflicts ?? []).length === 0 && currentUserId && draftScope) {
          await deleteDraft(currentUserId, draftScope)
          setPendingDraft(null)
        }

        if (!opts?.silent) {
          if ((res.conflicts ?? []).length > 0) {
            showToast(
              `${res.savedCount} nota(s) salva(s). ${res.conflicts.length} célula(s) tiveram conflito com alteração recente de outro usuário.`,
              'error'
            )
          } else {
            showToast(`${res.savedCount} alteração(ões) salva(s) com sucesso!`)
          }
        }

        await loadStats()
      } catch (error: any) {
        if (!opts?.silent) {
          showToast(error?.message || 'Sem conexão. Rascunho preservado neste dispositivo.', 'error')
        }
      } finally {
        savingRef.current = false
        if (!opts?.silent) setIsSavingNotas(false)
      }
    },
    [
      buildDiffPayload,
      currentUserId,
      draftScope,
      isConceitual,
      loadStats,
      selectedDisciplina,
      selectedDocente,
      selectedTurma,
      showToast,
    ]
  )

  const handleFlushKeepalive = useCallback(async () => {
    if (isConceitual || !navigator.onLine || savingRef.current) return
    const diffPayload = buildDiffPayload()
    if (diffPayload.length === 0 || diffPayload.length > 250) return

    try {
      await fetch('/api/diario/sync-notas', {
        method: 'POST',
        keepalive: true,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batchId: createBatchId(),
          turmaId: selectedTurma,
          disciplinaId: selectedDisciplina,
          docenteId: selectedDocente || '',
          notas: diffPayload,
        }),
      })
    } catch {
      // Rascunho permanece seguro no IndexedDB
    }
  }, [buildDiffPayload, isConceitual, selectedDisciplina, selectedDocente, selectedTurma])

  // Checkpoint econômico em pausa longa (45s sem digitar)
  useEffect(() => {
    if (isConceitual || !isOnline || dirtyKeys.length === 0) return

    const elapsed = Date.now() - lastEditAtRef.current
    const waitMs = Math.max(1000, IDLE_CHECKPOINT_MS - elapsed)

    const timer = window.setTimeout(() => {
      if (navigator.onLine && dirtyKeysRef.current.length > 0 && !savingRef.current) {
        void salvarAlteracoes({ silent: true })
      }
    }, waitMs)

    return () => window.clearTimeout(timer)
  }, [dirtyKeys, dirtyVersion, isConceitual, isOnline, salvarAlteracoes])

  // Aviso beforeunload + flush de emergência no pagehide + integração com InactivityGuard
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyKeysRef.current.length > 0) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    const onPageHide = () => {
      if (dirtyKeysRef.current.length > 0) {
        void handleFlushKeepalive()
      }
    }

    window.addEventListener('beforeunload', onBeforeUnload)
    window.addEventListener('pagehide', onPageHide)
    const unregister = registerFlushHandler(`notas:${draftScope}`, {
      hasPending: () => dirtyKeysRef.current.length > 0,
      flush: handleFlushKeepalive,
    })

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      window.removeEventListener('pagehide', onPageHide)
      unregister()
    }
  }, [draftScope, handleFlushKeepalive])

  const handleNotaChange = useCallback(
    (matriculaId: string, avaliacaoId: string, val: string) => {
      lastEditAtRef.current = Date.now()
      const key = makeNotaKey(matriculaId, avaliacaoId)
      setNotas((prev) => {
        const nm = new Map(prev)
        if (val === '') {
          nm.delete(key)
        } else if (isConceitual) {
          nm.set(key, val)
        } else {
          nm.set(key, Number(val))
        }
        return nm
      })
      setConflicts((prev) =>
        prev.filter((c) => makeNotaKey(c.matriculaId, c.avaliacaoId) !== key)
      )
      setDirtyVersion((v) => v + 1)
    },
    [isConceitual]
  )

  async function restaurarRascunho() {
    if (!pendingDraft) return
    setNotas((prev) => {
      const next = new Map(prev)
      for (const [key, item] of Object.entries(pendingDraft.payload)) {
        if (item.valor === null || item.valor === '') {
          next.delete(key)
        } else {
          next.set(key, item.valor)
        }
      }
      return next
    })
    setPendingDraft(null)
    setDirtyVersion((v) => v + 1)
    showToast('Rascunho restaurado! Clique em Salvar para confirmar no servidor.')
  }

  async function descartarRascunho() {
    if (currentUserId && draftScope) {
      await deleteDraft(currentUserId, draftScope)
    }
    setPendingDraft(null)
    showToast('Rascunho descartado.')
  }

  function aplicarValorServidorNoConflito(c: NotaConflict) {
    const key = makeNotaKey(c.matriculaId, c.avaliacaoId)
    const val = isConceitual ? (c.serverObservacao ?? '') : (c.serverValor ?? '')
    serverSnapshotRef.current.set(key, {
      valor: normalizeCellValue(val),
      updatedAt: c.serverUpdatedAt,
    })
    setNotas((prev) => {
      const next = new Map(prev)
      if (val === '') next.delete(key)
      else next.set(key, val)
      return next
    })
    setConflicts((prev) =>
      prev.filter((item) => makeNotaKey(item.matriculaId, item.avaliacaoId) !== key)
    )
    setDirtyVersion((v) => v + 1)
  }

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
    if (!confirm('Deseja realmente excluir esta avaliação e TODAS as notas atreladas a ela?'))
      return
    try {
      const res = await removerAvaliacao(id)
      if (res.success) {
        showToast('Avaliação removida com sucesso!')
        setAvaliacoes((prev) => prev.filter((a) => a.id !== id))

        const newMap = new Map(notas)
        for (const key of newMap.keys()) {
          if (key.endsWith(`${NOTA_KEY_SEP}${id}`)) {
            newMap.delete(key)
            serverSnapshotRef.current.delete(key)
          }
        }
        setNotas(newMap)
        setDirtyVersion((v) => v + 1)
        await loadStats()
      } else {
        showToast(res.error || 'Erro ao excluir.', 'error')
      }
    } catch {
      showToast('Erro inesperado ao excluir.', 'error')
    }
  }

  if (disciplinaAtiva?.formaAvaliacao === 'sem_avaliacao') {
    return (
      <div className="py-12 text-center bg-gray-50 dark:bg-slate-900 rounded-xl border border-dashed border-gray-200 dark:border-slate-800">
        <LucideAward size={40} className="mx-auto text-slate-300 dark:text-slate-600 mb-4" />
        <h4 className="text-lg font-bold text-slate-800 dark:text-slate-200">
          Avaliação Desativada
        </h4>
        <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-2 text-sm">
          A disciplina <strong>{disciplinaAtiva.nome}</strong> está configurada para não possuir
          avaliação de notas, segundo as configurações curriculares.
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

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full font-medium ${
              isOnline
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
            }`}
          >
            {isOnline ? <LucideWifi size={12} /> : <LucideWifiOff size={12} />}
            {isOnline ? 'Online' : 'Offline (rascunho local)'}
          </span>
          {dirtyKeys.length > 0 ? (
            <span className="px-2 py-1 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 font-semibold">
              {dirtyKeys.length} alteração(ões) pendente(s)
              {!isConceitual ? ' · salvo neste dispositivo' : ''}
            </span>
          ) : lastSavedAt ? (
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              Salvo às {lastSavedAt}
            </span>
          ) : null}
        </div>
      </div>

      {(viewMode === 'parciais' || isConceitual) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Período Avaliativo:
            </label>
            <select
              value={selectedPeriodo}
              onChange={(e) => setSelectedPeriodo(e.target.value)}
              className="px-3 py-1.5 border border-gray-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-emerald-500 outline-none font-medium"
            >
              <option value="" className="dark:bg-slate-800">
                Selecione o período...
              </option>
              {periodos.map((p) => (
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

      {/* Banner de rascunho recuperado (IndexedDB isolado por usuário) */}
      {pendingDraft && !isConceitual && viewMode === 'parciais' && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-sm text-amber-950 dark:text-amber-100"
        >
          <div className="flex items-center gap-2">
            <LucideRotateCcw size={18} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              Encontramos um rascunho não salvo neste dispositivo (
              <strong>{Object.keys(pendingDraft.payload).length} nota(s)</strong> de{' '}
              {new Date(pendingDraft.updatedAt).toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              })}
              ).
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void descartarRascunho()}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-400/70 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
            >
              Descartar
            </button>
            <button
              type="button"
              onClick={() => void restaurarRascunho()}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 text-white hover:bg-amber-700 transition-colors"
            >
              Restaurar rascunho
            </button>
          </div>
        </div>
      )}

      {/* Alerta de conflito otimista por célula */}
      {conflicts.length > 0 && viewMode === 'parciais' && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-sm text-amber-950 dark:text-amber-100 space-y-2"
        >
          <div className="flex items-center gap-2 font-semibold">
            <LucideAlertTriangle size={18} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              {conflicts.length} nota(s) foram alteradas recentemente por outro usuário e não foram sobrescritas:
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {conflicts.map((c) => {
              const est = estudantes.find((e) => e.matriculaId === c.matriculaId)
              return (
                <button
                  key={makeNotaKey(c.matriculaId, c.avaliacaoId)}
                  type="button"
                  onClick={() => aplicarValorServidorNoConflito(c)}
                  className="text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 hover:border-amber-500 transition-colors"
                >
                  Usar valor do servidor ({est?.nomeCompleto ?? 'Aluno'}:{' '}
                  <strong>{isConceitual ? (c.serverObservacao ?? '—') : (c.serverValor ?? '—')}</strong>)
                </button>
              )
            })}
          </div>
        </div>
      )}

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
                  {periodos.map((p) => (
                    <th
                      key={p.id}
                      className="px-3 py-3 text-center text-xs font-semibold uppercase tracking-wider min-w-[96px]"
                    >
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
                {estudantes.map((est) => {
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
                      {periodos.map((p) => {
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
                {isConceitual
                  ? 'Conceitual (Ex: A, B, C, D, F)'
                  : 'Numérica (0 a 10, arredondada em 0,5)'}
              </strong>
              . Apenas as células alteradas são enviadas ao servidor em lote (idempotente).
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
                    {avaliacoes.map((av) => {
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
                  {estudantes.map((est) => (
                    <NotaAlunoRow
                      key={est.matriculaId}
                      est={est}
                      avaliacoes={avaliacoes}
                      rowValues={valoresPorMatricula[est.matriculaId] ?? {}}
                      dirtyAvIds={dirtyByMatricula[est.matriculaId] ?? {}}
                      conflictAvIds={conflictKeySet[est.matriculaId] ?? {}}
                      isConceitual={isConceitual}
                      stat={studentStats[est.matriculaId]}
                      resumo={resumoAnual[est.matriculaId]}
                      onNotaChange={handleNotaChange}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {avaliacoes.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-100 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {dirtyKeys.length > 0
                  ? `${dirtyKeys.length} alteração(ões) pronta(s) para envio.`
                  : 'Tudo sincronizado com o servidor.'}
              </p>
              <button
                type="button"
                onClick={() => void salvarAlteracoes({ silent: false })}
                disabled={isSavingNotas || dirtyKeys.length === 0}
                className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white font-semibold rounded-lg shadow-md hover:shadow-lg transition-all disabled:opacity-50 text-sm"
              >
                {isSavingNotas ? (
                  <>
                    <LucideLoader2 size={18} className="animate-spin" />
                    Salvando Alterações...
                  </>
                ) : (
                  <>
                    <LucideSave size={18} />
                    {dirtyKeys.length > 0
                      ? `Salvar Alterações (${dirtyKeys.length})`
                      : 'Salvar Alterações'}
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
                  onChange={(e) => handleCategoriaChange(e.target.value as CategoriaAvaliacao)}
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
                  onChange={(e) => setNewAvTitle(e.target.value)}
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
                      onChange={(e) => setNewAvTipo(e.target.value as TipoParcial)}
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
                      onChange={(e) => setNewAvWeight(Number(e.target.value))}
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
                  onChange={(e) => setNewAvDate(e.target.value)}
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
