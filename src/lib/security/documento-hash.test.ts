import { describe, it, expect } from 'vitest';
import {
  canonicalizeJson,
  computeDocumentSignature,
  verifyDocumentSignature,
  isSafeDocumentHashFormat,
  maskPersonNameForValidation,
} from './documento-hash';

const SECRET = 'test-secret-key-for-hmac-32-chars!!';

describe('documento-hash', () => {
  it('canonicaliza JSON de forma determinística independente da ordem das chaves', () => {
    const a = { b: 2, a: 1, nested: { z: true, x: undefined, y: new Date('2027-01-01T00:00:00.000Z') } };
    const b = { nested: { y: '2027-01-01T00:00:00.000Z', z: true }, a: 1, b: 2 };
    expect(canonicalizeJson(a)).toBe(canonicalizeJson(b));
  });

  it('assina e verifica documento v2 válido', () => {
    const snapshot = { alunoNome: 'Maria Souza', mediaFinal: 8.5 };
    const hash = computeDocumentSignature({
      unidadeId: 'un-1',
      pessoaId: 'p-1',
      tipo: 'boletim',
      nonce: 'abc123',
      payloadSnapshot: snapshot,
      secret: SECRET,
    });

    expect(isSafeDocumentHashFormat(hash)).toBe(true);
    expect(
      verifyDocumentSignature({
        hashVerificacao: hash,
        unidadeId: 'un-1',
        pessoaId: 'p-1',
        tipo: 'boletim',
        nonce: 'abc123',
        signatureVersion: 2,
        payloadSnapshot: snapshot,
        secret: SECRET,
      })
    ).toEqual({ valid: true, legacy: false });
  });

  it('detecta adulteração de qualquer campo no snapshot', () => {
    const snapshot = { alunoNome: 'Maria Souza', mediaFinal: 8.5 };
    const hash = computeDocumentSignature({
      unidadeId: 'un-1',
      pessoaId: 'p-1',
      tipo: 'boletim',
      nonce: 'abc123',
      payloadSnapshot: snapshot,
      secret: SECRET,
    });

    expect(
      verifyDocumentSignature({
        hashVerificacao: hash,
        unidadeId: 'un-1',
        pessoaId: 'p-1',
        tipo: 'boletim',
        nonce: 'abc123',
        signatureVersion: 2,
        payloadSnapshot: { ...snapshot, mediaFinal: 9.0 },
        secret: SECRET,
      })
    ).toEqual({ valid: false, legacy: false, reason: 'hash_mismatch' });
  });

  it('falha quando documento v2 não possui snapshot ou nonce', () => {
    expect(
      verifyDocumentSignature({
        hashVerificacao: 'a'.repeat(64),
        unidadeId: 'un-1',
        pessoaId: 'p-1',
        tipo: 'boletim',
        nonce: null,
        signatureVersion: 2,
        payloadSnapshot: null,
        secret: SECRET,
      })
    ).toEqual({ valid: false, legacy: false, reason: 'missing_snapshot' });
  });

  it('mantém compatibilidade com documento legado v1', () => {
    expect(
      verifyDocumentSignature({
        hashVerificacao: 'b'.repeat(64),
        unidadeId: 'un-1',
        pessoaId: 'p-1',
        tipo: 'boletim',
        nonce: null,
        signatureVersion: 1,
        payloadSnapshot: null,
        secret: SECRET,
      })
    ).toEqual({ valid: true, legacy: true });
  });

  it('valida formato hexadecimal SHA-256/HMAC e mascara nomes', () => {
    expect(isSafeDocumentHashFormat('a'.repeat(64))).toBe(true);
    expect(isSafeDocumentHashFormat('a'.repeat(63))).toBe(false);
    expect(isSafeDocumentHashFormat('g'.repeat(64))).toBe(false);
    expect(isSafeDocumentHashFormat('../etc/passwd')).toBe(false);

    expect(maskPersonNameForValidation('João Pedro da Silva')).toBe('João P. S.');
    expect(maskPersonNameForValidation('Maria')).toBe('M***');
    expect(maskPersonNameForValidation('   ')).toBe('—');
  });
});
