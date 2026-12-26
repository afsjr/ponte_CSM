import { Brain } from "lucide-react";
import AeeDashboard from "./components/AeeDashboard";
import { assertDashboardModuleAccess } from "@/lib/auth/route-policy";

export default async function AeePage() {
  const { permissions } = await assertDashboardModuleAccess('aee');

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-slate-900 dark:text-white">
          <Brain className="text-[var(--color-csm-red)]" />
          Atendimento Educacional Especializado (AEE)
        </h2>
      </div>
      
      <AeeDashboard canManageAee={permissions.canManageAee} />
    </div>
  );
}
