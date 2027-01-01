import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { sanitizeInternalRedirect } from '@/lib/auth/redirect'
import { INACTIVITY_COOKIE_NAME } from '@/lib/auth/inactivity'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const safeNext = sanitizeInternalRedirect(searchParams.get('next'), origin)

  if (code) {
    const response = NextResponse.redirect(new URL(safeNext, origin))

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() { return request.cookies.getAll() },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              response.cookies.set({ name, value, ...options })
            })
          },
        },
      }
    )

    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      response.cookies.set({
        name: INACTIVITY_COOKIE_NAME,
        value: String(Date.now()),
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: process.env.NODE_ENV === 'production',
      })
      return response
    }
  }

  return NextResponse.redirect(new URL('/login?error=auth_code_exchange_failed', origin))
}
