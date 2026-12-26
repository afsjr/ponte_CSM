import { assertPortalBaseAccess } from '@/lib/auth/route-policy';

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await assertPortalBaseAccess();
  return children;
}
