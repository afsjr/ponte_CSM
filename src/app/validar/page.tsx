import { LucideGraduationCap } from 'lucide-react';
import { ValidarForm } from './ValidarForm';

export default function ValidarDocumentoIndexPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-[#b91c1c] flex items-center justify-center">
            <LucideGraduationCap size={28} aria-hidden="true" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Validação de Documentos
          </h1>
          <p className="text-sm text-slate-600">
            Colégio Santa Mônica — consulte a autenticidade e a situação (válido ou revogado) de
            boletins, históricos e declarações emitidos eletronicamente.
          </p>
        </div>

        <ValidarForm />
      </div>
    </div>
  );
}
