import { Suspense } from "react";
import { BookOpen } from "lucide-react";
import { PedagogicoTabs } from "./components/PedagogicoTabs";
import { assertDashboardModuleAccess } from "@/lib/auth/route-policy";

export default async function PedagogicoPage() {
  const { user, permissions } = await assertDashboardModuleAccess('pedagogico');

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-slate-900 dark:text-white">
          <BookOpen className="text-[var(--color-csm-red)]" aria-hidden="true" />
          Módulo Pedagógico
        </h1>
      </div>
      
      <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Carregando módulo...</div>}>
        <PedagogicoTabs
          canManagePedagogico={permissions.canManagePedagogico}
          currentUserId={user.id}
        />
      </Suspense>
    </div>
  );
}
