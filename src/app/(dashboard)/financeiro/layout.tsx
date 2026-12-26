import { assertDashboardModuleAccess } from '@/lib/auth/route-policy';

export default async function FinanceiroLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await assertDashboardModuleAccess('financeiro');
  return children;
}
