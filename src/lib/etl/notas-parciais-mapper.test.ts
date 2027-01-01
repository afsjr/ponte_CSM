import { describe, it, expect } from 'vitest';
import {
  normalizarNomeAvaliacaoSponte,
  parseNotaParcialSponte,
  calcularDataAplicacaoParcial,
} from './notas-parciais-mapper';

describe('ETL Notas Parciais — Mapper Sponte → Ponte CSM', () => {
  it('padroniza variações de nomes e tipos do Sponte', () => {
    expect(normalizarNomeAvaliacaoSponte('Mônica prév')).toEqual({
      descricao: 'Mônica Prev',
      tipo: 'prova',
    });
    expect(normalizarNomeAvaliacaoSponte('MONICA PRE4V')).toEqual({
      descricao: 'Mônica Prev',
      tipo: 'prova',
    });
    expect(normalizarNomeAvaliacaoSponte('MP')).toEqual({
      descricao: 'Mônica Prev',
      tipo: 'prova',
    });
    expect(normalizarNomeAvaliacaoSponte('Nota livre')).toEqual({
      descricao: 'Nota Livre',
      tipo: 'participacao',
    });
    expect(normalizarNomeAvaliacaoSponte('NL')).toEqual({
      descricao: 'Nota Livre',
      tipo: 'participacao',
    });
    expect(normalizarNomeAvaliacaoSponte('AB')).toEqual({
      descricao: 'Avaliação Bimestral',
      tipo: 'prova',
    });
    expect(normalizarNomeAvaliacaoSponte('Avaliação')).toEqual({
      descricao: 'Avaliação Bimestral',
      tipo: 'prova',
    });
    expect(normalizarNomeAvaliacaoSponte('Trabalho')).toEqual({
      descricao: 'Trabalho',
      tipo: 'trabalho',
    });
    expect(normalizarNomeAvaliacaoSponte('Seminário')).toEqual({
      descricao: 'Seminário',
      tipo: 'seminario',
    });
    expect(normalizarNomeAvaliacaoSponte('Atividade Extra')).toEqual({
      descricao: 'Atividade Extra',
      tipo: 'outro',
    });
  });

  it('ignora -1/vazios/inválidos, preserva 0 real e arredonda no 0.5', () => {
    expect(parseNotaParcialSponte('-1')).toBeNull();
    expect(parseNotaParcialSponte(-1)).toBeNull();
    expect(parseNotaParcialSponte('')).toBeNull();
    expect(parseNotaParcialSponte(null)).toBeNull();
    expect(parseNotaParcialSponte('11')).toBeNull();
    expect(parseNotaParcialSponte('abc')).toBeNull();

    expect(parseNotaParcialSponte('0')).toBe(0);
    expect(parseNotaParcialSponte(0)).toBe(0);
    expect(parseNotaParcialSponte('7.3')).toBe(7.5);
    expect(parseNotaParcialSponte('6,8')).toBe(7.0);
    expect(parseNotaParcialSponte('8.5')).toBe(8.5);
    expect(parseNotaParcialSponte('10')).toBe(10.0);
  });

  it('gera datas sintéticas ordenadas dentro de cada bimestre', () => {
    const d1 = calcularDataAplicacaoParcial(2026, 1, 1);
    const d2 = calcularDataAplicacaoParcial(2026, 1, 2);
    const d3 = calcularDataAplicacaoParcial(2026, 1, 3);
    const d4 = calcularDataAplicacaoParcial(2026, 1, 4);

    expect(d1.getTime()).toBeLessThan(d2.getTime());
    expect(d2.getTime()).toBeLessThan(d3.getTime());
    expect(d3.getTime()).toBeLessThan(d4.getTime());
    expect(d1.getUTCFullYear()).toBe(2026);
    expect(d1.getUTCMonth()).toBe(2); // março
  });
});
