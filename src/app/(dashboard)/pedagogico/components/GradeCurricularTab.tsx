'use client'

import { useState, useEffect } from 'react'
import {
  getSeries,
  getDisciplinas,
  getGradeCurricular,
  createGradeCurricular,
  updateGradeCurricular,
  deleteGradeCurricular,
  clonarMatrizCurricular,
} from '@/actions/pedagogico'
import { getAnosLetivos } from '@/actions/secretaria'
import { LucidePlus, LucideTrash2, LucideLoader2, LucideX, LucideSave, LucideInfo, LucideCopy, LucideEdit } from 'lucide-react'

type Serie = {
  id: string;
  nome: string;
  nivelEnsinoId: string;
}

type AnoLetivo = {
  id: string;
  ano: number;
  ativo: boolean | null;
}

type Disciplina = {
  id: string;
  nome: string;
  sigla: string | null;
  tipoBase: 'basica' | 'complementar' | 'tecnica' | 'livre';
}

type GradeItem = {
  id: string;
  anoLetivoId: string | null;
  serieId: string;
  disciplinaId: string;
  cargaHorariaSemanal: number;
  aulasPorSemana: number;
  obrigatoria: boolean;
  compoeMedia: boolean;
  formaAvaliacaoGrade?: 'numerica' | 'conceitual' | 'mista' | 'sem_avaliacao' | null;
  disciplinaNome: string;
  disciplinaSigla: string | null;
  tipoBase: 'basica' | 'complementar' | 'tecnica' | 'livre';
  formaAvaliacao: 'numerica' | 'conceitual' | 'mista' | 'sem_avaliacao';
}

export function GradeCurricularTab() {
  const [series, setSeries] = useState<Serie[]>([])
  const [anos, setAnos] = useState<AnoLetivo[]>([])
  const [disciplinas, setDisciplinas] = useState<Disciplina[]>([])
  const [selectedSerieId, setSelectedSerieId] = useState<string>('')
  const [selectedAnoId, setSelectedAnoId] = useState<string>('')
  const [gradeItems, setGradeItems] = useState<GradeItem[]>([])

  const [loading, setLoading] = useState(true)
  const [gradeLoading, setGradeLoading] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  // Modal de clonagem entre anos
  const [showCloneModal, setShowCloneModal] = useState(false)
  const [cloneOrigemId, setCloneOrigemId] = useState('')
  const [cloneDestinoId, setCloneDestinoId] = useState('')
  const [cloneTodasSeries, setCloneTodasSeries] = useState(true)
  const [isCloning, setIsCloning] = useState(false)

  // Form de inclusão na grade
  const [addFormData, setAddFormData] = useState<{
    disciplinaId: string;
    cargaHorariaSemanal: number;
    aulasPorSemana: number;
    obrigatoria: boolean;
    compoeMedia: boolean;
    formaAvaliacao: 'numerica' | 'conceitual';
  }>({
    disciplinaId: '',
    cargaHorariaSemanal: 2,
    aulasPorSemana: 2,
    obrigatoria: true,
    compoeMedia: true,
    formaAvaliacao: 'numerica',
  })

  // Modal de edição de item da grade
  const [editingItem, setEditingItem] = useState<GradeItem | null>(null)
  const [editFormData, setEditFormData] = useState<{
    cargaHorariaSemanal: number;
    aulasPorSemana: number;
    obrigatoria: boolean;
    compoeMedia: boolean;
    formaAvaliacao: 'numerica' | 'conceitual';
  }>({
    cargaHorariaSemanal: 2,
    aulasPorSemana: 2,
    obrigatoria: true,
    compoeMedia: true,
    formaAvaliacao: 'numerica',
  })
  const [isUpdating, setIsUpdating] = useState(false)

  // Exclusão auditada
  const [deletingItem, setDeletingItem] = useState<GradeItem | null>(null)
  const [motivoExclusao, setMotivoExclusao] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const loadInitialData = async () => {
    setLoading(true)
    const [resSeries, resDisciplinas, resAnos] = await Promise.all([
      getSeries(),
      getDisciplinas(),
      getAnosLetivos(),
    ])

    if (resSeries.success && resSeries.data) {
      setSeries(resSeries.data as Serie[])
      if (resSeries.data.length > 0) setSelectedSerieId(resSeries.data[0].id)
    }
    if (resDisciplinas.success && resDisciplinas.data) {
      setDisciplinas(resDisciplinas.data as Disciplina[])
    }
    if (Array.isArray(resAnos)) {
      setAnos(resAnos as AnoLetivo[])
      if (resAnos.length > 0) {
        setSelectedAnoId(resAnos[0].id)
        setCloneOrigemId(resAnos[0].id)
        if (resAnos.length > 1) setCloneDestinoId(resAnos[1].id)
      }
    }
    setLoading(false)
  }

  const loadGradeData = async (serieId: string, anoId: string) => {
    if (!serieId) return
    setGradeLoading(true)
    const res = await getGradeCurricular(serieId, anoId || undefined)
    if (res.success && res.data) {
      setGradeItems(res.data as GradeItem[])
    }
    setGradeLoading(false)
  }

  useEffect(() => {
    loadInitialData()
  }, [])

  useEffect(() => {
    if (selectedSerieId) {
      loadGradeData(selectedSerieId, selectedAnoId)
    }
  }, [selectedSerieId, selectedAnoId])

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!addFormData.disciplinaId) {
      setError('Selecione uma disciplina para adicionar.')
      return
    }
    const exists = gradeItems.some(item => item.disciplinaId === addFormData.disciplinaId)
    if (exists) {
      setError('Esta disciplina já está vinculada à grade desta série/ano.')
      return
    }

    setIsSubmitting(true)
    setError(null)

    const res = await createGradeCurricular({
      serieId: selectedSerieId,
      anoLetivoId: selectedAnoId || null,
      disciplinaId: addFormData.disciplinaId,
      cargaHorariaSemanal: Number(addFormData.cargaHorariaSemanal),
      aulasPorSemana: Number(addFormData.aulasPorSemana),
      obrigatoria: addFormData.obrigatoria,
      compoeMedia: addFormData.compoeMedia,
      formaAvaliacao: addFormData.obrigatoria ? null : addFormData.formaAvaliacao,
    })

    setIsSubmitting(false)

    if (res.success) {
      setShowAddModal(false)
      loadGradeData(selectedSerieId, selectedAnoId)
    } else {
      setError(res.error || 'Erro ao adicionar disciplina à grade.')
    }
  }

  const handleOpenEdit = (item: GradeItem) => {
    setEditingItem(item)
    setEditFormData({
      cargaHorariaSemanal: item.cargaHorariaSemanal,
      aulasPorSemana: item.aulasPorSemana,
      obrigatoria: item.obrigatoria,
      compoeMedia: item.compoeMedia,
      formaAvaliacao: item.formaAvaliacao === 'conceitual' ? 'conceitual' : 'numerica',
    })
    setError(null)
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingItem) return
    setIsUpdating(true)
    setError(null)

    const res = await updateGradeCurricular(editingItem.id, {
      cargaHorariaSemanal: Number(editFormData.cargaHorariaSemanal),
      aulasPorSemana: Number(editFormData.aulasPorSemana),
      obrigatoria: editFormData.obrigatoria,
      compoeMedia: editFormData.compoeMedia,
      formaAvaliacao: editFormData.obrigatoria ? null : editFormData.formaAvaliacao,
    })

    setIsUpdating(false)
    if (res.success) {
      setEditingItem(null)
      loadGradeData(selectedSerieId, selectedAnoId)
    } else {
      setError(res.error || 'Erro ao atualizar item da grade.')
    }
  }

  const handleCloneSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cloneOrigemId || !cloneDestinoId || cloneOrigemId === cloneDestinoId) {
      setError('Selecione anos de origem e destino diferentes.')
      return
    }
    setIsCloning(true)
    setError(null)
    setFeedback(null)

    const res = await clonarMatrizCurricular({
      anoOrigemId: cloneOrigemId,
      anoDestinoId: cloneDestinoId,
      serieId: cloneTodasSeries ? undefined : selectedSerieId,
      idempotencyKey: crypto.randomUUID(),
    })

    setIsCloning(false)
    if (res.success && 'clonados' in res) {
      setShowCloneModal(false)
      setFeedback(`Matriz clonada com sucesso: ${res.clonados} item(ns) novo(s), ${res.ignorados} já existente(s).`)
      setSelectedAnoId(cloneDestinoId)
      loadGradeData(selectedSerieId, cloneDestinoId)
    } else {
      setError(('error' in res && res.error) || 'Erro ao clonar matriz.')
    }
  }

  const handleOpenAdd = () => {
    setAddFormData({
      disciplinaId: disciplinas[0]?.id || '',
      cargaHorariaSemanal: 2,
      aulasPorSemana: 2,
      obrigatoria: true,
      compoeMedia: true,
      formaAvaliacao: 'numerica',
    })
    setError(null)
    setShowAddModal(true)
  }

  const confirmDelete = async () => {
    if (!deletingItem) return
    if (!motivoExclusao.trim()) {
      setDeleteError('É obrigatório informar o motivo da exclusão.')
      return
    }
    setIsDeleting(true)
    setDeleteError(null)
    const res = await deleteGradeCurricular(deletingItem.id, motivoExclusao)
    setIsDeleting(false)
    if (res.success) {
      setDeletingItem(null)
      loadGradeData(selectedSerieId, selectedAnoId)
    } else {
      setDeleteError(res.error || 'Erro ao remover a disciplina da grade.')
    }
  }

  if (loading) {
    return (
      <div className="py-12 flex justify-center text-slate-400">
        <LucideLoader2 size={24} className="animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100">Grades Curriculares (por Ano Letivo)</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Versão congelada ano a ano: altere disciplinas complementares sem afetar anos anteriores.
          </p>
        </div>

        {series.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Ano letivo da grade"
              value={selectedAnoId}
              onChange={e => setSelectedAnoId(e.target.value)}
              className="px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg dark:bg-slate-800 dark:text-slate-100 bg-white text-sm"
            >
              <option value="">Todos os anos</option>
              {anos.map(a => (
                <option key={a.id} value={a.id}>{a.ano}</option>
              ))}
            </select>

            <select
              aria-label="Série da grade"
              value={selectedSerieId}
              onChange={e => setSelectedSerieId(e.target.value)}
              className="px-3 py-2 border border-gray-300 dark:border-slate-700 rounded-lg dark:bg-slate-800 dark:text-slate-100 bg-white text-sm min-w-[170px]"
            >
              {series.map(s => (
                <option key={s.id} value={s.id}>{s.nome}</option>
              ))}
            </select>

            {anos.length >= 2 && (
              <button
                onClick={() => { setError(null); setShowCloneModal(true); }}
                className="flex items-center gap-2 px-3 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium"
              >
                <LucideCopy size={16} /> Clonar Matriz
              </button>
            )}

            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium transition-colors"
            >
              <LucidePlus size={16} /> Adicionar Disciplina
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-sm">
          {feedback}
        </div>
      )}

      {series.length === 0 ? (
        <div className="p-8 border border-dashed border-gray-300 dark:border-slate-800 rounded-xl text-center text-slate-500">
          <LucideInfo className="mx-auto mb-2 text-slate-400" size={24} />
          <p>Nenhuma Série cadastrada no Módulo Pedagógico.</p>
        </div>
      ) : gradeLoading ? (
        <div className="py-12 flex justify-center text-slate-400">
          <LucideLoader2 size={24} className="animate-spin" />
        </div>
      ) : (
        <div className="overflow-x-auto border border-gray-200 dark:border-slate-800 rounded-lg">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 dark:bg-slate-800 border-b border-gray-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
              <tr>
                <th className="px-6 py-3 font-semibold">Disciplina</th>
                <th className="px-6 py-3 font-semibold">Base / Caráter</th>
                <th className="px-6 py-3 font-semibold">Média</th>
                <th className="px-6 py-3 font-semibold">Carga Horária</th>
                <th className="px-6 py-3 font-semibold">Avaliação</th>
                <th className="px-6 py-3 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-slate-800">
              {gradeItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    Nenhuma disciplina vinculada a esta série/ano.
                  </td>
                </tr>
              ) : (
                gradeItems.map(item => (
                  <tr key={item.id} className="hover:bg-gray-50 dark:hover:bg-slate-800/40">
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{item.disciplinaNome}</div>
                      {item.disciplinaSigla && (
                        <div className="text-xs text-slate-500">{item.disciplinaSigla}</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                        item.obrigatoria ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {item.obrigatoria ? 'Obrigatória' : 'Complementar'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-slate-600 dark:text-slate-300">
                      {item.compoeMedia ? 'Compõe média' : 'Não reprova'}
                    </td>
                    <td className="px-6 py-4 text-slate-500 dark:text-slate-400">
                      {item.cargaHorariaSemanal}h ({item.aulasPorSemana} aulas)
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                        item.formaAvaliacao === 'conceitual'
                          ? 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                      }`}>
                        {item.formaAvaliacao === 'conceitual'
                          ? 'Conceitual'
                          : item.formaAvaliacao === 'numerica'
                            ? 'Por Nota'
                            : item.formaAvaliacao.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => handleOpenEdit(item)}
                        className="text-blue-600 hover:text-blue-800 mr-3"
                        title="Editar item da Grade"
                      >
                        <LucideEdit size={18} />
                      </button>
                      <button
                        onClick={() => { setDeletingItem(item); setMotivoExclusao(''); setDeleteError(null); }}
                        className="text-red-600 hover:text-red-800"
                        title="Remover da Grade"
                      >
                        <LucideTrash2 size={18} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Adicionar Disciplina */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h4 className="font-bold text-slate-900 dark:text-white">Adicionar Disciplina à Matriz</h4>
              <button onClick={() => setShowAddModal(false)}><LucideX size={20} /></button>
            </div>
            {error && <div className="p-2.5 bg-red-50 text-red-700 rounded text-sm">{error}</div>}
            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Disciplina</label>
                <select
                  value={addFormData.disciplinaId}
                  onChange={e => setAddFormData(prev => ({ ...prev, disciplinaId: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-slate-800"
                >
                  {disciplinas.map(d => (
                    <option key={d.id} value={d.id}>{d.nome}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Carga Horária (h/sem)</label>
                  <input
                    type="number"
                    min={1}
                    value={addFormData.cargaHorariaSemanal}
                    onChange={e => setAddFormData(prev => ({ ...prev, cargaHorariaSemanal: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border rounded-lg dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Aulas/Semana</label>
                  <input
                    type="number"
                    min={1}
                    value={addFormData.aulasPorSemana}
                    onChange={e => setAddFormData(prev => ({ ...prev, aulasPorSemana: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border rounded-lg dark:bg-slate-800"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={addFormData.obrigatoria}
                  onChange={e => setAddFormData(prev => ({ ...prev, obrigatoria: e.target.checked }))}
                />
                Disciplina obrigatória (desmarque para complementar/optativa)
              </label>
              {!addFormData.obrigatoria && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 space-y-2">
                  <label className="block text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Forma de avaliação desta disciplina complementar *
                  </label>
                  <select
                    value={addFormData.formaAvaliacao}
                    onChange={e => setAddFormData(prev => ({ ...prev, formaAvaliacao: e.target.value as 'numerica' | 'conceitual' }))}
                    className="w-full px-3 py-2 border border-amber-300 dark:border-amber-800 rounded-lg bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="numerica">Por nota (numérica 0 a 10)</option>
                    <option value="conceitual">Conceitual (A, B, C / parecer)</option>
                  </select>
                </div>
              )}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={addFormData.compoeMedia}
                  onChange={e => setAddFormData(prev => ({ ...prev, compoeMedia: e.target.checked }))}
                />
                Compõe média final / aprovação
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
                <button type="submit" disabled={isSubmitting} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm flex items-center gap-1.5">
                  <LucideSave size={16} /> {isSubmitting ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Editar Disciplina da Matriz */}
      {editingItem && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h4 className="font-bold text-slate-900 dark:text-white">Editar: {editingItem.disciplinaNome}</h4>
              <button onClick={() => setEditingItem(null)}><LucideX size={20} /></button>
            </div>
            {error && <div className="p-2.5 bg-red-50 text-red-700 rounded text-sm">{error}</div>}
            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Carga Horária (h/sem)</label>
                  <input
                    type="number"
                    min={1}
                    value={editFormData.cargaHorariaSemanal}
                    onChange={e => setEditFormData(prev => ({ ...prev, cargaHorariaSemanal: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border rounded-lg dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Aulas/Semana</label>
                  <input
                    type="number"
                    min={1}
                    value={editFormData.aulasPorSemana}
                    onChange={e => setEditFormData(prev => ({ ...prev, aulasPorSemana: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border rounded-lg dark:bg-slate-800"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editFormData.obrigatoria}
                  onChange={e => setEditFormData(prev => ({ ...prev, obrigatoria: e.target.checked }))}
                />
                Disciplina obrigatória (desmarque para complementar/optativa)
              </label>
              {!editFormData.obrigatoria && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 space-y-2">
                  <label className="block text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Forma de avaliação desta disciplina complementar *
                  </label>
                  <select
                    value={editFormData.formaAvaliacao}
                    onChange={e => setEditFormData(prev => ({ ...prev, formaAvaliacao: e.target.value as 'numerica' | 'conceitual' }))}
                    className="w-full px-3 py-2 border border-amber-300 dark:border-amber-800 rounded-lg bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="numerica">Por nota (numérica 0 a 10)</option>
                    <option value="conceitual">Conceitual (A, B, C / parecer)</option>
                  </select>
                </div>
              )}
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editFormData.compoeMedia}
                  onChange={e => setEditFormData(prev => ({ ...prev, compoeMedia: e.target.checked }))}
                />
                Compõe média final / aprovação
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingItem(null)} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
                <button type="submit" disabled={isUpdating} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm flex items-center gap-1.5">
                  <LucideSave size={16} /> {isUpdating ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Clonar Matriz */}
      {showCloneModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h4 className="font-bold text-slate-900 dark:text-white">Clonar Matriz Curricular</h4>
              <button onClick={() => setShowCloneModal(false)}><LucideX size={20} /></button>
            </div>
            <p className="text-xs text-slate-500">
              Copia a matriz de um ano para outro sem alterar o ano de origem.
            </p>
            {error && <div className="p-2.5 bg-red-50 text-red-700 rounded text-sm">{error}</div>}
            <form onSubmit={handleCloneSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Ano de Origem</label>
                <select value={cloneOrigemId} onChange={e => setCloneOrigemId(e.target.value)} className="w-full px-3 py-2 border rounded-lg dark:bg-slate-800">
                  {anos.map(a => <option key={a.id} value={a.id}>{a.ano}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Ano de Destino</label>
                <select value={cloneDestinoId} onChange={e => setCloneDestinoId(e.target.value)} className="w-full px-3 py-2 border rounded-lg dark:bg-slate-800">
                  {anos.map(a => <option key={a.id} value={a.id}>{a.ano}</option>)}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={cloneTodasSeries} onChange={e => setCloneTodasSeries(e.target.checked)} />
                Clonar todas as séries (desmarque para clonar apenas a série selecionada)
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCloneModal(false)} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
                <button type="submit" disabled={isCloning} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm">
                  {isCloning ? 'Clonando...' : 'Clonar Agora'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Exclusão Auditada */}
      {deletingItem && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-6 space-y-4">
            <h4 className="font-bold text-red-700">Remover da Matriz ({deletingItem.disciplinaNome})</h4>
            {deleteError && <div className="p-2 bg-red-50 text-red-700 rounded text-sm">{deleteError}</div>}
            <textarea
              value={motivoExclusao}
              onChange={e => setMotivoExclusao(e.target.value)}
              placeholder="Informe o motivo da remoção (registro obrigatório em auditoria)"
              className="w-full p-2 border rounded-lg text-sm dark:bg-slate-800"
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeletingItem(null)} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={confirmDelete} disabled={isDeleting} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm">
                {isDeleting ? 'Removendo...' : 'Confirmar Remoção'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
