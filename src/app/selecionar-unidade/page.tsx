import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth/guards';
import { getUserUnidades } from '@/lib/auth/unidade';
import { UnidadeSelectorCards } from './UnidadeSelectorCards';

export const dynamic = 'force-dynamic';

export default async function SelecionarUnidadePage() {
  let user;
  try {
    user = await requireUser();
  } catch {
    redirect('/login');
  }

  const unidades = await getUserUnidades(user.id);
  const ativas = unidades.filter(u => u.situacao === 'ativo');

  if (ativas.length === 0) {
    const temPendente = unidades.some(u => u.situacao === 'inativo');
    redirect(temPendente ? '/em-analise' : '/acesso-bloqueado');
  }

  if (ativas.length === 1) {
    redirect('/');
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-2xl bg-white rounded-3xl border border-gray-200 shadow-lg p-8">
        <h1 className="text-2xl font-bold text-gray-900">Escolha a unidade de negócio</h1>
        <p className="text-sm text-gray-500 mt-1 mb-6">
          Seu perfil possui acesso a mais de uma via. Selecione em qual deseja entrar agora:
        </p>

        <UnidadeSelectorCards unidades={ativas} />
      </div>
    </div>
  );
}
