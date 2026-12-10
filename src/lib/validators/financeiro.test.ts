import { describe, it, expect } from 'vitest'
import {
  createTituloSchema,
  baixaTituloSchema,
  podeBaixarTitulo,
} from './financeiro'

describe('Validadores Financeiros', () => {
  it('deve aceitar título financeiro válido', () => {
    const res = createTituloSchema.safeParse({
      tipo: 'receita',
      descricao: 'Mensalidade Março',
      valorOriginalCentavos: 85000,
      dataVencimento: new Date('2026-03-10'),
    })
    expect(res.success).toBe(true)
  })

  it('deve rejeitar título com valor zero, negativo ou decimal em centavos', () => {
    expect(
      createTituloSchema.safeParse({
        tipo: 'receita',
        descricao: 'Mensalidade',
        valorOriginalCentavos: 0,
        dataVencimento: new Date(),
      }).success
    ).toBe(false)

    expect(
      createTituloSchema.safeParse({
        tipo: 'despesa',
        descricao: 'Conta de Luz',
        valorOriginalCentavos: -100,
        dataVencimento: new Date(),
      }).success
    ).toBe(false)

    expect(
      createTituloSchema.safeParse({
        tipo: 'receita',
        descricao: 'Mensalidade',
        valorOriginalCentavos: 10.5,
        dataVencimento: new Date(),
      }).success
    ).toBe(false)
  })

  it('deve rejeitar título com descrição curta ou tipo inválido', () => {
    expect(
      createTituloSchema.safeParse({
        tipo: 'receita',
        descricao: 'ab',
        valorOriginalCentavos: 1000,
        dataVencimento: new Date(),
      }).success
    ).toBe(false)
  })

  it('deve validar baixa de título e impedir baixa duplicada ou em título cancelado', () => {
    expect(
      baixaTituloSchema.safeParse({
        valorPagoCentavos: 50000,
        formaPagamento: 'pix',
      }).success
    ).toBe(true)

    expect(
      baixaTituloSchema.safeParse({
        valorPagoCentavos: 0,
        formaPagamento: 'pix',
      }).success
    ).toBe(false)

    expect(podeBaixarTitulo('pendente')).toBe(true)
    expect(podeBaixarTitulo('atrasado')).toBe(true)
    expect(podeBaixarTitulo('pago')).toBe(false)
    expect(podeBaixarTitulo('recebido')).toBe(false)
    expect(podeBaixarTitulo('cancelado')).toBe(false)
  })
})
