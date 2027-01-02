import { describe, it, expect } from 'vitest';
import { assertSameOrigin } from './origin';

describe('assertSameOrigin', () => {
  it('permite requisição same-origin válida com JSON', () => {
    const req = new Request('https://ponte-csm.vercel.app/api/diario/sync-notas', {
      method: 'POST',
      headers: {
        host: 'ponte-csm.vercel.app',
        origin: 'https://ponte-csm.vercel.app',
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json; charset=utf-8',
      },
      body: '{}',
    });

    expect(assertSameOrigin(req, { requireJsonContentType: true })).toEqual({ ok: true });
  });

  it('bloqueia origin externo e sec-fetch-site cross-site', () => {
    const reqOrigin = new Request('https://ponte-csm.vercel.app/api/auth/keepalive', {
      method: 'POST',
      headers: {
        host: 'ponte-csm.vercel.app',
        origin: 'https://evil.com',
      },
    });
    expect(assertSameOrigin(reqOrigin)).toMatchObject({ ok: false, status: 403 });

    const reqCross = new Request('https://ponte-csm.vercel.app/api/auth/logout-inactivity', {
      method: 'POST',
      headers: {
        host: 'ponte-csm.vercel.app',
        'sec-fetch-site': 'cross-site',
      },
    });
    expect(assertSameOrigin(reqCross)).toMatchObject({ ok: false, status: 403 });
  });

  it('bloqueia referer externo quando origin está ausente', () => {
    const req = new Request('https://ponte-csm.vercel.app/api/auth/logout-inactivity', {
      method: 'POST',
      headers: {
        host: 'ponte-csm.vercel.app',
        referer: 'https://phishing.example/form',
      },
    });
    expect(assertSameOrigin(req)).toMatchObject({ ok: false, status: 403 });
  });

  it('retorna 415 quando Content-Type não é application/json', () => {
    const req = new Request('https://ponte-csm.vercel.app/api/diario/sync-notas', {
      method: 'POST',
      headers: {
        host: 'ponte-csm.vercel.app',
        origin: 'https://ponte-csm.vercel.app',
        'content-type': 'text/plain',
      },
      body: '{}',
    });
    expect(assertSameOrigin(req, { requireJsonContentType: true })).toMatchObject({
      ok: false,
      status: 415,
    });
  });
});
