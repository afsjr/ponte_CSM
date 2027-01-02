'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LucideBuilding2 } from 'lucide-react';
import { selecionarUnidadeAtiva } from '@/actions/unidade';

export type UnidadeSwitcherItem = {
  unidadeId: string;
  nome: string;
};

export function UnidadeSwitcher({
  activeUnidadeId,
  activeUnidadeNome,
  unidades,
  variant = 'header',
  onSwitched,
}: {
  activeUnidadeId: string;
  activeUnidadeNome: string;
  unidades: UnidadeSwitcherItem[];
  variant?: 'header' | 'drawer';
  onSwitched?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const nextId = e.target.value;
    if (!nextId || nextId === activeUnidadeId) return;
    setBusy(true);
    const res = await selecionarUnidadeAtiva(nextId);
    setBusy(false);
    if (res.success) {
      router.refresh();
      onSwitched?.();
    }
  }

  if (variant === 'drawer') {
    if (unidades.length <= 1) {
      return (
        <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-800/80 border border-slate-700 text-xs font-semibold text-slate-200">
          <LucideBuilding2 size={15} className="text-slate-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{activeUnidadeNome}</span>
        </div>
      );
    }

    return (
      <div className="flex flex-col gap-1.5 w-full">
        <label
          htmlFor="drawer-unidade-select"
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400"
        >
          <LucideBuilding2 size={13} aria-hidden="true" />
          <span>Unidade ativa</span>
        </label>
        <select
          id="drawer-unidade-select"
          aria-label="Selecionar unidade de negócio"
          value={activeUnidadeId}
          disabled={busy}
          onChange={handleChange}
          className="w-full min-h-[44px] text-sm font-medium px-3 py-2 rounded-lg border border-slate-700 bg-slate-800 text-slate-100 disabled:opacity-60"
        >
          {unidades.map(u => (
            <option key={u.unidadeId} value={u.unidadeId}>
              {u.nome}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (unidades.length <= 1) {
    return (
      <div className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
        <LucideBuilding2 size={14} />
        <span>{activeUnidadeNome}</span>
      </div>
    );
  }

  return (
    <div className="hidden md:inline-flex items-center gap-1.5">
      <LucideBuilding2 size={14} className="text-slate-500" />
      <select
        aria-label="Selecionar unidade de negócio"
        value={activeUnidadeId}
        disabled={busy}
        onChange={handleChange}
        className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-60"
      >
        {unidades.map(u => (
          <option key={u.unidadeId} value={u.unidadeId}>
            {u.nome}
          </option>
        ))}
      </select>
    </div>
  );
}
