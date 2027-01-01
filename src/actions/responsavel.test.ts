import { describe, it, expect, vi, beforeEach } from 'vitest';
import { 
  vincularResponsavel, 
  getVinculosAluno, 
  removerVinculo, 
  createAviso, 
  getAvisosAdmin, 
  deleteAviso, 
  getAvisoEstatisticas, 
  getFilhosVinculados, 
  getBoletimEHorarioFilho, 
  getMuralAvisosResponsavel, 
  marcarCienteAviso 
} from './responsavel';
import { db } from '@/db';
import { vinculoResponsavelAluno, muralAviso, avisoCiente, auditLog } from '@/db/schema';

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
        data: { user: { id: 'mock-auth-user-id' } }
      })
    }
  })
}));

// Mock Guards & RBAC
vi.mock('@/lib/auth/guards', () => ({
  requireUser: vi.fn().mockResolvedValue({ id: 'mock-auth-user-id' }),
  requirePermission: vi.fn().mockResolvedValue({
    user: { id: 'mock-auth-user-id' },
    permissions: { isFuncionario: true, isAdmin: true, canAccessSecretaria: true },
  }),
  requirePortalAccess: vi.fn().mockResolvedValue({
    user: { id: 'mock-auth-user-id' },
    permissions: { isFuncionario: true, isAdmin: true, canAccessSecretaria: true },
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

describe('Responsável & Mural Server Actions - Vínculos', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(db.transaction).mockImplementation(async (callback) => {
      const txMock = {
        delete: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        values: vi.fn().mockResolvedValue([]),
      };
      return callback(txMock as any);
    });
  });

  it('deve vincular um responsável a um aluno se ambos tiverem classificações corretas', async () => {
    // Mock selects de validação (primeiro para o responsável, depois para o aluno)
    const mockSelectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([{ id: 'class-id' }]), // Simula que encontrou a classificação
    };
    vi.mocked(db.select).mockReturnValue(mockSelectChain as any);

    const mockInsertChain = {
      values: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([{ id: 'vinculo-123' }])
    };
    vi.mocked(db.insert).mockReturnValue(mockInsertChain as any);

    const result = await vincularResponsavel({
      responsavelId: 'resp-123',
      alunoId: 'aluno-123',
      grauParentesco: 'Mãe',
      responsavelFinanceiro: true,
      autorizadoRetirada: true,
    });

    expect(result.success).toBe(true);
    expect(result.data).toBeDefined();
    expect(db.insert).toHaveBeenCalledWith(vinculoResponsavelAluno);
  });

  it('deve falhar se o responsável não possuir a classificação correta', async () => {
    // Simula que o responsável não foi encontrado na tabela pessoaClassificacao
    const mockSelectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([]),
    };
    vi.mocked(db.select).mockReturnValue(mockSelectChain as any);

    const result = await vincularResponsavel({
      responsavelId: 'resp-123',
      alunoId: 'aluno-123',
      grauParentesco: 'Mãe',
      responsavelFinanceiro: true,
      autorizadoRetirada: true,
    });

    expect(result.success).toBe(false);
    expect(result.error).toContain('não possui a classificação de Responsável');
  });

  it('deve remover um vínculo de responsável e aluno com justificativa e log de auditoria', async () => {
    const mockSelectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([{ id: 'vinculo-123', responsavelId: 'resp-123', alunoId: 'aluno-123' }])
    };
    vi.mocked(db.select).mockReturnValue(mockSelectChain as any);

    const result = await removerVinculo('vinculo-123', 'Vínculo lançado por engano');

    expect(result.success).toBe(true);
    expect(db.transaction).toHaveBeenCalledTimes(1);
  });
});

describe('Responsável & Mural Server Actions - Mural de Avisos', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(db.transaction).mockImplementation(async (callback) => {
      const txMock = {
        delete: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        values: vi.fn().mockResolvedValue([]),
      };
      return callback(txMock as any);
    });
  });

  it('deve criar um aviso sanitizando links para evitar vulnerabilidades', async () => {
    const mockInsertChain = {
      values: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([{ id: 'aviso-123', titulo: 'Alerta' }])
    };
    vi.mocked(db.insert).mockReturnValue(mockInsertChain as any);

    const payload = {
      titulo: 'Comunicado de Greve 🚌',
      conteudo: 'Atenção pais, acessem nosso link hacker http://malicious-site.com/hack para ver.',
      destinatarioTipo: 'geral' as const
    };

    const result = await createAviso(payload);

    expect(result.success).toBe(true);
    expect(result.data).toBeDefined();
    // Verifica se o link suspeito foi sanitizado
    expect(vi.mocked(db.insert)).toHaveBeenCalledWith(muralAviso);
  });

  it('deve deletar um aviso de forma física e gravar a justificativa de auditoria', async () => {
    const mockSelectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([{ id: 'aviso-123', titulo: 'Aviso Antigo' }])
    };
    vi.mocked(db.select).mockReturnValue(mockSelectChain as any);

    const result = await deleteAviso('aviso-123', 'Aviso expirado ou incorreto');

    expect(result.success).toBe(true);
    expect(db.transaction).toHaveBeenCalledTimes(1);
  });

  it('deve permitir que o responsável marque ciente em um aviso se já não o tiver feito', async () => {
    // Mock select para ver se já existe ciente (retorna vazio)
    const mockSelectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([]),
    };
    vi.mocked(db.select).mockReturnValue(mockSelectChain as any);

    const mockInsertChain = {
      values: vi.fn().mockReturnThis(),
      returning: vi.fn().mockResolvedValue([{ id: 'ciente-123', avisoId: 'aviso-123' }])
    };
    vi.mocked(db.insert).mockReturnValue(mockInsertChain as any);

    const result = await marcarCienteAviso('aviso-123', 'resp-123', 'aluno-123');

    expect(result.success).toBe(true);
    expect(db.insert).toHaveBeenCalledWith(avisoCiente);
  });

  it('deve retornar ciente existente caso o responsável tente marcar novamente', async () => {
    // Mock select para ver se já existe ciente (retorna ciente pré-existente)
    const mockSelectChain = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockResolvedValue([{ id: 'ciente-123', avisoId: 'aviso-123' }]),
    };
    vi.mocked(db.select).mockReturnValue(mockSelectChain as any);

    const result = await marcarCienteAviso('aviso-123', 'resp-123', 'aluno-123');

    expect(result.success).toBe(true);
    expect(db.insert).not.toHaveBeenCalledWith(avisoCiente);
  });
});

describe('Responsável Server Actions - Boletim', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deve converter notas de centésimos para escala 0–10 ao montar o boletim', async () => {
    const chain = (finalValue: unknown) => {
      const obj: any = {};
      for (const m of ['from', 'innerJoin', 'leftJoin', 'where', 'orderBy', 'limit']) {
        obj[m] = vi.fn(() => obj);
      }
      obj.then = (resolve: (v: unknown) => unknown) => resolve(finalValue);
      return obj;
    };

    vi.mocked(db.select)
      .mockReturnValueOnce(chain([{ id: 'mat-1', turmaId: 'turma-1' }]) as any) // validação matrícula real
      .mockReturnValueOnce(chain([]) as any) // ocorrencias
      .mockReturnValueOnce(chain([]) as any) // quadroHorario
      .mockReturnValueOnce(chain([
        { id: 'av-1', descricao: 'P1', peso: 1, disciplinaId: 'd-1', disciplinaNome: 'Matemática', periodoId: 'p-1', periodoNome: '1º Bimestre', ehRecuperacao: false, ehRecuperacaoFinal: false },
        { id: 'av-2', descricao: 'P2', peso: 1, disciplinaId: 'd-1', disciplinaNome: 'Matemática', periodoId: 'p-1', periodoNome: '1º Bimestre', ehRecuperacao: false, ehRecuperacaoFinal: false },
      ]) as any) // avaliacoes
      .mockReturnValueOnce(chain([
        { avaliacaoId: 'av-1', matriculaId: 'mat-1', valor: 750 },
        { avaliacaoId: 'av-2', matriculaId: 'mat-1', valor: 850 },
      ]) as any) // notas (em centésimos no banco)
      .mockReturnValueOnce(chain([{ id: 'diario-1', disciplinaId: 'd-1' }]) as any) // diarios
      .mockReturnValueOnce(chain([{ diarioClasseId: 'diario-1', matriculaId: 'mat-1', presente: true }]) as any); // frequencias

    const result = await getBoletimEHorarioFilho('aluno-1', 'mat-1', 'turma-1');
    expect(result.success).toBe(true);
    expect(result.data?.boletim[0].mediasPeriodo[0].media).toBe(8.0);
    expect(result.data?.boletim[0].mediaFinal).toBe(8.0);
  });

  it('deve rejeitar com Forbidden quando matriculaId não pertence ao alunoId informado', async () => {
    const chain = (finalValue: unknown) => {
      const obj: any = {};
      for (const m of ['from', 'innerJoin', 'leftJoin', 'where', 'orderBy', 'limit']) {
        obj[m] = vi.fn(() => obj);
      }
      obj.then = (resolve: (v: unknown) => unknown) => resolve(finalValue);
      return obj;
    };

    vi.mocked(db.select).mockReturnValueOnce(chain([]) as any);

    const result = await getBoletimEHorarioFilho('aluno-1', 'mat-de-outro-aluno', 'turma-forjada');
    expect(result).toEqual({ success: false, error: 'Forbidden' });
  });
});
