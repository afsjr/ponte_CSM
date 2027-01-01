import { describe, it, expect } from 'vitest';
import {
  buildDraftKey,
  deleteDraft,
  loadDraft,
  purgeExpiredDrafts,
  saveDraft,
} from './draft-store';

describe('Offline Draft Store (Zero-PII + isolamento por usuário)', () => {
  it('isola rascunhos entre usuários diferentes no mesmo dispositivo', async () => {
    const scope = 'notas:turma-1:disc-1:per-1';
    expect(buildDraftKey('prof-a', scope)).not.toBe(buildDraftKey('prof-b', scope));

    await saveDraft('prof-a', scope, { 'mat-1::av-1': { valor: 8.5 } }, 60_000, 1000);
    await saveDraft('prof-b', scope, { 'mat-1::av-1': { valor: 6.0 } }, 60_000, 1000);

    const a = await loadDraft<{ 'mat-1::av-1': { valor: number } }>('prof-a', scope, 2000);
    const b = await loadDraft<{ 'mat-1::av-1': { valor: number } }>('prof-b', scope, 2000);
    const c = await loadDraft('prof-c', scope, 2000);

    expect(a?.payload['mat-1::av-1'].valor).toBe(8.5);
    expect(b?.payload['mat-1::av-1'].valor).toBe(6.0);
    expect(c).toBeNull();

    await deleteDraft('prof-a', scope);
    expect(await loadDraft('prof-a', scope, 2000)).toBeNull();
    expect((await loadDraft<{ 'mat-1::av-1': { valor: number } }>('prof-b', scope, 2000))?.payload['mat-1::av-1'].valor).toBe(6.0);
    await deleteDraft('prof-b', scope);
  });

  it('expira rascunhos após TTL e limpa via purgeExpiredDrafts', async () => {
    await saveDraft('prof-x', 'freq:t1:d1:2027-01-01', { aulasDadas: 2 }, 5_000, 10_000);
    await saveDraft('prof-x', 'freq:t1:d1:2027-01-02', { aulasDadas: 1 }, 60_000, 10_000);

    expect(await loadDraft('prof-x', 'freq:t1:d1:2027-01-01', 15_001)).toBeNull();
    const removed = await purgeExpiredDrafts(80_000);
    expect(removed).toBeGreaterThanOrEqual(1);
    expect(await loadDraft('prof-x', 'freq:t1:d1:2027-01-02', 80_000)).toBeNull();
  });

  it('ignora userId ou scope vazios', async () => {
    expect(await saveDraft('', 'scope', { a: 1 })).toBeNull();
    expect(await saveDraft('user', '   ', { a: 1 })).toBeNull();
    expect(await loadDraft('', 'scope')).toBeNull();
  });
});
