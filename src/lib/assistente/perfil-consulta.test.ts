import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { UserPermissions } from '@/lib/auth/rbac';

const mockSelect = vi.fn();

vi.mock('@/db', () => ({
  db: {
    select: (...args: unknown[]) => mockSelect(...args),
  },
}));

import { maskCpf, consultarDadosProprioPerfil } from './perfil-consulta';

function makeChain(rows: unknown[]) {
  const chain: Record<string, unknown> = {
    from: () => chain,
    innerJoin: () => chain,
    leftJoin: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: () => Promise.resolve(rows),
    then: (resolve: (v: unknown[]) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(rows).then(resolve, reject),
  };
  return chain;
}

const PROFESSOR: UserPermissions = {
  isFuncionario: true,
  isAdmin: false,
  isAluno: false,
  isResponsavel: false,
  situacao: 'ativo',
  perfilAcesso: 'professor',
  canAccessCadastros: false,
  canAccessSecretaria: false,
  canAccessPedagogico: true,
  canManagePedagogico: false,
  canAccessAee: true,
  canManageAee: false,
  canAccessFinanceiro: false,
  canAccessRh: false,
  canAccessConfiguracoes: false,
};

describe('perfil-consulta (Assistente Ponte CSM)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mascara CPF no padrão LGPD e ignora valores inválidos', () => {
    expect(maskCpf('123.456.789-01')).toBe('***.456.789-**');
    expect(maskCpf('12345678901')).toBe('***.456.789-**');
    expect(maskCpf('12345')).toBeNull();
    expect(maskCpf(null)).toBeNull();
    expect(maskCpf(undefined)).toBeNull();
  });

  it('retorna meus_dados com CPF mascarado e sem expor campos sensíveis', async () => {
    mockSelect
      .mockReturnValueOnce(
        makeChain([{ cargo: 'Professora', departamento: 'Pedagógico', registroProfissional: 'MEC-123' }])
      )
      .mockReturnValueOnce(
        makeChain([{ nomeCompleto: 'Maria Silva', cpf: '123.456.789-01', situacao: 'ativo' }])
      )
      .mockReturnValueOnce(
        makeChain([
          { tipo: 'email', valor: 'maria@csmeducacao.com', principal: true },
          { tipo: 'celular', valor: '(11) 99999-0000', principal: true },
        ])
      )
      .mockReturnValueOnce(
        makeChain([{ unidadeId: 'u-1', nome: 'Educação Básica', situacao: 'ativo' }])
      );

    const res = await consultarDadosProprioPerfil({
      intent: 'meus_dados',
      userId: 'prof-1',
      userEmail: 'maria@csmeducacao.com',
      unidadeId: 'u-1',
      permissions: PROFESSOR,
    });

    expect(res.status).toBe('ok');
    expect(res.titulo).toBe('Meus Dados e Perfil');
    expect(res.mensagem).toContain('Maria Silva');
    expect(res.mensagem).toContain('***.456.789-**');
    expect(res.mensagem).not.toContain('123.456.789-01');
    expect(res.mensagem).toContain('Educação Básica');
    expect(res.mensagem).toContain('Professora');
    expect(res.mensagem).not.toMatch(/salario|pix|agencia|conta banc/i);
  });

  it('lista turmas e disciplinas alocadas do professor', async () => {
    mockSelect.mockReturnValueOnce(
      makeChain([
        {
          turmaId: 't-1',
          turmaNome: '6º Ano A',
          turno: 'manha',
          ano: 2026,
          anoAtivo: true,
          disciplinaNome: 'Matemática',
        },
        {
          turmaId: 't-1',
          turmaNome: '6º Ano A',
          turno: 'manha',
          ano: 2026,
          anoAtivo: true,
          disciplinaNome: 'Ciências',
        },
      ])
    );

    const res = await consultarDadosProprioPerfil({
      intent: 'minhas_turmas',
      userId: 'prof-1',
      unidadeId: 'u-1',
      permissions: PROFESSOR,
    });

    expect(res.status).toBe('ok');
    expect(res.atalho).toEqual({ href: '/pedagogico', label: 'Abrir Diário de Classe' });
    expect(res.mensagem).toContain('6º Ano A');
    expect(res.mensagem).toContain('Matemática, Ciências');
  });

  it('retorna mensagem amigável quando não há turmas alocadas', async () => {
    mockSelect.mockReturnValueOnce(makeChain([]));

    const res = await consultarDadosProprioPerfil({
      intent: 'minhas_turmas',
      userId: 'prof-1',
      unidadeId: 'u-1',
      permissions: PROFESSOR,
    });

    expect(res.status).toBe('ok');
    expect(res.mensagem).toContain('nenhuma alocação encontrada');
  });

  it('retorna meus_dados_funcionais com cargo e férias sem vazar salário ou dados bancários', async () => {
    mockSelect
      .mockReturnValueOnce(
        makeChain([
          {
            cargo: 'Professora',
            departamento: 'Pedagógico',
            dataAdmissao: new Date('2023-02-01T00:00:00Z'),
            cargaHoraria: 40,
            registroProfissional: 'REG-99',
            feriasProximasInicio: null,
            feriasProximasFim: null,
            feriasUltimoPeriodo: '2025/2026',
          },
        ])
      )
      .mockReturnValueOnce(
        makeChain([
          {
            dataInicioGozo: new Date('2027-01-05T00:00:00Z'),
            dataFimGozo: new Date('2027-02-03T00:00:00Z'),
            status: 'programada',
          },
        ])
      );

    const res = await consultarDadosProprioPerfil({
      intent: 'meus_dados_funcionais',
      userId: 'prof-1',
      unidadeId: 'u-1',
      permissions: PROFESSOR,
    });

    expect(res.status).toBe('ok');
    expect(res.titulo).toBe('Meus Dados Funcionais e Férias');
    expect(res.mensagem).toContain('Professora');
    expect(res.mensagem).toContain('01/02/2023');
    expect(res.mensagem).toContain('40h');
    expect(res.mensagem).toContain('05/01/2027 a 03/02/2027 (Programada)');
    expect(res.mensagem).not.toMatch(/salario|pix|agencia|banco/i);
  });
});
