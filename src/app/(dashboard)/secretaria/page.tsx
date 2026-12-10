import { Calendar } from "lucide-react";
import { SecretariaTabs } from "./components/SecretariaTabs";

export default function SecretariaPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-slate-900 dark:text-white">
          <Calendar className="text-[var(--color-csm-red)]" />
          Módulo da Secretaria
        </h2>
      </div>
      
      <SecretariaTabs />
    </div>
  );
}
