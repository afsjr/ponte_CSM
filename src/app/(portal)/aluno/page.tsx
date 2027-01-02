'use client'

import { useState, useEffect } from 'react'
import { 
  Megaphone, 
  Award, 
  User, 
  RefreshCw, 
  CheckCircle2,
  Clock,
  LogOut,
} from 'lucide-react'
import { logout } from '@/app/login/actions'
import { 
  getLoggedAluno,
  getMatriculasAtivasAluno, 
  getNotasAlunoTodosBimestres, 
  getNotasAlunoPorBimestre, 
  getAvisosAluno, 
  marcarAvisoComoCiente,
  getHorarioAluno,
  type AlunoHorarioItem,
} from '@/actions/portal'

type AlunoSimplificado = {
  id: string
  pessoaId: string
  loginPortal: string | null
  ra: string | null
  numeroMatricula: string | null
  nomeCompleto: string | null
}

export default function PortalAlunoPage() {
  const [isDev, setIsDev] = useState(false)
  const [alunos, setAlunos] = useState<AlunoSimplificado[]>([])
  const [selectedAlunoId, setSelectedAlunoId] = useState<string>('')
  const [selectedAluno, setSelectedAluno] = useState<AlunoSimplificado | null>(null)
  
  const [selectedMatricula, setSelectedMatricula] = useState<any>(null)
  
  const [bimestres, setBimestres] = useState<any[]>([])
  const [selectedBimestre, setSelectedBimestre] = useState<number>(1)
  
  const [avisos, setAvisos] = useState<any[]>([])
  const [horarios, setHorarios] = useState<AlunoHorarioItem[]>([])
  const [selectedDiaSemana, setSelectedDiaSemana] = useState<string>('segunda')
  
  const [loading, setLoading] = useState(true)
  const [loadingData, setLoadingData] = useState(false)
  const [isCienteLoading, setIsCienteLoading] = useState<string | null>(null)
  
  const [activeTab, setActiveTab] = useState<'notas' | 'avisos' | 'horario'>('notas')

  const diasSemana = ['segunda', 'terca', 'quarta', 'quinta', 'sexta'] as const
  const diasLabels: Record<string, string> = {
    segunda: 'Segunda-feira',
    terca: 'Terça-feira',
    quarta: 'Quarta-feira',
    quinta: 'Quinta-feira',
    sexta: 'Sexta-feira',
  }

  // Detecta dia da semana atual, modo de desenvolvimento e carrega alunos disponíveis
  useEffect(() => {
    const diaNum = new Date().getDay()
    const mapeamento: Record<number, string> = {
      1: 'segunda',
      2: 'terca',
      3: 'quarta',
      4: 'quinta',
      5: 'sexta',
    }
    setSelectedDiaSemana(mapeamento[diaNum] || 'segunda')

    if (process.env.NODE_ENV === 'development') {
      setIsDev(true)
      loadAlunosDev()
    } else {
      loadAlunoAutenticado()
    }
  }, [])

  async function loadAlunoAutenticado() {
    try {
      const res = await getLoggedAluno()
      if (res.success && res.data) {
        setAlunos([res.data])
        setSelectedAlunoId(res.data.id)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  async function loadAlunosDev() {
    try {
      // Em dev, busca pessoas classificadas como aluno
      const res = await fetch('/api/alunos-dev', {
        cache: 'no-store'
      })
      if (res.ok) {
        const data = await res.json()
        setAlunos(data.alunos || [])
        if (data.alunos?.length > 0) {
          setSelectedAlunoId(data.alunos[0].id)
        }
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  // Carrega dados do aluno selecionado
  useEffect(() => {
    if (selectedAlunoId) {
      loadAlunoData()
    }
  }, [selectedAlunoId])

  async function loadAlunoData() {
    setLoadingData(true)
    try {
      // Busca dados do aluno pelo login portal (usando ID como proxy em dev)
      const aluno = alunos.find(a => a.id === selectedAlunoId)
      if (!aluno) return

      setSelectedAluno(aluno)

      // Busca matrículas ativas
      const matRes = await getMatriculasAtivasAluno(aluno.pessoaId)
      if (matRes.success && matRes.data) {
        if (matRes.data.length > 0) {
          setSelectedMatricula(matRes.data[0])
          // Carrega todos os bimestres
          const todosBimestres = await getNotasAlunoTodosBimestres({
            matriculaId: matRes.data[0].id,
            anoLetivoId: matRes.data[0].anoLetivoId
          })
          if (todosBimestres.success) {
            setBimestres(todosBimestres.data || [])
          }
          // Carrega avisos e horário
          const [avRes, horRes] = await Promise.all([
            getAvisosAluno({
              alunoId: aluno.pessoaId,
              turmaId: matRes.data[0].turmaId
            }),
            getHorarioAluno({
              alunoId: aluno.pessoaId,
              matriculaId: matRes.data[0].id
            })
          ])
          if (avRes.success) {
            setAvisos(avRes.data || [])
          }
          if (horRes.success) {
            setHorarios(horRes.data || [])
          } else {
            setHorarios([])
          }
        }
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoadingData(false)
    }
  }

  // Quando muda o bimestre, recarrega notas
  useEffect(() => {
    if (selectedMatricula && selectedBimestre) {
      loadNotasBimestre()
    }
  }, [selectedBimestre, selectedMatricula])

  async function loadNotasBimestre() {
    if (!selectedMatricula) return
    try {
      const res = await getNotasAlunoPorBimestre({
        matriculaId: selectedMatricula.id,
        anoLetivoId: selectedMatricula.anoLetivoId,
        bimestre: selectedBimestre
      })
      if (res.success) {
        // Atualiza o bimestre específico no array
        setBimestres(prev => prev.map(b => 
          b.bimestre === selectedBimestre ? res.data : b
        ))
      }
    } catch (err) {
      console.error(err)
    }
  }

  async function handleCiente(avisoId: string) {
    if (!selectedAluno) return
    setIsCienteLoading(avisoId)
    try {
      const res = await marcarAvisoComoCiente({
        avisoId,
        responsavelId: selectedAluno.pessoaId, // aluno como responsável próprio no portal
        alunoId: selectedAluno.pessoaId
      })
      if (res.success) {
        const avRes = await getAvisosAluno({
          alunoId: selectedAluno.pessoaId,
          turmaId: selectedMatricula?.turmaId
        })
        if (avRes.success) {
          setAvisos(avRes.data || [])
        }
      }
    } catch (err) {
      console.error(err)
    } finally {
      setIsCienteLoading(null)
    }
  }

  const bimestreAtual = bimestres.find(b => b.bimestre === selectedBimestre)
  const horariosDoDia = horarios.filter(h => h.diaSemana === selectedDiaSemana)

  return (
    <div className="min-h-screen bg-blue-50 text-gray-900 pb-12">
      {/* Topo / Seletor de Teste em Dev */}
      {isDev && (
        <div className="bg-blue-50 border-b border-blue-200 p-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2 text-blue-800 font-medium">
            <span className="h-2 w-2 rounded-full bg-blue-500 animate-pulse"></span>
            Simulador do Portal (Ambiente de Testes)
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <label className="text-blue-800 font-medium whitespace-nowrap">Visualizar como aluno:</label>
            <select
              value={selectedAlunoId}
              onChange={(e) => setSelectedAlunoId(e.target.value)}
              className="border border-blue-300 rounded px-2 py-1 text-gray-900 bg-white w-full sm:w-60 focus:outline-none"
            >
              {alunos.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nomeCompleto} ({a.ra ? `RA: ${a.ra}` : 'Sem RA'})
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Header do Portal Aluno */}
      <header className="bg-white border-b border-blue-200 shadow-sm sticky top-0 z-40">
        <div className="max-w-md mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[var(--color-csm-red)] flex items-center justify-center text-white font-bold shadow-md shadow-red-900/10">
              CSM
            </div>
            <div>
              <h1 className="text-sm font-bold text-gray-900 uppercase tracking-wide">Portal do Aluno</h1>
              <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">Colégio Santa Mônica</p>
            </div>
          </div>
          
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => loadAlunoData()}
              disabled={loadingData}
              aria-label="Atualizar dados"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-500 hover:text-blue-900 bg-gray-100 hover:bg-blue-50/80 rounded-full transition-colors disabled:opacity-50"
            >
              <RefreshCw size={18} aria-hidden="true" className={loadingData ? 'animate-spin' : ''} />
            </button>
            <form action={logout}>
              <button
                type="submit"
                aria-label="Sair do portal"
                className="inline-flex items-center justify-center gap-1.5 min-w-[44px] min-h-[44px] px-2.5 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-full text-xs font-semibold transition-colors"
              >
                <LogOut size={18} aria-hidden="true" />
                <span className="hidden sm:inline">Sair</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-5 space-y-5">
        {/* Info do Aluno */}
        {selectedAluno && (
          <div className="bg-white border border-blue-200 rounded-2xl p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-800 font-bold">
                  {selectedAluno.nomeCompleto?.split(' ').map(n => n[0]).join('')}
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900">{selectedAluno.nomeCompleto}</h2>
                  <p className="text-xs text-gray-500">
                    {selectedAluno.ra ? `RA: ${selectedAluno.ra}` : 'Sem RA'} 
                    {selectedAluno.numeroMatricula ? ` • Matrícula: ${selectedAluno.numeroMatricula}` : ''}
                  </p>
                </div>
              </div>
              {selectedMatricula && (
                <div className="text-right">
                  <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-bold uppercase">
                    Turma {selectedMatricula.turmaNome}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {!selectedAluno && !loading && (
          <div className="bg-white border border-blue-200 rounded-2xl p-8 shadow-sm text-center space-y-3">
            <User className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="text-base font-bold text-gray-800">Selecione um aluno</h3>
            <p className="text-xs text-gray-500">
              Utilize o seletor acima para visualizar os dados do aluno.
            </p>
          </div>
        )}

        {selectedAluno && selectedMatricula && (
          <>
            {/* Seletor Dinâmico de Período (Bimestres / Trimestres / Semestres) */}
            <div className="bg-white border border-blue-200 rounded-2xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider">Notas por Período</h2>
                <div className="flex gap-1">
                  {(bimestres.length > 0
                    ? bimestres.map(b => ({ numero: b.bimestre, nome: b.nomeBimestre }))
                    : [1, 2, 3, 4].map(n => ({ numero: n, nome: `${n}º Período` }))
                  ).map((p) => (
                    <button
                      key={p.numero}
                      title={p.nome}
                      onClick={() => setSelectedBimestre(p.numero)}
                      className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center transition-all ${
                        selectedBimestre === p.numero
                          ? 'bg-[var(--color-csm-red)] text-white shadow-sm'
                          : 'bg-white text-gray-600 border border-gray-200 hover:bg-blue-50'
                      }`}
                    >
                      {p.numero}º
                    </button>
                  ))}
                </div>
              </div>
              
              {loadingData ? (
                <div className="flex justify-center p-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                </div>
              ) : bimestreAtual ? (
                <div className="space-y-3">
                  <div className="flex justify-between items-center text-xs text-gray-500 mb-1">
                    <span>{bimestreAtual.nomeBimestre}</span>
                    <span>{bimestreAtual.avaliacoesLancadas}/{bimestreAtual.totalAvaliacoes} lançadas</span>
                  </div>
                  
                  {bimestreAtual.disciplinas.length === 0 && (
                    <div className="bg-white border border-blue-200 rounded-xl p-6 text-center text-gray-400 text-sm">
                      Nenhuma nota lançada para este bimestre.
                    </div>
                  )}
                  
                  {bimestreAtual.disciplinas.map((disc: any) => (
                    <div key={disc.disciplinaId} className="bg-white border border-blue-100 rounded-xl p-3 hover:shadow-sm transition-shadow">
                      <div className="flex justify-between items-start mb-2">
                        <div>
                          <h3 className="text-sm font-bold text-gray-900">{disc.disciplinaNome}</h3>
                          {disc.disciplinaSigla && (
                            <span className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded font-bold uppercase">
                              {disc.disciplinaSigla}
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className={`text-xs font-bold ${
                            disc.media === null 
                              ? 'text-gray-400' 
                              : disc.media >= 7.0 
                                ? 'text-green-700' 
                                : 'text-red-700'
                          }`}>
                            {disc.media !== null ? disc.media.toFixed(1) : 'N/A'}
                          </span>
                        </div>
                      </div>
                      
                      <div className="space-y-1">
                        {disc.notas.map((n: any) => (
                          <div key={n.avaliacaoId} className="flex justify-between items-center px-2 py-1">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-gray-500 font-medium uppercase tracking-wider">
                                {n.tipo}
                              </span>
                              <span className="text-[10px] text-gray-400">{n.descricaoAvaliacao}</span>
                            </div>
                            <div className="flex items-center gap-1 text-right min-w-[40px]">
                              <span className={`text-xs font-bold ${
                                n.valor === null 
                                  ? 'text-gray-400' 
                                  : 'text-gray-900'
                              }`}>
                                {n.valor !== null ? n.valor.toFixed(1) : '—'}
                              </span>
                              <span className="text-[9px] text-gray-300">/ {n.valorMaximo.toFixed(1)}</span>
                            </div>
                          </div>
                        ))}
                        
                        {disc.notas.length === 0 && (
                          <div className="px-2 py-1 text-[10px] text-gray-400 italic">
                            Sem avaliações lançadas
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white border border-blue-200 rounded-xl p-6 text-center text-gray-400 text-sm">
                  Nenhum dado de bimestre disponível.
                </div>
              )}
            </div>

            {/* Navegação por Abas */}
            <div className="grid grid-cols-3 bg-white border border-blue-200 rounded-xl p-1 shadow-sm font-medium">
              <button
                onClick={() => setActiveTab('notas')}
                className={`flex flex-col items-center gap-1 py-2 text-xs rounded-lg transition-all ${
                  activeTab === 'notas'
                    ? 'bg-[var(--color-csm-red)] text-white shadow-sm'
                    : 'text-gray-500 hover:text-gray-800 hover:bg-blue-50'
                }`}
              >
                <Award size={16} />
                Notas
              </button>
              <button
                onClick={() => setActiveTab('avisos')}
                className={`flex flex-col items-center gap-1 py-2 text-xs rounded-lg transition-all ${
                  activeTab === 'avisos'
                    ? 'bg-[var(--color-csm-red)] text-white shadow-sm'
                    : 'text-gray-500 hover:text-gray-800 hover:bg-blue-50'
                }`}
              >
                <Megaphone size={16} />
                Avisos
              </button>
              <button
                onClick={() => setActiveTab('horario')}
                className={`flex flex-col items-center gap-1 py-2 text-xs rounded-lg transition-all ${
                  activeTab === 'horario'
                    ? 'bg-[var(--color-csm-red)] text-white shadow-sm'
                    : 'text-gray-500 hover:text-gray-800 hover:bg-blue-50'
                }`}
              >
                <Clock size={16} />
                Horário
              </button>
            </div>

            {/* Conteúdo das abas */}
            <div className="space-y-4">
              {/* ABA: NOTAS (já renderizada acima no seletor de bimestre) */}
              {activeTab === 'notas' && null}

              {/* ABA: AVISOS */}
              {activeTab === 'avisos' && (
                <div className="space-y-4">
                  <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider">Comunicados da Escola</h2>
                  
                  {avisos.length === 0 && (
                    <div className="bg-white border border-blue-200 rounded-2xl p-8 text-center text-gray-500">
                      <Megaphone className="mx-auto h-10 w-10 text-gray-300 mb-2" />
                      Não há comunicados no momento.
                    </div>
                  )}
                  
                  {avisos.map((av) => (
                    <div key={av.id} className={`bg-white border rounded-2xl p-5 shadow-sm transition-all ${
                      av.ciente ? 'border-gray-200' : 'border-blue-200 ring-1 ring-blue-100'
                    }`}>
                      <div className="flex justify-between items-start gap-2 mb-2">
                        <h3 className="text-base font-bold text-gray-900 leading-tight">{av.titulo}</h3>
                        {av.ciente && (
                          <span className="flex items-center gap-0.5 text-[10px] text-green-700 bg-green-50 px-2 py-0.5 rounded-full font-bold whitespace-nowrap">
                            <CheckCircle2 size={10} />
                            Lido
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-gray-600 mb-4 whitespace-pre-wrap leading-relaxed">{av.conteudo}</p>
                      
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-gray-50 pt-3">
                        <span className="text-[10px] text-gray-400 font-medium">
                          Publicado em {new Date(av.dataPublicacao).toLocaleDateString('pt-BR')}
                        </span>
                        
                        {!av.ciente ? (
                          <button
                            onClick={() => handleCiente(av.id)}
                            disabled={isCienteLoading === av.id}
                            className="w-full sm:w-auto px-4 py-2 bg-[var(--color-csm-red)] hover:opacity-95 text-white rounded-xl text-xs font-bold shadow-md shadow-red-950/10 flex items-center justify-center gap-1.5 transition-all"
                          >
                            {isCienteLoading === av.id ? (
                              <RefreshCw size={14} className="animate-spin" />
                            ) : (
                              <>Confirmar Ciente</>
                            )}
                          </button>
                        ) : (
                          <div className="text-[10px] text-gray-400 font-semibold italic text-right">
                            Ciente dado em: {new Date(av.cienteEm).toLocaleString('pt-BR')}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* ABA: HORÁRIO */}
              {activeTab === 'horario' && (
                <div className="space-y-4">
                  <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider">Cronograma de Aulas</h2>

                  {/* Filtro do Dia */}
                  <div className="flex gap-1.5 overflow-x-auto pb-2 scrollbar-none">
                    {diasSemana.map((dia) => (
                      <button
                        key={dia}
                        type="button"
                        onClick={() => setSelectedDiaSemana(dia)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors border ${
                          selectedDiaSemana === dia
                            ? 'bg-gray-900 text-white border-gray-900 shadow-sm'
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        {diasLabels[dia].split('-')[0]}
                      </button>
                    ))}
                  </div>

                  <div className="bg-white border border-blue-200 rounded-2xl shadow-sm overflow-hidden">
                    <div className="p-4 bg-blue-50 border-b border-blue-200 flex justify-between items-center gap-2">
                      <span className="text-xs font-bold text-blue-700 uppercase tracking-wide">
                        Aulas da {diasLabels[selectedDiaSemana]}
                      </span>
                      <span className="text-[11px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded font-semibold uppercase whitespace-nowrap">
                        {horariosDoDia.filter(h => !h.ehIntervalo).length} Aulas
                      </span>
                    </div>

                    <div className="divide-y divide-gray-100">
                      {horariosDoDia.map((hor) => (
                        <div
                          key={hor.id}
                          className={`p-4 flex items-center justify-between gap-3 ${
                            hor.ehIntervalo ? 'bg-amber-50/70' : 'hover:bg-gray-50/50'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            {(hor.horarioInicio || hor.horarioFim) && (
                              <div className="text-[11px] font-semibold text-gray-600 bg-gray-100 px-2 py-1 rounded-md whitespace-nowrap tabular-nums">
                                {hor.horarioInicio || '--:--'} - {hor.horarioFim || '--:--'}
                              </div>
                            )}
                            <div className="min-w-0">
                              {hor.ehIntervalo ? (
                                <div className="font-bold text-sm text-amber-800">
                                  {hor.rotuloIntervalo || 'Intervalo'}
                                </div>
                              ) : (
                                <>
                                  <div className="font-bold text-sm text-gray-900">{hor.disciplinaNome}</div>
                                  <div className="text-xs text-gray-600 mt-0.5 truncate">
                                    {hor.professorNome ? `Prof. ${hor.professorNome}` : (hor.disciplinaSigla ? `Sigla: ${hor.disciplinaSigla}` : '')}
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            {hor.ehIntervalo ? (
                              <span className="text-[11px] bg-amber-100 text-amber-800 px-2.5 py-1 rounded-md font-semibold">
                                Intervalo
                              </span>
                            ) : (
                              <span className="text-xs bg-red-50 text-[var(--color-csm-red)] px-2.5 py-1 rounded-md font-bold">
                                {hor.quantidadeAulas} {hor.quantidadeAulas === 1 ? 'aula' : 'aulas'}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}

                      {horariosDoDia.length === 0 && (
                        <div className="p-8 text-center text-gray-500 text-sm">
                          <Clock className="mx-auto h-10 w-10 text-gray-300 mb-2" aria-hidden="true" />
                          Nenhuma aula cadastrada para este dia da semana.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  )
}
