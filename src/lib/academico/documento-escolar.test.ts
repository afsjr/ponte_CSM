import { describe, it, expect } from 'vitest';
import { montarBoletimDocumento, calcularConsolidacaoHistorico } from './documento-escolar';

const periodos4 = [
  { id: 'p1', nome: '1º Bimestre' },
  { id: 'p2', nome: '2º Bimestre' },
  { id: 'p3', nome: '3º Bimestre' },
  { id: 'p4', nome: '4º Bimestre' },
];

describe('montarBoletimDocumento', () => {
  it('calcula médias em escala 0–10 para 4 bimestres e ignora observação numérica do Sponte como conceito', () => {
    const result = montarBoletimDocumento({
      periodos: periodos4,
      avaliacoes: [
        { id: 'a1', disciplinaId: 'd1', disciplinaNome: 'Artes', periodoAvaliativoId: 'p1', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false, formaAvaliacaoDisciplina: 'numerica' },
        { id: 'a2', disciplinaId: 'd1', disciplinaNome: 'Artes', periodoAvaliativoId: 'p2', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false, formaAvaliacaoDisciplina: 'numerica' },
        { id: 'a3', disciplinaId: 'd1', disciplinaNome: 'Artes', periodoAvaliativoId: 'p3', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false, formaAvaliacaoDisciplina: 'numerica' },
        { id: 'a4', disciplinaId: 'd1', disciplinaNome: 'Artes', periodoAvaliativoId: 'p4', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false, formaAvaliacaoDisciplina: 'numerica' },
      ],
      notas: [
        { avaliacaoId: 'a1', valor: 900, observacao: null },
        { avaliacaoId: 'a2', valor: 1000, observacao: null },
        { avaliacaoId: 'a3', valor: 1000, observacao: null },
        { avaliacaoId: 'a4', valor: 1000, observacao: 'Média Final Sponte: 10.0' },
      ],
    });

    expect(result.disciplinas).toHaveLength(1);
    const artes = result.disciplinas[0];
    expect(artes.mediasPorPeriodo['p1']).toEqual({ media: 9, conceito: null });
    expect(artes.mediasPorPeriodo['p2']).toEqual({ media: 10, conceito: null });
    expect(artes.mediasPorPeriodo['p3']).toEqual({ media: 10, conceito: null });
    expect(artes.mediasPorPeriodo['p4']).toEqual({ media: 10, conceito: null });
    expect(artes.mediaFinal).toBe(10); // (9+10+10+10)/4 = 9.75 -> arredonda p/ cima 0.5 -> 10.0
    expect(artes.situacao).toBe('aprovado');
    expect(artes.faltas).toBe(0);
    expect(artes.presencaPerc).toBe(100);
  });

  it('trata disciplina conceitual com valor null e observação como conceito sem média numérica', () => {
    const result = montarBoletimDocumento({
      periodos: [periodos4[0]],
      avaliacoes: [
        { id: 'a1', disciplinaId: 'd1', disciplinaNome: 'Robótica', periodoAvaliativoId: 'p1', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false, formaAvaliacaoDisciplina: 'numerica' },
      ],
      gradeConfig: [
        { disciplinaId: 'd1', obrigatoria: false, formaAvaliacao: 'conceitual' },
      ],
      notas: [
        { avaliacaoId: 'a1', valor: null, observacao: 'Adequado' },
      ],
    });

    const disc = result.disciplinas[0];
    expect(disc.formaAvaliacao).toBe('conceitual');
    expect(disc.obrigatoria).toBe(false);
    expect(disc.mediasPorPeriodo['p1']).toEqual({ media: null, conceito: 'Adequado' });
    expect(disc.mediaFinal).toBeNull();
    expect(disc.situacao).toBe('conceitual');
  });

  it('aplica recuperação de período quando média do período é menor que 6.0', () => {
    const result = montarBoletimDocumento({
      periodos: [periodos4[0]],
      avaliacoes: [
        { id: 'a1', disciplinaId: 'd1', disciplinaNome: 'Matemática', periodoAvaliativoId: 'p1', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false, formaAvaliacaoDisciplina: 'numerica' },
        { id: 'r1', disciplinaId: 'd1', disciplinaNome: 'Matemática', periodoAvaliativoId: 'p1', peso: 1, ehRecuperacao: true, ehRecuperacaoFinal: false, formaAvaliacaoDisciplina: 'numerica' },
      ],
      notas: [
        { avaliacaoId: 'a1', valor: 400, observacao: null },
        { avaliacaoId: 'r1', valor: 800, observacao: null },
      ],
    });

    expect(result.disciplinas[0].mediasPorPeriodo['p1'].media).toBe(6);
    expect(result.disciplinas[0].mediaFinal).toBe(6);
  });

  it('reprova por frequência abaixo de 75% via diário de classe e usa fallback de TotalFaltas sem diário', () => {
    const comDiario = montarBoletimDocumento({
      periodos: [periodos4[0]],
      avaliacoes: [
        { id: 'a1', disciplinaId: 'd1', disciplinaNome: 'História', periodoAvaliativoId: 'p1', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false, formaAvaliacaoDisciplina: 'numerica' },
      ],
      notas: [{ avaliacaoId: 'a1', valor: 900, observacao: null }],
      diarios: [
        { id: 'dr1', disciplinaId: 'd1' },
        { id: 'dr2', disciplinaId: 'd1' },
        { id: 'dr3', disciplinaId: 'd1' },
        { id: 'dr4', disciplinaId: 'd1' },
      ],
      frequencias: [
        { diarioClasseId: 'dr1', presente: true },
        { diarioClasseId: 'dr2', presente: false },
        { diarioClasseId: 'dr3', presente: false },
        { diarioClasseId: 'dr4', presente: true },
      ],
    });

    expect(comDiario.disciplinas[0].faltas).toBe(2);
    expect(comDiario.disciplinas[0].presencaPerc).toBe(50);
    expect(comDiario.disciplinas[0].situacao).toBe('reprovado');

    const semDiario = montarBoletimDocumento({
      periodos: [periodos4[0]],
      avaliacoes: [
        { id: 'a1', disciplinaId: 'd1', disciplinaNome: 'Geografia', periodoAvaliativoId: 'p1', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false, formaAvaliacaoDisciplina: 'numerica' },
      ],
      notas: [{ avaliacaoId: 'a1', valor: 850, observacao: 'Média Final Sponte: 8.5 | TotalFaltas: 4' }],
    });

    expect(semDiario.disciplinas[0].faltas).toBe(4);
    expect(semDiario.disciplinas[0].presencaPerc).toBe(100);
    expect(semDiario.disciplinas[0].situacao).toBe('aprovado');
  });

  it('marca situação como em_andamento quando faltam bimestres lançados', () => {
    const result = montarBoletimDocumento({
      periodos: periodos4,
      avaliacoes: [
        { id: 'a1', disciplinaId: 'd1', disciplinaNome: 'Ciências', periodoAvaliativoId: 'p1', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false, formaAvaliacaoDisciplina: 'numerica' },
        { id: 'a2', disciplinaId: 'd1', disciplinaNome: 'Ciências', periodoAvaliativoId: 'p2', peso: 1, ehRecuperacao: false, ehRecuperacaoFinal: false, formaAvaliacaoDisciplina: 'numerica' },
      ],
      notas: [
        { avaliacaoId: 'a1', valor: 800, observacao: null },
        { avaliacaoId: 'a2', valor: 900, observacao: null },
      ],
    });

    expect(result.disciplinas[0].mediaFinal).toBe(8.5);
    expect(result.disciplinas[0].situacao).toBe('em_andamento');
  });
});

describe('calcularConsolidacaoHistorico', () => {
  it('calcula média geral, frequência geral, carga horária (semanal * 40) e resultado aprovado', () => {
    const consolidacao = calcularConsolidacaoHistorico(
      {
        periodos: periodos4,
        disciplinas: [
          {
            disciplinaId: 'd1',
            disciplinaNome: 'Matemática',
            tipoBase: 'basica',
            formaAvaliacao: 'numerica',
            obrigatoria: true,
            compoeMedia: true,
            mediasPorPeriodo: {},
            mediaFinal: 8.5,
            faltas: 2,
            presencaPerc: 95,
            situacao: 'aprovado',
          },
          {
            disciplinaId: 'd2',
            disciplinaNome: 'Português',
            tipoBase: 'basica',
            formaAvaliacao: 'numerica',
            obrigatoria: true,
            compoeMedia: true,
            mediasPorPeriodo: {},
            mediaFinal: 9.0,
            faltas: 0,
            presencaPerc: 100,
            situacao: 'aprovado',
          },
        ],
      },
      { d1: 5, d2: 4 }
    );

    expect(consolidacao.mediaFinal).toBe(9); // (8.5 + 9.0) / 2 = 8.75 -> arredonda p/ cima 0.5 -> 9.0
    expect(consolidacao.frequenciaFinal).toBe(97.5);
    expect(consolidacao.resultado).toBe('aprovado');
    expect(consolidacao.disciplinasNotas).toEqual([
      {
        disciplinaId: 'd1',
        disciplinaNome: 'Matemática',
        mediaFinal: 8.5,
        frequencia: 95,
        cargaHoraria: 200,
        formaAvaliacao: 'numerica',
        situacao: 'aprovado',
        obrigatoria: true,
        compoeMedia: true,
      },
      {
        disciplinaId: 'd2',
        disciplinaNome: 'Português',
        mediaFinal: 9.0,
        frequencia: 100,
        cargaHoraria: 160,
        formaAvaliacao: 'numerica',
        situacao: 'aprovado',
        obrigatoria: true,
        compoeMedia: true,
      },
    ]);
  });

  it('marca resultado como reprovado quando disciplina obrigatória está reprovada', () => {
    const consolidacao = calcularConsolidacaoHistorico({
      periodos: periodos4,
      disciplinas: [
        {
          disciplinaId: 'd1',
          disciplinaNome: 'História',
          tipoBase: 'basica',
          formaAvaliacao: 'numerica',
          obrigatoria: true,
          compoeMedia: true,
          mediasPorPeriodo: {},
          mediaFinal: 4.5,
          faltas: 10,
          presencaPerc: 65,
          situacao: 'reprovado',
        },
        {
          disciplinaId: 'd2',
          disciplinaNome: 'Artes',
          tipoBase: 'basica',
          formaAvaliacao: 'numerica',
          obrigatoria: true,
          compoeMedia: true,
          mediasPorPeriodo: {},
          mediaFinal: 9.0,
          faltas: 0,
          presencaPerc: 100,
          situacao: 'aprovado',
        },
      ],
    });

    expect(consolidacao.resultado).toBe('reprovado');
  });

  it('ignora disciplinas complementares, não obrigatórias ou compoeMedia=false na média geral, frequência e resultado', () => {
    const incompleto = calcularConsolidacaoHistorico({
      periodos: periodos4,
      disciplinas: [
        {
          disciplinaId: 'd1',
          disciplinaNome: 'Ciências',
          tipoBase: 'basica',
          formaAvaliacao: 'numerica',
          obrigatoria: true,
          compoeMedia: true,
          mediasPorPeriodo: {},
          mediaFinal: 8.0,
          faltas: 0,
          presencaPerc: 100,
          situacao: 'em_andamento',
        },
      ],
    });
    expect(incompleto.resultado).toBe('em_andamento');

    const comComplementares = calcularConsolidacaoHistorico({
      periodos: periodos4,
      disciplinas: [
        {
          disciplinaId: 'd1',
          disciplinaNome: 'Matemática',
          tipoBase: 'basica',
          formaAvaliacao: 'numerica',
          obrigatoria: true,
          compoeMedia: true,
          mediasPorPeriodo: {},
          mediaFinal: 9.0,
          faltas: 0,
          presencaPerc: 100,
          situacao: 'aprovado',
        },
        {
          disciplinaId: 'd2',
          disciplinaNome: 'Português',
          tipoBase: 'basica',
          formaAvaliacao: 'numerica',
          obrigatoria: true,
          compoeMedia: true,
          mediasPorPeriodo: {},
          mediaFinal: 10.0,
          faltas: 0,
          presencaPerc: 100,
          situacao: 'aprovado',
        },
        {
          disciplinaId: 'd3',
          disciplinaNome: 'Empreendedorismo',
          tipoBase: 'complementar',
          formaAvaliacao: 'numerica',
          obrigatoria: false,
          compoeMedia: false,
          mediasPorPeriodo: {},
          mediaFinal: 0,
          faltas: 10,
          presencaPerc: 50,
          situacao: 'em_andamento',
        },
        {
          disciplinaId: 'd4',
          disciplinaNome: 'Socio Emocional',
          tipoBase: 'basica',
          formaAvaliacao: 'numerica',
          obrigatoria: true,
          compoeMedia: false,
          mediasPorPeriodo: {},
          mediaFinal: 0,
          faltas: 5,
          presencaPerc: 60,
          situacao: 'reprovado',
        },
      ],
    });
    expect(comComplementares.mediaFinal).toBe(9.5);
    expect(comComplementares.frequenciaFinal).toBe(100);
    expect(comComplementares.resultado).toBe('aprovado');
    expect(comComplementares.disciplinasNotas).toHaveLength(4);
  });
});
