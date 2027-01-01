import { describe, it, expect } from 'vitest';
import {
  GENESIS_HASH,
  computeAuditChainHash,
  redactSensitiveAuditData,
  verifyAuditChain,
  maskEmailForAudit,
  hashIpAddress,
  type AuditChainEntry,
} from './audit-trail';

const SECRET = 'test-audit-hmac-secret-32-chars!!';

function makeEntry(
  id: string,
  prev: string,
  createdAtIso: string,
  motivo: string
): AuditChainEntry {
  const base = {
    unidadeId: 'un-1',
    usuarioId: 'u-1',
    acao: 'update',
    categoria: 'operacao',
    tabela: 'dados_funcionario',
    registroId: 'reg-1',
    dadosAntigos: { salario: '[REDACTED]' },
    dadosNovos: { cargo: 'Professor' },
    motivo,
    hashAnterior: prev,
    createdAtIso,
  };
  return {
    id,
    unidadeId: base.unidadeId,
    usuarioId: base.usuarioId,
    acao: base.acao,
    categoria: base.categoria,
    tabela: base.tabela,
    registroId: base.registroId,
    dadosAntigos: base.dadosAntigos,
    dadosNovos: base.dadosNovos,
    motivo: base.motivo,
    hashAnterior: prev,
    hashAtual: computeAuditChainHash({ ...base, secret: SECRET }),
    createdAt: new Date(createdAtIso),
  };
}

describe('audit-trail', () => {
  it('redige campos sensíveis recursivamente e mascara CPF', () => {
    const redacted = redactSensitiveAuditData({
      nome: 'Ana Silva',
      cpf: '123.456.789-01',
      salario: 500000,
      banco: '001',
      agencia: '1234',
      contaCorrente: '99999-0',
      chavePix: 'ana@escola.com',
      tipoChavePix: 'email',
      pisPasep: '123456',
      ctps: '789',
      nested: {
        senhaPortalHash: 'hash123',
        responsavelCpf: '987.654.321-09',
        cargo: 'Docente',
      },
    });

    expect(redacted).toEqual({
      nome: 'Ana Silva',
      cpf: '***.456.789-**',
      salario: '[REDACTED]',
      banco: '[REDACTED]',
      agencia: '[REDACTED]',
      contaCorrente: '[REDACTED]',
      chavePix: '[REDACTED]',
      tipoChavePix: '[REDACTED]',
      pisPasep: '[REDACTED]',
      ctps: '[REDACTED]',
      nested: {
        senhaPortalHash: '[REDACTED]',
        responsavelCpf: '***.654.321-**',
        cargo: 'Docente',
      },
    });
  });

  it('valida cadeia íntegra ignorando registros legados sem hash', () => {
    const legacy: AuditChainEntry = {
      id: 'leg-1',
      unidadeId: 'un-1',
      usuarioId: 'u-1',
      acao: 'insert',
      categoria: 'operacao',
      tabela: 'pessoa',
      registroId: 'p-1',
      dadosAntigos: null,
      dadosNovos: null,
      motivo: 'Legado',
      hashAnterior: null,
      hashAtual: null,
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
    };
    const e1 = makeEntry('e-1', GENESIS_HASH, '2027-01-01T10:00:00.000Z', 'Evento 1');
    const e2 = makeEntry('e-2', e1.hashAtual!, '2027-01-01T10:01:00.000Z', 'Evento 2');

    expect(verifyAuditChain([legacy, e1, e2], SECRET)).toEqual({
      intact: true,
      checkedCount: 2,
      legacyCount: 1,
    });
  });

  it('detecta adulteração de linha no meio da cadeia', () => {
    const e1 = makeEntry('e-1', GENESIS_HASH, '2027-01-01T10:00:00.000Z', 'Original');
    const e2 = makeEntry('e-2', e1.hashAtual!, '2027-01-01T10:01:00.000Z', 'Evento 2');
    const tampered = { ...e1, motivo: 'Adulterado' };

    expect(verifyAuditChain([tampered, e2], SECRET)).toMatchObject({
      intact: false,
      brokenAtId: 'e-1',
      reason: 'hash_mismatch',
    });
  });

  it('detecta remoção de linha no meio da cadeia (broken_link)', () => {
    const e1 = makeEntry('e-1', GENESIS_HASH, '2027-01-01T10:00:00.000Z', 'Evento 1');
    const e2 = makeEntry('e-2', e1.hashAtual!, '2027-01-01T10:01:00.000Z', 'Evento 2');
    const e3 = makeEntry('e-3', e2.hashAtual!, '2027-01-01T10:02:00.000Z', 'Evento 3');

    expect(verifyAuditChain([e1, e3], SECRET)).toMatchObject({
      intact: false,
      brokenAtId: 'e-3',
      reason: 'broken_link',
    });
  });

  it('gera hash HMAC para IP e mascara e-mail', () => {
    expect(hashIpAddress('189.10.20.30, 10.0.0.1', SECRET)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashIpAddress('', SECRET)).toBeNull();
    expect(maskEmailForAudit('Maria@Escola.COM')).toBe('ma***@escola.com');
    expect(maskEmailForAudit('a@escola.com')).toBe('a***@escola.com');
  });
});
