import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getAlunoPorLoginPortal,
  getMatriculasAtivasAluno,
  getNotasAlunoPorBimestre,
  getNotasAlunoTodosBimestres,
  getAvisosAluno,
  marcarAvisoComoCiente,
  getHorarioAluno,
  getDashboardResponsavel,
} from './portal';
import { db } from '@/db';

// Mock Drizzle
vi.mock('@/db', () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  }
}));

// Mock next/cache
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

// Mock Supabase Auth
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: 'mock-auth-user-id', email: 'aluno@test.com' } }
      })
    }
  })
}));

// Mock Guards & RBAC
vi.mock('@/lib/auth/guards', () => ({
  requireUser: vi.fn().mockResolvedValue({ id: 'mock-auth-user-id', email: 'aluno@test.com' }),
  requirePermission: vi.fn().mockResolvedValue({
    user: { id: 'mock-auth-user-id', email: 'aluno@test.com' },
    permissions: { isFuncionario: true, isAdmin: true, canAccessSecretaria: true, canAccessPedagogico: true },
  }),
  requirePortalAccess: vi.fn().mockResolvedValue({
    user: { id: 'mock-auth-user-id', email: 'aluno@test.com' },
    permissions: { isFuncionario: true, isAdmin: true, canAccessSecretaria: true, canAccessPedagogico: true },
  }),
}));

vi.mock('@/lib/auth/rbac', () => ({
  getUserPermissions: vi.fn().mockResolvedValue({
    isFuncionario: true,
    isAdmin: true,
    canAccessSecretaria: true,
    canAccessPedagogico: true,
  }),
}));

/**
 * Cria um mock encadeável que resolve para `finalValue` na última chamada.
 * Todas as chamadas intermediárias (innerJoin, where, orderBy, limit...) retornam o próprio objeto.
 */
function chainable(finalValue: unknown) {
  const obj: any = {};
  const methods = ['from', 'innerJoin', 'leftJoin', 'where', 'orderBy', 'limit', 'offset'];
  for (const m of methods) {
    obj[m] = vi.fn(() => obj);
  }
  // Torna o objeto "thenable" para que o await resolva para finalValue
  obj.then = (resolve: (v: unknown) => unknown) => resolve(finalValue);
  return obj;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Portal - Server Actions', () => {
  describe('getAlunoPorLoginPortal', () => {
    it('deve retornar aluno encontrado pelo login portal', async () => {
      const mockAluno = {
        id: 'aluno-1',
        pessoaId: 'pessoa-1',
        loginPortal: 'aluno123',
        ra: 'RA001',
        numeroMatricula: 'MAT001',
        nomeCompleto: 'Aluno Teste',
        cpf: '123.456.789-00',
      };

      vi.mocked(db.select).mockReturnValue(chainable([mockAluno]) as any);

      const result = await getAlunoPorLoginPortal('aluno123');

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockAluno);
    });

    it('deve retornar erro quando login portal não encontrado', async () => {
      vi.mocked(db.select).mockReturnValue(chainable([]) as any);

      const result = await getAlunoPorLoginPortal('inexistente');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Login do portal não encontrado');
    });
  });

  describe('getMatriculasAtivasAluno', () => {
    it('deve retornar matrículas ativas do aluno', async () => {
      const mockAnoLetivo = { id: 'ano-1', ano: 2026, ativo: true };
      const mockMatriculas = [{
        id: 'mat-1',
        numeroMatricula: 'MAT001',
        status: 'ativo',
        turmaId: 'turma-1',
        turmaNome: '6º Ano A',
        turno: 'manha',
        serieId: 'serie-1',
        serieNome: '6º Ano',
        nivelEnsinoId: 'nivel-1',
        nivelEnsinoNome: 'Ensino Fundamental II',
        anoLetivoId: 'ano-1',
      }];

      // 1ª query: busca ano letivo ativo
      vi.mocked(db.select).mockReturnValueOnce(chainable([mockAnoLetivo]) as any);
      // 2ª query: busca matrículas
      vi.mocked(db.select).mockReturnValueOnce(chainable(mockMatriculas) as any);

      const result = await getMatriculasAtivasAluno('pessoa-1');

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockMatriculas);
      expect(result.anoLetivo).toEqual(mockAnoLetivo);
    });

    it('deve retornar erro quando não há ano letivo ativo', async () => {
      vi.mocked(db.select).mockReturnValue(chainable([]) as any);

      const result = await getMatriculasAtivasAluno('pessoa-1');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Nenhum ano letivo ativo encontrado');
    });
  });

  describe('getNotasAlunoPorBimestre', () => {
    it('deve retornar erro quando bimestre não encontrado', async () => {
      vi.mocked(db.select)
        .mockReturnValueOnce(chainable([{ turmaId: 'turma-1', alunoId: 'aluno-1' }]) as any)
        .mockReturnValueOnce(chainable([]) as any);

      const result = await getNotasAlunoPorBimestre({
        matriculaId: 'mat-1',
        anoLetivoId: 'ano-1',
        bimestre: 99,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Período 99 não encontrado para este ano letivo');
    });

    it('deve retornar valor, valorMaximo e media todos na escala 0–10', async () => {
      vi.mocked(db.select)
        .mockReturnValueOnce(chainable([{ turmaId: 'turma-1', alunoId: 'aluno-1' }]) as any)
        .mockReturnValueOnce(chainable([{ id: 'per-1', numero: 1, tipo: 'bimestre' }]) as any)
        .mockReturnValueOnce(chainable([{
          id: 'av-1',
          descricao: 'Prova 1',
          tipo: 'prova',
          peso: 1,
          valorMaximo: 1000,
          dataAplicacao: new Date('2026-03-10'),
          ehRecuperacao: false,
          ehRecuperacaoFinal: false,
          disciplinaId: 'disc-1',
          disciplinaNome: 'Matemática',
          disciplinaSigla: 'MAT',
          periodoAvaliativoId: 'per-1',
        }]) as any)
        .mockReturnValueOnce(chainable([{ avaliacaoId: 'av-1', valor: 750 }]) as any);

      const result = await getNotasAlunoPorBimestre({
        matriculaId: 'mat-1',
        anoLetivoId: 'ano-1',
        bimestre: 1,
      });

      expect(result.success).toBe(true);
      const disc = result.data!.disciplinas[0];
      expect(disc.media).toBe(7.5);
      expect(disc.notas[0].valor).toBe(7.5);
      expect(disc.notas[0].valorMaximo).toBe(10);
    });
  });

  describe('marcarAvisoComoCiente', () => {
    it('deve marcar aviso como ciente com sucesso', async () => {
      vi.mocked(db.insert).mockReturnValue({
        values: vi.fn().mockResolvedValue([]),
      } as any);

      const result = await marcarAvisoComoCiente({
        avisoId: 'aviso-1',
        responsavelId: 'resp-1',
        alunoId: 'aluno-1',
      });

      expect(result.success).toBe(true);
    });

    it('deve retornar erro quando falha ao marcar ciente', async () => {
      vi.mocked(db.insert).mockImplementation(() => {
        throw new Error('Erro de banco');
      });

      const result = await marcarAvisoComoCiente({
        avisoId: 'aviso-1',
        responsavelId: 'resp-1',
        alunoId: 'aluno-1',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Erro de banco');
    });

    it('deve bloquear aluno/responsável tentando registrar ciência em nome de outro responsavelId', async () => {
      const { requirePortalAccess } = await import('@/lib/auth/guards');
      vi.mocked(requirePortalAccess).mockResolvedValueOnce({
        user: { id: 'aluno-1', email: 'aluno@test.com' } as any,
        permissions: { isFuncionario: false, isAdmin: false, isAluno: true, canAccessSecretaria: false } as any,
        unidadeId: 'unidade-eb',
      });

      const result = await marcarAvisoComoCiente({
        avisoId: 'aviso-1',
        responsavelId: 'outro-responsavel',
        alunoId: 'aluno-1',
      });

      expect(result).toEqual({ success: false, error: 'Forbidden' });
      expect(db.insert).not.toHaveBeenCalled();
    });
  });

  describe('getAvisosAluno', () => {
    it('deve ignorar turmaId forjado do cliente e buscar matrículas ativas reais', async () => {
      const matChain = chainable([{ turmaId: 'turma-real' }]);
      const avisoChain = chainable([]);
      vi.mocked(db.select)
        .mockReturnValueOnce(matChain as any)
        .mockReturnValueOnce(avisoChain as any);

      const result = await getAvisosAluno({ alunoId: 'aluno-1', turmaId: 'turma-forjada' });

      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
      expect(db.select).toHaveBeenCalledTimes(2);
    });
  });

  describe('getHorarioAluno', () => {
    it('deve retornar o horário da turma ordenado por ordemAula e horarioInicio', async () => {
      vi.mocked(db.select)
        .mockReturnValueOnce(chainable([{ turmaId: 'turma-1', unidadeId: 'unidade-eb' }]) as any)
        .mockReturnValueOnce(
          chainable([
            {
              id: 'h-2',
              diaSemana: 'segunda',
              ordemAula: 2,
              horarioInicio: '08:20',
              horarioFim: '09:10',
              ehIntervalo: false,
              rotuloIntervalo: null,
              quantidadeAulas: 1,
              disciplinaNome: 'Matemática',
              disciplinaSigla: 'MAT',
              professorNome: 'Prof. Ana',
            },
            {
              id: 'h-1',
              diaSemana: 'segunda',
              ordemAula: 1,
              horarioInicio: '07:30',
              horarioFim: '08:20',
              ehIntervalo: false,
              rotuloIntervalo: null,
              quantidadeAulas: 1,
              disciplinaNome: 'Português',
              disciplinaSigla: 'PORT',
              professorNome: 'Prof. Carlos',
            },
          ]) as any
        );

      const result = await getHorarioAluno({ alunoId: 'aluno-1', matriculaId: 'mat-1' });

      expect(result.success).toBe(true);
      expect(result.data?.map(h => h.id)).toEqual(['h-1', 'h-2']);
    });

    it('deve retornar erro quando a matrícula não pertence ao aluno', async () => {
      vi.mocked(db.select).mockReturnValueOnce(chainable([]) as any);

      const result = await getHorarioAluno({ alunoId: 'aluno-1', matriculaId: 'mat-invalida' });

      expect(result).toEqual({ success: false, error: 'Matrícula não encontrada' });
    });
  });

  describe('getDashboardResponsavel', () => {
    it('deve retornar vinculos do responsável com filhos', async () => {
      const mockVinculos = [{
        alunoId: 'aluno-1',
        nomeCompleto: 'Filho Teste',
        ra: 'RA001',
        responsavelFinanceiro: true,
        responsavelPedagogico: true,
      }];

      vi.mocked(db.select).mockReturnValue(chainable(mockVinculos) as any);

      const result = await getDashboardResponsavel('resp-1');

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockVinculos);
    });
  });
});
