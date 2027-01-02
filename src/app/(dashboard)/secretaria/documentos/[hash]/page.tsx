import { getDocumentoCompletoByHash } from '@/actions/secretaria'
import { notFound } from 'next/navigation'
import { LucideGraduationCap } from 'lucide-react'
import { PrintButton } from './PrintButton'
import type {
  BoletimDocumento,
  SituacaoDisciplinaDocumento,
} from '@/lib/academico/documento-escolar'

const TURNO_LABELS: Record<string, string> = {
  manha: 'Manhã',
  tarde: 'Tarde',
  noite: 'Noite',
  integral: 'Integral',
}

const SITUACAO_LABELS: Record<
  SituacaoDisciplinaDocumento,
  { label: string; color: string; bg: string; border: string }
> = {
  aprovado: { label: 'Aprovado', color: '#166534', bg: '#dcfce7', border: '#bbf7d0' },
  reprovado: { label: 'Reprovado', color: '#991b1b', bg: '#fee2e2', border: '#fecaca' },
  recuperacao: { label: 'Recuperação', color: '#9a3412', bg: '#ffedd5', border: '#fed7aa' },
  em_andamento: { label: 'Em andamento', color: '#1e40af', bg: '#dbeafe', border: '#bfdbfe' },
  conceitual: { label: 'Conceitual', color: '#6b21a8', bg: '#f3e8ff', border: '#e9d5ff' },
}

function formatNota(valor: number | null | undefined, casas = 1): string {
  if (valor === null || valor === undefined) return '—'
  return valor.toFixed(casas).replace('.', ',')
}

function TabelaBoletim({ boletim }: { boletim: BoletimDocumento }) {
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto print:overflow-visible border doc-border rounded-lg">
        <table className="w-full text-xs sm:text-sm print:text-[11px] border-collapse">
          <thead>
            <tr className="doc-surface-muted border-b doc-border">
              <th className="text-left py-3 px-3 print:py-1.5 print:px-1.5 font-semibold doc-text-primary">Disciplina</th>
              {boletim.periodos.map((periodo) => (
                <th
                  key={periodo.id}
                  className="text-center py-3 px-2 print:py-1.5 print:px-1.5 font-semibold doc-text-primary whitespace-nowrap"
                >
                  {periodo.nome}
                </th>
              ))}
              <th className="text-center py-3 px-2 print:py-1.5 print:px-1.5 font-bold doc-text-primary doc-surface-accent whitespace-nowrap">
                Média Final
              </th>
              <th className="text-center py-3 px-2 print:py-1.5 print:px-1.5 font-semibold doc-text-primary whitespace-nowrap">
                Faltas
              </th>
              <th className="text-center py-3 px-2 print:py-1.5 print:px-1.5 font-semibold doc-text-primary whitespace-nowrap">
                % Freq.
              </th>
              <th className="text-center py-3 px-2 print:py-1.5 print:px-1.5 font-semibold doc-text-primary whitespace-nowrap">
                Situação
              </th>
            </tr>
          </thead>
          <tbody>
            {boletim.disciplinas.map((disc) => {
              const sit = SITUACAO_LABELS[disc.situacao]
              return (
                <tr key={disc.disciplinaId} className="border-b doc-border last:border-b-0">
                  <td className="py-2.5 px-3 print:py-1.5 print:px-1.5 font-medium doc-text-primary">
                    {disc.disciplinaNome}
                    {(!disc.obrigatoria || !disc.compoeMedia || disc.tipoBase !== 'basica') && (
                      <span className="ml-1.5 text-[10px] font-normal doc-text-muted">
                        (Complementar)
                      </span>
                    )}
                  </td>
                  {boletim.periodos.map((periodo) => {
                    const entry = disc.mediasPorPeriodo[periodo.id]
                    const media = entry?.media ?? null
                    const conceito = entry?.conceito ?? null
                    return (
                      <td key={periodo.id} className="py-2.5 px-2 print:py-1.5 print:px-1.5 text-center whitespace-nowrap">
                        {media !== null ? (
                          <span
                            style={{ color: media >= 6 ? '#166534' : '#991b1b' }}
                            className="font-medium"
                          >
                            {formatNota(media)}
                          </span>
                        ) : conceito ? (
                          <span
                            style={{
                              color: '#6b21a8',
                              backgroundColor: '#f3e8ff',
                              borderColor: '#e9d5ff',
                            }}
                            className="inline-block px-2 py-0.5 rounded border text-[11px] font-semibold"
                          >
                            {conceito}
                          </span>
                        ) : (
                          <span className="doc-text-muted">—</span>
                        )}
                      </td>
                    )
                  })}
                  <td className="py-2.5 px-2 print:py-1.5 print:px-1.5 text-center doc-surface-accent whitespace-nowrap">
                    {disc.mediaFinal !== null ? (
                      <span
                        style={{
                          color:
                            disc.situacao === 'aprovado'
                              ? '#1e3a8a'
                              : disc.situacao === 'recuperacao'
                                ? '#92400e'
                                : disc.situacao === 'reprovado'
                                  ? '#991b1b'
                                  : disc.mediaFinal >= 7
                                    ? '#1e3a8a'
                                    : '#991b1b',
                        }}
                        className="font-bold"
                      >
                        {formatNota(disc.mediaFinal)}
                      </span>
                    ) : disc.situacao === 'conceitual' ? (
                      <span style={{ color: '#6b21a8' }} className="text-xs font-semibold">
                        Conceitual
                      </span>
                    ) : (
                      <span className="doc-text-muted">—</span>
                    )}
                  </td>
                  <td className="py-2.5 px-2 print:py-1.5 print:px-1.5 text-center doc-text-primary">{disc.faltas}</td>
                  <td className="py-2.5 px-2 print:py-1.5 print:px-1.5 text-center whitespace-nowrap">
                    <span
                      style={{ color: disc.presencaPerc >= 75 ? '#166534' : '#991b1b' }}
                      className="font-medium"
                    >
                      {disc.presencaPerc}%
                    </span>
                  </td>
                  <td className="py-2.5 px-2 print:py-1.5 print:px-1.5 text-center whitespace-nowrap">
                    <span
                      style={{
                        color: sit.color,
                        backgroundColor: sit.bg,
                        borderColor: sit.border,
                      }}
                      className="inline-block px-2 py-0.5 rounded border text-[11px] font-semibold"
                    >
                      {sit.label}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs doc-text-muted">
        Média mínima para aprovação: 7,0 (6,0 após recuperação) &bull; Frequência mínima: 75%
      </p>
    </div>
  )
}

export default async function DocumentoPrintPage({ params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params
  const documento = await getDocumentoCompletoByHash(hash)

  if (!documento) {
    notFound()
  }

  const mat = documento.matriculaAtual
  const anoAtualConsolidado = mat
    ? documento.historicos.some((h) => h.ano === mat.ano)
    : false
  const mostrarBoletimParcialNoHistorico =
    documento.tipo === 'historico_escolar' &&
    !anoAtualConsolidado &&
    Boolean(documento.boletim && documento.boletim.disciplinas.length > 0)

  return (
    <div className="min-h-screen bg-slate-200 py-8 px-4 print:min-h-0 print:bg-white print:p-0">
      {/* Print Controls (Hidden on Print) */}
      <div className="max-w-4xl mx-auto mb-5 flex justify-end print:hidden">
        <PrintButton />
      </div>

      {/* A4 Document Container */}
      <div className="documento-a4-folha max-w-4xl mx-auto shadow-lg print:shadow-none print:max-w-none print:w-full print:m-0 min-h-[1050px] print:min-h-0 flex flex-col justify-between print:block p-10 sm:p-12 print:p-0 font-sans border doc-border print:border-none">
        <div>
          {!documento.ativo && (
            <div
              role="alert"
              className="mb-6 rounded-lg border-2 doc-banner-revogado px-4 py-3 text-center doc-no-break"
            >
              <p className="text-sm sm:text-base font-extrabold uppercase tracking-wider doc-banner-revogado-title">
                DOCUMENTO REVOGADO
              </p>
              <p className="text-xs doc-banner-revogado-text mt-0.5">
                Invalidado pela instituição
                {documento.revogadoEm
                  ? ` em ${new Date(documento.revogadoEm).toLocaleString('pt-BR')}`
                  : ''}
                {documento.motivoRevogacao ? ` — Motivo: ${documento.motivoRevogacao}` : ''}
              </p>
            </div>
          )}

          {documento.ehSnapshotImutavel && !documento.integridadeValida && (
            <div
              role="alert"
              className="mb-6 rounded-lg border-2 border-red-900 bg-red-100 px-4 py-3 text-center doc-no-break"
            >
              <p className="text-sm font-extrabold uppercase tracking-wider text-red-950">
                ALERTA: INTEGRIDADE CRIPTOGRÁFICA COMPROMETIDA
              </p>
              <p className="text-xs text-red-900 mt-0.5">
                A assinatura HMAC-SHA256 deste documento não confere com o snapshot armazenado.
              </p>
            </div>
          )}

          {/* Header Institucional */}
          <header className="flex flex-col items-center border-b-2 border-[var(--color-csm-red)] pb-5 mb-8 print:pb-3 print:mb-5">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center mb-3 print:w-12 print:h-12 print:mb-2 shadow-sm"
              style={{
                background: 'linear-gradient(135deg, #da291c 0%, #991b1b 100%)',
                border: '2px solid #ffc90e',
              }}
              aria-label="Brasão Colégio Santa Mônica"
            >
              <LucideGraduationCap size={34} color="#ffffff" strokeWidth={1.8} />
            </div>
            <h1 className="text-xl font-bold uppercase text-center tracking-wide doc-text-primary">
              Colégio Santa Mônica
            </h1>
            <p className="text-sm text-center doc-text-muted">
              {documento.unidadeNome || 'Educação Infantil e Ensino Fundamental'}
            </p>
            {documento.unidadeCnpj && (
              <p className="text-xs text-center doc-text-muted mt-0.5">
                CNPJ: {documento.unidadeCnpj}
              </p>
            )}
          </header>

          {/* Identificação do Estudante */}
          <section className="doc-surface-muted border doc-border rounded-lg p-4 mb-8 text-sm print:p-3 print:mb-5 print:text-xs doc-no-break">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 gap-x-6 gap-y-2.5 print:gap-x-4 print:gap-y-1.5">
              <div className="sm:col-span-2">
                <span className="text-[11px] uppercase font-semibold tracking-wider doc-text-muted block">
                  Estudante
                </span>
                <span className="font-bold doc-text-primary">{documento.alunoNome}</span>
              </div>
              <div>
                <span className="text-[11px] uppercase font-semibold tracking-wider doc-text-muted block">
                  CPF
                </span>
                <span className="font-medium doc-text-primary">
                  {documento.alunoCpf || 'Não informado'}
                </span>
              </div>
              {mat && (
                <>
                  <div>
                    <span className="text-[11px] uppercase font-semibold tracking-wider doc-text-muted block">
                      Matrícula / RA
                    </span>
                    <span className="font-medium doc-text-primary">{mat.numeroMatricula}</span>
                  </div>
                  <div>
                    <span className="text-[11px] uppercase font-semibold tracking-wider doc-text-muted block">
                      Ano Letivo
                    </span>
                    <span className="font-medium doc-text-primary">{mat.ano}</span>
                  </div>
                  <div>
                    <span className="text-[11px] uppercase font-semibold tracking-wider doc-text-muted block">
                      Série / Turma
                    </span>
                    <span className="font-medium doc-text-primary">
                      {mat.serieNome ? `${mat.serieNome} — ` : ''}
                      {mat.turmaNome}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] uppercase font-semibold tracking-wider doc-text-muted block">
                      Turno
                    </span>
                    <span className="font-medium doc-text-primary">
                      {TURNO_LABELS[mat.turno] ?? mat.turno}
                    </span>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Body */}
          <main className="mb-12 print:mb-6">
            <h2 className="text-2xl font-bold text-center mb-8 uppercase tracking-wide doc-text-primary print:text-lg print:mb-5">
              {documento.titulo}
            </h2>

            {documento.tipo === 'declaracao_matricula' && (
              <div className="text-justify leading-relaxed text-base sm:text-lg space-y-5 doc-text-primary">
                <p>
                  Declaramos para os devidos fins que o(a) aluno(a){' '}
                  <strong>{documento.alunoNome}</strong>
                  {documento.alunoCpf ? (
                    <>
                      , portador(a) do CPF <strong>{documento.alunoCpf}</strong>
                    </>
                  ) : null}
                  {mat ? (
                    <>
                      , matrícula nº <strong>{mat.numeroMatricula}</strong>, encontra-se devidamente
                      matriculado(a) no(a){' '}
                      <strong>
                        {mat.serieNome ? `${mat.serieNome} (${mat.turmaNome})` : mat.turmaNome}
                      </strong>
                      , turno <strong>{TURNO_LABELS[mat.turno] ?? mat.turno}</strong>, no ano letivo
                      de <strong>{mat.ano}</strong>
                    </>
                  ) : (
                    <> encontra-se vinculado(a) a este estabelecimento de ensino</>
                  )}
                  , frequentando regularmente as atividades escolares.
                </p>
                <p>Por ser verdade, firmamos a presente declaração.</p>
              </div>
            )}

            {documento.tipo === 'boletim' && (
              <div className="space-y-6">
                {documento.boletim && documento.boletim.disciplinas.length > 0 ? (
                  <TabelaBoletim boletim={documento.boletim} />
                ) : (
                  <div className="doc-surface-muted border doc-border rounded-lg p-6 text-center text-sm doc-text-muted">
                    Ainda não há notas ou conceitos lançados para este estudante no ano letivo
                    vigente.
                  </div>
                )}
              </div>
            )}

            {documento.tipo === 'historico_escolar' && (
              <div className="space-y-8">
                {documento.historicos.length > 0 && (
                  <div className="space-y-6">
                    {documento.historicos.map((hist) => (
                      <div key={hist.id} className="border doc-border rounded-lg overflow-hidden">
                        <div className="doc-surface-muted px-4 py-3 border-b doc-border flex flex-wrap items-center justify-between gap-2 text-sm">
                          <div className="font-bold doc-text-primary">
                            {hist.ano} &mdash; {hist.serieNome}
                          </div>
                          <div className="flex flex-wrap items-center gap-4 text-xs doc-text-muted">
                            <span>
                              Média Geral:{' '}
                              <strong className="doc-text-primary">
                                {formatNota(hist.mediaFinal, 2)}
                              </strong>
                            </span>
                            <span>
                              Frequência:{' '}
                              <strong className="doc-text-primary">
                                {formatNota(hist.frequenciaFinal, 1)}%
                              </strong>
                            </span>
                            <span className="uppercase font-semibold doc-text-primary">
                              {hist.resultado}
                            </span>
                          </div>
                        </div>
                        {hist.disciplinasNotas.length > 0 ? (
                          <div className="w-full overflow-x-auto print:overflow-visible">
                          <table className="w-full text-xs sm:text-sm print:text-[11px] border-collapse">
                            <thead>
                              <tr className="border-b doc-border">
                                <th className="text-left py-2.5 px-4 print:py-1.5 print:px-2 font-semibold doc-text-primary">
                                  Disciplina
                                </th>
                                <th className="text-center py-2.5 px-3 print:py-1.5 print:px-2 font-semibold doc-text-primary">
                                  Média Final
                                </th>
                                <th className="text-center py-2.5 px-3 print:py-1.5 print:px-2 font-semibold doc-text-primary">
                                  Frequência
                                </th>
                                <th className="text-center py-2.5 px-3 print:py-1.5 print:px-2 font-semibold doc-text-primary">
                                  Carga Horária
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {hist.disciplinasNotas.map((disc, idx) => (
                                <tr
                                  key={`${disc.disciplinaId}-${idx}`}
                                  className="border-b doc-border last:border-b-0"
                                >
                                  <td className="py-2 px-4 print:py-1.5 print:px-2 doc-text-primary font-medium">
                                    {disc.disciplinaNome}
                                  </td>
                                  <td className="py-2 px-3 print:py-1.5 print:px-2 text-center doc-text-primary">
                                    {formatNota(disc.mediaFinal, 2)}
                                  </td>
                                  <td className="py-2 px-3 print:py-1.5 print:px-2 text-center doc-text-primary">
                                    {formatNota(disc.frequencia, 1)}%
                                  </td>
                                  <td className="py-2 px-3 print:py-1.5 print:px-2 text-center doc-text-muted">
                                    {disc.cargaHoraria}h
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          </div>
                        ) : (
                          <p className="p-4 text-xs doc-text-muted">
                            Sem disciplinas detalhadas para este ano consolidado.
                          </p>
                        )}
                        {hist.observacoes && (
                          <div className="px-4 py-2.5 border-t doc-border text-xs doc-text-muted italic">
                            Observações: {hist.observacoes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {mostrarBoletimParcialNoHistorico && documento.boletim && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold uppercase tracking-wider doc-text-primary">
                      Rendimento do Ano Letivo em Curso (Parcial){mat ? ` — ${mat.ano}` : ''}
                    </h3>
                    <TabelaBoletim boletim={documento.boletim} />
                  </div>
                )}

                {documento.historicos.length === 0 && !mostrarBoletimParcialNoHistorico && (
                  <div className="doc-surface-muted border doc-border rounded-lg p-6 text-center text-sm doc-text-muted">
                    Ainda não há histórico escolar consolidado nem notas lançadas para este
                    estudante.
                  </div>
                )}
              </div>
            )}

            {documento.tipo.includes('declaracao') && documento.tipo !== 'declaracao_matricula' && (
              <div className="text-justify leading-relaxed text-base sm:text-lg space-y-5 doc-text-primary">
                <p>
                  Declaramos para os devidos fins o presente{' '}
                  <strong>{documento.titulo}</strong> referente ao(à) aluno(a){' '}
                  <strong>{documento.alunoNome}</strong>
                  {documento.alunoCpf ? (
                    <>
                      , portador(a) do CPF <strong>{documento.alunoCpf}</strong>
                    </>
                  ) : null}
                  {mat ? (
                    <>
                      , matrícula nº <strong>{mat.numeroMatricula}</strong>, referente à turma{' '}
                      <strong>
                        {mat.serieNome ? `${mat.serieNome} (${mat.turmaNome})` : mat.turmaNome}
                      </strong>{' '}
                      no ano letivo de <strong>{mat.ano}</strong>
                    </>
                  ) : null}
                  .
                </p>
                <p>Por ser verdade, firmamos a presente declaração.</p>
              </div>
            )}

            {/* Assinatura */}
            <div className="mt-16 print:mt-10 flex flex-col items-center doc-no-break">
              <div className="w-64 border-t border-slate-900 mb-2"></div>
              <p className="font-semibold text-center doc-text-primary">Secretaria Escolar</p>
              <p className="text-sm text-center doc-text-muted">Colégio Santa Mônica</p>
            </div>
          </main>
        </div>

        {/* Footer (Hash Verification) — em fluxo para nunca sobrepor tabelas longas */}
        <footer className="mt-10 print:mt-6 border-t doc-border pt-4 print:pt-3 text-xs print:text-[10px] text-center doc-text-muted doc-no-break">
          <p>
            Este documento foi gerado eletronicamente em{' '}
            <strong className="doc-text-primary">
              {new Date(documento.geradoEm).toLocaleString('pt-BR')}
            </strong>{' '}
            por <strong className="doc-text-primary">{documento.geradoPorNome}</strong>.
          </p>
          <p className="mt-1">
            Código de Autenticidade:{' '}
            <strong className="font-mono doc-text-primary break-all">
              {documento.hashVerificacao}
            </strong>
          </p>
          {documento.ehSnapshotImutavel && documento.integridadeValida && (
            <p className="mt-1 font-semibold text-emerald-700">
              Snapshot Imutável &bull; HMAC-SHA256 (v{documento.signatureVersion})
            </p>
          )}
          <p className="mt-0.5">
            Valide a autenticidade em{' '}
            <span className="font-mono doc-text-primary">
              /validar/{documento.hashVerificacao}
            </span>
          </p>
        </footer>
      </div>
    </div>
  )
}
