export function sanitizeInternalRedirect(
  rawNext: string | null | undefined,
  origin: string
): string {
  if (!rawNext) return '/';

  const trimmed = rawNext.trim();
  if (!trimmed) return '/';

  // Rejeita caracteres de controle / quebra de linha
  if (/[\r\n\t\0]/.test(trimmed)) return '/';

  // Precisa ser caminho relativo interno começando com exatamente uma "/"
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/';
  }

  // Rejeita "@" no pathname (evita payloads do tipo /@evil.com ou bypass de parser)
  const pathnamePart = trimmed.split(/[?#]/, 1)[0] ?? '';
  if (pathnamePart.includes('@')) {
    return '/';
  }

  try {
    const targetUrl = new URL(trimmed, origin);
    const originUrl = new URL(origin);

    if (targetUrl.origin !== originUrl.origin || !targetUrl.pathname.startsWith('/')) {
      return '/';
    }

    return `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`;
  } catch {
    return '/';
  }
}
