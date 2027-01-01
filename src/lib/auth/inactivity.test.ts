import { describe, it, expect } from 'vitest';
import {
  INACTIVITY_TIMEOUT_MS,
  getRemainingInactivityMs,
  isSessionInactive,
  parseActivityTimestamp,
} from './inactivity';

describe('Controle de Inatividade (5 minutos)', () => {
  const NOW = 1_700_000_000_000;

  it('usa timeout padrão de 5 minutos', () => {
    expect(INACTIVITY_TIMEOUT_MS).toBe(300_000);
  });

  it('faz parsing seguro do timestamp de atividade', () => {
    expect(parseActivityTimestamp(String(NOW))).toBe(NOW);
    expect(parseActivityTimestamp(NOW + 0.9)).toBe(NOW);
    expect(parseActivityTimestamp(undefined)).toBeNull();
    expect(parseActivityTimestamp(null)).toBeNull();
    expect(parseActivityTimestamp('')).toBeNull();
    expect(parseActivityTimestamp('invalido')).toBeNull();
    expect(parseActivityTimestamp(-10)).toBeNull();
  });

  it('identifica corretamente sessão ativa vs inativa nos limites exatos', () => {
    expect(isSessionInactive(undefined, NOW)).toBe(false);
    expect(isSessionInactive('corrompido', NOW)).toBe(false);
    expect(isSessionInactive(NOW + 10_000, NOW)).toBe(false);

    expect(isSessionInactive(NOW - (INACTIVITY_TIMEOUT_MS - 1_000), NOW)).toBe(false); // 4m59s
    expect(isSessionInactive(NOW - INACTIVITY_TIMEOUT_MS, NOW)).toBe(true); // 5m00s
    expect(isSessionInactive(NOW - (INACTIVITY_TIMEOUT_MS + 1_000), NOW)).toBe(true); // 5m01s
  });

  it('calcula tempo restante sem retornar valores negativos', () => {
    expect(getRemainingInactivityMs(NOW, NOW)).toBe(300_000);
    expect(getRemainingInactivityMs(NOW - 240_000, NOW)).toBe(60_000);
    expect(getRemainingInactivityMs(NOW - 350_000, NOW)).toBe(0);
    expect(getRemainingInactivityMs(NOW + 5_000, NOW)).toBe(300_000);
  });
});
