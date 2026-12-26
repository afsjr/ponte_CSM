import { assertDashboardModuleAccess } from '@/lib/auth/route-policy';

export default async function AeeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await assertDashboardModuleAccess('aee');
  return children;
}
