import { NextResponse } from 'next/server'
import { db } from '@/db'
import { pessoa, pessoaClassificacao, dadosAluno } from '@/db/schema'
import { eq, and } from 'drizzle-orm'

export async function GET() {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: 'Apenas em desenvolvimento' }, { status: 403 })
  }

  try {
    const alunos = await db
      .select({
        id: dadosAluno.id,
        pessoaId: dadosAluno.pessoaId,
        loginPortal: dadosAluno.loginPortal,
        ra: dadosAluno.ra,
        numeroMatricula: dadosAluno.numeroMatricula,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
      })
      .from(dadosAluno)
      .innerJoin(pessoa, eq(pessoa.id, dadosAluno.pessoaId))
      .innerJoin(pessoaClassificacao, eq(pessoaClassificacao.pessoaId, pessoa.id))
      .where(and(
        eq(pessoaClassificacao.tipo, 'aluno')
      ))

    return NextResponse.json({ alunos })
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
