import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { LucideSettings, LucideCalendar, LucideBuilding, LucideShield } from 'lucide-react';
import { requirePermission } from '@/lib/auth/guards';
import { listarUsuariosAcesso } from '@/actions/acessos';
import { ConfiguracoesTabs } from './components/ConfiguracoesTabs';

export const dynamic = 'force-dynamic';

export default async function ConfiguracoesPage() {
  let adminUserId: string;
  try {
    const { user } = await requirePermission('canAccessConfiguracoes');
    adminUserId = user.id;
  } catch {
    redirect('/acesso-bloqueado');
  }

  const usuarios = await listarUsuariosAcesso();

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-2">
          <div className="bg-slate-100 p-2 rounded-lg text-slate-700">
            <LucideSettings size={24} />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Configurações e Acessos</h1>
        </div>
        <p className="text-gray-500">
          Aprove ou bloqueie o acesso de professores e colaboradores, gerencie perfis e parâmetros da instituição.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4 text-slate-700">
            <LucideCalendar size={20} />
            <h2 className="text-lg font-semibold text-gray-900">Ano Letivo</h2>
          </div>
          <p className="text-sm text-gray-600 mb-4">
            Configuração de bimestres e calendários acadêmicos da Educação Básica.
          </p>
          <Link href="/secretaria" className="text-sm font-medium text-blue-600 hover:text-blue-800 transition-colors">
            Gerenciar calendários &rarr;
          </Link>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4 text-slate-700">
            <LucideBuilding size={20} />
            <h2 className="text-lg font-semibold text-gray-900">Dados da Instituição</h2>
          </div>
          <p className="text-sm text-gray-600 mb-4">
            Informações do Colégio Santa Mônica, CNPJ, endereço e contatos oficiais.
          </p>
          <span className="text-sm font-medium text-slate-400">Em breve</span>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4 text-slate-700">
            <LucideShield size={20} />
            <h2 className="text-lg font-semibold text-gray-900">Permissões e Acessos</h2>
          </div>
          <p className="text-sm text-gray-600 mb-4">
            Todas as liberações e bloqueios ficam registrados na trilha imutável de auditoria.
          </p>
          <span className="text-sm font-medium text-emerald-700">Painel ativo abaixo &darr;</span>
        </div>
      </div>

      <Suspense fallback={<div className="p-6 text-sm text-slate-500">Carregando painel...</div>}>
        <ConfiguracoesTabs initialUsers={usuarios} currentAdminId={adminUserId} />
      </Suspense>
    </div>
  );
}
