import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { INACTIVITY_COOKIE_NAME, isSessionInactive } from '@/lib/auth/inactivity';
import { assertSameOrigin, getClientIp } from '@/lib/security/origin';
import { rateLimitDistributed } from '@/lib/rateLimit';

export async function POST(request: Request) {
  const originCheck = assertSameOrigin(request);
  if (!originCheck.ok) {
    return NextResponse.json({ ok: false, error: originCheck.error }, { status: originCheck.status });
  }

  const ip = getClientIp(request);
  if (!(await rateLimitDistributed(`${ip}_keepalive`, 60, 60_000))) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  const cookieStore = await cookies();
  const lastActivity = cookieStore.get(INACTIVITY_COOKIE_NAME)?.value;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const res = NextResponse.json({ ok: false, expired: true }, { status: 401 });
    res.cookies.delete(INACTIVITY_COOKIE_NAME);
    return res;
  }

  const now = Date.now();
  if (isSessionInactive(lastActivity, now)) {
    await supabase.auth.signOut();
    const res = NextResponse.json({ ok: false, expired: true }, { status: 401 });
    res.cookies.delete(INACTIVITY_COOKIE_NAME);
    return res;
  }

  const res = NextResponse.json({ ok: true }, { status: 200 });
  res.cookies.set(INACTIVITY_COOKIE_NAME, String(now), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
  });
  return res;
}
