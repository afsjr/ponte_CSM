import { assertDashboardModuleAccess } from '@/lib/auth/route-policy';

export default async function SecretariaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await assertDashboardModuleAccess('secretaria');
  return children;
}
