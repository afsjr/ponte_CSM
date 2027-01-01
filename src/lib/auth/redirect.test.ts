import { describe, it, expect } from 'vitest';
import { sanitizeInternalRedirect } from './redirect';

const ORIGIN = 'https://ponte-csm.vercel.app';

describe('sanitizeInternalRedirect', () => {
  it('permite caminhos internos legítimos com query e hash', () => {
    expect(sanitizeInternalRedirect('/pedagogico?tab=diario#topo', ORIGIN)).toBe(
      '/pedagogico?tab=diario#topo'
    );
    expect(sanitizeInternalRedirect('/atualizar-senha', ORIGIN)).toBe('/atualizar-senha');
    expect(sanitizeInternalRedirect('/', ORIGIN)).toBe('/');
  });

  it('bloqueia payloads de open redirect e retorna /', () => {
    const payloads = [
      null,
      undefined,
      '',
      '   ',
      '@evil.com',
      '/@evil.com',
      '//evil.com',
      '//evil.com/login',
      '/\\evil.com',
      'https://evil.com',
      'http://evil.com/pedagogico',
      'javascript:alert(1)',
      '/login\r\nSet-Cookie: a=b',
      'evil.com/path',
    ];

    for (const payload of payloads) {
      expect(sanitizeInternalRedirect(payload, ORIGIN)).toBe('/');
    }
  });
});
