import { describe, it, expect } from 'vitest';
import {
  deterministicUuid,
  isEducacaoBasicaTipoCurso,
  normalizeTurmaNome,
  resolveNivelESerieFromTurma,
  mapTurno,
  mapSituacaoTurma,
  mapEstadoCivil,
  mapGenero,
  mapDiaSemana,
  parseSponteDate,
  parseSponteTime,
  detectIntervalSlots,
  sanitizeAndNormalizeCpf,
  mapPerfilFromCargo,
} from './sponte-mapper';

describe('sponte-mapper (Onda 1 - Educação Básica)', () => {
  it('gera UUID v5 determinístico e idêntico para mesma entidade/ID', () => {
    const id1 = deterministicUuid('turma', 209);
    const id2 = deterministicUuid('turma', '209');
    const id3 = deterministicUuid('aluno', 209);

    expect(id1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(id1).toBe(id2);
    expect(id1).not.toBe(id3);
  });

  it('filtra apenas Educação Básica e exclui Técnico/Profissionalizantes/Livres', () => {
    expect(isEducacaoBasicaTipoCurso(-1)).toBe(true); // Infantil
    expect(isEducacaoBasicaTipoCurso('-2')).toBe(true); // Fund I
    expect(isEducacaoBasicaTipoCurso(-3)).toBe(true); // EM
    expect(isEducacaoBasicaTipoCurso(-4)).toBe(true); // Fund II

    expect(isEducacaoBasicaTipoCurso(1)).toBe(false); // Técnico Enfermagem
    expect(isEducacaoBasicaTipoCurso('2')).toBe(false); // Profissionalizante
    expect(isEducacaoBasicaTipoCurso(3)).toBe(false); // Curso livre
    expect(isEducacaoBasicaTipoCurso('')).toBe(false);
  });

  it('corrige typo "3º AN0 - 2026" (zero no lugar de O)', () => {
    expect(normalizeTurmaNome('3º AN0 - 2026')).toBe('3º Ano - 2026');
  });

  it('desdobra CursoID=25 (Fundamental 1º à 9º Ano) em Fund I e Fund II corretamente', () => {
    const inf = resolveNivelESerieFromTurma('Infantil 03/ 2026', -1);
    expect(inf).toMatchObject({ nivelKey: 'infantil', ehInfantil: true, serieNome: 'Infantil 03' });

    const f1 = resolveNivelESerieFromTurma('3º AN0 - 2026', -2);
    expect(f1).toMatchObject({ nivelKey: 'fundamental_1', ehInfantil: false, serieNome: '3º Ano' });

    const f2 = resolveNivelESerieFromTurma('8º Ano - 2026', -2);
    expect(f2).toMatchObject({ nivelKey: 'fundamental_2', ehInfantil: false, serieNome: '8º Ano' });
  });

  it('mapeia enums do Sponte para enums do schema Drizzle', () => {
    expect(mapTurno(-1)).toBe('manha');
    expect(mapTurno(-2)).toBe('tarde');
    expect(mapTurno(-3)).toBe('noite');
    expect(mapTurno(-4)).toBe('integral');

    expect(mapSituacaoTurma(-1)).toBe('aberta');
    expect(mapSituacaoTurma(-2)).toBe('encerrada');

    expect(mapEstadoCivil(-2)).toBe('casado');
    expect(mapGenero('F')).toBe('feminino');
    expect(mapGenero('', '2')).toBe('masculino');
    expect(mapDiaSemana(2)).toBe('segunda');
    expect(mapDiaSemana(6)).toBe('sexta');
    expect(mapDiaSemana(99)).toBeNull();
  });

  it('parseia datas no formato Sponte US e descarta vazios', () => {
    const d = parseSponteDate('1/30/2026 12:00:00 AM');
    expect(d).not.toBeNull();
    expect(d?.getUTCFullYear()).toBe(2026);
    expect(d?.getUTCMonth()).toBe(0);
    expect(d?.getUTCDate()).toBe(30);
    expect(parseSponteDate('')).toBeNull();
  });

  it('sanitiza CPFs válidos e descarta inválidos/zerados', () => {
    expect(sanitizeAndNormalizeCpf('000.000.000-00')).toEqual({ cpf: null, reason: 'invalid' });
    expect(sanitizeAndNormalizeCpf('')).toEqual({ cpf: null, reason: 'empty' });
    expect(sanitizeAndNormalizeCpf('52998224725')).toEqual({ cpf: '529.982.247-25' });
  });

  it('mapeia perfil de acesso a partir do cargo', () => {
    expect(mapPerfilFromCargo('Diretor(a)', false)).toBe('admin');
    expect(mapPerfilFromCargo('Secretário(a)', false)).toBe('secretaria');
    expect(mapPerfilFromCargo('Coordenador(a) Pedagógico(a)', false)).toBe('coordenacao');
    expect(mapPerfilFromCargo('Professor(a)', true)).toBe('professor');
  });

  it('parseia horários do Sponte (AM/PM, 12h, 24h, fração Excel e sentinela vazio)', () => {
    expect(parseSponteTime('1/1/1900 7:30:00 AM')).toBe('07:30');
    expect(parseSponteTime('1/1/1900 12:00:00 PM')).toBe('12:00');
    expect(parseSponteTime('1/1/1900 12:00:00 AM')).toBe('00:00');
    expect(parseSponteTime('1/1/1900 1:15:00 PM')).toBe('13:15');
    expect(parseSponteTime('1/1/1900 12:00:01 AM')).toBeNull();
    expect(parseSponteTime('7:45')).toBe('07:45');
    expect(parseSponteTime('14:20')).toBe('14:20');
    expect(parseSponteTime(0.5)).toBe('12:00');
    expect(parseSponteTime('')).toBeNull();
    expect(parseSponteTime('invalido')).toBeNull();
  });

  it('detecta intervalo automaticamente quando há lacuna entre aulas e mantém ordem quando não há gap', () => {
    const comGap = detectIntervalSlots([
      { horarioInicio: '10:20', horarioFim: '11:10', label: 'Ciências' },
      { horarioInicio: '07:30', horarioFim: '08:20', label: 'Português' },
      { horarioInicio: '09:10', horarioFim: '10:00', label: 'Português' },
      { horarioInicio: '08:20', horarioFim: '09:10', label: 'Ed. Física' },
    ]);

    expect(comGap).toHaveLength(5);
    expect(comGap.map(s => s.ordemAula)).toEqual([1, 2, 3, 4, 5]);
    expect(comGap[3]).toEqual({
      ehIntervalo: true,
      ordemAula: 4,
      horarioInicio: '10:00',
      horarioFim: '10:20',
      rotuloIntervalo: 'Intervalo',
    });
    expect(comGap[4].ehIntervalo).toBe(false);

    const semGap = detectIntervalSlots([
      { horarioInicio: '07:30', horarioFim: '08:20' },
      { horarioInicio: '08:20', horarioFim: '09:10' },
    ]);
    expect(semGap).toHaveLength(2);
    expect(semGap.every(s => !s.ehIntervalo)).toBe(true);
  });
});
