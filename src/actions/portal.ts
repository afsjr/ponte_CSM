'use server'

import { db } from '@/db'
import {
  pessoa,
  pessoaClassificacao,
  matricula,
  turma,
  serie,
  nivelEnsino,
  disciplina,
  anoLetivo,
  periodoAvaliativo,
  avaliacao,
  nota,
  muralAviso,
  avisoCiente,
  vinculoResponsavelAluno,
  dadosAluno,
  contato,
  quadroHorario,
} from '@/db/schema'
import { eq, and, or, ilike, desc, asc, inArray } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { requireUser, requirePortalAccess } from '@/lib/auth/guards'
import { getUserPermissions } from '@/lib/auth/rbac'
import { arredondarNotaEscolar, centesimosParaNota } from '@/lib/utils/pedagogico'

export type AlunoNotaBimestre = {
  bimestre: number
  nomeBimestre: string
  avaliacaoId: string
  descricaoAvaliacao: string
  tipo: string
  valor: number | null
  valorMaximo: number
  peso: number
  observacao: string | null
  lancadaEm: string | null
  disciplinaId: string
  disciplinaNome: string
  disciplinaSigla: string | null
}

export type AlunoBoletimBimestre = {
  bimestre: number
  nomeBimestre: string
  mediaBimestre: number | null
  totalAvaliacoes: number
  avaliacoesLancadas: number
  disciplinas: Array<{
    disciplinaId: string
    disciplinaNome: string
    disciplinaSigla: string | null
    media: number | null
    notas: AlunoNotaBimestre[]
  }>
}

export type AlunoAviso = {
  id: string
  titulo: string
  conteudo: string
  dataPublicacao: string
  destinatarioTipo: string
  turmaId: string | null
  turmaNome: string | null
  serieId: string | null
  alunoId: string | null
  criadoPorNome: string | null
  ciente: boolean
  cienteEm: string | null
}

export async function getLoggedAluno() {
  try {
    const user = await requireUser()

    let [dados] = await db
      .select({
        id: dadosAluno.id,
        pessoaId: dadosAluno.pessoaId,
        loginPortal: dadosAluno.loginPortal,
        ra: dadosAluno.ra,
        numeroMatricula: dadosAluno.numeroMatricula,
        turmaAtualId: dadosAluno.turmaAtualId,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
        situacao: pessoa.situacao,
      })
      .from(dadosAluno)
      .innerJoin(pessoa, eq(pessoa.id, dadosAluno.pessoaId))
      .where(eq(dadosAluno.pessoaId, user.id))
      .limit(1)

    if (!dados && user.email) {
      const [emailContato] = await db
        .select({ pessoaId: contato.pessoaId })
        .from(contato)
        .where(and(eq(contato.tipo, 'email'), ilike(contato.valor, user.email.trim())))
        .limit(1)

      if (emailContato) {
        [dados] = await db
          .select({
            id: dadosAluno.id,
            pessoaId: dadosAluno.pessoaId,
            loginPortal: dadosAluno.loginPortal,
            ra: dadosAluno.ra,
            numeroMatricula: dadosAluno.numeroMatricula,
            turmaAtualId: dadosAluno.turmaAtualId,
            nomeCompleto: pessoa.nomeCompleto,
            cpf: pessoa.cpf,
            situacao: pessoa.situacao,
          })
          .from(dadosAluno)
          .innerJoin(pessoa, eq(pessoa.id, dadosAluno.pessoaId))
          .where(eq(dadosAluno.pessoaId, emailContato.pessoaId))
          .limit(1)
      }
    }

    if (!dados) {
      return { success: false, error: 'Aluno autenticado não vinculado ao portal' }
    }

    if (dados.situacao && dados.situacao !== 'ativo') {
      return { success: false, error: 'Acesso bloqueado' }
    }

    return { success: true, data: dados }
  } catch (error: any) {
    console.error('Erro ao resolver aluno logado:', error)
    return { success: false, error: error.message }
  }
}

export async function getAlunoPorLoginPortal(loginPortal: string) {
  try {
    await requireUser()
    const [dados] = await db
      .select({
        id: dadosAluno.id,
        pessoaId: dadosAluno.pessoaId,
        loginPortal: dadosAluno.loginPortal,
        ra: dadosAluno.ra,
        numeroMatricula: dadosAluno.numeroMatricula,
        turmaAtualId: dadosAluno.turmaAtualId,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
      })
      .from(dadosAluno)
      .innerJoin(pessoa, eq(pessoa.id, dadosAluno.pessoaId))
      .where(eq(dadosAluno.loginPortal, loginPortal))
      .limit(1)

    if (!dados) {
      return { success: false, error: 'Login do portal não encontrado' }
    }

    await requirePortalAccess(dados.pessoaId)

    return { success: true, data: dados }
  } catch (error: any) {
    console.error('Erro ao buscar aluno por login portal:', error)
    return { success: false, error: error.message }
  }
}

export async function getResponsaveisPorAluno(alunoId: string) {
  try {
    await requirePortalAccess(alunoId)
    const vinculos = await db
      .select({
        id: vinculoResponsavelAluno.id,
        responsavelId: vinculoResponsavelAluno.responsavelId,
        grauParentesco: vinculoResponsavelAluno.grauParentesco,
        responsavelFinanceiro: vinculoResponsavelAluno.responsavelFinanceiro,
        responsavelPedagogico: vinculoResponsavelAluno.responsavelPedagogico,
        autorizadoRetirada: vinculoResponsavelAluno.autorizadoRetirada,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
      })
      .from(vinculoResponsavelAluno)
      .innerJoin(pessoa, eq(pessoa.id, vinculoResponsavelAluno.responsavelId))
      .where(eq(vinculoResponsavelAluno.alunoId, alunoId))

    return { success: true, data: vinculos }
  } catch (error: any) {
    console.error('Erro buscar responsáveis:', error)
    return { success: false, error: error.message }
  }
}

export async function getMatriculasAtivasAluno(alunoId: string) {
  try {
    await requirePortalAccess(alunoId)
    const [anoAtivo] = await db
      .select({ id: anoLetivo.id, ano: anoLetivo.ano, ativo: anoLetivo.ativo })
      .from(anoLetivo)
      .where(eq(anoLetivo.ativo, true))
      .limit(1)

    if (!anoAtivo) {
      return { success: false, error: 'Nenhum ano letivo ativo encontrado' }
    }

    const matriculas = await db
      .select({
        id: matricula.id,
        numeroMatricula: matricula.numeroMatricula,
        status: matricula.status,
        turmaId: matricula.turmaId,
        turmaNome: turma.nome,
        turno: turma.turno,
        serieId: turma.serieId,
        serieNome: serie.nome,
        nivelEnsinoId: nivelEnsino.id,
        nivelEnsinoNome: nivelEnsino.nome,
        anoLetivoId: matricula.anoLetivoId,
      })
      .from(matricula)
      .innerJoin(turma, eq(turma.id, matricula.turmaId))
      .innerJoin(serie, eq(serie.id, turma.serieId))
      .innerJoin(nivelEnsino, eq(nivelEnsino.id, serie.nivelEnsinoId))
      .where(
        and(
          eq(matricula.alunoId, alunoId),
          eq(matricula.anoLetivoId, anoAtivo.id),
          eq(matricula.status, 'ativo')
        )
      )

    return { success: true, data: matriculas, anoLetivo: anoAtivo }
  } catch (error: any) {
    console.error('Erro buscar matrículas ativas:', error)
    return { success: false, error: error.message }
  }
}

export async function getNotasAlunoPorBimestre(params: {
  matriculaId: string
  anoLetivoId: string
  bimestre: number
}) {
  try {
    const { matriculaId, anoLetivoId, bimestre } = params

    const mat = await getTurmaIdPorMatricula(matriculaId)
    if (!mat) {
      return { success: false, error: 'Matrícula não encontrada' }
    }
    await requirePortalAccess(mat.alunoId)

    const [periodo] = await db
      .select()
      .from(periodoAvaliativo)
      .where(
        and(
          eq(periodoAvaliativo.anoLetivoId, anoLetivoId),
          eq(periodoAvaliativo.numero, bimestre)
        )
      )
      .limit(1)

    if (!periodo) {
      return { success: false, error: `Período ${bimestre} não encontrado para este ano letivo` }
    }

    const avaliacoes = await db
      .select({
        id: avaliacao.id,
        descricao: avaliacao.descricao,
        tipo: avaliacao.tipo,
        peso: avaliacao.peso,
        valorMaximo: avaliacao.valorMaximo,
        dataAplicacao: avaliacao.dataAplicacao,
        ehRecuperacao: avaliacao.ehRecuperacao,
        ehRecuperacaoFinal: avaliacao.ehRecuperacaoFinal,
        disciplinaId: avaliacao.disciplinaId,
        disciplinaNome: disciplina.nome,
        disciplinaSigla: disciplina.sigla,
        periodoAvaliativoId: avaliacao.periodoAvaliativoId,
      })
      .from(avaliacao)
      .innerJoin(disciplina, eq(avaliacao.disciplinaId, disciplina.id))
      .where(
        and(
          eq(avaliacao.periodoAvaliativoId, periodo.id),
          eq(avaliacao.turmaId, mat.turmaId),
          eq(avaliacao.ativo, true)
        )
      )

    const avaliacaoIds = avaliacoes.map(a => a.id)

    let notasMap: Record<string, number | null> = {}
    if (avaliacaoIds.length > 0) {
      const notas = await db
        .select({
          avaliacaoId: nota.avaliacaoId,
          valor: nota.valor,
        })
        .from(nota)
        .where(
          and(
            eq(nota.matriculaId, matriculaId),
            inArray(nota.avaliacaoId, avaliacaoIds)
          )
        )
      notasMap = Object.fromEntries(notas.map(n => [n.avaliacaoId, centesimosParaNota(n.valor)]))
    }

    const disciplinasMap = new Map<string, {
      disciplinaId: string
      disciplinaNome: string
      disciplinaSigla: string | null
      notas: AlunoNotaBimestre[]
      total: number
      lancadas: number
    }>()

    for (const av of avaliacoes) {
      const notaValor = notasMap[av.id] ?? null
      const peso = Number(av.peso)
      const valorMax = centesimosParaNota(Number(av.valorMaximo)) ?? 10

      let existente = disciplinasMap.get(av.disciplinaId)
      if (!existente) {
        existente = {
          disciplinaId: av.disciplinaId,
          disciplinaNome: av.disciplinaNome,
          disciplinaSigla: av.disciplinaSigla,
          notas: [],
          total: 0,
          lancadas: 0,
        }
        disciplinasMap.set(av.disciplinaId, existente)
      }

      existente.notas.push({
        bimestre,
        nomeBimestre: periodo.nome,
        avaliacaoId: av.id,
        descricaoAvaliacao: av.descricao,
        tipo: av.tipo,
        valor: notaValor,
        valorMaximo: valorMax,
        peso,
        observacao: null,
        lancadaEm: av.dataAplicacao ? new Date(av.dataAplicacao).toISOString() : null,
        disciplinaId: av.disciplinaId,
        disciplinaNome: av.disciplinaNome,
        disciplinaSigla: av.disciplinaSigla,
      })

      if (notaValor !== null) {
        existente.total += notaValor * peso
        existente.lancadas += peso
      }
    }

    const disciplinas = Array.from(disciplinasMap.values()).map(d => ({
      disciplinaId: d.disciplinaId,
      disciplinaNome: d.disciplinaNome,
      disciplinaSigla: d.disciplinaSigla,
      media: d.lancadas > 0 ? arredondarNotaEscolar(d.total / d.lancadas) : null,
      notas: d.notas,
    }))

    const totalAvaliacoes = disciplinas.reduce((acc, d) => acc + d.notas.length, 0)
    const avaliacoesLancadas = disciplinas.reduce((acc, d) => acc + d.notas.filter(n => n.valor !== null).length, 0)

    return {
      success: true,
      data: {
        bimestre,
        nomeBimestre: periodo.nome,
        mediaBimestre: null,
        totalAvaliacoes,
        avaliacoesLancadas,
        disciplinas,
      },
      periodoId: periodo.id,
    }
  } catch (error: any) {
    console.error('Erro buscar notas por bimestre:', error)
    return { success: false, error: error.message }
  }
}

async function getTurmaIdPorMatricula(matriculaId: string) {
  const [m] = await db.select({ turmaId: matricula.turmaId, alunoId: matricula.alunoId }).from(matricula).where(eq(matricula.id, matriculaId))
  return m
}

export async function getNotasAlunoTodosBimestres(params: {
  matriculaId: string
  anoLetivoId: string
}) {
  try {
    const { matriculaId, anoLetivoId } = params
    const mat = await getTurmaIdPorMatricula(matriculaId)
    if (!mat) {
      return { success: false, error: 'Matrícula não encontrada' }
    }
    await requirePortalAccess(mat.alunoId)

    const bimestres = await db
      .select({ numero: periodoAvaliativo.numero, id: periodoAvaliativo.id, nome: periodoAvaliativo.nome, tipo: periodoAvaliativo.tipo })
      .from(periodoAvaliativo)
      .where(eq(periodoAvaliativo.anoLetivoId, anoLetivoId))
      .orderBy(asc(periodoAvaliativo.numero))

    const resultados = []
    for (const b of bimestres) {
      const resultado = await getNotasAlunoPorBimestre({ matriculaId, anoLetivoId, bimestre: b.numero })
      if (resultado.success) {
        resultados.push(resultado.data)
      }
    }

    return { success: true, data: resultados }
  } catch (error: any) {
    console.error('Erro buscar todos bimestres:', error)
    return { success: false, error: error.message }
  }
}

export async function getAvisosAluno(params: {
  alunoId: string
  turmaId?: string
}) {
  try {
    const { alunoId } = params
    const { unidadeId } = await requirePortalAccess(alunoId)

    // Ignora turmaId vindo do cliente e deriva exclusivamente das matrículas ativas reais do aluno
    const matsAtivas = await db
      .select({ turmaId: matricula.turmaId })
      .from(matricula)
      .where(
        and(
          eq(matricula.alunoId, alunoId),
          eq(matricula.status, 'ativo'),
          ...(unidadeId ? [eq(matricula.unidadeId, unidadeId)] : [])
        )
      )

    const turmaIdsReais = [...new Set(matsAtivas.map(m => m.turmaId).filter(Boolean))]

    const avisosGeral = await db
      .select({
        id: muralAviso.id,
        titulo: muralAviso.titulo,
        conteudo: muralAviso.conteudo,
        dataPublicacao: muralAviso.dataPublicacao,
        destinatarioTipo: muralAviso.destinatarioTipo,
        turmaId: muralAviso.turmaId,
        serieId: muralAviso.serieId,
        alunoId: muralAviso.alunoId,
        criadoPorId: muralAviso.criadoPorId,
      })
      .from(muralAviso)
      .where(
        and(
          ...(unidadeId ? [eq(muralAviso.unidadeId, unidadeId)] : []),
          or(
            eq(muralAviso.destinatarioTipo, 'geral'),
            turmaIdsReais.length > 0 ? inArray(muralAviso.turmaId, turmaIdsReais) : undefined,
            eq(muralAviso.alunoId, alunoId)
          )
        )
      )
      .orderBy(desc(muralAviso.dataPublicacao))

    if (avisosGeral.length === 0) {
      return { success: true, data: [] }
    }

    const avisoIds = avisosGeral.map(a => a.id)
    const criadorIds = [...new Set(avisosGeral.map(a => a.criadoPorId).filter(Boolean))]

    const [cientesRows, criadoresRows] = await Promise.all([
      db
        .select({ avisoId: avisoCiente.avisoId, cienteEm: avisoCiente.cienteEm })
        .from(avisoCiente)
        .where(
          and(
            inArray(avisoCiente.avisoId, avisoIds),
            eq(avisoCiente.responsavelId, alunoId)
          )
        ),
      criadorIds.length > 0
        ? db
            .select({ id: pessoa.id, nomeCompleto: pessoa.nomeCompleto })
            .from(pessoa)
            .where(inArray(pessoa.id, criadorIds))
        : Promise.resolve([]),
    ])

    const cienteMap = new Map(cientesRows.map(c => [c.avisoId, c.cienteEm]))
    const criadorMap = new Map(criadoresRows.map(c => [c.id, c.nomeCompleto]))

    const avisosComCiente = avisosGeral.map(aviso => {
      const cienteEm = cienteMap.get(aviso.id) ?? null
      return {
        id: aviso.id,
        titulo: aviso.titulo,
        conteudo: aviso.conteudo,
        dataPublicacao: aviso.dataPublicacao ? new Date(aviso.dataPublicacao).toISOString() : null,
        destinatarioTipo: aviso.destinatarioTipo,
        turmaId: aviso.turmaId,
        serieId: aviso.serieId,
        alunoId: aviso.alunoId,
        criadoPorNome: criadorMap.get(aviso.criadoPorId) || null,
        ciente: !!cienteEm,
        cienteEm: cienteEm ? new Date(cienteEm).toISOString() : null,
      }
    })

    return { success: true, data: avisosComCiente }
  } catch (error: any) {
    console.error('Erro buscar avisos:', error)
    return { success: false, error: error.message }
  }
}

export async function marcarAvisoComoCiente(params: {
  avisoId: string
  responsavelId: string
  alunoId: string
}) {
  try {
    const { avisoId, responsavelId, alunoId } = params
    const { user, permissions } = await requirePortalAccess(alunoId)
    const isGestao = Boolean(permissions.isAdmin || permissions.canAccessSecretaria)
    if (!isGestao && responsavelId !== user.id) {
      throw new Error('Forbidden')
    }

    await db.insert(avisoCiente).values({
      avisoId,
      responsavelId,
      alunoId,
      cienteEm: new Date(),
    })

    revalidatePath('/portal/responsavel')
    revalidatePath('/portal/aluno')

    return { success: true }
  } catch (error: any) {
    console.error('Erro marcar aviso como ciente:', error)
    return { success: false, error: error.message }
  }
}

export type AlunoHorarioItem = {
  id: string
  diaSemana: string
  ordemAula: number | null
  horarioInicio: string | null
  horarioFim: string | null
  ehIntervalo: boolean
  rotuloIntervalo: string | null
  quantidadeAulas: number
  disciplinaNome: string | null
  disciplinaSigla: string | null
  professorNome: string | null
}

export async function getHorarioAluno(params: {
  alunoId: string
  matriculaId: string
}) {
  try {
    await requirePortalAccess(params.alunoId)

    const [matRow] = await db
      .select({
        turmaId: matricula.turmaId,
        unidadeId: matricula.unidadeId,
      })
      .from(matricula)
      .where(
        and(
          eq(matricula.id, params.matriculaId),
          eq(matricula.alunoId, params.alunoId)
        )
      )
      .limit(1)

    if (!matRow) {
      return { success: false, error: 'Matrícula não encontrada' }
    }

    const horariosRaw = await db
      .select({
        id: quadroHorario.id,
        diaSemana: quadroHorario.diaSemana,
        ordemAula: quadroHorario.ordemAula,
        horarioInicio: quadroHorario.horarioInicio,
        horarioFim: quadroHorario.horarioFim,
        ehIntervalo: quadroHorario.ehIntervalo,
        rotuloIntervalo: quadroHorario.rotuloIntervalo,
        quantidadeAulas: quadroHorario.quantidadeAulas,
        disciplinaNome: disciplina.nome,
        disciplinaSigla: disciplina.sigla,
        professorNome: pessoa.nomeCompleto,
      })
      .from(quadroHorario)
      .leftJoin(disciplina, eq(quadroHorario.disciplinaId, disciplina.id))
      .leftJoin(pessoa, eq(quadroHorario.funcionarioId, pessoa.id))
      .where(
        and(
          eq(quadroHorario.turmaId, matRow.turmaId),
          eq(quadroHorario.unidadeId, matRow.unidadeId)
        )
      )

    const horarios: AlunoHorarioItem[] = [...horariosRaw].sort((a, b) => {
      const ordemA = a.ordemAula ?? Number.MAX_SAFE_INTEGER
      const ordemB = b.ordemAula ?? Number.MAX_SAFE_INTEGER
      if (ordemA !== ordemB) return ordemA - ordemB
      return (a.horarioInicio ?? '99:99').localeCompare(b.horarioInicio ?? '99:99')
    })

    return { success: true, data: horarios }
  } catch (error: any) {
    console.error('Erro ao buscar horário do aluno:', error)
    return { success: false, error: error.message }
  }
}

export async function getDashboardResponsavel(responsavelId: string) {
  try {
    const user = await requireUser()
    const permissions = await getUserPermissions(user.id, user.email)
    if (permissions.situacao && permissions.situacao !== 'ativo') {
      throw new Error('Forbidden')
    }
    if (user.id !== responsavelId) {
      if (!permissions.isAdmin && !permissions.canAccessSecretaria && !permissions.canAccessPedagogico) {
        throw new Error('Forbidden')
      }
    }
    const vinculos = await db
      .select({
        alunoId: vinculoResponsavelAluno.alunoId,
        nomeCompleto: pessoa.nomeCompleto,
        ra: dadosAluno.ra,
        responsavelFinanceiro: vinculoResponsavelAluno.responsavelFinanceiro,
        responsavelPedagogico: vinculoResponsavelAluno.responsavelPedagogico,
      })
      .from(vinculoResponsavelAluno)
      .innerJoin(pessoa, eq(pessoa.id, vinculoResponsavelAluno.alunoId))
      .leftJoin(dadosAluno, eq(dadosAluno.pessoaId, pessoa.id))
      .where(eq(vinculoResponsavelAluno.responsavelId, responsavelId))

    return { success: true, data: vinculos }
  } catch (error: any) {
    console.error('Erro buscar dashboard responsável:', error)
    return { success: false, error: error.message }
  }
}
