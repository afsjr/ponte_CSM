import { assertDashboardModuleAccess } from '@/lib/auth/route-policy';

export default async function ConfiguracoesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await assertDashboardModuleAccess('configuracoes');
  return children;
}
