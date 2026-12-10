import { describe, it, expect } from 'vitest'
import {
  parseNotaEscolar,
  lancarNotaSchema,
} from './notas'

describe('Validador de Notas - Formato e Limites', () => {
  it('deve aceitar nota null, undefined ou string vazia como nota pendente (null)', () => {
    expect(parseNotaEscolar(null)).toEqual({ valid: true, value: null })
    expect(parseNotaEscolar(undefined)).toEqual({ valid: true, value: null })
    expect(parseNotaEscolar('')).toEqual({ valid: true, value: null })
    expect(parseNotaEscolar('   ')).toEqual({ valid: true, value: null })
  })

  it('deve aceitar notas válidas entre 0 e 10 com ponto ou vírgula', () => {
    expect(parseNotaEscolar(0)).toEqual({ valid: true, value: 0 })
    expect(parseNotaEscolar(10)).toEqual({ valid: true, value: 10 })
    expect(parseNotaEscolar(7.5)).toEqual({ valid: true, value: 7.5 })
    expect(parseNotaEscolar('7,5')).toEqual({ valid: true, value: 7.5 })
    expect(parseNotaEscolar(' 8.25 ')).toEqual({ valid: true, value: 8.25 })
  })

  it('deve rejeitar notas negativas ou maiores que 10 sem fazer clamp silencioso', () => {
    const neg = parseNotaEscolar(-1)
    expect(neg.valid).toBe(false)

    const acima = parseNotaEscolar(10.1)
    expect(acima.valid).toBe(false)

    const escalaCem = parseNotaEscolar(85)
    expect(escalaCem.valid).toBe(false)
  })

  it('deve rejeitar strings inválidas, letras misturadas ou NaN/Infinity', () => {
    expect(parseNotaEscolar('abc').valid).toBe(false)
    expect(parseNotaEscolar('7a').valid).toBe(false)
    expect(parseNotaEscolar('7.5.2').valid).toBe(false)
    expect(parseNotaEscolar(NaN).valid).toBe(false)
    expect(parseNotaEscolar(Infinity).valid).toBe(false)
  })

  it('deve validar payload completo de lançamento de nota com Zod', () => {
    const ok = lancarNotaSchema.safeParse({
      avaliacaoId: 'av-1',
      matriculaId: 'mat-1',
      valor: '8,5',
    })
    expect(ok.success).toBe(true)

    const invalido = lancarNotaSchema.safeParse({
      avaliacaoId: 'av-1',
      matriculaId: 'mat-1',
      valor: 15,
    })
    expect(invalido.success).toBe(false)
  })
})
