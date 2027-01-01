export const INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutos
export const INACTIVITY_WARNING_MS = 60 * 1000; // Aviso nos últimos 60 segundos
export const INACTIVITY_KEEPALIVE_INTERVAL_MS = 60 * 1000; // Renovação server-side máx. 1x/min quando ativo
export const INACTIVITY_COOKIE_NAME = 'csm_last_activity';
export const INACTIVITY_STORAGE_KEY = 'csm:last_activity_at';
export const INACTIVITY_LOGOUT_EVENT_KEY = 'csm:logout_inatividade_at';

export function parseActivityTimestamp(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.floor(num);
}

/**
 * Retorna true somente quando há um timestamp válido no passado e
 * o tempo decorrido atingiu ou ultrapassou timeoutMs.
 * Cookie ausente/corrompido ou futuro retorna false para evitar logout falso na primeira navegação.
 */
export function isSessionInactive(
  lastActivityRaw: string | number | null | undefined,
  nowMs: number = Date.now(),
  timeoutMs: number = INACTIVITY_TIMEOUT_MS
): boolean {
  const ts = parseActivityTimestamp(lastActivityRaw);
  if (ts === null || ts > nowMs) return false;
  return nowMs - ts >= timeoutMs;
}

export function getRemainingInactivityMs(
  lastActivityMs: number,
  nowMs: number = Date.now(),
  timeoutMs: number = INACTIVITY_TIMEOUT_MS
): number {
  const elapsed = Math.max(0, nowMs - lastActivityMs);
  return Math.max(0, timeoutMs - elapsed);
}
