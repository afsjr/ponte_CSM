import { describe, it, expect } from 'vitest';
import {
  canLinkExistingPessoa,
  emailMatchesRegisteredContacts,
  MENSAGEM_CONTA_JA_EXISTE_GENERICA,
  MENSAGEM_ERRO_VINCULO_GENERICA,
} from './signup-policy';

describe('signup-policy', () => {
  it('bloqueia quando o e-mail informado é diferente do cadastrado na secretaria', () => {
    expect(
      emailMatchesRegisteredContacts('atacante@evil.com', ['aluno@escola.com'])
    ).toBe(false);

    expect(
      canLinkExistingPessoa({
        situacao: 'ativo',
        inputEmail: 'atacante@evil.com',
        registeredEmails: ['aluno@escola.com'],
      })
    ).toEqual({ allowed: false, reason: 'email_mismatch' });
  });

  it('bloqueia quando a pessoa não possui e-mail cadastrado na secretaria', () => {
    expect(
      canLinkExistingPessoa({
        situacao: 'ativo',
        inputEmail: 'qualquer@escola.com',
        registeredEmails: [],
      })
    ).toEqual({ allowed: false, reason: 'email_mismatch' });

    expect(
      canLinkExistingPessoa({
        situacao: 'ativo',
        inputEmail: 'qualquer@escola.com',
        registeredEmails: [null, undefined, '   '],
      })
    ).toEqual({ allowed: false, reason: 'email_mismatch' });
  });

  it('bloqueia quando a pessoa está suspensa mesmo com e-mail idêntico', () => {
    expect(
      canLinkExistingPessoa({
        situacao: 'suspenso',
        inputEmail: 'aluno@escola.com',
        registeredEmails: ['aluno@escola.com'],
      })
    ).toEqual({ allowed: false, reason: 'suspended' });
  });

  it('permite quando o e-mail coincide exatamente (ignorando maiúsculas e espaços)', () => {
    expect(
      emailMatchesRegisteredContacts('  Aluno@Escola.COM ', ['secundario@escola.com', 'aluno@escola.com'])
    ).toBe(true);

    expect(
      canLinkExistingPessoa({
        situacao: 'ativo',
        inputEmail: '  Aluno@Escola.COM ',
        registeredEmails: ['aluno@escola.com'],
      })
    ).toEqual({ allowed: true });

    expect(MENSAGEM_ERRO_VINCULO_GENERICA).not.toContain('CPF');
    expect(MENSAGEM_CONTA_JA_EXISTE_GENERICA).not.toContain('CPF');
  });
});
