import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { INACTIVITY_COOKIE_NAME } from '@/lib/auth/inactivity';
import { assertSameOrigin, getClientIp } from '@/lib/security/origin';
import { rateLimitDistributed } from '@/lib/rateLimit';

export async function POST(request: Request) {
  const originCheck = assertSameOrigin(request);
  if (!originCheck.ok) {
    return NextResponse.json({ ok: false, error: originCheck.error }, { status: originCheck.status });
  }

  const ip = getClientIp(request);
  if (!(await rateLimitDistributed(`${ip}_logout_inactivity`, 30, 60_000))) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  const supabase = await createClient();
  await supabase.auth.signOut();

  const res = NextResponse.json({ ok: true }, { status: 200 });
  res.cookies.delete(INACTIVITY_COOKIE_NAME);
  return res;
}
