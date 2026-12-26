import { assertPortalRouteAccess } from '@/lib/auth/route-policy';

export default async function ResponsavelPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await assertPortalRouteAccess('responsavel');
  return children;
}
