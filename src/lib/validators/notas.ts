import { z } from 'zod'
import { parseNotaEscolar } from '@/lib/utils/pedagogico'

export { parseNotaEscolar }

export const notaValorSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val, ctx) => {
    const parsed = parseNotaEscolar(val)
    if (!parsed.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: parsed.error,
      })
      return z.NEVER
    }
    return parsed.value
  })

export const lancarNotaSchema = z.object({
  avaliacaoId: z.string().min(1, 'Avaliação é obrigatória'),
  matriculaId: z.string().min(1, 'Matrícula é obrigatória'),
  valor: notaValorSchema,
  observacao: z.string().nullable().optional(),
})
