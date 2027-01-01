'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  LucideCalendar,
  LucideInfo,
  LucideUserCheck,
  LucideUserX,
  LucideLoader2,
  LucideSave,
  LucideWifi,
  LucideWifiOff,
  LucideRotateCcw,
} from 'lucide-react'
import { useDiario } from './DiarioContext'
import {
  getDiarioClassePorFiltro,
  getFrequenciasDiario,
  getTurmaMediaEStatus,
  salvarChamada,
} from '@/actions/diario'
import {
  deleteDraft,
  loadDraft,
  saveDraft,
  type DraftRecord,
} from '@/lib/offline/draft-store'
import { registerFlushHandler } from '@/lib/offline/flush-registry'

const DRAFT_SAVE_DEBOUNCE_MS = 500

type FreqDraftPayload = {
  aulasDadas: number
  presencas: Record<string, boolean>
}

function createBatchId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `chamada-${crypto.randomUUID()}`
  }
  return `chamada-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

type FrequenciaAlunoRowProps = {
  est: any
  freq: { presente: boolean; justificativa: string }
  freqGlobal: number | undefined
  onToggle: (matriculaId: string) => void
  onJustificativaChange: (matriculaId: string, text: string) => void
}

const FrequenciaAlunoRow = React.memo(function FrequenciaAlunoRow({
  est,
  freq,
  freqGlobal,
  onToggle,
  onJustificativaChange,
}: FrequenciaAlunoRowProps) {
  return (
    <tr
      className={`hover:bg-gray-50 dark:hover:bg-slate-800/30 transition-colors ${
        !freq.presente ? 'bg-red-50/20 dark:bg-red-950/15' : ''
      }`}
    >
      <td className="px-3 sm:px-6 py-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
        <div>{est.nomeCompleto}</div>
        {freqGlobal !== undefined && (
          <div
            className={`sm:hidden mt-1 inline-flex px-1.5 py-0.5 rounded text-[11px] font-bold ${
              freqGlobal < 75
                ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            Freq: {freqGlobal}%
          </div>
        )}
      </td>
      <td className="px-3 sm:px-6 py-3 whitespace-nowrap hidden sm:table-cell">
        <div className="text-sm text-slate-500 dark:text-slate-400 font-medium">
          {est.numeroMatricula}
        </div>
        {freqGlobal !== undefined && (
          <div
            className={`mt-1 inline-flex px-1.5 py-0.5 rounded text-[11px] font-bold ${
              freqGlobal < 75
                ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
            }`}
          >
            Freq Global: {freqGlobal}%
          </div>
        )}
      </td>
      <td className="px-3 sm:px-6 py-3 whitespace-nowrap text-center">
        <button
          type="button"
          onClick={() => onToggle(est.matriculaId)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold transition-all shadow-sm ${
            freq.presente
              ? 'bg-green-100 text-green-800 hover:bg-green-200 dark:bg-green-950/50 dark:text-green-300 dark:hover:bg-green-900/50'
              : 'bg-red-100 text-red-800 hover:bg-red-200 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-900/50'
          }`}
        >
          {freq.presente ? (
            <>
              <LucideUserCheck size={14} />
              Presente
            </>
          ) : (
            <>
              <LucideUserX size={14} />
              Falta
            </>
          )}
        </button>
      </td>
      <td className="px-6 py-4">
        {!freq.presente ? (
          <input
            type="text"
            placeholder="Justificativa da falta..."
            value={freq.justificativa}
            onChange={(e) => onJustificativaChange(est.matriculaId, e.target.value)}
            className="w-full px-3 py-1 text-sm border border-red-200 dark:border-red-900/50 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-red-500 outline-none"
          />
        ) : (
          <span className="text-xs text-slate-400 dark:text-slate-500 italic">Aluno presente</span>
        )}
      </td>
    </tr>
  )
})

export function FrequenciaPanel() {
  const {
    currentUserId,
    selectedTurma,
    selectedDisciplina,
    selectedDate,
    setSelectedDate,
    selectedDocente,
    estudantes,
    aulasSugeridas,
    disciplinaAtiva,
    showToast,
  } = useDiario()

  const [diarioId, setDiarioId] = useState<string | null>(null)
  const [conteudoMinistrado, setConteudoMinistrado] = useState('')
  const [observacoesDiario, setObservacoesDiario] = useState('')
  const [aulasDadas, setAulasDadas] = useState(1)
  const [frequencias, setFrequencias] = useState<
    Record<string, { presente: boolean; justificativa: string }>
  >({})
  const [studentStats, setStudentStats] = useState<Record<string, any>>({})
  const [isSavingChamada, setIsSavingChamada] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [isOnline, setIsOnline] = useState(true)
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)
  const [pendingDraft, setPendingDraft] = useState<DraftRecord<FreqDraftPayload> | null>(null)

  const isDirtyRef = useRef(false)
  isDirtyRef.current = isDirty

  const draftScope =
    selectedTurma && selectedDisciplina && selectedDate
      ? `freq:${selectedTurma}:${selectedDisciplina}:${selectedDate}`
      : ''
  const sessionTextKey =
    currentUserId && draftScope ? `csm:freq_text:${currentUserId}::${draftScope}` : ''

  useEffect(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true)
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // Carregar Diário e Frequência
  useEffect(() => {
    if (!selectedTurma || !selectedDisciplina || !selectedDate) return
    let cancelled = false

    async function loadDiaryAndAttendance() {
      try {
        const resDiario = await getDiarioClassePorFiltro(
          selectedTurma,
          selectedDisciplina,
          selectedDate
        )

        if (!cancelled && resDiario.success && resDiario.data) {
          const diario = resDiario.data
          setDiarioId(diario.id)
          setConteudoMinistrado(diario.conteudoMinistrado)
          setObservacoesDiario(diario.observacoes || '')
          setAulasDadas(diario.aulasDadas)

          const resFreq = await getFrequenciasDiario(diario.id)
          if (!cancelled && resFreq.success && resFreq.data) {
            const initialFreqs: Record<string, { presente: boolean; justificativa: string }> = {}
            estudantes.forEach((est) => {
              const registro = resFreq.data.find((f: any) => f.matriculaId === est.matriculaId)
              initialFreqs[est.matriculaId] = {
                presente: registro ? registro.presente : true,
                justificativa: registro ? registro.justificativa || '' : '',
              }
            })
            setFrequencias(initialFreqs)
          }
        } else if (!cancelled) {
          setDiarioId(null)
          setConteudoMinistrado('')
          setObservacoesDiario('')
          setAulasDadas(aulasSugeridas || 1)

          const initialFreqs: Record<string, { presente: boolean; justificativa: string }> = {}
          estudantes.forEach((est) => {
            initialFreqs[est.matriculaId] = { presente: true, justificativa: '' }
          })
          setFrequencias(initialFreqs)
        }

        if (!cancelled) {
          setIsDirty(false)
          setLastSavedAt(null)
        }

        if (currentUserId && draftScope) {
          const draft = await loadDraft<FreqDraftPayload>(currentUserId, draftScope)
          if (!cancelled) {
            setPendingDraft(draft)
          }
        } else if (!cancelled) {
          setPendingDraft(null)
        }

        const statsRes = await getTurmaMediaEStatus(selectedTurma, selectedDisciplina)
        if (!cancelled) {
          setStudentStats(statsRes.success && statsRes.data ? statsRes.data : {})
        }
      } catch (error) {
        console.error('Erro ao buscar diário/frequência:', error)
      }
    }

    loadDiaryAndAttendance()
    return () => {
      cancelled = true
    }
  }, [selectedTurma, selectedDisciplina, selectedDate, estudantes, aulasSugeridas, currentUserId, draftScope])

  // Persistir rascunho zero-PII (aulasDadas + presenças booleanas) no IndexedDB
  // Textos livres (conteúdo/observações/justificativas) ficam apenas em sessionStorage (morrem ao fechar aba)
  useEffect(() => {
    if (!isDirty || !currentUserId || !draftScope) return

    const timer = window.setTimeout(() => {
      const presencas: Record<string, boolean> = {}
      const justificativas: Record<string, string> = {}
      for (const [matId, f] of Object.entries(frequencias)) {
        presencas[matId] = Boolean(f.presente)
        if (!f.presente && f.justificativa.trim()) {
          justificativas[matId] = f.justificativa
        }
      }

      void saveDraft<FreqDraftPayload>(currentUserId, draftScope, {
        aulasDadas: Number(aulasDadas) || 1,
        presencas,
      })

      if (sessionTextKey) {
        try {
          window.sessionStorage.setItem(
            sessionTextKey,
            JSON.stringify({
              conteudoMinistrado,
              observacoesDiario,
              justificativas,
            })
          )
        } catch {
          // Ignora falha de sessionStorage
        }
      }
    }, DRAFT_SAVE_DEBOUNCE_MS)

    return () => window.clearTimeout(timer)
  }, [isDirty, aulasDadas, frequencias, conteudoMinistrado, observacoesDiario, currentUserId, draftScope, sessionTextKey])

  // Aviso beforeunload e registro de pendência no InactivityGuard
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirtyRef.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    const unregister = registerFlushHandler(`freq:${draftScope}`, {
      hasPending: () => isDirtyRef.current,
      flush: () => {
        // Rascunho booleano já está no IndexedDB; não envia chamada incompleta sem conteúdo ministrado
      },
    })
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      unregister()
    }
  }, [draftScope])

  const getDiaSemanaLabel = (dateStr: string) => {
    if (!dateStr) return ''
    const date = new Date(dateStr + 'T12:00:00')
    const dias = [
      'Domingo',
      'Segunda-feira',
      'Terça-feira',
      'Quarta-feira',
      'Quinta-feira',
      'Sexta-feira',
      'Sábado',
    ]
    return dias[date.getDay()]
  }

  async function restaurarRascunho() {
    if (!pendingDraft) return
    setAulasDadas(pendingDraft.payload.aulasDadas)

    let sessionText: {
      conteudoMinistrado?: string
      observacoesDiario?: string
      justificativas?: Record<string, string>
    } = {}
    if (sessionTextKey) {
      try {
        const raw = window.sessionStorage.getItem(sessionTextKey)
        if (raw) sessionText = JSON.parse(raw)
      } catch {
        // Ignora erro de parse
      }
    }

    if (sessionText.conteudoMinistrado) {
      setConteudoMinistrado(sessionText.conteudoMinistrado)
    }
    if (sessionText.observacoesDiario) {
      setObservacoesDiario(sessionText.observacoesDiario)
    }

    setFrequencias((prev) => {
      const next = { ...prev }
      for (const [matId, presente] of Object.entries(pendingDraft.payload.presencas)) {
        next[matId] = {
          presente: Boolean(presente),
          justificativa: presente ? '' : (sessionText.justificativas?.[matId] ?? prev[matId]?.justificativa ?? ''),
        }
      }
      return next
    })

    setPendingDraft(null)
    setIsDirty(true)
    showToast('Rascunho de chamada restaurado! Confira o conteúdo e clique em Salvar.')
  }

  async function descartarRascunho() {
    if (currentUserId && draftScope) {
      await deleteDraft(currentUserId, draftScope)
    }
    if (sessionTextKey) {
      try {
        window.sessionStorage.removeItem(sessionTextKey)
      } catch {
        // Ignora
      }
    }
    setPendingDraft(null)
    showToast('Rascunho descartado.')
  }

  async function handleSalvarChamada(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedTurma || !selectedDisciplina || !selectedDocente) {
      showToast('Selecione uma turma, disciplina e docente para salvar.', 'error')
      return
    }

    if (!conteudoMinistrado.trim()) {
      showToast('Por favor, informe o conteúdo ministrado.', 'error')
      return
    }

    setIsSavingChamada(true)
    try {
      const diarioData = {
        id: diarioId || undefined,
        turmaId: selectedTurma,
        disciplinaId: selectedDisciplina,
        docenteId: selectedDocente,
        data: selectedDate,
        conteudoMinistrado,
        observacoes: observacoesDiario || undefined,
        aulasDadas: Number(aulasDadas),
      }

      const freqsArray = estudantes.map((est) => {
        const f = frequencias[est.matriculaId] || { presente: true, justificativa: '' }
        return {
          matriculaId: est.matriculaId,
          presente: f.presente,
          justificativa: f.presente ? undefined : f.justificativa,
        }
      })

      const res = await salvarChamada(diarioData, freqsArray, {
        idempotencyKey: createBatchId(),
      })

      if (res.success) {
        setDiarioId(res.diarioId || null)
        setIsDirty(false)
        setLastSavedAt(
          new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
        )
        if (currentUserId && draftScope) {
          await deleteDraft(currentUserId, draftScope)
          setPendingDraft(null)
        }
        if (sessionTextKey) {
          try {
            window.sessionStorage.removeItem(sessionTextKey)
          } catch {
            // Ignora
          }
        }
        showToast('Diário de Classe e Frequência salvos com sucesso!')
      } else {
        showToast(res.error || 'Erro ao salvar chamada.', 'error')
      }
    } catch (error: any) {
      showToast(error.message || 'Erro inesperado. Rascunho preservado neste dispositivo.', 'error')
    } finally {
      setIsSavingChamada(false)
    }
  }

  const togglePresenca = useCallback((matriculaId: string) => {
    setFrequencias((prev) => {
      const current = prev[matriculaId] || { presente: true, justificativa: '' }
      return {
        ...prev,
        [matriculaId]: {
          presente: !current.presente,
          justificativa: !current.presente ? '' : current.justificativa,
        },
      }
    })
    setIsDirty(true)
  }, [])

  const setJustificativa = useCallback((matriculaId: string, text: string) => {
    setFrequencias((prev) => {
      const current = prev[matriculaId] || { presente: true, justificativa: '' }
      return {
        ...prev,
        [matriculaId]: {
          ...current,
          justificativa: text,
        },
      }
    })
    setIsDirty(true)
  }, [])

  const marcardTodosPresentes = () => {
    const updated: Record<string, { presente: boolean; justificativa: string }> = {}
    estudantes.forEach((est) => {
      updated[est.matriculaId] = { presente: true, justificativa: '' }
    })
    setFrequencias(updated)
    setIsDirty(true)
    showToast('Todos os alunos marcados como presente!')
  }

  return (
    <form onSubmit={handleSalvarChamada} className="space-y-6">
      <div className="flex flex-wrap justify-between items-center border-b border-gray-100 dark:border-slate-800 pb-4 gap-4">
        <div className="flex items-center gap-2">
          <LucideCalendar className="text-blue-600 dark:text-blue-400" size={22} />
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Diário e Lista de Presenças
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
              isOnline
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
            }`}
          >
            {isOnline ? <LucideWifi size={12} /> : <LucideWifiOff size={12} />}
            {isOnline ? 'Online' : 'Offline'}
          </span>

          {isDirty ? (
            <span className="text-xs px-2 py-1 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 font-semibold">
              Alterações não salvas
            </span>
          ) : lastSavedAt ? (
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Salvo às {lastSavedAt}
            </span>
          ) : null}

          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
              Data da Aula:
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-1.5 border border-gray-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
        </div>
      </div>

      {pendingDraft && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-sm text-amber-950 dark:text-amber-100"
        >
          <div className="flex items-center gap-2">
            <LucideRotateCcw size={18} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              Encontramos um rascunho não salvo de chamada (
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

      <div className="flex items-center gap-3 p-4 bg-gray-50 dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300">
        <LucideInfo size={20} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />
        <div>
          <span>
            Dia da semana:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {getDiaSemanaLabel(selectedDate)}
            </strong>
            .{' '}
          </span>
          {aulasSugeridas ? (
            <span>
              A turma possui{' '}
              <strong className="text-slate-900 dark:text-slate-100">{aulasSugeridas} aulas</strong>{' '}
              de {disciplinaAtiva?.nome} cadastradas no quadro de horários para este dia.
            </span>
          ) : (
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              Não há aulas de {disciplinaAtiva?.nome} no quadro de horários para este dia de semana.
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-1">
          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Quantidade de Aulas
          </label>
          <input
            type="number"
            min={1}
            max={10}
            required
            value={aulasDadas}
            onChange={(e) => {
              setAulasDadas(Number(e.target.value))
              setIsDirty(true)
            }}
            className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 font-medium text-sm"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Conteúdo Ministrado
          </label>
          <textarea
            required
            rows={2}
            placeholder="Descreva o conteúdo abordado na aula de hoje..."
            value={conteudoMinistrado}
            onChange={(e) => {
              setConteudoMinistrado(e.target.value)
              setIsDirty(true)
            }}
            className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm resize-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
          Observações Gerais (Opcional)
        </label>
        <textarea
          rows={1}
          placeholder="Anotações sobre a turma, ocorrências, etc..."
          value={observacoesDiario}
          onChange={(e) => {
            setObservacoesDiario(e.target.value)
            setIsDirty(true)
          }}
          className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm resize-none"
        />
      </div>

      <div className="space-y-4">
        <div className="flex justify-between items-center border-t border-gray-100 dark:border-slate-800 pt-6">
          <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wide">
            Lista de Chamada
          </h4>
          <button
            type="button"
            onClick={marcardTodosPresentes}
            className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-semibold transition-colors"
          >
            <LucideUserCheck size={16} />
            Marcar todos como Presente
          </button>
        </div>

        {estudantes.length === 0 ? (
          <div className="py-8 text-center text-slate-500 dark:text-slate-400 border border-dashed border-gray-200 dark:border-slate-800 rounded-xl bg-gray-50/50 dark:bg-slate-900/30">
            Nenhum aluno ativo matriculado nesta turma.
          </div>
        ) : (
          <div className="border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-slate-800">
              <thead className="bg-gray-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                <tr>
                  <th className="px-3 sm:px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider">
                    Aluno
                  </th>
                  <th className="px-3 sm:px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider hidden sm:table-cell">
                    Matrícula
                  </th>
                  <th className="px-3 sm:px-6 py-3 text-center text-xs font-semibold uppercase tracking-wider">
                    Frequência
                  </th>
                  <th className="px-3 sm:px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider min-w-[160px]">
                    Justificativa
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-slate-900 divide-y divide-gray-200 dark:divide-slate-800/80">
                {estudantes.map((est) => (
                  <FrequenciaAlunoRow
                    key={est.matriculaId}
                    est={est}
                    freq={frequencias[est.matriculaId] || { presente: true, justificativa: '' }}
                    freqGlobal={studentStats[est.matriculaId]?.freqPercentage}
                    onToggle={togglePresenca}
                    onJustificativaChange={setJustificativa}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-slate-800">
        <button
          type="submit"
          disabled={isSavingChamada}
          className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-md hover:shadow-lg transition-all disabled:opacity-50 text-sm"
        >
          {isSavingChamada ? (
            <>
              <LucideLoader2 size={18} className="animate-spin" />
              Salvando Chamada...
            </>
          ) : (
            <>
              <LucideSave size={18} />
              Salvar Diário e Frequência
            </>
          )}
        </button>
      </div>
    </form>
  )
}
