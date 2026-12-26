import { describe, it, expect } from 'vitest';
import type { UserPermissions } from '@/lib/auth/rbac';
import { MENSAGEM_ACESSO_NEGADO } from './conhecimento';
import {
  getSugestoesContextuaisPorRota,
  resolverContextoRota,
  responderAjudaCampos,
} from './campos-guia';

const BASE: UserPermissions = {
  isFuncionario: false,
  isAdmin: false,
  isAluno: false,
  isResponsavel: false,
  situacao: 'ativo',
  perfilAcesso: null,
  canAccessCadastros: false,
  canAccessSecretaria: false,
  canAccessPedagogico: false,
  canManagePedagogico: false,
  canAccessAee: false,
  canManageAee: false,
  canAccessFinanceiro: false,
  canAccessRh: false,
  canAccessConfiguracoes: false,
};

const PROFESSOR: UserPermissions = {
  ...BASE,
  isFuncionario: true,
  perfilAcesso: 'professor',
  canAccessPedagogico: true,
  canAccessAee: true,
};

const COORDENACAO: UserPermissions = {
  ...BASE,
  isFuncionario: true,
  perfilAcesso: 'coordenacao',
  canAccessCadastros: true,
  canAccessPedagogico: true,
  canManagePedagogico: true,
  canAccessAee: true,
  canManageAee: true,
};

const SECRETARIA: UserPermissions = {
  ...BASE,
  isFuncionario: true,
  perfilAcesso: 'secretaria',
  canAccessCadastros: true,
  canAccessSecretaria: true,
};

describe('campos-guia (ajuda contextual campo a campo)', () => {
  it('retorna guia de Diário de Classe para professor em /pedagogico', () => {
    const resp = responderAjudaCampos('Como preencher os campos desta tela?', PROFESSOR, '/pedagogico');
    expect(resp).not.toBeNull();
    expect(resp?.status).toBe('ok');
    expect(resp?.titulo).toContain('Diário de Classe');
    expect(resp?.mensagem).toContain('Conteúdo Ministrado');
    expect(resp?.mensagem).not.toContain('Outros formulários');
    expect(resp?.mensagem).not.toContain('Grade Curricular');
  });

  it('retorna guia de Evolução do Professor para professor em /aee', () => {
    const resp = responderAjudaCampos('Como preencher os campos desta tela?', PROFESSOR, '/aee');
    expect(resp).not.toBeNull();
    expect(resp?.status).toBe('ok');
    expect(resp?.titulo).toContain('Evolução do Professor');
    expect(resp?.mensagem).toContain('Papel do Autor');
    expect(resp?.mensagem).not.toContain('Diagnóstico');
  });

  it('nega ao professor guias de formulários proibidos com mensagem exata', () => {
    const perguntasProibidas = [
      'Como preencher os campos da grade curricular?',
      'Como preencher os campos de matrícula?',
      'Como preencher os campos do financeiro?',
      'Como preencher o prontuário e PEI no AEE?',
      'Como preencher os campos de dossiê e férias no RH?',
      'Como preencher os campos da gestão de acessos?',
    ];

    for (const pergunta of perguntasProibidas) {
      const resp = responderAjudaCampos(pergunta, PROFESSOR, '/pedagogico');
      expect(resp, `Deveria negar: "${pergunta}"`).toEqual({
        status: 'denied',
        mensagem: MENSAGEM_ACESSO_NEGADO,
      });
    }
  });

  it('permite que coordenação consulte os campos da grade curricular', () => {
    const resp = responderAjudaCampos('Como preencher os campos da grade curricular?', COORDENACAO, '/pedagogico');
    expect(resp?.status).toBe('ok');
    expect(resp?.titulo).toContain('Grade Curricular');
    expect(resp?.mensagem).toContain('Obrigatória');
    expect(resp?.mensagem).toContain('Compõe Média');
    expect(resp?.mensagem).toContain('Forma de Avaliação');
    expect(resp?.mensagem).toContain('Conceitual');
  });

  it('permite que secretaria consulte os campos de matrícula e rematrícula', () => {
    const resp = responderAjudaCampos('Como preencher os campos de matrícula?', SECRETARIA, '/secretaria');
    expect(resp?.status).toBe('ok');
    expect(resp?.titulo).toContain('Matrícula');
    expect(resp?.mensagem).toContain('Rematrícula');
    expect(resp?.mensagem).toContain('Número da Matrícula');
  });

  it('nega ajuda contextual de tela proibida mesmo em pergunta genérica', () => {
    const resp = responderAjudaCampos('Como preencher os campos desta tela?', PROFESSOR, '/secretaria');
    expect(resp).toEqual({
      status: 'denied',
      mensagem: MENSAGEM_ACESSO_NEGADO,
    });
  });

  it('lista apenas rotas e formulários permitidos em getSugestoesContextuaisPorRota', () => {
    const mapa = getSugestoesContextuaisPorRota(PROFESSOR);
    expect(Object.keys(mapa).sort()).toEqual(['/aee', '/pedagogico']);
    expect(mapa['/pedagogico'].sugestoes.map((s) => s.id)).toEqual(['campos-pedagogico-diario']);
    expect(mapa['/aee'].sugestoes.map((s) => s.id)).toEqual(['campos-aee-evolucao']);
    expect(resolverContextoRota('/pedagogico/diario', mapa)?.telaLabel).toBe('Pedagógico');
    expect(resolverContextoRota('/secretaria', mapa)).toBeNull();
  });

  it('bloqueia conta inativa em sugestões contextuais e respostas', () => {
    const inativo: UserPermissions = { ...PROFESSOR, situacao: 'inativo' };
    expect(getSugestoesContextuaisPorRota(inativo)).toEqual({});
    expect(responderAjudaCampos('Como preencher os campos desta tela?', inativo, '/pedagogico')).toEqual({
      status: 'denied',
      mensagem: MENSAGEM_ACESSO_NEGADO,
    });
  });

  it('retorna null quando a pergunta não é sobre preenchimento de campos', () => {
    expect(responderAjudaCampos('Quais são minhas turmas?', PROFESSOR, '/pedagogico')).toBeNull();
    expect(responderAjudaCampos('Onde consultar o calendário escolar?', PROFESSOR, '/pedagogico')).toBeNull();
  });
});
