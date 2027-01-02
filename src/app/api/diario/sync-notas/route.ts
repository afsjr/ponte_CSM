import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requirePermission } from '@/lib/auth/guards';
import { rateLimitDistributed } from '@/lib/rateLimit';
import { assertSameOrigin } from '@/lib/security/origin';
import { salvarNotas } from '@/actions/diario';

const NotaItemSchema = z.object({
  matriculaId: z.string().uuid(),
  avaliacaoId: z.string().uuid(),
  valorNumerico: z.union([z.number(), z.string(), z.null()]),
  valorConceitual: z.string().max(500).nullable(),
  expectedUpdatedAt: z.string().max(64).nullable().optional(),
});

const SyncNotasPayloadSchema = z.object({
  batchId: z.string().min(8).max(128),
  turmaId: z.string().uuid(),
  disciplinaId: z.string().uuid(),
  docenteId: z.string().max(128).default(''),
  notas: z.array(NotaItemSchema).min(1).max(250),
});

export async function POST(request: Request) {
  const originCheck = assertSameOrigin(request, { requireJsonContentType: true });
  if (!originCheck.ok) {
    return NextResponse.json(
      { success: false, error: originCheck.error },
      { status: originCheck.status }
    );
  }

  let userId: string;
  try {
    const { user } = await requirePermission('canAccessPedagogico');
    userId = user.id;
  } catch {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await rateLimitDistributed(`${userId}_diario_sync`, 30, 60_000))) {
    return NextResponse.json(
      { success: false, error: 'Muitas sincronizações em pouco tempo.' },
      { status: 429 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: 'JSON inválido.' }, { status: 400 });
  }

  const parsed = SyncNotasPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: 'Payload de sincronização inválido.' },
      { status: 400 }
    );
  }

  const result = await salvarNotas(
    parsed.data.turmaId,
    parsed.data.disciplinaId,
    parsed.data.docenteId,
    parsed.data.notas,
    { idempotencyKey: parsed.data.batchId, skipRevalidate: true }
  );

  if (!result.success) {
    return NextResponse.json(result, { status: 400 });
  }

  return NextResponse.json(result, { status: 200 });
}
