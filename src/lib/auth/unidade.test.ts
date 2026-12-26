import { describe, it, expect } from 'vitest';
import { resolveUnidadeSelection, type UnidadeVinculo } from './unidade';
import { DEFAULT_UNIDADE_EB_ID } from './unidade-constants';

const unidadeEB: UnidadeVinculo = {
  unidadeId: DEFAULT_UNIDADE_EB_ID,
  nome: 'CSM - Educação Básica',
  slug: 'educacao-basica',
  tipo: 'educacao_basica',
  perfilAcesso: 'professor',
  situacao: 'ativo',
  cargo: 'Professor',
  departamento: 'Pedagógico',
};

const unidadeTec: UnidadeVinculo = {
  unidadeId: '00000000-0000-5000-8000-000000000002',
  nome: 'CSM - Ensino Técnico',
  slug: 'ensino-tecnico',
  tipo: 'tecnico',
  perfilAcesso: 'professor',
  situacao: 'ativo',
  cargo: 'Professor',
  departamento: 'Enfermagem',
};

describe('unidade - resolveUnidadeSelection', () => {
  it('retorna fallback_default quando usuário não possui vínculos em usuario_unidade', () => {
    expect(resolveUnidadeSelection([])).toEqual({
      status: 'fallback_default',
      unidadeId: DEFAULT_UNIDADE_EB_ID,
    });
  });

  it('seleciona automaticamente quando usuário possui apenas 1 unidade', () => {
    expect(resolveUnidadeSelection([unidadeEB], null)).toEqual({
      status: 'selected',
      unidade: unidadeEB,
    });
  });

  it('exige seleção da via quando usuário possui 2+ unidades ativas e nenhum cookie', () => {
    expect(resolveUnidadeSelection([unidadeEB, unidadeTec], null)).toEqual({
      status: 'needs_selection',
      unidades: [unidadeEB, unidadeTec],
    });
  });

  it('respeita cookie válido quando usuário possui 2+ unidades ativas', () => {
    expect(resolveUnidadeSelection([unidadeEB, unidadeTec], unidadeTec.unidadeId)).toEqual({
      status: 'selected',
      unidade: unidadeTec,
    });
  });

  it('ignora cookie de unidade não autorizada e solicita seleção novamente', () => {
    expect(resolveUnidadeSelection([unidadeEB, unidadeTec], 'unidade-invasora')).toEqual({
      status: 'needs_selection',
      unidades: [unidadeEB, unidadeTec],
    });
  });

  it('ignora unidade onde professor está inativo se já estiver ativo em outra', () => {
    const tecInativa: UnidadeVinculo = { ...unidadeTec, situacao: 'inativo' };
    expect(resolveUnidadeSelection([unidadeEB, tecInativa], tecInativa.unidadeId)).toEqual({
      status: 'selected',
      unidade: unidadeEB,
    });
  });
});
