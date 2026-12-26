import { describe, it, expect } from 'vitest';
import {
  defaultDataEncerramentoContratos,
  resolveVigenciaContratoEducacaoBasica,
  resolveStatusEstudante,
  sugerirProximaSerie,
  gerarNumeroMatriculaAnual,
} from './ciclo-letivo';

describe('ciclo-letivo (regras anuais Educação Básica)', () => {
  it('encerra em 30/12/2027 mesmo para estudante matriculado em março/2027', () => {
    const vig = resolveVigenciaContratoEducacaoBasica({
      dataInicio: new Date('2027-03-10T12:00:00Z'),
      ano: 2027,
    });

    expect(vig.dataVigenciaFim.getUTCFullYear()).toBe(2027);
    expect(vig.dataVigenciaFim.getUTCMonth()).toBe(11);
    expect(vig.dataVigenciaFim.getUTCDate()).toBe(30);
  });

  it('em 30/12/2027 o estudante ainda está Matriculado - [Turma] - Ativo', () => {
    const status = resolveStatusEstudante({
      matriculas: [
        {
          id: 'mat-2027',
          turmaId: 'turma-5',
          turmaNome: '5º Ano - 2027',
          anoLetivoId: 'ano-2027',
          ano: 2027,
          status: 'ativo',
          dataFimAno: new Date('2027-12-18T00:00:00Z'),
          dataEncerramentoContratos: defaultDataEncerramentoContratos(2027),
        },
      ],
      referenciaData: new Date('2027-12-30T15:00:00Z'),
    });

    expect(status.codigo).toBe('matriculado');
    expect(status.display).toBe('Matriculado - 5º Ano - 2027 - Ativo');
  });

  it('em 31/12/2027 sem renovação aparece como Não matriculado', () => {
    const status = resolveStatusEstudante({
      matriculas: [
        {
          id: 'mat-2027',
          turmaId: 'turma-5',
          turmaNome: '5º Ano - 2027',
          anoLetivoId: 'ano-2027',
          ano: 2027,
          status: 'ativo',
          dataFimAno: new Date('2027-12-18T00:00:00Z'),
          dataEncerramentoContratos: defaultDataEncerramentoContratos(2027),
        },
      ],
      referenciaData: new Date('2027-12-31T00:01:00Z'),
    });

    expect(status).toEqual({
      codigo: 'nao_matriculado',
      label: 'Não matriculado',
      turmaId: null,
      turmaNome: null,
      anoLetivo: null,
      display: 'Não matriculado',
    });
  });

  it('em 31/12/2027 com renovação para 2028 exibe Matriculado - [Nova Turma] - Ativo', () => {
    const status = resolveStatusEstudante({
      matriculas: [
        {
          id: 'mat-2027',
          turmaId: 'turma-5',
          turmaNome: '5º Ano - 2027',
          anoLetivoId: 'ano-2027',
          ano: 2027,
          status: 'ativo',
          dataFimAno: new Date('2027-12-18T00:00:00Z'),
          dataEncerramentoContratos: defaultDataEncerramentoContratos(2027),
        },
        {
          id: 'mat-2028',
          turmaId: 'turma-6',
          turmaNome: '6º Ano - 2028',
          anoLetivoId: 'ano-2028',
          ano: 2028,
          status: 'ativo',
          dataFimAno: new Date('2028-12-18T00:00:00Z'),
          dataEncerramentoContratos: defaultDataEncerramentoContratos(2028),
        },
      ],
      referenciaData: new Date('2027-12-31T09:00:00Z'),
    });

    expect(status.codigo).toBe('matriculado');
    expect(status.anoLetivo).toBe(2028);
    expect(status.display).toBe('Matriculado - 6º Ano - 2028 - Ativo');
  });

  it('considera Não matriculado se o contrato do ano foi cancelado antes de 30/12', () => {
    const status = resolveStatusEstudante({
      matriculas: [
        {
          id: 'mat-2027',
          turmaId: 'turma-5',
          turmaNome: '5º Ano - 2027',
          anoLetivoId: 'ano-2027',
          ano: 2027,
          status: 'ativo',
          dataFimAno: new Date('2027-12-18T00:00:00Z'),
        },
      ],
      contratos: [
        {
          id: 'ctr-2027',
          anoLetivoId: 'ano-2027',
          status: 'cancelado',
          dataVigenciaInicio: new Date('2027-02-01T00:00:00Z'),
          dataVigenciaFim: defaultDataEncerramentoContratos(2027),
        },
      ],
      referenciaData: new Date('2027-06-15T12:00:00Z'),
    });

    expect(status.codigo).toBe('nao_matriculado');
  });

  it('sugere próxima série corretamente conforme aprovação', () => {
    const series = [
      { id: 's5', nome: '5º Ano', ordemExibicao: 8 },
      { id: 's6', nome: '6º Ano', ordemExibicao: 9 },
      { id: 's9', nome: '9º Ano', ordemExibicao: 12 },
    ];

    expect(sugerirProximaSerie(series, 's5', true)?.id).toBe('s6');
    expect(sugerirProximaSerie(series, 's5', false)?.id).toBe('s5');
    expect(sugerirProximaSerie(series, 's9', true)?.id).toBe('s9');
  });

  it('gera número de matrícula anual sem acumular prefixos de anos anteriores', () => {
    expect(gerarNumeroMatriculaAnual(2027, '0142')).toBe('2027-0142');
    expect(gerarNumeroMatriculaAnual(2028, '2027-0142')).toBe('2028-0142');
  });
});
