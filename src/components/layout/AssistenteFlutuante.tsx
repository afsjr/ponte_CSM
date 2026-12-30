'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LucideBot,
  LucideX,
  LucideSend,
  LucideShieldAlert,
  LucideTrash2,
  LucideArrowRight,
  LucideLoader2,
  LucideHelpCircle,
  LucideEyeOff,
} from 'lucide-react';
import { perguntarAssistente } from '@/actions/assistente';
import type { AssistenteSugestao } from '@/lib/assistente/conhecimento';
import {
  resolverContextoRota,
  type MapaSugestoesContextuais,
} from '@/lib/assistente/campos-guia';

const STORAGE_KEY_OCULTO = 'csm:assistente:oculto';

type MensagemChat =
  | { id: string; autor: 'usuario'; texto: string; anonimizada?: boolean }
  | {
      id: string;
      autor: 'assistente';
      status: 'ok' | 'denied' | 'fallback' | 'error' | 'sensitive_blocked';
      titulo?: string;
      texto: string;
      atalho?: { href: string; label: string };
      fonte?: 'local' | 'llm';
    };

export function AssistenteFlutuante({
  perfilLabel,
  sugestoes,
  sugestoesPorRota = {},
}: {
  perfilLabel: string;
  sugestoes: AssistenteSugestao[];
  sugestoesPorRota?: MapaSugestoesContextuais;
}) {
  const pathname = usePathname();
  const contextoTela = resolverContextoRota(pathname, sugestoesPorRota);
  const [aberto, setAberto] = useState(false);
  const [oculto, setOculto] = useState(false);
  const [input, setInput] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [mensagens, setMensagens] = useState<MensagemChat[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY_OCULTO) === '1') {
        setOculto(true);
      }
    } catch {
      // Ignora erro de acesso ao localStorage (ex.: aba privada restrita)
    }
  }, []);

  useEffect(() => {
    if (aberto && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [aberto, mensagens, enviando]);

  function ocultarBotao() {
    setAberto(false);
    setOculto(true);
    try {
      window.localStorage.setItem(STORAGE_KEY_OCULTO, '1');
    } catch {
      // Ignora falha de persistência
    }
  }

  function reexibirEAbrir() {
    setOculto(false);
    setAberto(true);
    try {
      window.localStorage.removeItem(STORAGE_KEY_OCULTO);
    } catch {
      // Ignora falha de persistência
    }
  }

  async function enviarPergunta(textoBruto: string) {
    const pergunta = textoBruto.trim();
    if (!pergunta || enviando) return;

    const userMsgId = `u-${Date.now()}`;
    setMensagens((prev) => [...prev, { id: userMsgId, autor: 'usuario', texto: pergunta }]);
    setInput('');
    setEnviando(true);

    try {
      const res = await perguntarAssistente(pergunta, pathname ?? undefined);
      const botMsgId = `a-${Date.now()}`;

      if (!res.success) {
        setMensagens((prev) => [
          ...prev,
          { id: botMsgId, autor: 'assistente', status: 'error', texto: res.error },
        ]);
      } else {
        setMensagens((prev) => {
          const atualizadas = res.anonimizarPergunta
            ? prev.map((m) =>
                m.id === userMsgId && m.autor === 'usuario'
                  ? {
                      ...m,
                      texto: 'Mensagem removida para preservar seu anonimato.',
                      anonimizada: true,
                    }
                  : m
              )
            : prev;

          return [
            ...atualizadas,
            {
              id: botMsgId,
              autor: 'assistente',
              status: res.status,
              titulo: res.titulo,
              texto: res.mensagem,
              atalho: res.atalho,
              fonte: res.fonte,
            },
          ];
        });
      }
    } catch {
      setMensagens((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          autor: 'assistente',
          status: 'error',
          texto: 'Não foi possível responder agora. Tente novamente.',
        },
      ]);
    } finally {
      setEnviando(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void enviarPergunta(input);
  }

  function limparConversa() {
    setMensagens([]);
  }

  if (oculto) {
    return (
      <div className="fixed right-0 bottom-5 z-40 print:hidden">
        <button
          type="button"
          onClick={reexibirEAbrir}
          title="Mostrar assistente de ajuda"
          aria-label="Mostrar assistente de ajuda"
          className="flex items-center justify-center pl-2 pr-1.5 py-2.5 rounded-l-xl bg-white/95 dark:bg-slate-900/95 border border-r-0 border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-[var(--color-csm-red)] dark:hover:text-red-400 hover:border-[var(--color-csm-red)]/50 shadow-md transition-colors"
        >
          <LucideHelpCircle size={16} />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-5 right-5 z-40 print:hidden">
      {aberto && (
        <section
          aria-label="Assistente Ponte CSM"
          className="mb-3 w-[360px] max-w-[calc(100vw-2rem)] h-[520px] max-h-[80vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        >
          {/* Cabeçalho */}
          <header className="flex items-center justify-between gap-2 px-4 py-3 bg-slate-900 text-white border-b-2 border-[var(--color-csm-red)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[var(--color-csm-red)] flex items-center justify-center shrink-0">
                <LucideBot size={18} />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold leading-tight truncate">Assistente Ponte CSM</h2>
                <span className="inline-block text-[11px] text-slate-300 truncate">
                  Perfil: {perfilLabel}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {mensagens.length > 0 && (
                <button
                  type="button"
                  onClick={limparConversa}
                  title="Limpar conversa"
                  aria-label="Limpar conversa"
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  <LucideTrash2 size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={ocultarBotao}
                title="Ocultar botão de ajuda"
                aria-label="Ocultar botão de ajuda"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <LucideEyeOff size={16} />
              </button>
              <button
                type="button"
                onClick={() => setAberto(false)}
                title="Fechar assistente"
                aria-label="Fechar assistente"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <LucideX size={18} />
              </button>
            </div>
          </header>

          {/* Faixa contextual da tela atual */}
          {contextoTela && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-100 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px]">
              <span className="text-slate-600 dark:text-slate-300 truncate">
                Tela atual: <strong>{contextoTela.telaLabel}</strong>
              </span>
              <button
                type="button"
                disabled={enviando}
                onClick={() => void enviarPergunta('Como preencher os campos desta tela?')}
                className="shrink-0 px-2.5 py-1 rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-[var(--color-csm-red)] dark:text-red-400 font-semibold hover:border-[var(--color-csm-red)] transition-colors disabled:opacity-50"
              >
                Ajuda nos campos de {contextoTela.telaLabel}
              </button>
            </div>
          )}

          {/* Mensagens */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50 dark:bg-slate-950/60">
            <div className="rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 text-sm text-slate-700 dark:text-slate-200 shadow-sm">
              <p className="font-medium text-slate-900 dark:text-white mb-1">
                Olá! Como posso ajudar?
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Tiro dúvidas de uso, explico como preencher os campos desta tela e consulto dados do
                seu próprio perfil conforme as permissões de <strong>{perfilLabel}</strong>.
              </p>
            </div>

            {mensagens.length === 0 && contextoTela && contextoTela.sugestoes.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-1">
                  Campos desta tela
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {contextoTela.sugestoes.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      disabled={enviando}
                      onClick={() => void enviarPergunta(s.pergunta)}
                      className="text-left text-xs px-3 py-1.5 rounded-full border border-[var(--color-csm-red)]/30 dark:border-red-500/30 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[var(--color-csm-red)] hover:text-[var(--color-csm-red)] dark:hover:text-red-400 transition-colors disabled:opacity-50"
                    >
                      {s.pergunta}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mensagens.length === 0 && sugestoes.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-1">
                  Sugestões rápidas
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {sugestoes.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      disabled={enviando}
                      onClick={() => void enviarPergunta(s.pergunta)}
                      className="text-left text-xs px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[var(--color-csm-red)] hover:text-[var(--color-csm-red)] dark:hover:text-red-400 transition-colors disabled:opacity-50"
                    >
                      {s.pergunta}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mensagens.map((msg) => {
              if (msg.autor === 'usuario') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div
                      className={
                        msg.anonimizada
                          ? 'max-w-[85%] rounded-2xl rounded-br-sm px-3.5 py-2 text-xs italic bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700'
                          : 'max-w-[85%] rounded-2xl rounded-br-sm px-3.5 py-2 text-sm bg-[var(--color-csm-red)] text-white shadow-sm'
                      }
                    >
                      {msg.texto}
                    </div>
                  </div>
                );
              }

              if (msg.status === 'sensitive_blocked') {
                return (
                  <div key={msg.id} className="flex justify-start">
                    <div
                      role="alert"
                      className="max-w-[92%] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-sm bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-100 shadow-sm flex items-start gap-2"
                    >
                      <LucideShieldAlert
                        size={18}
                        className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
                      />
                      <div className="space-y-1">
                        {msg.titulo && (
                          <p className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                            {msg.titulo}
                          </p>
                        )}
                        <p className="text-xs leading-relaxed">{msg.texto}</p>
                      </div>
                    </div>
                  </div>
                );
              }

              if (msg.status === 'denied') {
                return (
                  <div key={msg.id} className="flex justify-start">
                    <div
                      role="alert"
                      className="max-w-[90%] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-sm bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-200 shadow-sm flex items-start gap-2"
                    >
                      <LucideShieldAlert size={18} className="shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
                      <span className="font-semibold tracking-wide">{msg.texto}</span>
                    </div>
                  </div>
                );
              }

              if (msg.status === 'error') {
                return (
                  <div key={msg.id} className="flex justify-start">
                    <div className="max-w-[90%] rounded-2xl rounded-bl-sm px-3.5 py-2 text-sm bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                      {msg.texto}
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-[90%] rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 shadow-sm space-y-2">
                    {msg.titulo && (
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900 dark:text-white text-xs uppercase tracking-wide">
                          {msg.titulo}
                        </p>
                        {msg.fonte === 'llm' && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 shrink-0">
                            Guia IA
                          </span>
                        )}
                      </div>
                    )}
                    <p className="leading-relaxed text-sm whitespace-pre-line">{msg.texto}</p>
                    {msg.atalho && (
                      <Link
                        href={msg.atalho.href}
                        onClick={() => setAberto(false)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-csm-red)] dark:text-red-400 hover:underline pt-0.5"
                      >
                        <span>{msg.atalho.label}</span>
                        <LucideArrowRight size={13} />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}

            {enviando && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm px-3.5 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300">
                  <LucideLoader2 size={14} className="animate-spin" />
                  <span>Consultando...</span>
                </div>
              </div>
            )}
          </div>

          {/* Campo de entrada */}
          <div className="border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-1.5">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Pergunte como usar o sistema..."
                maxLength={400}
                disabled={enviando}
                className="flex-1 min-w-0 px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--color-csm-red)]/50 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={enviando || !input.trim()}
                aria-label="Enviar pergunta"
                className="p-2.5 rounded-xl bg-[var(--color-csm-red)] text-white hover:opacity-90 transition-opacity disabled:opacity-40 shrink-0"
              >
                <LucideSend size={16} />
              </button>
            </form>
            <p className="text-[10px] leading-snug text-slate-500 dark:text-slate-400 px-0.5">
              Não informe dados pessoais, CPFs, senhas ou nomes de alunos. O assistente indica apenas caminhos do sistema.
            </p>
          </div>
        </section>
      )}

      {/* Botão flutuante */}
      <div className="flex items-center justify-end gap-1.5">
        {!aberto && (
          <button
            type="button"
            onClick={ocultarBotao}
            title="Ocultar botão de ajuda"
            aria-label="Ocultar botão de ajuda"
            className="p-2 rounded-full bg-white/95 dark:bg-slate-900/95 border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-[var(--color-csm-red)] dark:hover:text-red-400 hover:border-[var(--color-csm-red)]/50 shadow-md transition-colors"
          >
            <LucideEyeOff size={14} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          aria-expanded={aberto}
          aria-label={aberto ? 'Fechar assistente de ajuda' : 'Abrir assistente de ajuda'}
          className="flex items-center gap-2 px-4 py-3 rounded-full bg-[var(--color-csm-red)] text-white font-semibold text-sm shadow-lg hover:shadow-xl hover:opacity-95 transition-all border border-white/20"
        >
          {aberto ? <LucideX size={18} /> : <LucideHelpCircle size={18} />}
          <span>Ajuda</span>
        </button>
      </div>
    </div>
  );
}
