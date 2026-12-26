'use client'

import { LucidePrinter } from 'lucide-react'

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="flex items-center gap-2 bg-[var(--color-csm-red)] text-white px-4 py-2 rounded-lg hover:opacity-90 shadow cursor-pointer font-medium transition-opacity"
    >
      <LucidePrinter size={20} />
      Imprimir Documento
    </button>
  )
}
