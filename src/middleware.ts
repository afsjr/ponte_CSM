import { type NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

const PROTECTED_ROUTES = [
  '/secretaria',
  '/pedagogico',
  '/aee',
  '/cadastros',
  '/configuracoes',
  '/financeiro',
  '/rh',
  '/responsavel',
  '/aluno',
]

export async function middleware(request: NextRequest) {
  // Server Actions já validam sessão e RBAC via requireUser()/requirePermission();
  // evitar chamada extra de rede ao Auth no middleware para cada POST de action.
  if (request.headers.has('next-action')) {
    return NextResponse.next({ request })
  }

  const { pathname } = request.nextUrl
  const isAuthPage = pathname === '/login' || pathname === '/signup'
  const isProtectedRoute =
    pathname === '/' ||
    pathname === '/dashboard' ||
    PROTECTED_ROUTES.some(route => pathname.startsWith(route))

  if (!isAuthPage && !isProtectedRoute) {
    return NextResponse.next({ request })
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // Redirect authenticated users away from auth pages
  if (user && isAuthPage) {
    return NextResponse.redirect(new URL('/', request.url))
  }

  // Protect dashboard and internal routes
  if (!user && isProtectedRoute) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
