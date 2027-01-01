'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { cookies, headers } from 'next/headers'
import { rateLimit } from '@/lib/rateLimit'
import { INACTIVITY_COOKIE_NAME } from '@/lib/auth/inactivity'

export async function login(formData: FormData) {
  const headersList = await headers()
  const ip = headersList.get('x-forwarded-for') ?? '127.0.0.1'
  
  // Limita a 5 tentativas de login por IP a cada 60 segundos
  if (!rateLimit(ip + '_login', 5, 60 * 1000)) {
    redirect('/login?error=Muitas tentativas. Tente novamente mais tarde.')
  }

  const supabase = await createClient()

  const email = (formData.get('email') as string)?.trim().toLowerCase()
  const password = formData.get('password') as string

  const { error } = await supabase.auth.signInWithPassword({ email, password })

  if (error) {
    redirect(`/login?error=${encodeURIComponent(error.message)}`)
  }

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
  const supabase = await createClient()
  await supabase.auth.signOut()
  const cookieStore = await cookies()
  cookieStore.delete(INACTIVITY_COOKIE_NAME)
  redirect('/login')
}
