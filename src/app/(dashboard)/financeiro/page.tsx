import { DollarSign } from "lucide-react";
import { FinanceiroTabs } from "./components/FinanceiroTabs";

export default function FinanceiroPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-slate-900 dark:text-white">
          <DollarSign className="text-[var(--color-csm-red)]" />
          Módulo Financeiro
        </h2>
      </div>
      
      <FinanceiroTabs />
    </div>
  );
}
