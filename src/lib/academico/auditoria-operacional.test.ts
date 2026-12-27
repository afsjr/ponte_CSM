import { describe, it, expect } from 'vitest';
import {
  auditarPendenciasCenso,
  auditarNotasEmAberto,
  identificarRiscoAcademico,
  auditarPendenciasRh,
} from './auditoria-operacional';

describe('auditoria-operacional', () => {
  it('auditarPendenciasCenso detecta CPF, data nascimento, CEP e responsável ausentes', () => {
    const res = auditarPendenciasCenso([
      {
        alunoId: 'a1',
        nomeCompleto: 'Beatriz Completa',
        turmaNome: '1º Ano',
        cpf: '123.456.789-00',
        dataNascimento: new Date('2018-05-10'),
        possuiEnderecoComCep: true,
        possuiResponsavel: true,
      },
      {
        alunoId: 'a2',
        nomeCompleto: 'Carlos Incompleto',
        turmaNome: '2º Ano',
        cpf: null,
        dataNascimento: null,
        possuiEnderecoComCep: false,
        possuiResponsavel: false,
      },
      {
        alunoId: 'a3',
        nomeCompleto: 'Ana Parcial',
        turmaNome: '1º Ano',
        cpf: '   ',
        dataNascimento: new Date('2018-01-01'),
        possuiEnderecoComCep: true,
        possuiResponsavel: true,
      },
    ]);

    expect(res.totalAlunosAnalisados).toBe(3);
    expect(res.totalComPendencia).toBe(2);
    expect(res.resumo).toEqual({
      semCpf: 2,
      semDataNascimento: 1,
      semEnderecoCep: 1,
      semResponsavel: 1,
    });
    expect(res.itens[0].alunoId).toBe('a2');
    expect(res.itens[0].pendencias).toHaveLength(4);
    expect(res.itens[1].alunoId).toBe('a3');
  });

  it('auditarNotasEmAberto ignora Infantil, períodos futuros e disciplinas não obrigatórias', () => {
    const ref = new Date('2026-06-15');
    const res = auditarNotasEmAberto({
      turmas: [
        { turmaId: 't-inf', turmaNome: 'Infantil 3', serieId: 's-inf', ehInfantil: true, totalAlunosAtivos: 15 },
        { turmaId: 't-1', turmaNome: '1º Ano', serieId: 's-1', ehInfantil: false, totalAlunosAtivos: 20 },
      ],
      grades: [
        { serieId: 's-inf', disciplinaId: 'd-lud', disciplinaNome: 'Lúdico', obrigatoria: true, tipoBase: 'basica', formaAvaliacaoEfetiva: 'conceitual' },
        { serieId: 's-1', disciplinaId: 'd-mat', disciplinaNome: 'Matemática', obrigatoria: true, tipoBase: 'basica', formaAvaliacaoEfetiva: 'numerica' },
        { serieId: 's-1', disciplinaId: 'd-por', disciplinaNome: 'Português', obrigatoria: true, tipoBase: 'basica', formaAvaliacaoEfetiva: 'numerica' },
        { serieId: 's-1', disciplinaId: 'd-emp', disciplinaNome: 'Empreendedorismo', obrigatoria: false, tipoBase: 'complementar', formaAvaliacaoEfetiva: 'conceitual' },
      ],
      periodos: [
        { id: 'p1', nome: '1º Bimestre', numero: 1, dataInicio: new Date('2026-02-01') },
        { id: 'p2', nome: '2º Bimestre', numero: 2, dataInicio: new Date('2026-05-01') },
        { id: 'p3', nome: '3º Bimestre', numero: 3, dataInicio: new Date('2026-08-01') },
      ],
      lancamentos: [
        { turmaId: 't-1', disciplinaId: 'd-mat', periodoAvaliativoId: 'p1', alunosComNota: 20 },
        { turmaId: 't-1', disciplinaId: 'd-por', periodoAvaliativoId: 'p1', alunosComNota: 18 },
        { turmaId: 't-1', disciplinaId: 'd-mat', periodoAvaliativoId: 'p2', alunosComNota: 15 },
      ],
      referencia: ref,
    });

    expect(res.totalPendencias).toBe(3);
    expect(res.itens.map((i) => `${i.periodoNome}:${i.disciplinaNome}:${i.faltantes}`)).toEqual([
      '1º Bimestre:Português:2',
      '2º Bimestre:Matemática:5',
      '2º Bimestre:Português:20',
    ]);
  });

  it('identificarRiscoAcademico aplica limiares de frequência (<75%, <80%), média <6,0 e queda >=2,0', () => {
    const res = identificarRiscoAcademico([
      {
        matriculaId: 'm1',
        alunoId: 'a1',
        nomeCompleto: 'Aluno Crítico',
        turmaNome: '7º Ano',
        totalAulasRegistradas: 100,
        totalPresencas: 72,
        notasOficiaisPorPeriodo: [
          { periodoNumero: 1, periodoNome: '1º Bim', media0a10: 7.0 },
          { periodoNumero: 2, periodoNome: '2º Bim', media0a10: 4.5 },
        ],
      },
      {
        matriculaId: 'm2',
        alunoId: 'a2',
        nomeCompleto: 'Aluno Atenção',
        turmaNome: '8º Ano',
        totalAulasRegistradas: 100,
        totalPresencas: 78,
        notasOficiaisPorPeriodo: [
          { periodoNumero: 1, periodoNome: '1º Bim', media0a10: 8.5 },
          { periodoNumero: 2, periodoNome: '2º Bim', media0a10: 6.5 },
        ],
      },
      {
        matriculaId: 'm3',
        alunoId: 'a3',
        nomeCompleto: 'Aluno OK',
        turmaNome: '8º Ano',
        totalAulasRegistradas: 100,
        totalPresencas: 95,
        notasOficiaisPorPeriodo: [
          { periodoNumero: 1, periodoNome: '1º Bim', media0a10: 8.0 },
          { periodoNumero: 2, periodoNome: '2º Bim', media0a10: 8.5 },
        ],
      },
    ]);

    expect(res.totalEmRisco).toBe(2);
    expect(res.criticos).toBe(1);
    expect(res.emAtencao).toBe(1);
    expect(res.itens[0].alunoId).toBe('a1');
    expect(res.itens[0].flags.map((f) => f.codigo)).toEqual([
      'frequencia_critica',
      'media_baixa',
      'queda_rendimento',
    ]);
    expect(res.itens[1].alunoId).toBe('a2');
    expect(res.itens[1].flags.map((f) => f.codigo)).toEqual([
      'frequencia_alerta',
      'queda_rendimento',
    ]);
  });

  it('auditarPendenciasRh detecta dossiê ausente, docs vencidos/vencendo e férias sem programação', () => {
    const ref = new Date('2026-12-26');
    const res = auditarPendenciasRh({
      colaboradores: [
        { pessoaId: 'c1', nomeCompleto: 'Maria Ativa', situacao: 'ativo', possuiDossie: true, dataAdmissao: new Date('2024-01-10') },
        { pessoaId: 'c2', nomeCompleto: 'João Sem Dossiê', situacao: 'ativo', possuiDossie: false, dataAdmissao: null },
        { pessoaId: 'c3', nomeCompleto: 'Ex Colaborador', situacao: 'inativo', possuiDossie: false, dataAdmissao: null },
      ],
      documentos: [
        { id: 'doc1', pessoaId: 'c1', tipoDocumento: 'ASO', dataValidade: new Date('2026-12-01') },
        { id: 'doc2', pessoaId: 'c1', tipoDocumento: 'Certificado', dataValidade: new Date('2027-01-15') },
      ],
      ferias: [
        {
          id: 'f1',
          pessoaId: 'c2',
          periodoAquisitivoInicio: new Date('2025-01-01'),
          periodoAquisitivoFim: new Date('2026-01-01'),
          dataInicioGozo: new Date('2027-01-05'),
          dataFimGozo: new Date('2027-01-25'),
          status: 'programada',
        },
      ],
      referencia: ref,
    });

    expect(res.totalAlertas).toBe(5);
    expect(res.criticos).toBe(2); // ASO vencido + férias sem programação de c1
    expect(res.alertas).toBe(3); // Certificado vencendo + sem dossiê c2 + férias próximas c2
    expect(res.itens.some((i) => i.pessoaId === 'c3')).toBe(false);
  });
});
