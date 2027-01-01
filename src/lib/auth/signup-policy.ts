import { sanitizeEmail } from '@/lib/security/sanitize';

export const MENSAGEM_ERRO_VINCULO_GENERICA =
  'Não foi possível concluir o vínculo. Verifique se o e-mail informado é exatamente o mesmo cadastrado na secretaria ou procure a escola.';

export const MENSAGEM_CONTA_JA_EXISTE_GENERICA =
  'Não foi possível concluir o cadastro. Se você já possui acesso, utilize a opção "Esqueceu a senha?" na tela de login.';

export function emailMatchesRegisteredContacts(
  inputEmail: string,
  registeredEmails: Array<string | null | undefined>
): boolean {
  const normalizedInput = sanitizeEmail(inputEmail);
  if (!normalizedInput) return false;

  return registeredEmails.some((value) => {
    if (!value) return false;
    return sanitizeEmail(value) === normalizedInput;
  });
}

export function canLinkExistingPessoa(params: {
  situacao: string | null | undefined;
  inputEmail: string;
  registeredEmails: Array<string | null | undefined>;
}): { allowed: boolean; reason?: 'suspended' | 'email_mismatch' } {
  if (params.situacao === 'suspenso') {
    return { allowed: false, reason: 'suspended' };
  }

  if (!emailMatchesRegisteredContacts(params.inputEmail, params.registeredEmails)) {
    return { allowed: false, reason: 'email_mismatch' };
  }

  return { allowed: true };
}
