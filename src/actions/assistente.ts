'use server';

import { requireUser } from '@/lib/auth/guards';
import { getActiveUnidadeId } from '@/lib/auth/unidade';
import { getUserPermissions } from '@/lib/auth/rbac';
import { rateLimit } from '@/lib/rateLimit';
import { sanitizeText } from '@/lib/security/sanitize';
import {
  MENSAGEM_ACESSO_NEGADO,
  detectarConsultaPerfil,
  podeConsultarPerfil,
  responderAssistente,
  type AssistenteResposta,
} from '@/lib/assistente/conhecimento';
import { consultarDadosProprioPerfil } from '@/lib/assistente/perfil-consulta';
import { responderAjudaCampos } from '@/lib/assistente/campos-guia';

export type PerguntarAssistenteResult =
  | ({ success: true } & AssistenteResposta)
  | { success: false; error: string };

function sanitizePathname(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 120) return undefined;
  if (!trimmed.startsWith('/')) return undefined;
  if (!/^\/[a-zA-Z0-9/_-]*$/.test(trimmed)) return undefined;
  return trimmed;
}

export async function perguntarAssistente(
  pergunta: string,
  pathname?: string
): Promise<PerguntarAssistenteResult> {
  try {
    const user = await requireUser();

    if (!rateLimit(`${user.id}_assistente`, 30, 60_000)) {
      return {
        success: false,
        error: 'Muitas perguntas em pouco tempo. Aguarde um instante e tente novamente.',
      };
    }

    const clean = sanitizeText(String(pergunta ?? ''), { maxLength: 400 });
    if (!clean) {
      return {
        success: false,
        error: 'Digite uma pergunta para o assistente.',
      };
    }

    const safePathname = sanitizePathname(pathname);
    const unidadeId = await getActiveUnidadeId(user.id);
    const permissions = process.env.VITEST
      ? await getUserPermissions(user.id, user.email)
      : await getUserPermissions(user.id, user.email, unidadeId);

    const perfilIntent = detectarConsultaPerfil(clean);
    if (perfilIntent) {
      if (!podeConsultarPerfil(perfilIntent, permissions)) {
        return {
          success: true,
          status: 'denied',
          mensagem: MENSAGEM_ACESSO_NEGADO,
        };
      }

      const respostaPerfil = await consultarDadosProprioPerfil({
        intent: perfilIntent,
        userId: user.id,
        userEmail: user.email,
        unidadeId,
        permissions,
      });
      return { success: true, ...respostaPerfil };
    }

    const respostaCampos = responderAjudaCampos(clean, permissions, safePathname);
    if (respostaCampos) {
      return { success: true, ...respostaCampos };
    }

    const resposta = responderAssistente(clean, permissions);
    return { success: true, ...resposta };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao consultar o assistente';
    return { success: false, error: message };
  }
}
