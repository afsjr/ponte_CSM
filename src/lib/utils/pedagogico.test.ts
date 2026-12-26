import { describe, it, expect } from 'vitest'
import {
  arredondarNotaEscolar,
  calcularMediaComRecuperacao,
  calcularMediaBimestral,
  calcularSituacaoFinal,
  notaParaCentesimos,
  centesimosParaNota,
} from './pedagogico'

describe('Regras Pedagógicas - Arredondamento de Notas', () => {
  it('deve retornar null para valores vazios ou inválidos', () => {
    expect(arredondarNotaEscolar(null)).toBeNull()
    expect(arredondarNotaEscolar(undefined)).toBeNull()
    expect(arredondarNotaEscolar('')).toBeNull()
    expect(arredondarNotaEscolar('abc')).toBeNull()
  })

  it('deve manter limites de 0 a 10', () => {
    expect(arredondarNotaEscolar(-1.5)).toBe(0)
    expect(arredondarNotaEscolar(11.2)).toBe(10)
  })

  it('deve arredondar notas com final .1 a .4 para .5 acima (0.5 pra cima)', () => {
    expect(arredondarNotaEscolar(7.1)).toBe(7.5)
    expect(arredondarNotaEscolar(7.2)).toBe(7.5)
    expect(arredondarNotaEscolar(7.3)).toBe(7.5)
    expect(arredondarNotaEscolar(7.4)).toBe(7.5)
    expect(arredondarNotaEscolar('6,2')).toBe(6.5)
    expect(arredondarNotaEscolar('6.4')).toBe(6.5)
  })

  it('deve arredondar notas com final .6 a .9 para o próximo inteiro (.0)', () => {
    expect(arredondarNotaEscolar(7.6)).toBe(8.0)
    expect(arredondarNotaEscolar(7.7)).toBe(8.0)
    expect(arredondarNotaEscolar(7.8)).toBe(8.0)
    expect(arredondarNotaEscolar(7.9)).toBe(8.0)
    expect(arredondarNotaEscolar('6,8')).toBe(7.0)
  })

  it('deve manter intactos valores exatos terminados em .0 ou .5 (inclusive contra deriva de ponto flutuante)', () => {
    expect(arredondarNotaEscolar(0)).toBe(0)
    expect(arredondarNotaEscolar(7.0)).toBe(7.0)
    expect(arredondarNotaEscolar(7.5)).toBe(7.5)
    expect(arredondarNotaEscolar(10.0)).toBe(10.0)
    expect(arredondarNotaEscolar('8.0')).toBe(8.0)
    expect(arredondarNotaEscolar('8.5')).toBe(8.5)
    expect(arredondarNotaEscolar(7.000000000000001)).toBe(7.0)
    expect(arredondarNotaEscolar(0.1 + 0.2 + 6.7)).toBe(7.0)
  })
})

describe('Regras Pedagógicas - Média com Recuperação', () => {
  it('deve calcular a média aritmética e aplicar arredondamento', () => {
    const res1 = calcularMediaComRecuperacao(5.0, 6.0)
    expect(res1.mediaFinal).toBe(5.5)
    expect(res1.aprovado).toBe(false)

    const res2 = calcularMediaComRecuperacao(5.0, 7.0)
    expect(res2.mediaFinal).toBe(6.0)
    expect(res2.aprovado).toBe(true)
  })

  it('deve aplicar arredondamento do teto de 0.5 sobre a média da recuperação', () => {
    const res = calcularMediaComRecuperacao(5.0, 6.3)
    expect(res.mediaFinal).toBe(6.0)
    expect(res.aprovado).toBe(true)
  })
})

describe('Regras Pedagógicas - Falta de Notas e Situação Final', () => {
  it('não deve confundir nota faltante (null) com nota 0 na média bimestral', () => {
    const res = calcularMediaBimestral([
      { valor: 8.0, peso: 1 },
      { valor: null, peso: 1 },
    ])
    expect(res.media).toBe(8.0)
    expect(res.totalAvaliacoes).toBe(2)
    expect(res.avaliacoesLancadas).toBe(1)
    expect(res.incompleto).toBe(true)
  })

  it('deve contabilizar nota 0 real no cálculo da média', () => {
    const res = calcularMediaBimestral([
      { valor: 8.0, peso: 1 },
      { valor: 0, peso: 1 },
    ])
    expect(res.media).toBe(4.0)
    expect(res.avaliacoesLancadas).toBe(2)
    expect(res.incompleto).toBe(false)
  })

  it('deve retornar em_andamento se faltam notas, e reprovar se frequência < 75%', () => {
    expect(
      calcularSituacaoFinal({
        mediaFinal: 8.5,
        percentualFrequencia: 90,
        notasIncompletas: true,
      })
    ).toBe('em_andamento')

    expect(
      calcularSituacaoFinal({
        mediaFinal: 9.0,
        percentualFrequencia: 74.9,
        notasIncompletas: false,
      })
    ).toBe('reprovado')

    expect(
      calcularSituacaoFinal({
        mediaFinal: 7.0,
        percentualFrequencia: 75,
        notasIncompletas: false,
      })
    ).toBe('aprovado')

    expect(
      calcularSituacaoFinal({
        mediaFinal: 5.5,
        percentualFrequencia: 80,
        notasIncompletas: false,
      })
    ).toBe('recuperacao')

    expect(
      calcularSituacaoFinal({
        mediaFinal: 5.5,
        percentualFrequencia: 80,
        notaRecuperacao: 6.5,
        notasIncompletas: false,
      })
    ).toBe('aprovado')
  })
})

describe('Regras Pedagógicas - Conversão de Escala (Centésimos)', () => {
  it('deve converter notas 0–10 para inteiro em centésimos e vice-versa', () => {
    expect(notaParaCentesimos(0)).toBe(0)
    expect(notaParaCentesimos(7.5)).toBe(750)
    expect(notaParaCentesimos(10)).toBe(1000)
    expect(notaParaCentesimos(null)).toBeNull()
    expect(notaParaCentesimos(undefined)).toBeNull()

    expect(centesimosParaNota(0)).toBe(0)
    expect(centesimosParaNota(750)).toBe(7.5)
    expect(centesimosParaNota(1000)).toBe(10)
    expect(centesimosParaNota(null)).toBeNull()
    expect(centesimosParaNota(undefined)).toBeNull()
  })
})
