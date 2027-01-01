'use client';

import { useState, useEffect, useCallback, Fragment } from 'react';
import {
  LucideShieldCheck,
  LucideShieldAlert,
  LucideRefreshCw,
  LucideLoader2,
  LucideChevronDown,
  LucideChevronUp,
  LucideSearch,
} from 'lucide-react';
import {
  listarAuditoria,
  verificarIntegridadeAuditoria,
  type AuditLogListItem,
} from '@/actions/audit-admin';

const CATEGORIA_OPTIONS = [
  { value: '', label: 'Todas as categorias' },
  { value: 'autenticacao', label: 'Autenticação' },
  { value: 'seguranca', label: 'Segurança' },
  { value: 'documento', label: 'Documentos' },
  { value: 'academico', label: 'Acadêmico' },
  { value: 'clinico', label: 'Clínico (AEE)' },
  { value: 'operacao', label: 'Operação' },
];

const ACAO_OPTIONS = [
  { value: '', label: 'Todas as ações' },
  { value: 'insert', label: 'Inclusão' },
  { value: 'update', label: 'Alteração' },
  { value: 'delete', label: 'Exclusão / Logout' },
];

const ACAO_BADGE: Record<string, string> = {
  insert: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/50',
  update: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/50',
  delete: 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/50',
};

export function AuditoriaAdminPanel() {
  const [logs, setLogs] = useState<AuditLogListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const [categoria, setCategoria] = useState('');
  const [acao, setAcao] = useState('');
  const [busca, setBusca] = useState('');
  const [offset, setOffset] = useState(0);
  const limit = 25;

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [verificando, setVerificando] = useState(false);
  const [integridade, setIntegridade] = useState<{
    intact: boolean;
    checkedCount: number;
    legacyCount: number;
    brokenAtId?: string;
    reason?: string;
  } | null>(null);

  const carregarLogs = useCallback(async () => {
    setLoading(true);
    setErro(null);
    const res = await listarAuditoria({
      categoria: categoria || undefined,
      acao: acao || undefined,
      busca: busca || undefined,
      limit,
      offset,
    });
    if (res.success) {
      setLogs(res.logs);
      setTotal(res.total);
    } else {
      setErro(res.error);
    }
    setLoading(false);
  }, [categoria, acao, busca, offset]);

  useEffect(() => {
    carregarLogs();
  }, [carregarLogs]);

  const handleVerificarCadeia = async () => {
    setVerificando(true);
    setIntegridade(null);
    const res = await verificarIntegridadeAuditoria();
    if (res.success) {
      setIntegridade({
        intact: res.intact,
        checkedCount: res.checkedCount,
        legacyCount: res.legacyCount,
        brokenAtId: res.brokenAtId,
        reason: res.reason,
      });
    } else {
      setErro(res.error);
    }
    setVerificando(false);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900 dark:text-slate-100">
            Trilha de Auditoria Imutável
          </h2>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Registro append-only protegido por trigger no PostgreSQL e encadeamento HMAC-SHA256.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleVerificarCadeia}
            disabled={verificando}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-50 transition-colors"
          >
            {verificando ? (
              <LucideLoader2 size={16} className="animate-spin" />
            ) : (
              <LucideShieldCheck size={16} aria-hidden="true" />
            )}
            Verificar Integridade da Cadeia
          </button>

          <button
            type="button"
            onClick={carregarLogs}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-gray-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
          >
            <LucideRefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            Atualizar
          </button>
        </div>
      </div>

      {integridade && (
        <div
          role={integridade.intact ? 'status' : 'alert'}
          className={`rounded-xl border p-4 flex items-start gap-3 ${
            integridade.intact
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-900/60 text-red-900 dark:text-red-200'
          }`}
        >
          {integridade.intact ? (
            <LucideShieldCheck size={20} className="shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <LucideShieldAlert size={20} className="shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="text-sm">
            <p className="font-bold">
              {integridade.intact
                ? 'Cadeia criptográfica íntegra'
                : 'ALERTA: Quebra detectada na cadeia de auditoria'}
            </p>
            <p className="mt-0.5">
              Eventos encadeados verificados: <strong>{integridade.checkedCount}</strong> &bull;
              Registros legados (anteriores à Onda 2): <strong>{integridade.legacyCount}</strong>
              {!integridade.intact && integridade.brokenAtId && (
                <>
                  {' '}
                  &bull; Falha no ID <span className="font-mono">{integridade.brokenAtId}</span> (
                  {integridade.reason})
                </>
              )}
            </p>
          </div>
        </div>
      )}

      {erro && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-800 dark:text-red-300"
        >
          {erro}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <select
          value={categoria}
          onChange={(e) => {
            setCategoria(e.target.value);
            setOffset(0);
          }}
          aria-label="Filtrar por categoria"
          className="p-2.5 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100"
        >
          {CATEGORIA_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          value={acao}
          onChange={(e) => {
            setAcao(e.target.value);
            setOffset(0);
          }}
          aria-label="Filtrar por ação"
          className="p-2.5 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100"
        >
          {ACAO_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <div className="relative">
          <LucideSearch
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setOffset(0);
            }}
            placeholder="Buscar tabela ou motivo..."
            className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="overflow-x-auto border border-gray-200 dark:border-slate-800 rounded-xl">
        <table className="w-full text-left text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          <thead className="bg-gray-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold border-b border-gray-200 dark:border-slate-800">
            <tr>
              <th className="p-3">Data/Hora</th>
              <th className="p-3">Categoria</th>
              <th className="p-3">Ação</th>
              <th className="p-3">Tabela</th>
              <th className="p-3">Usuário</th>
              <th className="p-3">Motivo</th>
              <th className="p-3 text-center">Selo</th>
              <th className="p-3 text-center">Detalhes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={8} className="p-8 text-center">
                  <LucideLoader2 className="animate-spin inline-block text-slate-400" size={24} />
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-500 dark:text-slate-400">
                  Nenhum evento encontrado com os filtros atuais.
                </td>
              </tr>
            ) : (
              logs.map((log) => {
                const isExpanded = expandedId === log.id;
                const badgeClass =
                  ACAO_BADGE[log.acao] ?? 'bg-slate-100 text-slate-700 border-slate-200';
                return (
                  <Fragment key={log.id}>
                    <tr className="hover:bg-gray-50 dark:hover:bg-slate-800/50">
                      <td className="p-3 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('pt-BR')}
                      </td>
                      <td className="p-3 whitespace-nowrap capitalize">{log.categoria}</td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badgeClass}`}>
                          {log.acao}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-xs">{log.tabela}</td>
                      <td className="p-3">{log.usuarioNome ?? 'Sistema / Anônimo'}</td>
                      <td className="p-3 max-w-[220px] truncate" title={log.motivo ?? ''}>
                        {log.motivo ?? '—'}
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        {log.hashAtual ? (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300">
                            HMAC
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                            Legado
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : log.id)}
                          aria-label={isExpanded ? 'Ocultar detalhes' : 'Ver detalhes'}
                          className="p-1 rounded hover:bg-gray-200 dark:hover:bg-slate-700"
                        >
                          {isExpanded ? <LucideChevronUp size={16} /> : <LucideChevronDown size={16} />}
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50 dark:bg-slate-950/50">
                        <td colSpan={8} className="p-4 text-xs space-y-2">
                          <div className="flex flex-wrap gap-x-6 gap-y-1 text-slate-600 dark:text-slate-400">
                            <span>
                              <strong>ID do Registro:</strong>{' '}
                              <span className="font-mono">{log.registroId}</span>
                            </span>
                            {log.hashAtual && (
                              <span>
                                <strong>Hash Atual:</strong>{' '}
                                <span className="font-mono break-all">{log.hashAtual}</span>
                              </span>
                            )}
                            {log.ipHash && (
                              <span>
                                <strong>IP (HMAC):</strong>{' '}
                                <span className="font-mono">{log.ipHash.slice(0, 16)}…</span>
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                            <div>
                              <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                Dados Antigos (redigidos)
                              </p>
                              <pre className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 overflow-x-auto max-h-48 text-[11px]">
                                {log.dadosAntigos ? JSON.stringify(log.dadosAntigos, null, 2) : '—'}
                              </pre>
                            </div>
                            <div>
                              <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                Dados Novos (redigidos)
                              </p>
                              <pre className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 overflow-x-auto max-h-48 text-[11px]">
                                {log.dadosNovos ? JSON.stringify(log.dadosNovos, null, 2) : '—'}
                              </pre>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs sm:text-sm text-slate-600 dark:text-slate-400">
        <span>
          Total: <strong>{total}</strong> evento(s)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={offset === 0 || loading}
            onClick={() => setOffset(Math.max(0, offset - limit))}
            className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-slate-700 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-slate-800"
          >
            Anterior
          </button>
          <span>
            Página {Math.floor(offset / limit) + 1} de {Math.max(1, Math.ceil(total / limit))}
          </span>
          <button
            type="button"
            disabled={offset + limit >= total || loading}
            onClick={() => setOffset(offset + limit)}
            className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-slate-700 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-slate-800"
          >
            Próxima
          </button>
        </div>
      </div>
    </div>
  );
}
