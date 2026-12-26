import { z } from 'zod'
import { isValidCpf } from './cpf'
import { sanitizeText, sanitizeEmail, sanitizeOptionalText } from '@/lib/security/sanitize'

const UFS_BRASIL = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const

export const enderecoSchema = z.object({
  cep: z
    .string()
    .transform(v => v.replace(/\D/g, ''))
    .refine(v => v.length === 8, 'CEP deve conter 8 dígitos'),
  logradouro: z.string().transform(v => sanitizeText(v, { maxLength: 255 })).refine(v => v.length >= 2, 'Logradouro é obrigatório'),
  numero: z.string().transform(v => sanitizeText(v, { maxLength: 20 })).refine(v => v.length >= 1, 'Número é obrigatório'),
  complemento: z.string().transform(v => sanitizeOptionalText(v, { maxLength: 100 }) ?? undefined).optional(),
  bairro: z.string().transform(v => sanitizeText(v, { maxLength: 100 })).refine(v => v.length >= 2, 'Bairro é obrigatório'),
  cidade: z.string().transform(v => sanitizeText(v, { maxLength: 100 })).refine(v => v.length >= 2, 'Cidade é obrigatória'),
  uf: z
    .string()
    .trim()
    .toUpperCase()
    .refine(v => (UFS_BRASIL as readonly string[]).includes(v), 'UF inválida'),
})

export const contatoSchema = z
  .object({
    tipo: z.enum(['celular', 'telefone_fixo', 'email', 'whatsapp']),
    valor: z.string().transform(v => sanitizeText(v, { maxLength: 150 })).refine(v => v.length >= 1, 'Valor do contato é obrigatório'),
    observacao: z.string().transform(v => sanitizeOptionalText(v, { maxLength: 500 }) ?? undefined).optional(),
    principal: z.boolean().optional(),
  })
  .superRefine((c, ctx) => {
    if (c.tipo === 'email') {
      const emailCheck = z.string().email().safeParse(sanitizeEmail(c.valor))
      if (!emailCheck.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'E-mail de contato inválido',
          path: ['valor'],
        })
      }
    } else {
      const digits = c.valor.replace(/\D/g, '')
      if (digits.length < 10 || digits.length > 11) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Telefone deve conter 10 ou 11 dígitos com DDD',
          path: ['valor'],
        })
      }
    }
  })

const cpfOpcionalSchema = z
  .string()
  .optional()
  .nullable()
  .refine(val => !val || val.trim() === '' || isValidCpf(val), 'CPF inválido')

const dataNaoFuturaSchema = z.coerce
  .date()
  .optional()
  .nullable()
  .refine(
    val => !val || val.getTime() <= Date.now(),
    'Data de nascimento não pode estar no futuro'
  )

const classificacaoEnum = z.enum([
  'aluno',
  'funcionario',
  'responsavel',
  'interessado',
  'fornecedor',
])

const vinculoAlunoSchema = z.object({
  responsavelId: z.string().min(1, 'Responsável é obrigatório'),
  grauParentesco: z.string().transform(v => sanitizeText(v, { maxLength: 50 })).refine(v => v.length >= 1, 'Grau de parentesco é obrigatório'),
  responsavelFinanceiro: z.boolean(),
  responsavelPedagogico: z.boolean(),
  autorizadoRetirada: z.boolean(),
})

export const createPessoaSchema = z
  .object({
    nomeCompleto: z
      .string()
      .transform(v => sanitizeText(v, { maxLength: 255 }))
      .refine(v => v.length >= 3, 'Nome completo deve ter ao menos 3 caracteres'),
    cpf: cpfOpcionalSchema,
    rg: z.string().optional().nullable(),
    dataNascimento: dataNaoFuturaSchema,
    classificacoes: z
      .array(classificacaoEnum)
      .min(1, 'Selecione ao menos uma classificação para a pessoa'),
    endereco: enderecoSchema.optional().nullable(),
    contatos: z.array(contatoSchema).optional(),
    dadosAluno: z
      .object({
        vinculos: z.array(vinculoAlunoSchema).optional(),
      })
      .passthrough()
      .optional()
      .nullable(),
  })
  .passthrough()
  .superRefine((data, ctx) => {
    if (data.classificacoes.includes('responsavel')) {
      if (!data.cpf || data.cpf.trim() === '' || !isValidCpf(data.cpf)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Responsável financeiro deve possuir CPF válido',
          path: ['cpf'],
        })
      }

      if (!data.endereco) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Responsável financeiro deve possuir endereço completo',
          path: ['endereco'],
        })
      }

      const temTelefone = (data.contatos || []).some(
        c => c.tipo === 'celular' || c.tipo === 'whatsapp' || c.tipo === 'telefone_fixo'
      )
      if (!temTelefone) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Responsável financeiro deve possuir ao menos um telefone/WhatsApp',
          path: ['contatos'],
        })
      }
    }

    if (data.classificacoes.includes('aluno')) {
      const vinculos = data.dadosAluno?.vinculos || []
      const temRespFinanceiro = vinculos.some(v => v.responsavelFinanceiro === true)
      if (!temRespFinanceiro) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Aluno deve possuir ao menos um responsável financeiro vinculado',
          path: ['dadosAluno', 'vinculos'],
        })
      }
    }
  })

export const updatePessoaSchema = z
  .object({
    nomeCompleto: z
      .string()
      .transform(v => sanitizeText(v, { maxLength: 255 }))
      .refine(v => v.length >= 3, 'Nome completo deve ter ao menos 3 caracteres')
      .optional(),
    cpf: cpfOpcionalSchema,
    dataNascimento: dataNaoFuturaSchema,
    classificacoes: z
      .array(classificacaoEnum)
      .min(1, 'Selecione ao menos uma classificação para a pessoa')
      .optional(),
    endereco: enderecoSchema.optional().nullable(),
    contatos: z.array(contatoSchema).optional(),
  })
  .passthrough()

export function validateResponsavelFinanceiroCompleto(dados: {
  nomeCompleto?: string | null
  cpf?: string | null
  endereco?: unknown
  contatos?: Array<{ tipo: string; valor: string }> | null
}): { valid: boolean; errors: string[] } {
  const errors: string[] = []

  if (!dados.nomeCompleto || dados.nomeCompleto.trim().length < 3) {
    errors.push('Nome completo é obrigatório')
  }

  if (!dados.cpf || !isValidCpf(dados.cpf)) {
    errors.push('CPF válido é obrigatório para o responsável financeiro')
  }

  const endParsed = enderecoSchema.safeParse(dados.endereco)
  if (!endParsed.success) {
    errors.push('Endereço completo (CEP, logradouro, número, bairro, cidade e UF) é obrigatório')
  }

  const contatosValidos = (dados.contatos || []).filter(
    c =>
      (c.tipo === 'celular' || c.tipo === 'whatsapp' || c.tipo === 'telefone_fixo') &&
      contatoSchema.safeParse(c).success
  )
  if (contatosValidos.length === 0) {
    errors.push('Telefone ou WhatsApp válido é obrigatório para o responsável financeiro')
  }

  return {
    valid: errors.length === 0,
    errors,
  }
}
