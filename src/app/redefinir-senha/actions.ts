'use server'

import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { rateLimitDistributed } from '@/lib/rateLimit'
import { sanitizeEmail } from '@/lib/security/sanitize'
import { registrarAuditoria } from '@/actions/audit'
import { maskEmailForAudit } from '@/lib/security/audit-trail'

function resolveSafeSiteOrigin(hostHeader: string | null): string {
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (envUrl) {
    try {
      const parsed = new URL(envUrl)
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && parsed.hostname === 'localhost')) {
        return parsed.origin
      }
    } catch {
      // ignora URL inválida e cai para allowlist
    }
  }

  const host = hostHeader?.split(',')[0]?.trim().toLowerCase() ?? ''
  const hostname = host.split(':')[0] ?? ''
  const isAllowed =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.vercel.app')

  if (isAllowed && /^[a-z0-9.:-]+$/i.test(host)) {
    const protocol = hostname === 'localhost' || hostname === '127.0.0.1' ? 'http' : 'https'
    return `${protocol}://${host}`
  }

  return 'http://localhost:3000'
}

export async function sendResetLink(formData: FormData) {
  const headersList = await headers()
  const ip = headersList.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '127.0.0.1'
  const userAgent = headersList.get('user-agent')
  const email = sanitizeEmail(String(formData.get('email') || ''))

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect('/redefinir-senha?error=' + encodeURIComponent('Informe um e-mail válido.'))
  }

  const ipOk = await rateLimitDistributed(`${ip}_reset_ip`, 5, 15 * 60 * 1000)
  const emailOk = await rateLimitDistributed(`${email}_reset_email`, 3, 15 * 60 * 1000)
  if (!ipOk || !emailOk) {
    redirect('/redefinir-senha?error=' + encodeURIComponent('Muitas solicitações. Aguarde alguns minutos.'))
  }

  const origin = resolveSafeSiteOrigin(headersList.get('x-forwarded-host') ?? headersList.get('host'))
  const supabase = await createClient()

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/atualizar-senha`,
  })

  if (error) {
    console.error('Erro ao solicitar reset de senha:', error.message)
  }

  await registrarAuditoria({
    categoria: 'autenticacao',
    acao: 'insert',
    tabela: 'auth_password_reset',
    registroId: '00000000-0000-0000-0000-000000000000',
    usuarioId: null,
    dadosNovos: { emailMascarado: maskEmailForAudit(email) },
    motivo: 'Solicitação de link de redefinição de senha',
    ip,
    userAgent,
    bestEffort: true,
  })

  // Sempre retorna sucesso genérico para evitar enumeração de e-mails cadastrados
  redirect('/redefinir-senha?success=true')
}
