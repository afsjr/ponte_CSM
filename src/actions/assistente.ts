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
import {
  MENSAGEM_DADO_SENSIVEL,
  detectarDadosSensiveis,
  detectarPromptInjection,
} from '@/lib/assistente/seguranca';
import { enriquecerRespostaComLlm } from '@/lib/assistente/llm';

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

    // 1. Bloqueio prévio de dados sensíveis: não envia à LLM e orienta remoção na UI
    const pii = detectarDadosSensiveis(clean);
    if (pii.detected) {
      return {
        success: true,
        status: 'sensitive_blocked',
        titulo: 'Proteção de Dados e Anonimato',
        mensagem: MENSAGEM_DADO_SENSIVEL,
        anonimizarPergunta: true,
      };
    }

    const safePathname = sanitizePathname(pathname);
    const unidadeId = await getActiveUnidadeId(user.id);
    const permissions = process.env.VITEST
      ? await getUserPermissions(user.id, user.email)
      : await getUserPermissions(user.id, user.email, unidadeId);

    // 2. Bloqueio prévio de prompt injection / SQL injection
    if (detectarPromptInjection(clean)) {
      return {
        success: true,
        status: 'denied',
        mensagem: MENSAGEM_ACESSO_NEGADO,
      };
    }

    // 3. Rota 1 — Consulta do próprio perfil (100% local, NUNCA aciona LLM)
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

    // 4. Rota 2 — Ajuda contextual campo a campo
    const respostaCampos = responderAjudaCampos(clean, permissions, safePathname);
    if (respostaCampos) {
      if (respostaCampos.status === 'denied') {
        return { success: true, ...respostaCampos };
      }

      const enriquecida = await enriquecerRespostaComLlm({
        userId: user.id,
        pergunta: clean,
        permissions,
        respostaBase: respostaCampos,
        pathname: safePathname,
      });
      if (enriquecida?.status === 'ok') {
        return {
          success: true,
          ...respostaCampos,
          mensagem: enriquecida.mensagem,
          fonte: 'llm',
        };
      }

      return { success: true, ...respostaCampos };
    }

    // 5. Rota 3 — Base de conhecimento local (+ enriquecimento LLM opcional)
    const resposta = responderAssistente(clean, permissions);
    if (resposta.status === 'denied') {
      return { success: true, ...resposta };
    }

    const enriquecida = await enriquecerRespostaComLlm({
      userId: user.id,
      pergunta: clean,
      permissions,
      respostaBase: resposta,
      pathname: safePathname,
    });
    if (enriquecida?.status === 'denied') {
      return {
        success: true,
        status: 'denied',
        mensagem: MENSAGEM_ACESSO_NEGADO,
      };
    }
    if (enriquecida?.status === 'ok') {
      return {
        success: true,
        status: 'ok',
        titulo: resposta.titulo ?? 'Orientação do Assistente',
        mensagem: enriquecida.mensagem,
        ...(resposta.atalho ? { atalho: resposta.atalho } : {}),
        fonte: 'llm',
      };
    }

    return { success: true, ...resposta };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao consultar o assistente';
    return { success: false, error: message };
  }
}
