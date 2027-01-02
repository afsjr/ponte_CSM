'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { db } from '@/db'
import { pessoa, pessoaClassificacao, contato, auditLog } from '@/db/schema'
import { headers } from 'next/headers'
import { rateLimitDistributed } from '@/lib/rateLimit'
import { eq, and, or } from 'drizzle-orm'
import { sanitizeText, sanitizeEmail } from '@/lib/security/sanitize'
import { isValidCpf, formatCpf } from '@/lib/validators/cpf'
import {
  canLinkExistingPessoa,
  MENSAGEM_CONTA_JA_EXISTE_GENERICA,
  MENSAGEM_ERRO_VINCULO_GENERICA,
} from '@/lib/auth/signup-policy'

export async function signup(formData: FormData) {
  const headersList = await headers()
  const ip = headersList.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1'
  const cpfRawPre = String(formData.get('cpf') || '').replace(/\D/g, '')

  // Limita a 3 criações de conta por IP e 5 tentativas por CPF a cada 1 hora
  const ipOk = await rateLimitDistributed(`${ip}_signup`, 3, 60 * 60 * 1000)
  const cpfOk = cpfRawPre ? await rateLimitDistributed(`${cpfRawPre}_signup_cpf`, 5, 60 * 60 * 1000) : true
  if (!ipOk || !cpfOk) {
    redirect('/signup?error=' + encodeURIComponent('Muitas contas criadas. Tente novamente mais tarde.'))
  }

  const email = sanitizeEmail(String(formData.get('email') || ''))
  const password = String(formData.get('password') || '')
  const nomeCompleto = sanitizeText(String(formData.get('nomeCompleto') || ''), { maxLength: 255 })
  const cpfRaw = String(formData.get('cpf') || '')
  const cpfLimpo = cpfRaw.replace(/\D/g, '')

  if (!nomeCompleto || nomeCompleto.length < 3) {
    redirect('/signup?error=' + encodeURIComponent('Informe seu nome completo (mínimo 3 caracteres).'))
  }

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect('/signup?error=' + encodeURIComponent('Informe um e-mail válido.'))
  }

  if (password.length < 8) {
    redirect('/signup?error=' + encodeURIComponent('A senha deve ter ao menos 8 caracteres.'))
  }

  if (!isValidCpf(cpfLimpo)) {
    redirect('/signup?error=' + encodeURIComponent('Informe um CPF válido.'))
  }

  const cpfFormatado = formatCpf(cpfLimpo)

  // 1. Verificar se o CPF já está cadastrado no banco public.pessoa (formatado ou limpo)
  const [pessoaExistente] = await db
    .select({
      id: pessoa.id,
      nomeCompleto: pessoa.nomeCompleto,
      situacao: pessoa.situacao,
    })
    .from(pessoa)
    .where(or(eq(pessoa.cpf, cpfFormatado), eq(pessoa.cpf, cpfLimpo)))
    .limit(1)

  if (pessoaExistente) {
    // Validar se a pessoa não está suspensa e se o e-mail coincide exatamente com o cadastrado na secretaria
    const emailsCadastrados = await db
      .select({ valor: contato.valor })
      .from(contato)
      .where(and(eq(contato.pessoaId, pessoaExistente.id), eq(contato.tipo, 'email')))

    const vinculoCheck = canLinkExistingPessoa({
      situacao: pessoaExistente.situacao,
      inputEmail: email,
      registeredEmails: emailsCadastrados.map(c => c.valor),
    })

    if (!vinculoCheck.allowed) {
      redirect('/signup?error=' + encodeURIComponent(MENSAGEM_ERRO_VINCULO_GENERICA))
    }

    let adminSupabase
    try {
      adminSupabase = createAdminClient()
    } catch (err) {
      console.error('Erro de configuração Admin Supabase:', err)
      redirect('/signup?error=' + encodeURIComponent('Serviço de vínculo temporariamente indisponível. Contate o administrador.'))
    }

    // Verificar se já existe conta no GoTrue vinculada ao ID
    const { data: existingById } = await adminSupabase.auth.admin.getUserById(pessoaExistente.id)
    if (existingById?.user) {
      redirect('/signup?error=' + encodeURIComponent(MENSAGEM_CONTA_JA_EXISTE_GENERICA))
    }

    // Verificar classificações para aplicar trava de aprovação do Admin em funcionários
    const classificacoes = await db
      .select({ tipo: pessoaClassificacao.tipo })
      .from(pessoaClassificacao)
      .where(eq(pessoaClassificacao.pessoaId, pessoaExistente.id))

    const ehFuncionario = classificacoes.some(c => c.tipo === 'funcionario')

    // Criar conta via API oficial do GoTrue (nunca SQL direto em auth.users)
    const { error: createError } = await adminSupabase.auth.admin.createUser({
      id: pessoaExistente.id,
      email,
      password,
      email_confirm: true,
      user_metadata: { nome: pessoaExistente.nomeCompleto },
    })

    if (createError) {
      const msg = createError.message?.toLowerCase() || ''
      if (msg.includes('already') || msg.includes('exists') || msg.includes('registered')) {
        redirect('/signup?error=' + encodeURIComponent('Este E-mail já possui cadastro no sistema.'))
      }
      console.error('Erro ao criar conta via Admin API:', createError)
      redirect('/signup?error=' + encodeURIComponent('Houve um erro técnico ao vincular sua conta. Contate o administrador.'))
    }

    try {
      await db.transaction(async (tx) => {
        // Garantir que funcionários pré-cadastrados aguardem aprovação manual do Admin
        if (ehFuncionario) {
          await tx
            .update(pessoa)
            .set({ situacao: 'inativo', updatedAt: new Date() })
            .where(eq(pessoa.id, pessoaExistente.id))
        }

        const [contatoEmail] = await tx
          .select({ id: contato.id })
          .from(contato)
          .where(and(eq(contato.pessoaId, pessoaExistente.id), eq(contato.tipo, 'email')))
          .limit(1)

        if (!contatoEmail) {
          await tx.insert(contato).values({
            pessoaId: pessoaExistente.id,
            tipo: 'email',
            valor: email,
            principal: true,
          })
        }

        await tx.insert(auditLog).values({
          usuarioId: pessoaExistente.id,
          acao: 'update',
          tabela: 'pessoa',
          registroId: pessoaExistente.id,
          dadosAntigos: { situacaoAnterior: pessoaExistente.situacao },
          motivo: ehFuncionario
            ? 'Primeiro acesso vinculado via signup — aguardando liberação do administrador'
            : 'Primeiro acesso vinculado via signup',
        })
      })
    } catch (dbError) {
      console.error('Erro ao atualizar dados após vínculo no Auth:', dbError)
      // Compensação: evita conta órfã no Auth se falhar a atualização local
      await adminSupabase.auth.admin.deleteUser(pessoaExistente.id).catch(() => {})
      redirect('/signup?error=' + encodeURIComponent('Houve um erro técnico ao vincular sua conta. Contate o administrador.'))
    }

    const msgSucesso = ehFuncionario
      ? 'Cadastro vinculado com sucesso! Sua conta aguarda liberação do administrador para acesso.'
      : 'Seu cadastro foi vinculado com sucesso! Faça login com suas credenciais.'

    redirect('/login?success=' + encodeURIComponent(msgSucesso))
  }

  // Se o CPF é inédito, segue o fluxo normal do Supabase Auth
  const supabase = await createClient()

  const { data: authData, error: authError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        nome: nomeCompleto,
      },
    },
  })

  if (authError || !authData.user) {
    console.error('Erro de Autenticação:', authError)
    redirect(`/signup?error=${encodeURIComponent(authError?.message || 'Erro ao criar conta de acesso.')}`)
  }

  // 2. Criar os registros na base do Drizzle vinculando o id da pessoa ao user.id
  try {
    await db.transaction(async (tx) => {
      // Inserir a Pessoa com situação 'inativo' e o UUID exato do auth
      await tx.insert(pessoa).values({
        id: authData.user!.id,
        nomeCompleto,
        cpf: cpfFormatado,
        situacao: 'inativo', // Começa inativo para aprovação manual do admin
      })

      // Classificação 'interessado'
      await tx.insert(pessoaClassificacao).values({
        pessoaId: authData.user!.id,
        tipo: 'interessado',
      })

      // Inserir contato de E-mail para poder ser consultado e encontrado depois
      await tx.insert(contato).values({
        pessoaId: authData.user!.id,
        tipo: 'email',
        valor: email,
        principal: true,
      })

      await tx.insert(auditLog).values({
        usuarioId: authData.user!.id,
        acao: 'insert',
        tabela: 'pessoa',
        registroId: authData.user!.id,
        motivo: 'Autocadastro via signup — aguardando aprovação do administrador',
      })
    })
  } catch (dbError) {
    console.error('Erro ao salvar no banco:', dbError)
    redirect('/signup?error=' + encodeURIComponent('A conta de login foi criada, mas houve um erro ao registrar seus dados no sistema. Tente novamente ou contate o suporte.'))
  }

  revalidatePath('/', 'layout')
  redirect('/em-analise')
}
