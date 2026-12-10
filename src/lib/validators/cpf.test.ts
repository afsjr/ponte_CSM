import { describe, it, expect } from 'vitest'
import { stripCpf, isValidCpf, formatCpf } from './cpf'

describe('Validador de CPF', () => {
  it('deve remover máscara e caracteres não numéricos com stripCpf', () => {
    expect(stripCpf('123.456.789-00')).toBe('12345678900')
    expect(stripCpf(' 529.982.247-25 ')).toBe('52998224725')
    expect(stripCpf('')).toBe('')
  })

  it('deve aceitar CPFs matematicamente válidos (com ou sem máscara)', () => {
    expect(isValidCpf('52998224725')).toBe(true)
    expect(isValidCpf('529.982.247-25')).toBe(true)
    expect(isValidCpf('11144477735')).toBe(true)
    expect(isValidCpf('111.444.777-35')).toBe(true)
  })

  it('deve rejeitar CPFs com tamanho incorreto ou vazios', () => {
    expect(isValidCpf('')).toBe(false)
    expect(isValidCpf('123')).toBe(false)
    expect(isValidCpf('123456789012')).toBe(false)
    expect(isValidCpf('abc.def.ghi-jk')).toBe(false)
  })

  it('deve rejeitar sequências repetidas conhecidamente inválidas', () => {
    for (let d = 0; d <= 9; d++) {
      const seq = String(d).repeat(11)
      expect(isValidCpf(seq)).toBe(false)
    }
    expect(isValidCpf('111.111.111-11')).toBe(false)
    expect(isValidCpf('000.000.000-00')).toBe(false)
  })

  it('deve rejeitar CPFs com dígitos verificadores inválidos', () => {
    expect(isValidCpf('123.456.789-00')).toBe(false)
    expect(isValidCpf('52998224720')).toBe(false)
    expect(isValidCpf('52998224735')).toBe(false)
  })

  it('deve formatar CPF corretamente com formatCpf', () => {
    expect(formatCpf('52998224725')).toBe('529.982.247-25')
    expect(formatCpf('529.982.247-25')).toBe('529.982.247-25')
  })
})
