'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { cookies, headers } from 'next/headers'
import { rateLimitDistributed } from '@/lib/rateLimit'
import { INACTIVITY_COOKIE_NAME } from '@/lib/auth/inactivity'
import { registrarAuditoria } from '@/actions/audit'
import { maskEmailForAudit } from '@/lib/security/audit-trail'

export async function login(formData: FormData) {
  const headersList = await headers()
  const ip = headersList.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1'
  const userAgent = headersList.get('user-agent')
  const email = (formData.get('email') as string)?.trim().toLowerCase()
  const password = formData.get('password') as string

  // Limita a 10 tentativas por IP e 5 por e-mail a cada 60 segundos (distribuído em PostgreSQL)
  const ipOk = await rateLimitDistributed(`${ip}_login_ip`, 10, 60 * 1000)
  const emailOk = email ? await rateLimitDistributed(`${email}_login_email`, 5, 60 * 1000) : true
  if (!ipOk || !emailOk) {
    redirect('/login?error=Muitas tentativas. Tente novamente mais tarde.')
  }

  const supabase = await createClient()

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })

  if (error || !data?.user) {
    await registrarAuditoria({
      categoria: 'seguranca',
      acao: 'insert',
      tabela: 'auth_session',
      registroId: '00000000-0000-0000-0000-000000000000',
      usuarioId: null,
      dadosNovos: { emailMascarado: maskEmailForAudit(email) },
      motivo: 'Falha de autenticação no login',
      ip,
      userAgent,
      bestEffort: true,
    })
    redirect(`/login?error=${encodeURIComponent(error?.message || 'Credenciais inválidas')}`)
  }

  await registrarAuditoria({
    categoria: 'autenticacao',
    acao: 'insert',
    tabela: 'auth_session',
    registroId: data.user.id,
    usuarioId: data.user.id,
    dadosNovos: { emailMascarado: maskEmailForAudit(data.user.email ?? email) },
    motivo: 'Login realizado com sucesso',
    ip,
    userAgent,
    bestEffort: true,
  })

  const cookieStore = await cookies()
  cookieStore.set(INACTIVITY_COOKIE_NAME, String(Date.now()), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
  })

  revalidatePath('/', 'layout')
  redirect('/')
}

export async function logout() {
  const headersList = await headers()
  const ip = headersList.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1'
  const userAgent = headersList.get('user-agent')
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }))
  await supabase.auth.signOut()
  if (user?.id) {
    await registrarAuditoria({
      categoria: 'autenticacao',
      acao: 'delete',
      tabela: 'auth_session',
      registroId: user.id,
      usuarioId: user.id,
      motivo: 'Logout manual',
      ip,
      userAgent,
      bestEffort: true,
    })
  }
  const cookieStore = await cookies()
  cookieStore.delete(INACTIVITY_COOKIE_NAME)
  redirect('/login')
}
