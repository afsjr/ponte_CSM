import { BookOpen } from "lucide-react";
import { PedagogicoTabs } from "./components/PedagogicoTabs";
import { assertDashboardModuleAccess } from "@/lib/auth/route-policy";

export default async function PedagogicoPage() {
  const { permissions } = await assertDashboardModuleAccess('pedagogico');

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-slate-900 dark:text-white">
          <BookOpen className="text-[var(--color-csm-red)]" />
          Módulo Pedagógico
        </h2>
      </div>
      
      <PedagogicoTabs canManagePedagogico={permissions.canManagePedagogico} />
    </div>
  );
}
