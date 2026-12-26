import { assertPortalRouteAccess } from '@/lib/auth/route-policy';

export default async function AlunoPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await assertPortalRouteAccess('aluno');
  return children;
}
