import { assertDashboardModuleAccess } from '@/lib/auth/route-policy';

export default async function CadastrosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await assertDashboardModuleAccess('cadastros');
  return children;
}
