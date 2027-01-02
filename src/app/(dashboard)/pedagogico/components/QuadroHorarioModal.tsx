'use client'

import { useState, useEffect, useMemo } from 'react'
import { LucideX, LucidePlus, LucideTrash2, LucideLoader2, LucideCoffee, LucideClock, LucideAlertTriangle, LucideCheckCircle2 } from 'lucide-react'
import {
  getDisciplinas,
  createQuadroHorario,
  getQuadroHorarioTurma,
  removeQuadroHorario,
  getTodosProfessores,
  getProfessoresTurma,
  validarQuadroHorarioTurma,
} from '@/actions/pedagogico'
import type {
  ConflitoProfessor,
  ConflitoTurma,
  DivergenciaCargaHorario,
} from '@/lib/academico/horario-validator'

type QuadroHorarioModalProps = {
  turma: { id: string; nome: string }
  onClose: () => void
}

type DiaSemanaKey = 'segunda' | 'terca' | 'quarta' | 'quinta' | 'sexta' | 'sabado' | 'domingo'

type QuadroHorario = {
  id: string
  disciplinaId: string | null
  disciplinaNome: string | null
  funcionarioId: string | null
  professorNome: string | null
  diaSemana: DiaSemanaKey
  ordemAula: number | null
  horarioInicio: string | null
  horarioFim: string | null
  ehIntervalo: boolean
  rotuloIntervalo: string | null
  quantidadeAulas: number
}

type ProfessorAlocado = {
  id: string
  disciplina: { id: string; nome: string }
  professor: { id: string; nomeCompleto: string }
}

const DIA_SEMANA_MAP: Record<DiaSemanaKey, string> = {
  segunda: 'Segunda',
  terca: 'Terça',
  quarta: 'Quarta',
  quinta: 'Quinta',
  sexta: 'Sexta',
  sabado: 'Sábado',
  domingo: 'Domingo',
}

const DIA_SEMANA_FULL_MAP: Record<DiaSemanaKey, string> = {
  segunda: 'Segunda-feira',
  terca: 'Terça-feira',
  quarta: 'Quarta-feira',
  quinta: 'Quinta-feira',
  sexta: 'Sexta-feira',
  sabado: 'Sábado',
  domingo: 'Domingo',
}

const DIAS_ORDEM: DiaSemanaKey[] = ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo']

export function QuadroHorarioModal({ turma, onClose }: QuadroHorarioModalProps) {
  const [quadros, setQuadros] = useState<QuadroHorario[]>([])
  const [disciplinas, setDisciplinas] = useState<{ id: string; nome: string }[]>([])
  const [professores, setProfessores] = useState<{ id: string; nomeCompleto: string }[]>([])
  const [alocacoesTurma, setAlocacoesTurma] = useState<ProfessorAlocado[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [validacao, setValidacao] = useState<{
    conflitosProfessor: ConflitoProfessor[]
    conflitosTurma: ConflitoTurma[]
    divergenciasCarga: DivergenciaCargaHorario[]
  } | null>(null)

  const [form, setForm] = useState<{
    ehIntervalo: boolean
    rotuloIntervalo: string
    disciplinaId: string
    funcionarioId: string
    diaSemana: DiaSemanaKey | ''
    horarioInicio: string
    horarioFim: string
    ordemAula: string
  }>({
    ehIntervalo: false,
    rotuloIntervalo: 'Intervalo',
    disciplinaId: '',
    funcionarioId: '',
    diaSemana: '',
    horarioInicio: '',
    horarioFim: '',
    ordemAula: '',
  })

  const loadData = async () => {
    setLoading(true)
    const [resQuadros, resDisc, resProfs, resAloc, resValid] = await Promise.all([
      getQuadroHorarioTurma(turma.id),
      getDisciplinas(),
      getTodosProfessores(),
      getProfessoresTurma(turma.id),
      validarQuadroHorarioTurma(turma.id),
    ])

    if (resQuadros.success && resQuadros.data) setQuadros(resQuadros.data as QuadroHorario[])
    if (resDisc.success && resDisc.data) setDisciplinas(resDisc.data)
    if (resProfs.success && resProfs.data) setProfessores(resProfs.data)
    if (resAloc.success && resAloc.data) setAlocacoesTurma(resAloc.data as ProfessorAlocado[])
    if (resValid.success && resValid.data) setValidacao(resValid.data)
    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [turma.id])

  const handleDisciplinaChange = (disciplinaId: string) => {
    const aloc = alocacoesTurma.find(a => a.disciplina.id === disciplinaId)
    setForm(prev => ({
      ...prev,
      disciplinaId,
      funcionarioId: aloc ? aloc.professor.id : prev.funcionarioId,
    }))
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.diaSemana) {
      setError('Selecione o dia da semana.')
      return
    }
    if (!form.ehIntervalo && !form.disciplinaId) {
      setError('Selecione a disciplina para cadastrar a aula.')
      return
    }
    if (form.horarioInicio && form.horarioFim && form.horarioFim <= form.horarioInicio) {
      setError('O horário de término deve ser maior que o horário de início.')
      return
    }

    setSubmitting(true)
    setError(null)

    const result = await createQuadroHorario({
      turmaId: turma.id,
      disciplinaId: form.ehIntervalo ? null : form.disciplinaId,
      funcionarioId: form.ehIntervalo ? null : (form.funcionarioId || null),
      diaSemana: form.diaSemana,
      horarioInicio: form.horarioInicio || null,
      horarioFim: form.horarioFim || null,
      ordemAula: form.ordemAula ? Number(form.ordemAula) : null,
      ehIntervalo: form.ehIntervalo,
      rotuloIntervalo: form.ehIntervalo ? (form.rotuloIntervalo || 'Intervalo') : null,
      quantidadeAulas: form.ehIntervalo ? 0 : 1,
    })

    setSubmitting(false)

    if (result.success) {
      setForm({
        ehIntervalo: false,
        rotuloIntervalo: 'Intervalo',
        disciplinaId: '',
        funcionarioId: '',
        diaSemana: '',
        horarioInicio: '',
        horarioFim: '',
        ordemAula: '',
      })
      loadData()
    } else {
      setError(result.error || 'Erro ao adicionar ao quadro de horário.')
    }
  }

  const handleRemove = async (id: string) => {
    if (!confirm('Deseja remover este item do quadro de horário?')) return

    const result = await removeQuadroHorario(id)
    if (result.success) {
      loadData()
    } else {
      setError(result.error || 'Erro ao remover item do quadro.')
    }
  }

  const { diasVisiveis, faixasHorario, itensSemHorario, totalAulas, totalIntervalos } = useMemo(() => {
    const comHorario = quadros.filter(q => q.horarioInicio && q.horarioFim)
    const semHorario = quadros.filter(q => !q.horarioInicio || !q.horarioFim)

    const temSabado = quadros.some(q => q.diaSemana === 'sabado')
    const temDomingo = quadros.some(q => q.diaSemana === 'domingo')
    const dias: DiaSemanaKey[] = ['segunda', 'terca', 'quarta', 'quinta', 'sexta']
    if (temSabado) dias.push('sabado')
    if (temDomingo) dias.push('domingo')

    const faixaMap = new Map<string, { inicio: string; fim: string; ehIntervalo: boolean; rotulo: string }>()
    for (const q of comHorario) {
      const key = `${q.horarioInicio}-${q.horarioFim}`
      const existing = faixaMap.get(key)
      if (!existing) {
        faixaMap.set(key, {
          inicio: q.horarioInicio!,
          fim: q.horarioFim!,
          ehIntervalo: q.ehIntervalo,
          rotulo: q.rotuloIntervalo || 'Intervalo',
        })
      } else if (existing.ehIntervalo && !q.ehIntervalo) {
        // Se houver alguma aula nesse horário, não marca a faixa inteira como intervalo
        existing.ehIntervalo = false
      }
    }

    const faixas = Array.from(faixaMap.values()).sort((a, b) => a.inicio.localeCompare(b.inicio))
    const aulasCount = quadros.filter(q => !q.ehIntervalo).length
    const intervalosCount = quadros.filter(q => q.ehIntervalo).length

    return {
      diasVisiveis: dias,
      faixasHorario: faixas,
      itensSemHorario: semHorario,
      totalAulas: aulasCount,
      totalIntervalos: intervalosCount,
    }
  }, [quadros])

  const getCellItems = (dia: DiaSemanaKey, inicio: string, fim: string) =>
    quadros.filter(q => q.diaSemana === dia && q.horarioInicio === inicio && q.horarioFim === fim)

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col">
        <div className="flex justify-between items-center p-6 border-b border-gray-100">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Quadro de Horário</h3>
            <p className="text-sm text-gray-500">
              {turma.nome}
              {!loading && (
                <span className="ml-2 text-xs text-gray-400">
                  ({totalAulas} {totalAulas === 1 ? 'aula' : 'aulas'}
                  {totalIntervalos > 0 ? ` • ${totalIntervalos} ${totalIntervalos === 1 ? 'intervalo' : 'intervalos'}` : ''})
                </span>
              )}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Fechar">
            <LucideX size={24} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {error && <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm">{error}</div>}

          {/* Alertas de validação de conflitos e carga horária */}
          {!loading && validacao && (
            validacao.conflitosProfessor.length > 0 ||
            validacao.conflitosTurma.length > 0 ||
            validacao.divergenciasCarga.length > 0 ? (
              <div className="space-y-2">
                {(validacao.conflitosProfessor.length > 0 || validacao.conflitosTurma.length > 0) && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <LucideAlertTriangle size={14} />
                      Conflitos de horário detectados ({validacao.conflitosProfessor.length + validacao.conflitosTurma.length})
                    </div>
                    <ul className="list-disc pl-5 space-y-0.5">
                      {validacao.conflitosProfessor.map((c, idx) => (
                        <li key={`cp-${idx}`}>
                          <strong>{c.professorNome}</strong> ({DIA_SEMANA_MAP[c.diaSemana as DiaSemanaKey] ?? c.diaSemana}):{' '}
                          {c.slotA.turmaNome} ({c.slotA.horarioInicio}–{c.slotA.horarioFim}) x{' '}
                          {c.slotB.turmaNome} ({c.slotB.horarioInicio}–{c.slotB.horarioFim})
                        </li>
                      ))}
                      {validacao.conflitosTurma.map((c, idx) => (
                        <li key={`ct-${idx}`}>
                          Sobreposição na turma ({DIA_SEMANA_MAP[c.diaSemana as DiaSemanaKey] ?? c.diaSemana}):{' '}
                          {c.slotA.disciplinaNome || 'Aula'} ({c.slotA.horarioInicio}–{c.slotA.horarioFim}) x{' '}
                          {c.slotB.disciplinaNome || 'Aula'} ({c.slotB.horarioInicio}–{c.slotB.horarioFim})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {validacao.divergenciasCarga.length > 0 && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <LucideAlertTriangle size={14} />
                      Divergência de carga horária vs. Grade Curricular ({validacao.divergenciasCarga.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {validacao.divergenciasCarga.map((d) => (
                        <span
                          key={d.disciplinaId}
                          className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 border border-amber-200 font-medium"
                        >
                          {d.disciplinaNome}:{' '}
                          {d.tipo === 'fora_da_grade'
                            ? `${d.aulasAlocadas} aula(s) fora da grade`
                            : `${d.aulasAlocadas}/${d.aulasPrevistas} aula(s)`}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              quadros.length > 0 && (
                <div className="inline-flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                  <LucideCheckCircle2 size={14} />
                  Sem conflitos de horário ou carga horária
                </div>
              )
            )
          )}

          {/* Formulário de inclusão */}
          <form onSubmit={handleAdd} className="bg-gray-50 p-4 rounded-lg border border-gray-200 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">Adicionar horário</span>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.ehIntervalo}
                  onChange={e => setForm({ ...form, ehIntervalo: e.target.checked })}
                  className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                />
                <LucideCoffee size={13} />
                É intervalo / recreio
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Dia da Semana *</label>
                <select
                  required
                  value={form.diaSemana}
                  onChange={e => setForm({ ...form, diaSemana: e.target.value as DiaSemanaKey })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="" disabled>Selecione</option>
                  {Object.entries(DIA_SEMANA_FULL_MAP).map(([key, value]) => (
                    <option key={key} value={key}>{value}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Início</label>
                <input
                  type="time"
                  value={form.horarioInicio}
                  onChange={e => setForm({ ...form, horarioInicio: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Fim</label>
                <input
                  type="time"
                  value={form.horarioFim}
                  onChange={e => setForm({ ...form, horarioFim: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                />
              </div>

              {form.ehIntervalo ? (
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">Rótulo do intervalo</label>
                  <input
                    type="text"
                    maxLength={60}
                    placeholder="Ex.: Intervalo, Recreio, Almoço"
                    value={form.rotuloIntervalo}
                    onChange={e => setForm({ ...form, rotuloIntervalo: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Disciplina *</label>
                    <select
                      required
                      value={form.disciplinaId}
                      onChange={e => handleDisciplinaChange(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    >
                      <option value="" disabled>Selecione</option>
                      {disciplinas.map(d => (
                        <option key={d.id} value={d.id}>{d.nome}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Professor(a)</label>
                    <select
                      value={form.funcionarioId}
                      onChange={e => setForm({ ...form, funcionarioId: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                    >
                      <option value="">Não definido</option>
                      {professores.map(p => (
                        <option key={p.id} value={p.id}>{p.nomeCompleto}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="flex gap-2 items-end">
                <div className="w-16">
                  <label className="block text-xs font-medium text-gray-700 mb-1">Ordem</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="-"
                    value={form.ordemAula}
                    onChange={e => setForm({ ...form, ordemAula: e.target.value })}
                    className="w-full px-2 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium h-[38px]"
                >
                  {submitting ? <LucideLoader2 size={16} className="animate-spin" aria-hidden="true" /> : <LucidePlus size={16} aria-hidden="true" />}
                  Adicionar
                </button>
              </div>
            </div>
          </form>

          {/* Grade Semanal Visual */}
          {loading ? (
            <div className="flex justify-center py-8">
              <LucideLoader2 size={24} className="animate-spin text-gray-400" />
            </div>
          ) : quadros.length === 0 ? (
            <div className="text-center py-8 text-gray-500 border border-dashed rounded-lg">
              Quadro de horário vazio para esta turma.
            </div>
          ) : (
            <div className="space-y-6">
              {faixasHorario.length > 0 && (
                <div className="overflow-x-auto border border-gray-200 rounded-lg">
                  <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 text-gray-600">
                        <th className="p-2.5 font-semibold w-28 border-r border-gray-200">
                          <span className="inline-flex items-center gap-1">
                            <LucideClock size={12} /> Horário
                          </span>
                        </th>
                        {diasVisiveis.map(dia => (
                          <th key={dia} className="p-2.5 font-semibold text-center border-r last:border-r-0 border-gray-200">
                            {DIA_SEMANA_MAP[dia]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {faixasHorario.map(faixa => (
                        <tr
                          key={`${faixa.inicio}-${faixa.fim}`}
                          className={faixa.ehIntervalo ? 'bg-amber-50/70' : 'hover:bg-gray-50/50'}
                        >
                          <td className="p-2.5 font-semibold text-gray-700 whitespace-nowrap border-r border-gray-200 align-middle">
                            {faixa.inicio} – {faixa.fim}
                          </td>
                          {diasVisiveis.map(dia => {
                            const items = getCellItems(dia, faixa.inicio, faixa.fim)
                            return (
                              <td
                                key={dia}
                                className="p-2 border-r last:border-r-0 border-gray-200 align-top min-w-[120px]"
                              >
                                {items.length === 0 ? (
                                  <span className="text-gray-300 text-[11px] block text-center">—</span>
                                ) : (
                                  <div className="space-y-1.5">
                                    {items.map(item => (
                                      <div
                                        key={item.id}
                                        className={`group relative rounded-md p-1.5 border ${
                                          item.ehIntervalo
                                            ? 'bg-amber-100/70 border-amber-200 text-amber-900'
                                            : 'bg-white border-gray-200 text-gray-900'
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => handleRemove(item.id)}
                                          className="absolute top-0.5 right-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 group-focus-within:opacity-100 text-red-600 hover:text-red-700 p-1.5 min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded hover:bg-red-50 dark:hover:bg-red-950/40 transition-opacity"
                                          title="Remover"
                                          aria-label={`Remover ${item.ehIntervalo ? (item.rotuloIntervalo || 'intervalo') : (item.disciplinaNome || 'aula')}`}
                                        >
                                          <LucideTrash2 size={13} aria-hidden="true" />
                                        </button>
                                        {item.ehIntervalo ? (
                                          <div className="flex items-center justify-center gap-1 font-semibold text-[11px]">
                                            <LucideCoffee size={11} />
                                            {item.rotuloIntervalo || 'Intervalo'}
                                          </div>
                                        ) : (
                                          <div className="pr-4">
                                            <div className="font-bold text-[11px] leading-tight">
                                              {item.disciplinaNome || 'Sem disciplina'}
                                            </div>
                                            {item.professorNome && (
                                              <div className="text-[10px] text-gray-500 mt-0.5 leading-tight">
                                                {item.professorNome}
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Fallback para itens sem horário definido */}
              {itensSemHorario.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                    Itens sem horário definido
                  </h4>
                  <div className="w-full overflow-x-auto overscroll-x-contain border border-gray-200 rounded-lg">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="bg-gray-50 border-b text-gray-500 text-xs">
                        <th className="p-2.5 font-medium">Dia</th>
                        <th className="p-2.5 font-medium">Disciplina / Intervalo</th>
                        <th className="p-2.5 font-medium">Professor(a)</th>
                        <th className="p-2.5 font-medium">Qtd. Aulas</th>
                        <th className="p-2.5 font-medium text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {itensSemHorario
                        .sort((a, b) => DIAS_ORDEM.indexOf(a.diaSemana) - DIAS_ORDEM.indexOf(b.diaSemana))
                        .map(quadro => (
                          <tr key={quadro.id} className={quadro.ehIntervalo ? 'bg-amber-50/50' : 'hover:bg-gray-50'}>
                            <td className="p-2.5 font-medium text-gray-900">{DIA_SEMANA_FULL_MAP[quadro.diaSemana]}</td>
                            <td className="p-2.5 text-gray-700">
                              {quadro.ehIntervalo ? (
                                <span className="inline-flex items-center gap-1 text-amber-800 font-medium">
                                  <LucideCoffee size={13} /> {quadro.rotuloIntervalo || 'Intervalo'}
                                </span>
                              ) : (
                                quadro.disciplinaNome || '—'
                              )}
                            </td>
                            <td className="p-2.5 text-gray-500">{quadro.professorNome || '—'}</td>
                            <td className="p-2.5 text-gray-600">{quadro.ehIntervalo ? '—' : quadro.quantidadeAulas}</td>
                            <td className="p-2.5 text-right">
                              <button
                                onClick={() => handleRemove(quadro.id)}
                                className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50"
                                title="Remover"
                              >
                                <LucideTrash2 size={16} />
                              </button>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
