'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LucideShieldCheck, LucideSearch } from 'lucide-react';

export function ValidarForm() {
  const router = useRouter();
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codigo.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(cleaned)) {
      setErro('Informe o código de autenticidade completo com 64 caracteres hexadecimais.');
      return;
    }
    setErro(null);
    router.push(`/validar/${cleaned}`);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="codigo-validacao"
          className="block text-sm font-medium text-slate-700 mb-1.5"
        >
          Código de Autenticidade (64 caracteres)
        </label>
        <input
          id="codigo-validacao"
          type="text"
          value={codigo}
          onChange={(e) => {
            setCodigo(e.target.value);
            if (erro) setErro(null);
          }}
          placeholder="Ex.: 6e956e63b9b085e2..."
          spellCheck={false}
          autoComplete="off"
          className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg font-mono text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-red-600 focus:border-transparent"
          required
        />
        {erro && (
          <p role="alert" className="mt-2 text-sm text-red-700 font-medium">
            {erro}
          </p>
        )}
      </div>

      <button
        type="submit"
        className="w-full inline-flex items-center justify-center gap-2 bg-[#b91c1c] hover:bg-red-800 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors"
      >
        <LucideSearch size={18} aria-hidden="true" />
        Verificar Autenticidade
      </button>

      <div className="pt-3 border-t border-slate-200 flex items-center gap-2 text-xs text-slate-500">
        <LucideShieldCheck size={16} className="text-emerald-600 shrink-0" aria-hidden="true" />
        <span>
          A consulta pública exibe apenas dados mascarados (LGPD), sem expor notas ou CPF completo.
        </span>
      </div>
    </form>
  );
}
