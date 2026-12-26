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
}: {
  activeUnidadeId: string;
  activeUnidadeNome: string;
  unidades: UnidadeSwitcherItem[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (unidades.length <= 1) {
    return (
      <div className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
        <LucideBuilding2 size={14} />
        <span>{activeUnidadeNome}</span>
      </div>
    );
  }

  async function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const nextId = e.target.value;
    if (!nextId || nextId === activeUnidadeId) return;
    setBusy(true);
    const res = await selecionarUnidadeAtiva(nextId);
    setBusy(false);
    if (res.success) {
      router.refresh();
    }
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
