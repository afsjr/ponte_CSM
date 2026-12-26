import { assertDashboardModuleAccess } from '@/lib/auth/route-policy';

export default async function RhLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await assertDashboardModuleAccess('rh');
  return children;
}
