import { assertPortalBaseAccess } from '@/lib/auth/route-policy';
import { AssistenteFlutuante } from '@/components/layout/AssistenteFlutuante';
import { InactivityGuard } from '@/components/layout/InactivityGuard';
import { getPerfilLabel, getSugestoesPorPerfil } from '@/lib/assistente/conhecimento';
import { getSugestoesContextuaisPorRota } from '@/lib/assistente/campos-guia';

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { permissions } = await assertPortalBaseAccess();
  return (
    <>
      {children}
      <InactivityGuard />
      <AssistenteFlutuante
        perfilLabel={getPerfilLabel(permissions)}
        sugestoes={getSugestoesPorPerfil(permissions)}
        sugestoesPorRota={getSugestoesContextuaisPorRota(permissions)}
      />
    </>
  );
}
