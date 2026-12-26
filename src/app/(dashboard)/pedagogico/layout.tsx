import { assertDashboardModuleAccess } from '@/lib/auth/route-policy';

export default async function PedagogicoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await assertDashboardModuleAccess('pedagogico');
  return children;
}
