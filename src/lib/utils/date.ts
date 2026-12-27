/**
 * Formata datas puras (YYYY-MM-DD ou Date armazenada em UTC 00:00) no padrão pt-BR
 * sem deslocar -1 dia em fusos negativos como America/Sao_Paulo (UTC-3).
 */
export function formatDateOnlyBR(value: string | Date | null | undefined): string {
  if (!value) return '—';
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

/**
 * Converte YYYY-MM-DD para Date ao meio-dia UTC, evitando virada de dia em qualquer fuso.
 */
export function parseDateOnlyInput(value: string): Date {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}T12:00:00Z`);
  }
  return new Date(trimmed);
}
