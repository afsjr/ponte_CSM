'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LucideBuilding2, LucideGraduationCap, LucideArrowRight, LucideAlertCircle } from 'lucide-react';
import { selecionarUnidadeAtiva } from '@/actions/unidade';
import type { UnidadeVinculo } from '@/lib/auth/unidade';

const PERFIL_LABELS: Record<string, string> = {
  admin: 'Administrador',
  secretaria: 'Secretaria',
  coordenacao: 'Coordenação',
  professor: 'Professor(a)',
  aee: 'Especialista AEE',
  financeiro: 'Financeiro',
  rh: 'Recursos Humanos',
};

export function UnidadeSelectorCards({ unidades }: { unidades: UnidadeVinculo[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSelect(unidadeId: string) {
    setError(null);
    setBusyId(unidadeId);
    const res = await selecionarUnidadeAtiva(unidadeId);
    if (!res.success) {
      setError(res.error);
      setBusyId(null);
      return;
    }
    router.push('/');
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <LucideAlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {unidades.map(u => {
          const isBusy = busyId === u.unidadeId;
          const isEb = u.tipo === 'educacao_basica';
          const Icon = isEb ? LucideGraduationCap : LucideBuilding2;

          return (
            <button
              key={u.unidadeId}
              type="button"
              disabled={busyId !== null}
              onClick={() => handleSelect(u.unidadeId)}
              className="text-left p-6 rounded-2xl bg-white border border-gray-200 hover:border-[var(--color-csm-red)] hover:shadow-md transition-all flex flex-col gap-3 disabled:opacity-60"
            >
              <div className="flex items-center justify-between w-full">
                <div className="p-2.5 rounded-xl bg-slate-100 text-[var(--color-csm-red)]">
                  <Icon size={22} />
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                  {u.perfilAcesso ? PERFIL_LABELS[u.perfilAcesso] ?? u.perfilAcesso : 'Acesso'}
                </span>
              </div>

              <div>
                <h2 className="text-lg font-bold text-gray-900">{u.nome}</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  {isEb ? 'Educação Infantil e Ensino Fundamental' : 'Educação Profissional / Técnica'}
                </p>
              </div>

              <div className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-csm-red)]">
                <span>{isBusy ? 'Entrando...' : 'Entrar nesta unidade'}</span>
                <LucideArrowRight size={16} />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
