'use client';

import dynamic from 'next/dynamic';
import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LucideUsers, LucideShieldCheck, LucideLoader2 } from 'lucide-react';
import { GestaoAcessosPanel } from './GestaoAcessosPanel';

const AuditoriaAdminPanel = dynamic(
  () => import('./AuditoriaAdminPanel').then((mod) => mod.AuditoriaAdminPanel),
  {
    loading: () => (
      <div className="p-8 flex justify-center">
        <LucideLoader2 className="animate-spin text-slate-400" size={28} />
      </div>
    ),
  }
);

type TabKey = 'acessos' | 'auditoria';

export function ConfiguracoesTabs({
  initialUsers,
  currentAdminId,
}: {
  initialUsers: Parameters<typeof GestaoAcessosPanel>[0]['initialUsers'];
  currentAdminId: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<TabKey>(
    tabParam === 'auditoria' ? 'auditoria' : 'acessos'
  );

  useEffect(() => {
    if (tabParam === 'auditoria' || tabParam === 'acessos') {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const handleSelect = (tab: TabKey) => {
    setActiveTab(tab);
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', tab);
    router.replace(`/configuracoes?${params.toString()}`, { scroll: false });
  };

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Seções de Configurações"
        className="flex flex-wrap gap-2 border-b border-gray-200 dark:border-slate-800 pb-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'acessos'}
          onClick={() => handleSelect('acessos')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === 'acessos'
              ? 'bg-[var(--color-csm-red)] text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800'
          }`}
        >
          <LucideUsers size={16} aria-hidden="true" />
          Gestão de Acessos
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'auditoria'}
          onClick={() => handleSelect('auditoria')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            activeTab === 'auditoria'
              ? 'bg-[var(--color-csm-red)] text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800'
          }`}
        >
          <LucideShieldCheck size={16} aria-hidden="true" />
          Trilha de Auditoria
        </button>
      </div>

      {activeTab === 'acessos' ? (
        <GestaoAcessosPanel initialUsers={initialUsers} currentAdminId={currentAdminId} />
      ) : (
        <AuditoriaAdminPanel />
      )}
    </div>
  );
}
