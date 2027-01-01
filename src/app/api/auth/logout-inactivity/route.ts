import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { INACTIVITY_COOKIE_NAME } from '@/lib/auth/inactivity';

export async function POST() {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const res = NextResponse.json({ ok: true }, { status: 200 });
  res.cookies.delete(INACTIVITY_COOKIE_NAME);
  return res;
}
