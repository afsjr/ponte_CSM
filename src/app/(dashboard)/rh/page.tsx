import { Users } from "lucide-react";
import { RhTabs } from "./components/RhTabs";

export default function RhPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-slate-900 dark:text-white">
          <Users className="text-[var(--color-csm-red)]" />
          Módulo de RH e Gestão de Pessoas
        </h2>
      </div>
      
      <RhTabs />
    </div>
  );
}
