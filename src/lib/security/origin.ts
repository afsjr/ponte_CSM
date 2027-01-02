export type SameOriginCheckResult =
  | { ok: true }
  | { ok: false; status: 403 | 415; error: string };

function extractHost(urlValue: string | null): string | null {
  if (!urlValue) return null;
  try {
    return new URL(urlValue).host.toLowerCase();
  } catch {
    return null;
  }
}

export function assertSameOrigin(
  request: Request,
  options?: { requireJsonContentType?: boolean }
): SameOriginCheckResult {
  const secFetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return { ok: false, status: 403, error: 'Origem não permitida.' };
  }

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim().toLowerCase();
  const hostHeader = request.headers.get('host')?.split(',')[0]?.trim().toLowerCase();
  const requestHost = extractHost(request.url);
  const expectedHost = forwardedHost || hostHeader || requestHost;

  const origin = request.headers.get('origin');
  if (origin) {
    const originHost = extractHost(origin);
    if (!originHost || !expectedHost || originHost !== expectedHost) {
      return { ok: false, status: 403, error: 'Origem não permitida.' };
    }
  } else {
    const referer = request.headers.get('referer');
    if (referer) {
      const refererHost = extractHost(referer);
      if (!refererHost || !expectedHost || refererHost !== expectedHost) {
        return { ok: false, status: 403, error: 'Origem não permitida.' };
      }
    }
  }

  if (options?.requireJsonContentType) {
    const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.startsWith('application/json')) {
      return {
        ok: false,
        status: 415,
        error: 'Content-Type deve ser application/json.',
      };
    }
  }

  return { ok: true };
}

export function getClientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
}
