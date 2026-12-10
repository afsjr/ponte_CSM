import { z } from 'zod'

export const createTituloSchema = z.object({
  tipo: z.enum(['receita', 'despesa']),
  descricao: z.string().trim().min(3, 'Descrição deve ter ao menos 3 caracteres'),
  pessoaId: z.string().optional(),
  planoContaId: z.string().optional(),
  centroCustoId: z.string().optional(),
  valorOriginalCentavos: z
    .number()
    .int('Valor deve ser inteiro em centavos')
    .positive('Valor original deve ser maior que zero'),
  dataVencimento: z.coerce.date({ message: 'Data de vencimento inválida' }),
})

export const baixaTituloSchema = z.object({
  valorPagoCentavos: z
    .number()
    .int('Valor pago deve ser inteiro em centavos')
    .positive('Valor pago deve ser maior que zero'),
  dataPagamento: z.coerce.date().optional(),
  formaPagamento: z.string().trim().min(2, 'Forma de pagamento é obrigatória'),
})

export function podeBaixarTitulo(status: string): boolean {
  return status !== 'pago' && status !== 'recebido' && status !== 'cancelado'
}
