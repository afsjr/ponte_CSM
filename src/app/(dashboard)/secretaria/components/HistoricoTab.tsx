'use client'

import { useState, useEffect } from 'react'
import {
  getHistoricoCompletoAluno,
  consolidarHistoricoAutomatico,
  deleteHistorico,
  getAlunosList,
  type HistoricoEmAbertoItem,
} from '@/actions/secretaria'
import {
  LucideTrash2,
  LucideX,
  LucideLoader2,
  LucideGraduationCap,
  LucideChevronDown,
  LucideChevronUp,
  LucideInfo,
  LucideBookOpen,
  LucideShieldCheck,
  LucideLock,
  LucideCheckCircle2,
} from 'lucide-react'

type AlunoSimple = {
  id: string;
  nomeCompleto: string;
  cpf: string | null;
}

type HistoricoConsolidado = {
  id: string;
  alunoId: string;
  anoLetivoId: string;
  ano: number;
  serieId: string;
  serieNome: string;
  mediaFinal: number;
  frequenciaFinal: number;
  resultado: string;
  disciplinasNotas: Array<{
    disciplinaId: string;
    disciplinaNome: string;
    mediaFinal: number;
    frequencia: number;
    cargaHoraria: number;
    formaAvaliacao?: 'numerica' | 'conceitual';
    situacao?: string;
  }>;
  observacoes: string | null;
}

const SITUACAO_BADGE: Record<string, { label: string; className: string }> = {
  aprovado: {
    label: 'Aprovado',
    className:
      'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/40 dark:text-green-300 dark:border-green-900/50',
  },
  reprovado: {
    label: 'Reprovado',
    className:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/50',
  },
  recuperacao: {
    label: 'Recuperação',
    className:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50',
  },
  em_andamento: {
    label: 'Em andamento',
    className:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900/50',
  },
  conceitual: {
    label: 'Conceitual',
    className:
      'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-900/50',
  },
}

function formatNota(valor: number | null | undefined, casas = 1) {
  if (valor === null || valor === undefined) return '—'
  return valor.toFixed(casas).replace('.', ',')
}

export function HistoricoTab() {
  const [alunos, setAlunos] = useState<AlunoSimple[]>([])
  const [selectedAlunoId, setSelectedAlunoId] = useState('')
  const [consolidados, setConsolidados] = useState<HistoricoConsolidado[]>([])
  const [emAberto, setEmAberto] = useState<HistoricoEmAbertoItem[]>([])

  const [loading, setLoading] = useState(true)
  const [listLoading, setListLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [expandedConsolidadoId, setExpandedConsolidadoId] = useState<string | null>(null)
  const [expandedAbertoId, setExpandedAbertoId] = useState<string | null>(null)

  // Modal de confirmação de consolidação automática
  const [consolidandoItem, setConsolidandoItem] = useState<HistoricoEmAbertoItem | null>(null)
  const [observacoesConsolidacao, setObservacoesConsolidacao] = useState('')
  const [isConsolidando, setIsConsolidando] = useState(false)
  const [consolidacaoError, setConsolidacaoError] = useState<string | null>(null)
  const [feedbackSucesso, setFeedbackSucesso] = useState<string | null>(null)

  // Exclusão auditada (apenas para permitir reconsolidação após correção no Pedagógico)
  const [deletingItem, setDeletingItem] = useState<HistoricoConsolidado | null>(null)
  const [motivoExclusao, setMotivoExclusao] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const loadHistoricos = async (alunoId: string) => {
    if (!alunoId) {
      setConsolidados([])
      setEmAberto([])
      setLoadError(null)
      return
    }
    setListLoading(true)
    setLoadError(null)
    const res = await getHistoricoCompletoAluno(alunoId)
    if (res.success && res.data) {
      setConsolidados(res.data.consolidados as HistoricoConsolidado[])
      setEmAberto(res.data.emAberto)
      setExpandedAbertoId(res.data.emAberto[0]?.matriculaId ?? null)
      setExpandedConsolidadoId(res.data.consolidados[0]?.id ?? null)
    } else {
      setLoadError(res.error || 'Erro ao carregar histórico escolar do aluno.')
      setConsolidados([])
      setEmAberto([])
    }
    setListLoading(false)
  }

  useEffect(() => {
    async function init() {
      setLoading(true)
      const resAlunos = await getAlunosList()
      setAlunos(resAlunos)
      setLoading(false)
    }
    init()
  }, [])

  useEffect(() => {
    setFeedbackSucesso(null)
    loadHistoricos(selectedAlunoId)
  }, [selectedAlunoId])

  const openConsolidacaoModal = (item: HistoricoEmAbertoItem) => {
    setConsolidandoItem(item)
    setObservacoesConsolidacao('')
    setConsolidacaoError(null)
  }

  const confirmConsolidacao = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedAlunoId || !consolidandoItem) return

    setIsConsolidando(true)
    setConsolidacaoError(null)

    const res = await consolidarHistoricoAutomatico({
      alunoId: selectedAlunoId,
      anoLetivoId: consolidandoItem.anoLetivoId,
      observacoes: observacoesConsolidacao,
    })

    setIsConsolidando(false)

    if (res.success) {
      const anoConsolidado = consolidandoItem.ano
      setConsolidandoItem(null)
      setFeedbackSucesso(
        `Histórico escolar de ${anoConsolidado} consolidado oficialmente a partir das notas lançadas.`
      )
      await loadHistoricos(selectedAlunoId)
    } else {
      setConsolidacaoError(res.error || 'Não foi possível consolidar o ano letivo.')
    }
  }

  const handleDeleteClick = (item: HistoricoConsolidado) => {
    setDeletingItem(item)
    setMotivoExclusao('')
    setDeleteError(null)
  }

  const confirmDelete = async () => {
    if (!deletingItem) return
    if (!motivoExclusao.trim()) {
      setDeleteError('A justificativa é obrigatória para remover uma consolidação oficial.')
      return
    }

    setIsDeleting(true)
    setDeleteError(null)

    const res = await deleteHistorico(deletingItem.id, motivoExclusao)

    setIsDeleting(false)

    if (res.success) {
      const anoRemovido = deletingItem.ano
      setDeletingItem(null)
      setFeedbackSucesso(
        `Consolidação de ${anoRemovido} removida com auditoria. Os dados oficiais do Pedagógico continuam disponíveis para reconsolidação.`
      )
      await loadHistoricos(selectedAlunoId)
    } else {
      setDeleteError(res.error || 'Não foi possível excluir o histórico consolidado.')
    }
  }

  const renderBadgeResultado = (resultado: string) => {
    const cfg = SITUACAO_BADGE[resultado]
    if (cfg) {
      return (
        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cfg.className}`}>
          {cfg.label}
        </span>
      )
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 border border-gray-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700 capitalize">
        {resultado}
      </span>
    )
  }

  if (loading) {
    return (
      <div className="py-12 flex justify-center text-slate-400 dark:text-slate-500">
        <LucideLoader2 size={24} className="animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-100 dark:border-slate-800 pb-4">
        <div>
          <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100">
            Histórico Escolar
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Consulta e consolidação oficial calculadas diretamente das notas e frequências lançadas.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
            Aluno:
          </label>
          <select
            value={selectedAlunoId}
            onChange={(e) => setSelectedAlunoId(e.target.value)}
            className="px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-red-500 outline-none bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm min-w-[260px]"
          >
            <option value="" className="dark:bg-slate-800">
              Selecione um Aluno...
            </option>
            {alunos.map((al) => (
              <option key={al.id} value={al.id} className="dark:bg-slate-800">
                {al.nomeCompleto}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Aviso de integridade (Fonte Única da Verdade) */}
      <div className="flex items-start gap-3 p-3.5 rounded-lg border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200 text-xs sm:text-sm">
        <LucideShieldCheck size={18} className="shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
        <p>
          <strong>Integridade garantida:</strong> todas as disciplinas, médias e frequências abaixo
          são carregadas automaticamente dos registros oficiais do módulo Pedagógico. Não é
          permitida a digitação ou alteração manual de notas nesta tela, evitando duplicidade e
          divergência de resultados.
        </p>
      </div>

      {feedbackSucesso && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-lg border border-green-200 dark:border-green-900/50 bg-green-50 dark:bg-green-950/30 text-green-800 dark:text-green-300 text-sm">
          <LucideCheckCircle2 size={18} className="shrink-0" />
          <span>{feedbackSucesso}</span>
        </div>
      )}

      {loadError && (
        <div className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-sm">
          {loadError}
        </div>
      )}

      {!selectedAlunoId ? (
        <div className="p-8 border border-dashed border-gray-300 dark:border-slate-800 rounded-xl text-center text-slate-500 dark:text-slate-400">
          <LucideGraduationCap
            className="mx-auto mb-2 text-slate-400 dark:text-slate-500"
            size={28}
          />
          <p>
            Selecione um aluno acima para carregar automaticamente os resultados lançados e os anos
            já consolidados no histórico escolar.
          </p>
        </div>
      ) : listLoading ? (
        <div className="py-12 flex justify-center text-slate-400 dark:text-slate-500">
          <LucideLoader2 size={24} className="animate-spin" />
        </div>
      ) : emAberto.length === 0 && consolidados.length === 0 ? (
        <div className="p-8 border border-dashed border-gray-200 dark:border-slate-800 rounded-xl text-center text-slate-500 dark:text-slate-400 bg-gray-50/30 dark:bg-slate-900/30">
          <LucideInfo className="mx-auto mb-2 text-slate-400 dark:text-slate-500" size={24} />
          <p>Este aluno não possui matrículas nem histórico escolar consolidado nesta unidade.</p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Seção 1: Resultados do Ano Letivo (Calculados dos Lançamentos Oficiais) */}
          {emAberto.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Resultados dos Anos Letivos (Calculados das Notas Lançadas)
                </h4>
              </div>

              {emAberto.map((item) => {
                const isExpanded = expandedAbertoId === item.matriculaId
                const temDisciplinas = item.boletim.disciplinas.length > 0
                return (
                  <div
                    key={item.matriculaId}
                    className="border border-gray-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 shadow-sm overflow-hidden"
                  >
                    <div
                      onClick={() => setExpandedAbertoId(isExpanded ? null : item.matriculaId)}
                      className="p-5 flex flex-wrap items-center justify-between gap-4 cursor-pointer hover:bg-gray-50/50 dark:hover:bg-slate-800/40 select-none bg-gray-50/20 dark:bg-slate-800/20"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                          <LucideBookOpen size={20} />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h5 className="font-semibold text-slate-900 dark:text-slate-100 text-base">
                              {item.ano} - {item.serieNome || item.turmaNome}
                            </h5>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                              <LucideLock size={11} />
                              Somente Leitura
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            <span>Turma: {item.turmaNome}</span>
                            <span>
                              Média Geral (Obrigatórias):{' '}
                              <strong className="text-slate-900 dark:text-slate-200">
                                {formatNota(item.resumoConsolidacao.mediaFinal, 1)}
                              </strong>
                            </span>
                            <span>
                              Frequência:{' '}
                              <strong className="text-slate-900 dark:text-slate-200">
                                {formatNota(item.resumoConsolidacao.frequenciaFinal, 1)}%
                              </strong>
                            </span>
                            <span>{item.boletim.disciplinas.length} disciplina(s)</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {renderBadgeResultado(item.resumoConsolidacao.resultado)}

                        <button
                          type="button"
                          disabled={!temDisciplinas}
                          onClick={(e) => {
                            e.stopPropagation()
                            openConsolidacaoModal(item)
                          }}
                          title={
                            temDisciplinas
                              ? 'Consolidar oficialmente este ano letivo'
                              : 'Sem notas lançadas para consolidar'
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[var(--color-csm-red)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                        >
                          <LucideShieldCheck size={14} />
                          Consolidar Ano Oficialmente
                        </button>

                        {isExpanded ? (
                          <LucideChevronUp size={20} className="text-slate-400" />
                        ) : (
                          <LucideChevronDown size={20} className="text-slate-400" />
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-gray-200 dark:border-slate-800 p-5 bg-white dark:bg-slate-900/40 space-y-3">
                        {!temDisciplinas ? (
                          <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-4">
                            Ainda não há notas ou conceitos lançados para esta matrícula no módulo
                            Pedagógico.
                          </p>
                        ) : (
                          <div className="overflow-x-auto border border-gray-200 dark:border-slate-800 rounded-lg">
                            <table className="w-full text-left text-xs sm:text-sm">
                              <thead className="bg-gray-50/70 dark:bg-slate-800 border-b border-gray-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                                <tr>
                                  <th className="px-4 py-3">Disciplina</th>
                                  {item.boletim.periodos.map((p) => (
                                    <th
                                      key={p.id}
                                      className="px-3 py-3 text-center whitespace-nowrap"
                                    >
                                      {p.nome}
                                    </th>
                                  ))}
                                  <th className="px-3 py-3 text-center whitespace-nowrap">
                                    Média Final
                                  </th>
                                  <th className="px-3 py-3 text-center">Faltas</th>
                                  <th className="px-3 py-3 text-center whitespace-nowrap">
                                    % Freq.
                                  </th>
                                  <th className="px-3 py-3 text-center whitespace-nowrap">
                                    Carga Horária
                                  </th>
                                  <th className="px-3 py-3 text-center">Situação</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-200 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                                {item.boletim.disciplinas.map((disc) => {
                                  const cargaItem = item.resumoConsolidacao.disciplinasNotas.find(
                                    (d) => d.disciplinaId === disc.disciplinaId
                                  )
                                  return (
                                    <tr
                                      key={disc.disciplinaId}
                                      className="hover:bg-gray-50/40 dark:hover:bg-slate-800/20"
                                    >
                                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-200">
                                        {disc.disciplinaNome}
                                        {(!disc.obrigatoria || !disc.compoeMedia || disc.tipoBase !== 'basica') && (
                                          <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                                            (Complementar • Não compõe média)
                                          </span>
                                        )}
                                      </td>
                                      {item.boletim.periodos.map((p) => {
                                        const entry = disc.mediasPorPeriodo[p.id]
                                        const media = entry?.media ?? null
                                        const conceito = entry?.conceito ?? null
                                        return (
                                          <td key={p.id} className="px-3 py-3 text-center">
                                            {media !== null ? (
                                              <span
                                                className={`font-medium ${
                                                  media >= 6
                                                    ? 'text-green-700 dark:text-green-400'
                                                    : 'text-red-600 dark:text-red-400'
                                                }`}
                                              >
                                                {formatNota(media, 1)}
                                              </span>
                                            ) : conceito ? (
                                              <span className="inline-flex px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300">
                                                {conceito}
                                              </span>
                                            ) : (
                                              <span className="text-slate-400">—</span>
                                            )}
                                          </td>
                                        )
                                      })}
                                      <td className="px-3 py-3 text-center font-bold">
                                        {disc.mediaFinal !== null ? (
                                          <span
                                            className={
                                              disc.situacao === 'aprovado'
                                                ? 'text-blue-700 dark:text-blue-400'
                                                : disc.situacao === 'recuperacao'
                                                  ? 'text-amber-700 dark:text-amber-300'
                                                  : disc.situacao === 'reprovado'
                                                    ? 'text-red-600 dark:text-red-400'
                                                    : disc.mediaFinal >= 7
                                                      ? 'text-blue-700 dark:text-blue-400'
                                                      : 'text-red-600 dark:text-red-400'
                                            }
                                          >
                                            {formatNota(disc.mediaFinal, 1)}
                                          </span>
                                        ) : disc.situacao === 'conceitual' ? (
                                          <span className="text-xs text-purple-700 dark:text-purple-300">
                                            Conceitual
                                          </span>
                                        ) : (
                                          <span className="text-slate-400">—</span>
                                        )}
                                      </td>
                                      <td className="px-3 py-3 text-center">{disc.faltas}</td>
                                      <td className="px-3 py-3 text-center">{disc.presencaPerc}%</td>
                                      <td className="px-3 py-3 text-center text-slate-500 dark:text-slate-400">
                                        {cargaItem?.cargaHoraria ?? 40}h
                                      </td>
                                      <td className="px-3 py-3 text-center">
                                        {renderBadgeResultado(disc.situacao)}
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </section>
          )}

          {/* Seção 2: Histórico Escolar Consolidado (Oficial) */}
          {consolidados.length > 0 && (
            <section className="space-y-4">
              <h4 className="text-sm font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Histórico Escolar Consolidado (Oficial)
              </h4>

              {consolidados.map((item) => {
                const isExpanded = expandedConsolidadoId === item.id
                return (
                  <div
                    key={item.id}
                    className="border border-gray-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 shadow-sm overflow-hidden transition-all"
                  >
                    <div
                      onClick={() => setExpandedConsolidadoId(isExpanded ? null : item.id)}
                      className="p-5 flex flex-wrap items-center justify-between gap-4 cursor-pointer hover:bg-gray-50/50 dark:hover:bg-slate-800/40 select-none bg-gray-50/20 dark:bg-slate-800/20"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-lg bg-red-50 dark:bg-red-950/40 text-[var(--color-csm-red)] dark:text-red-400 flex items-center justify-center">
                          <LucideGraduationCap size={20} />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h5 className="font-semibold text-slate-900 dark:text-slate-100 text-base">
                              {item.ano} - {item.serieNome}
                            </h5>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50">
                              <LucideShieldCheck size={11} />
                              Consolidado Oficial
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            <span>
                              Média Geral:{' '}
                              <strong className="text-slate-900 dark:text-slate-200">
                                {formatNota(item.mediaFinal, 2)}
                              </strong>
                            </span>
                            <span>
                              Frequência:{' '}
                              <strong className="text-slate-900 dark:text-slate-200">
                                {formatNota(item.frequenciaFinal, 1)}%
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {renderBadgeResultado(item.resultado)}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDeleteClick(item)
                          }}
                          className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                          title="Remover consolidação (com justificativa) para reconsolidar"
                        >
                          <LucideTrash2 size={16} />
                        </button>

                        {isExpanded ? (
                          <LucideChevronUp size={20} className="text-slate-400" />
                        ) : (
                          <LucideChevronDown size={20} className="text-slate-400" />
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-gray-200 dark:border-slate-800 p-6 bg-white dark:bg-slate-900/40 space-y-4">
                        <h6 className="font-semibold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2">
                          <LucideBookOpen size={16} className="text-slate-400" />
                          Disciplinas e Resultados Consolidados
                        </h6>

                        <div className="overflow-x-auto border border-gray-200 dark:border-slate-800 rounded-lg">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-gray-50/50 dark:bg-slate-800 border-b border-gray-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                              <tr>
                                <th className="px-5 py-3">Disciplina</th>
                                <th className="px-5 py-3 text-center">Média Final</th>
                                <th className="px-5 py-3 text-center">Frequência</th>
                                <th className="px-5 py-3 text-center">Carga Horária</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                              {item.disciplinasNotas.map((disc, idx) => (
                                <tr
                                  key={`${disc.disciplinaId}-${idx}`}
                                  className="hover:bg-gray-50/30 dark:hover:bg-slate-800/20"
                                >
                                  <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-slate-200">
                                    {disc.disciplinaNome}
                                  </td>
                                  <td className="px-5 py-3.5 text-center">
                                    {disc.formaAvaliacao === 'conceitual'
                                      ? 'Conceitual'
                                      : formatNota(disc.mediaFinal, 2)}
                                  </td>
                                  <td className="px-5 py-3.5 text-center">{disc.frequencia}%</td>
                                  <td className="px-5 py-3.5 text-center text-slate-500 dark:text-slate-400">
                                    {disc.cargaHoraria} horas
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {item.observacoes && (
                          <div className="p-4 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-800 rounded-lg text-sm">
                            <h6 className="font-semibold text-slate-700 dark:text-slate-200 mb-1">
                              Observações da Secretaria / Conselho:
                            </h6>
                            <p className="text-slate-600 dark:text-slate-400 italic font-medium">
                              &ldquo;{item.observacoes}&rdquo;
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </section>
          )}
        </div>
      )}

      {/* Modal de Confirmação de Consolidação Oficial (Somente Leitura) */}
      {consolidandoItem && (
        <div className="fixed inset-0 bg-black/55 flex items-center justify-center p-4 z-50 overflow-y-auto backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-lg w-full border border-gray-200 dark:border-slate-800 shadow-xl overflow-hidden my-8">
            <div className="flex justify-between items-center px-6 py-4 border-b border-gray-200 dark:border-slate-800">
              <h4 className="text-lg font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <LucideShieldCheck size={20} className="text-[var(--color-csm-red)]" />
                Confirmar Consolidação Oficial
              </h4>
              <button
                type="button"
                onClick={() => setConsolidandoItem(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <LucideX size={20} />
              </button>
            </div>

            <form onSubmit={confirmConsolidacao} className="p-6 space-y-5">
              {consolidacaoError && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 rounded-lg text-sm">
                  {consolidacaoError}
                </div>
              )}

              <p className="text-sm text-slate-600 dark:text-slate-300">
                Os valores abaixo serão recalculados automaticamente no servidor a partir dos
                lançamentos oficiais e gravados no histórico escolar com registro em auditoria.
              </p>

              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 text-sm">
                <div>
                  <span className="text-[11px] uppercase font-semibold text-slate-500 block">
                    Ano Letivo
                  </span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {consolidandoItem.ano}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] uppercase font-semibold text-slate-500 block">
                    Série / Turma
                  </span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {consolidandoItem.serieNome || consolidandoItem.turmaNome}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] uppercase font-semibold text-slate-500 block">
                    Média Geral (Obrigatórias)
                  </span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {formatNota(consolidandoItem.resumoConsolidacao.mediaFinal, 1)}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] uppercase font-semibold text-slate-500 block">
                    Frequência Geral
                  </span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {formatNota(consolidandoItem.resumoConsolidacao.frequenciaFinal, 1)}%
                  </span>
                </div>
                <div>
                  <span className="text-[11px] uppercase font-semibold text-slate-500 block">
                    Resultado
                  </span>
                  <div className="mt-0.5">
                    {renderBadgeResultado(consolidandoItem.resumoConsolidacao.resultado)}
                  </div>
                </div>
                <div>
                  <span className="text-[11px] uppercase font-semibold text-slate-500 block">
                    Disciplinas
                  </span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {consolidandoItem.boletim.disciplinas.length}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Observações da Secretaria / Conselho (opcional)
                </label>
                <textarea
                  value={observacoesConsolidacao}
                  onChange={(e) => setObservacoesConsolidacao(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-red-500 outline-none text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm"
                  rows={3}
                  maxLength={1000}
                  placeholder="Ex: Aprovado em Conselho de Classe realizado em dezembro."
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-gray-200 dark:border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setConsolidandoItem(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-lg border border-gray-300 dark:border-slate-700 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isConsolidando}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[var(--color-csm-red)] hover:opacity-95 rounded-lg disabled:opacity-50 transition-opacity"
                >
                  {isConsolidando ? (
                    <LucideLoader2 size={16} className="animate-spin" />
                  ) : (
                    <LucideShieldCheck size={16} />
                  )}
                  Confirmar Consolidação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de exclusão auditada de Histórico */}
      {deletingItem && (
        <div className="fixed inset-0 bg-black/55 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full border border-gray-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4 border-b border-gray-200 dark:border-slate-800 pb-2">
                <h4 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Remover Consolidação Oficial
                </h4>
                <button
                  type="button"
                  onClick={() => setDeletingItem(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                >
                  <LucideX size={20} />
                </button>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">
                Deseja remover a consolidação oficial de{' '}
                <strong className="text-slate-900 dark:text-white">
                  {deletingItem.ano} - {deletingItem.serieNome}
                </strong>
                ? As notas lançadas no Pedagógico permanecerão intactas para que você possa
                reconsolidar após a devida correção. Esta ação exige justificativa de auditoria.
              </p>

              {deleteError && (
                <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 rounded-lg text-sm">
                  {deleteError}
                </div>
              )}

              <div className="mb-4">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Justificativa de Auditoria *
                </label>
                <textarea
                  required
                  value={motivoExclusao}
                  onChange={(e) => setMotivoExclusao(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-red-500 outline-none text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 text-sm"
                  rows={3}
                  placeholder="Ex: Retificação de nota de Matemática aprovada pela coordenação."
                />
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDeletingItem(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-lg border border-gray-300 dark:border-slate-700 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  disabled={isDeleting}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-50 transition-colors"
                >
                  {isDeleting ? (
                    <LucideLoader2 size={16} className="animate-spin" />
                  ) : (
                    <LucideTrash2 size={16} />
                  )}
                  Confirmar Remoção
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
