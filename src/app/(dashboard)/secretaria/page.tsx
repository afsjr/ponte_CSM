import { Suspense } from "react";
import { Building2 } from "lucide-react";
import { SecretariaTabs } from "./components/SecretariaTabs";

export default function SecretariaPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-slate-900 dark:text-white">
          <Building2 className="text-[var(--color-csm-red)]" aria-hidden="true" />
          Módulo da Secretaria
        </h1>
      </div>
      
      <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Carregando módulo...</div>}>
        <SecretariaTabs />
      </Suspense>
    </div>
  );
}
