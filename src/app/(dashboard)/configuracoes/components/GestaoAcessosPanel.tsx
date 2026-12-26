'use client';

import { useState, useMemo } from 'react';
import {
  LucideShieldCheck,
  LucideUserCheck,
  LucideUserX,
  LucideClock,
  LucideSearch,
  LucideAlertCircle,
  LucideCheckCircle2,
} from 'lucide-react';
import type { PerfilAcesso } from '@/lib/auth/rbac';
import {
  liberarAcessoUsuario,
  revogarAcessoUsuario,
  type UsuarioAcessoItem,
} from '@/actions/acessos';

const PERFIS: Array<{ value: PerfilAcesso; label: string }> = [
  { value: 'professor', label: 'Professor' },
  { value: 'secretaria', label: 'Secretaria' },
  { value: 'coordenacao', label: 'Coordenação' },
  { value: 'aee', label: 'AEE' },
  { value: 'financeiro', label: 'Financeiro' },
  { value: 'rh', label: 'RH' },
  { value: 'admin', label: 'Administrador' },
];

type FiltroTab = 'pendentes' | 'professores' | 'ativos' | 'bloqueados' | 'todos';

export function GestaoAcessosPanel({
  initialUsers,
  currentAdminId,
}: {
  initialUsers: UsuarioAcessoItem[];
  currentAdminId: string;
}) {
  const [users, setUsers] = useState<UsuarioAcessoItem[]>(initialUsers);
  const [filtro, setFiltro] = useState<FiltroTab>('pendentes');
  const [busca, setBusca] = useState('');
  const [selectedPerfis, setSelectedPerfis] = useState<Record<string, PerfilAcesso>>(() => {
    const init: Record<string, PerfilAcesso> = {};
    for (const u of initialUsers) {
      init[u.id] = u.perfilAcesso ?? 'professor';
    }
    return init;
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [motivoTarget, setMotivoTarget] = useState<string | null>(null);
  const [motivoTexto, setMotivoTexto] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const stats = useMemo(() => {
    const pendentes = users.filter(u => u.situacao === 'inativo').length;
    const professoresAtivos = users.filter(
      u => u.situacao === 'ativo' && (u.perfilAcesso === 'professor' || /professor|docente/i.test(u.cargo ?? ''))
    ).length;
    return { pendentes, professoresAtivos, total: users.length };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const term = busca.trim().toLowerCase();
    return users.filter(u => {
      if (filtro === 'pendentes' && u.situacao !== 'inativo') return false;
      if (filtro === 'ativos' && u.situacao !== 'ativo') return false;
      if (filtro === 'bloqueados' && u.situacao !== 'inativo' && u.situacao !== 'suspenso') return false;
      if (
        filtro === 'professores' &&
        u.perfilAcesso !== 'professor' &&
        !/professor|docente/i.test(u.cargo ?? '')
      ) {
        return false;
      }

      if (!term) return true;
      return (
        u.nomeCompleto.toLowerCase().includes(term) ||
        (u.email ?? '').toLowerCase().includes(term) ||
        (u.cpf ?? '').toLowerCase().includes(term)
      );
    });
  }, [users, filtro, busca]);

  async function handleLiberar(user: UsuarioAcessoItem) {
    setFeedback(null);
    setBusyId(user.id);
    const perfil = selectedPerfis[user.id] ?? 'professor';
    const res = await liberarAcessoUsuario({
      pessoaId: user.id,
      perfilAcesso: perfil,
      cargo: user.cargo ?? undefined,
      departamento: user.departamento ?? undefined,
      idempotencyKey: crypto.randomUUID(),
    });
    setBusyId(null);

    if (res.success) {
      setUsers(prev =>
        prev.map(u =>
          u.id === user.id
            ? {
                ...u,
                situacao: 'ativo',
                perfilAcesso: perfil,
                tipos: u.tipos.includes('funcionario') ? u.tipos : [...u.tipos, 'funcionario'],
              }
            : u
        )
      );
      setFeedback({ type: 'ok', text: `Acesso liberado para ${user.nomeCompleto} (${perfil}).` });
    } else {
      setFeedback({ type: 'err', text: res.error || 'Falha ao liberar acesso.' });
    }
  }

  async function handleRevogar(user: UsuarioAcessoItem) {
    setFeedback(null);
    if (motivoTexto.trim().length < 5) {
      setFeedback({ type: 'err', text: 'Informe um motivo com ao menos 5 caracteres.' });
      return;
    }

    setBusyId(user.id);
    const res = await revogarAcessoUsuario({
      pessoaId: user.id,
      situacao: 'suspenso',
      motivo: motivoTexto.trim(),
      idempotencyKey: crypto.randomUUID(),
    });
    setBusyId(null);

    if (res.success) {
      setUsers(prev =>
        prev.map(u => (u.id === user.id ? { ...u, situacao: 'suspenso' } : u))
      );
      setMotivoTarget(null);
      setMotivoTexto('');
      setFeedback({ type: 'ok', text: `Acesso bloqueado para ${user.nomeCompleto}.` });
    } else {
      setFeedback({ type: 'err', text: res.error || 'Falha ao bloquear acesso.' });
    }
  }

  const tabs: Array<{ id: FiltroTab; label: string }> = [
    { id: 'pendentes', label: `Pendentes (${stats.pendentes})` },
    { id: 'professores', label: 'Professores' },
    { id: 'ativos', label: 'Ativos' },
    { id: 'bloqueados', label: 'Bloqueados' },
    { id: 'todos', label: 'Todos' },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-amber-800 text-sm font-medium">
            <LucideClock size={18} />
            Pendentes de Liberação
          </div>
          <p className="text-3xl font-bold text-amber-900 mt-2">{stats.pendentes}</p>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-emerald-800 text-sm font-medium">
            <LucideUserCheck size={18} />
            Professores Ativos
          </div>
          <p className="text-3xl font-bold text-emerald-900 mt-2">{stats.professoresAtivos}</p>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-2 text-slate-700 text-sm font-medium">
            <LucideShieldCheck size={18} />
            Total de Contas Internas
          </div>
          <p className="text-3xl font-bold text-slate-900 mt-2">{stats.total}</p>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'ok' ? <LucideCheckCircle2 size={18} /> : <LucideAlertCircle size={18} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div className="flex flex-wrap gap-2">
            {tabs.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFiltro(t.id)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  filtro === t.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <LucideSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={busca}
              onChange={e => setBusca(e.target.value)}
              placeholder="Buscar por nome, e-mail ou CPF"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-slate-300"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500">
                <th className="py-3 pr-4 font-medium">Usuário</th>
                <th className="py-3 pr-4 font-medium">Situação</th>
                <th className="py-3 pr-4 font-medium">Perfil de Acesso</th>
                <th className="py-3 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-gray-500">
                    Nenhum usuário encontrado neste filtro.
                  </td>
                </tr>
              ) : (
                filteredUsers.map(user => {
                  const isSelf = user.id === currentAdminId;
                  const isBusy = busyId === user.id;
                  const isActive = user.situacao === 'ativo';

                  return (
                    <tr key={user.id} className="align-top">
                      <td className="py-4 pr-4">
                        <div className="font-semibold text-gray-900">{user.nomeCompleto}</div>
                        <div className="text-xs text-gray-500">{user.email || 'Sem e-mail cadastrado'}</div>
                        {user.cargo && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            {user.cargo}
                            {user.departamento ? ` • ${user.departamento}` : ''}
                          </div>
                        )}
                      </td>

                      <td className="py-4 pr-4">
                        {user.situacao === 'ativo' && (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                            Ativo
                          </span>
                        )}
                        {user.situacao === 'inativo' && (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                            Em Análise
                          </span>
                        )}
                        {user.situacao === 'suspenso' && (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                            Suspenso
                          </span>
                        )}
                      </td>

                      <td className="py-4 pr-4">
                        <select
                          aria-label={`Perfil de ${user.nomeCompleto}`}
                          value={selectedPerfis[user.id] ?? 'professor'}
                          disabled={isSelf || isBusy}
                          onChange={e =>
                            setSelectedPerfis(prev => ({
                              ...prev,
                              [user.id]: e.target.value as PerfilAcesso,
                            }))
                          }
                          className="px-2.5 py-1.5 text-sm rounded-lg border border-gray-200 bg-white disabled:opacity-60"
                        >
                          {PERFIS.map(p => (
                            <option key={p.value} value={p.value}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-4 text-right">
                        <div className="flex flex-col items-end gap-2">
                          <div className="flex items-center gap-2">
                            {!isActive ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleLiberar(user)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                              >
                                <LucideUserCheck size={14} />
                                {isBusy ? 'Liberando...' : 'Liberar Acesso'}
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={isSelf || isBusy}
                                  onClick={() => handleLiberar(user)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold disabled:opacity-40"
                                >
                                  Atualizar Perfil
                                </button>
                                <button
                                  type="button"
                                  disabled={isSelf || isBusy}
                                  onClick={() => {
                                    setMotivoTarget(motivoTarget === user.id ? null : user.id);
                                    setMotivoTexto('');
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold disabled:opacity-40"
                                >
                                  <LucideUserX size={14} />
                                  Bloquear
                                </button>
                              </>
                            )}
                          </div>

                          {motivoTarget === user.id && (
                            <div className="flex items-center gap-2 mt-1 w-full max-w-xs">
                              <input
                                type="text"
                                value={motivoTexto}
                                onChange={e => setMotivoTexto(e.target.value)}
                                placeholder="Motivo do bloqueio (auditoria)"
                                className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-red-200"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRevogar(user)}
                                className="px-2.5 py-1.5 text-xs rounded-lg bg-red-600 text-white font-semibold disabled:opacity-50"
                              >
                                Confirmar
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
