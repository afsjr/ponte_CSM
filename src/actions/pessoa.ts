'use server'

import { db } from '@/db'
import { pessoa, pessoaClassificacao, endereco, contato, anexo, funcionarioHabilitacao, auditLog, dadosAluno, dadosFuncionario, vinculoResponsavelAluno } from '@/db/schema'
import { eq, or, ilike, count, and } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { requirePermission, requireUser } from '@/lib/auth/guards'
import { registrarAuditoria } from '@/actions/audit'
import { invalidateUserPermissionsCache } from '@/lib/auth/rbac'
import { createPessoaSchema, updatePessoaSchema } from '@/lib/validators/pessoa'
import { formatCpf } from '@/lib/validators/cpf'
import { sanitizeText, sanitizeEmail, sanitizeSearchTerm, sanitizeOptionalText } from '@/lib/security/sanitize'
import { withIdempotency, buildDeterministicIdempotencyKey } from '@/lib/security/idempotency'

async function checkAuth() {
  return await requireUser()
}

// Removidas funções legadas checkIsAdmin e isPedagogical, agora usando getUserPermissions

export type CreatePessoaParams = {
  nomeCompleto: string;
  cpf?: string;
  rg?: string;
  orgaoExpedidorRg?: string;
  dataExpedicaoRg?: Date;
  dataNascimento?: Date;
  cidadeNatal?: string;
  nacionalidade?: string;
  estrangeiro?: boolean;
  genero?: 'masculino' | 'feminino' | 'outro' | 'nao_informado';
  estadoCivil?: 'solteiro' | 'casado' | 'divorciado' | 'viuvo' | 'uniao_estavel' | 'separado';
  situacao?: 'ativo' | 'inativo' | 'suspenso' | 'transferido' | 'formado' | 'desistente';
  classificacoes: ('aluno' | 'funcionario' | 'responsavel' | 'interessado' | 'fornecedor')[];
  endereco?: {
    cep: string;
    logradouro: string;
    numero: string;
    complemento?: string;
    bairro: string;
    cidade: string;
    uf: string;
  };
  contatos?: {
    tipo: 'celular' | 'telefone_fixo' | 'email' | 'whatsapp';
    valor: string;
    observacao?: string;
    principal?: boolean;
  }[];
  habilitacoes?: string[]; // IDs das disciplinas para professores
  dadosAluno?: {
    numeroMatricula?: string;
    ra?: string;
    codigoBarras?: string;
    loginPortal?: string;
    senhaPortalHash?: string;
    cartaoCatraca?: string;
    permitirBiblioteca?: boolean;
    turmaAtualId?: string;
    vinculos?: {
      responsavelId: string;
      grauParentesco: string;
      responsavelFinanceiro: boolean;
      responsavelPedagogico: boolean;
      autorizadoRetirada: boolean;
    }[];
  };
  idempotencyKey?: string;
  dadosFuncionario?: {
    cargo?: string;
    departamento?: string;
    dataAdmissao?: Date;
    dataDemissao?: Date;
    salario?: number; // em centavos
    cargaHoraria?: number;
    registroProfissional?: string;
    observacoes?: string;
    banco?: string;
    agencia?: string;
    conta?: string;
    tipoConta?: 'corrente' | 'poupanca' | 'salario';
    chavePix?: string;
    tipoChavePix?: 'cpf' | 'cnpj' | 'email' | 'celular' | 'aleatoria';
    feriasProximasInicio?: Date;
    feriasProximasFim?: Date;
    feriasUltimoPeriodo?: string;
  };
}

export async function createPessoa(data: CreatePessoaParams): Promise<{ success: boolean; id?: string; error?: string }> {
  try {
    const { user, permissions, unidadeId } = await requirePermission('canAccessCadastros')

    const parsed = createPessoaSchema.safeParse(data);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || 'Dados de cadastro inválidos.',
      };
    }

    const { classificacoes, habilitacoes, dadosAluno: alunoInputData, dadosFuncionario: funcionarioInputData, contatos: contatosInput, endereco: enderecoInput, idempotencyKey: reqIdempotencyKey, ...pessoaData } = data;

    if (classificacoes.includes('funcionario') && !permissions.isAdmin) {
      throw new Error('Acesso não autorizado para criar novos funcionários. Contate o administrador.');
    }

    const normalizedCpf = pessoaData.cpf && pessoaData.cpf.trim() !== '' ? formatCpf(pessoaData.cpf.trim()) : null;
    const normalizedRg = pessoaData.rg ? sanitizeOptionalText(pessoaData.rg, { maxLength: 20 }) : null;
    const cleanNome = sanitizeText(pessoaData.nomeCompleto, { maxLength: 255 });
    const cleanContatos = contatosInput?.map(c => ({
      ...c,
      valor: c.tipo === 'email' ? sanitizeEmail(c.valor) : sanitizeText(c.valor, { maxLength: 150 }),
      observacao: sanitizeOptionalText(c.observacao, { maxLength: 500 }) ?? undefined,
    }));
    const cleanEndereco = enderecoInput ? {
      ...enderecoInput,
      cep: enderecoInput.cep.replace(/\D/g, ''),
      logradouro: sanitizeText(enderecoInput.logradouro, { maxLength: 255 }),
      numero: sanitizeText(enderecoInput.numero, { maxLength: 20 }),
      complemento: sanitizeOptionalText(enderecoInput.complemento, { maxLength: 100 }) ?? undefined,
      bairro: sanitizeText(enderecoInput.bairro, { maxLength: 100 }),
      cidade: sanitizeText(enderecoInput.cidade, { maxLength: 100 }),
      uf: sanitizeText(enderecoInput.uf, { maxLength: 2 }).toUpperCase(),
    } : undefined;

    const executeCreate = async () => {
      // Transação para garantir consistência
      const novaPessoaId = await db.transaction(async (tx) => {
        // 1. Criar Pessoa
        const [novaPessoa] = await tx
          .insert(pessoa)
          .values({
            ...pessoaData,
            nomeCompleto: cleanNome,
            cpf: normalizedCpf,
            rg: normalizedRg,
            cidadeNatal: pessoaData.cidadeNatal ? sanitizeOptionalText(pessoaData.cidadeNatal, { maxLength: 100 }) : null,
            nacionalidade: pessoaData.nacionalidade ? sanitizeText(pessoaData.nacionalidade, { maxLength: 100 }) : undefined,
            dataNascimento: data.dataNascimento ? new Date(data.dataNascimento) : null,
            dataExpedicaoRg: data.dataExpedicaoRg ? new Date(data.dataExpedicaoRg) : null
          })
          .returning({ id: pessoa.id });

        // 2. Criar Classificações (Aluno, Funcionário, etc)
        if (classificacoes && classificacoes.length > 0) {
          const classificacoesInsert = classificacoes.map((tipo) => ({
            pessoaId: novaPessoa.id,
            tipo,
          }));
          await tx.insert(pessoaClassificacao).values(classificacoesInsert);
        }

        // 3. Criar Endereço
        if (cleanEndereco && cleanEndereco.cep) {
          await tx.insert(endereco).values({
            pessoaId: novaPessoa.id,
            ...cleanEndereco
          });
        }

        // 4. Criar Contatos
        if (cleanContatos && cleanContatos.length > 0) {
          const contatosInsert = cleanContatos.map(c => ({
            pessoaId: novaPessoa.id,
            tipo: c.tipo,
            valor: c.valor,
            observacao: c.observacao,
            principal: c.principal || false
          }));
          await tx.insert(contato).values(contatosInsert);
        }

        // 5. Criar Habilitações (se for funcionário)
        if (habilitacoes && habilitacoes.length > 0 && classificacoes.includes('funcionario')) {
          const habilitacoesInsert = habilitacoes.map(disciplinaId => ({
            funcionarioId: novaPessoa.id,
            disciplinaId
          }));
          await tx.insert(funcionarioHabilitacao).values(habilitacoesInsert);
        }

        // 6. Criar Dados de Aluno (se for aluno)
        if (classificacoes.includes('aluno') && alunoInputData) {
          await tx.insert(dadosAluno).values({
            pessoaId: novaPessoa.id,
            numeroMatricula: alunoInputData.numeroMatricula,
            ra: alunoInputData.ra,
            codigoBarras: alunoInputData.codigoBarras,
            loginPortal: alunoInputData.loginPortal,
            senhaPortalHash: alunoInputData.senhaPortalHash,
            cartaoCatraca: alunoInputData.cartaoCatraca,
            permitirBiblioteca: alunoInputData.permitirBiblioteca ?? true,
            turmaAtualId: alunoInputData.turmaAtualId
          });

          if (alunoInputData.vinculos && alunoInputData.vinculos.length > 0) {
            const vinculosInsert = alunoInputData.vinculos.map(v => ({
              alunoId: novaPessoa.id,
              responsavelId: v.responsavelId,
              grauParentesco: sanitizeText(v.grauParentesco, { maxLength: 50 }),
              responsavelFinanceiro: v.responsavelFinanceiro,
              responsavelPedagogico: v.responsavelPedagogico,
              autorizadoRetirada: v.autorizadoRetirada
            }));
            await tx.insert(vinculoResponsavelAluno).values(vinculosInsert);
          }
        }

        // 7. Criar Dados de Funcionário (se for funcionário)
        if (classificacoes.includes('funcionario') && funcionarioInputData) {
          await tx.insert(dadosFuncionario).values({
            pessoaId: novaPessoa.id,
            cargo: sanitizeOptionalText(funcionarioInputData.cargo, { maxLength: 100 }),
            departamento: sanitizeOptionalText(funcionarioInputData.departamento, { maxLength: 100 }),
            dataAdmissao: funcionarioInputData.dataAdmissao ? new Date(funcionarioInputData.dataAdmissao) : null,
            dataDemissao: funcionarioInputData.dataDemissao ? new Date(funcionarioInputData.dataDemissao) : null,
            salario: funcionarioInputData.salario,
            cargaHoraria: funcionarioInputData.cargaHoraria,
            registroProfissional: sanitizeOptionalText(funcionarioInputData.registroProfissional, { maxLength: 100 }),
            observacoes: sanitizeOptionalText(funcionarioInputData.observacoes, { allowNewlines: true, maxLength: 2000 }),
            banco: sanitizeOptionalText(funcionarioInputData.banco, { maxLength: 100 }),
            agencia: sanitizeOptionalText(funcionarioInputData.agencia, { maxLength: 20 }),
            conta: sanitizeOptionalText(funcionarioInputData.conta, { maxLength: 50 }),
            tipoConta: funcionarioInputData.tipoConta,
            chavePix: sanitizeOptionalText(funcionarioInputData.chavePix, { maxLength: 150 }),
            tipoChavePix: funcionarioInputData.tipoChavePix,
            feriasProximasInicio: funcionarioInputData.feriasProximasInicio ? new Date(funcionarioInputData.feriasProximasInicio) : null,
            feriasProximasFim: funcionarioInputData.feriasProximasFim ? new Date(funcionarioInputData.feriasProximasFim) : null,
            feriasUltimoPeriodo: sanitizeOptionalText(funcionarioInputData.feriasUltimoPeriodo, { maxLength: 50 })
          });
        }

        return novaPessoa.id;
      });

      await registrarAuditoria({
        unidadeId,
        usuarioId: user.id,
        categoria: 'operacao',
        acao: 'insert',
        tabela: 'pessoa',
        registroId: novaPessoaId,
        dadosNovos: { nomeCompleto: cleanNome, cpf: normalizedCpf, classificacoes },
        motivo: 'Cadastro de pessoa',
        bestEffort: true,
      });

      revalidatePath('/cadastros/pessoas');
      return { success: true, id: novaPessoaId };
    };

    const effectiveKey =
      reqIdempotencyKey ||
      (normalizedCpf
        ? buildDeterministicIdempotencyKey('create_pessoa', [user.id, normalizedCpf, cleanNome])
        : undefined);

    if (effectiveKey) {
      return await withIdempotency(
        {
          key: effectiveKey,
          unidadeId,
          userId: user.id,
          action: 'create_pessoa',
          payload: { nomeCompleto: cleanNome, cpf: normalizedCpf, classificacoes },
        },
        executeCreate
      );
    }

    return await executeCreate();
  } catch (error: any) {
    console.error('Erro ao criar pessoa:', error);
    return { success: false, error: error.message };
  }
}

export async function getPessoas(params: { page?: number; limit?: number; search?: string; tipo?: string }) {
  const page = params.page || 1;
  const limit = params.limit || 15;
  const offset = (page - 1) * limit;

  try {
    await requirePermission('canAccessCadastros');
    let baseQuery = db
      .select({
        id: pessoa.id,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
        situacao: pessoa.situacao,
        createdAt: pessoa.createdAt,
        tipo: pessoaClassificacao.tipo,
      })
      .from(pessoa)
      .leftJoin(pessoaClassificacao, eq(pessoaClassificacao.pessoaId, pessoa.id));

    let countQuery = db
      .select({ value: count() })
      .from(pessoa)
      .leftJoin(pessoaClassificacao, eq(pessoaClassificacao.pessoaId, pessoa.id));

    const filters = [];

    if (params.search) {
      const safeTerm = sanitizeSearchTerm(params.search, 100);
      if (safeTerm) {
        const searchTerm = `%${safeTerm}%`;
        filters.push(or(
          ilike(pessoa.nomeCompleto, searchTerm),
          ilike(pessoa.cpf, searchTerm)
        ));
      }
    }

    if (params.tipo && params.tipo !== 'todos') {
      filters.push(eq(pessoaClassificacao.tipo, params.tipo as any));
    }

    if (filters.length > 0) {
      const combined = and(...filters);
      baseQuery = baseQuery.where(combined) as any;
      countQuery = countQuery.where(combined) as any;
    }

    const [[totalResult], data] = await Promise.all([
      countQuery,
      baseQuery
        .orderBy(pessoa.nomeCompleto)
        .limit(limit)
        .offset(offset),
    ]);
    const total = totalResult.value;

    return {
      success: true,
      data,
      metadata: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    };
  } catch (error: any) {
    console.error('Erro ao buscar pessoas:', error);
    return { success: false, error: error.message };
  }
}

export async function updatePessoa(id: string, data: Partial<CreatePessoaParams>) {
  try {
    const { permissions } = await requirePermission('canAccessCadastros')

    const parsed = updatePessoaSchema.safeParse(data);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || 'Dados de atualização inválidos.',
      };
    }

    const { classificacoes, habilitacoes, dadosAluno: alunoInputData, dadosFuncionario: funcionarioInputData, contatos: contatosInput, endereco: enderecoInput, ...restData } = data;

    // Extrair APENAS os campos válidos da tabela pessoa (evitar spreads que corrompem o UPDATE)
    const pessoaFields: Record<string, any> = {}
    const validPessoaKeys = ['nomeCompleto', 'cpf', 'rg', 'orgaoExpedidorRg', 'dataExpedicaoRg', 'dataNascimento', 'cidadeNatal', 'nacionalidade', 'estrangeiro', 'genero', 'estadoCivil', 'situacao', 'necessidadeEspecial']
    for (const key of validPessoaKeys) {
      if (key in restData) {
        let val = (restData as any)[key]
        if (key === 'cpf' && typeof val === 'string') {
          val = val.trim() !== '' ? formatCpf(val.trim()) : null
        } else if (key === 'rg' && typeof val === 'string') {
          val = val.trim() !== '' ? val.trim() : null
        }
        pessoaFields[key] = val
      }
    }

    await db.transaction(async (tx) => {
      // 1. Verificar permissões para editar funcionários
      const [existingFuncionario] = await tx.select().from(dadosFuncionario).where(eq(dadosFuncionario.pessoaId, id));
      
      if ((existingFuncionario || (classificacoes?.includes('funcionario') || data.classificacoes?.includes('funcionario'))) && !permissions.isAdmin) {
         throw new Error('Acesso não autorizado para alterar dados de funcionários. Contate o administrador.');
      }

      // Atualiza os dados principais (somente colunas válidas)
      if (Object.keys(pessoaFields).length > 0) {
        await tx.update(pessoa)
          .set({ ...pessoaFields, updatedAt: new Date() })
          .where(eq(pessoa.id, id));
      }

      // Atualiza classificações se fornecidas
      if (classificacoes) {
        await tx.delete(pessoaClassificacao).where(eq(pessoaClassificacao.pessoaId, id));
        if (classificacoes.length > 0) {
          const classificacoesInsert = classificacoes.map((tipo) => ({
            pessoaId: id,
            tipo,
          }));
          await tx.insert(pessoaClassificacao).values(classificacoesInsert);
        }
      }

      // Atualiza Habilitações se fornecidas
      if (habilitacoes) {
        await tx.delete(funcionarioHabilitacao).where(eq(funcionarioHabilitacao.funcionarioId, id));
        if (habilitacoes.length > 0 && (classificacoes?.includes('funcionario') || data.classificacoes?.includes('funcionario'))) {
          const habilitacoesInsert = habilitacoes.map(disciplinaId => ({
            funcionarioId: id,
            disciplinaId
          }));
          await tx.insert(funcionarioHabilitacao).values(habilitacoesInsert);
        }
      }

      // Atualiza Dados de Aluno (Upsert)
      if (alunoInputData && (classificacoes?.includes('aluno') || data.classificacoes?.includes('aluno'))) {
        await tx.insert(dadosAluno)
          .values({
            pessoaId: id,
            numeroMatricula: alunoInputData.numeroMatricula,
            ra: alunoInputData.ra,
            codigoBarras: alunoInputData.codigoBarras,
            loginPortal: alunoInputData.loginPortal,
            senhaPortalHash: alunoInputData.senhaPortalHash,
            cartaoCatraca: alunoInputData.cartaoCatraca,
            permitirBiblioteca: alunoInputData.permitirBiblioteca ?? true,
            turmaAtualId: alunoInputData.turmaAtualId,
            updatedAt: new Date()
          })
          .onConflictDoUpdate({
            target: dadosAluno.pessoaId,
            set: {
              numeroMatricula: alunoInputData.numeroMatricula,
              ra: alunoInputData.ra,
              codigoBarras: alunoInputData.codigoBarras,
              loginPortal: alunoInputData.loginPortal,
              senhaPortalHash: alunoInputData.senhaPortalHash,
              cartaoCatraca: alunoInputData.cartaoCatraca,
              permitirBiblioteca: alunoInputData.permitirBiblioteca ?? true,
              turmaAtualId: alunoInputData.turmaAtualId,
              updatedAt: new Date()
            }
          });
      }

      // Atualiza Vínculos do Aluno se fornecido
      if (alunoInputData && alunoInputData.vinculos !== undefined && (classificacoes?.includes('aluno') || data.classificacoes?.includes('aluno'))) {
        await tx.delete(vinculoResponsavelAluno).where(eq(vinculoResponsavelAluno.alunoId, id));
        if (alunoInputData.vinculos.length > 0) {
          const vinculosInsert = alunoInputData.vinculos.map(v => ({
            alunoId: id,
            responsavelId: v.responsavelId,
            grauParentesco: v.grauParentesco,
            responsavelFinanceiro: v.responsavelFinanceiro,
            responsavelPedagogico: v.responsavelPedagogico,
            autorizadoRetirada: v.autorizadoRetirada
          }));
          await tx.insert(vinculoResponsavelAluno).values(vinculosInsert);
        }
      }

      // Atualiza Dados de Funcionário (Upsert)
      if (funcionarioInputData && (classificacoes?.includes('funcionario') || data.classificacoes?.includes('funcionario'))) {
        await tx.insert(dadosFuncionario)
          .values({
            pessoaId: id,
            cargo: funcionarioInputData.cargo,
            departamento: funcionarioInputData.departamento,
            dataAdmissao: funcionarioInputData.dataAdmissao ? new Date(funcionarioInputData.dataAdmissao) : null,
            dataDemissao: funcionarioInputData.dataDemissao ? new Date(funcionarioInputData.dataDemissao) : null,
            salario: funcionarioInputData.salario,
            cargaHoraria: funcionarioInputData.cargaHoraria,
            registroProfissional: funcionarioInputData.registroProfissional,
            observacoes: funcionarioInputData.observacoes,
            banco: funcionarioInputData.banco,
            agencia: funcionarioInputData.agencia,
            conta: funcionarioInputData.conta,
            tipoConta: funcionarioInputData.tipoConta,
            chavePix: funcionarioInputData.chavePix,
            tipoChavePix: funcionarioInputData.tipoChavePix,
            feriasProximasInicio: funcionarioInputData.feriasProximasInicio ? new Date(funcionarioInputData.feriasProximasInicio) : null,
            feriasProximasFim: funcionarioInputData.feriasProximasFim ? new Date(funcionarioInputData.feriasProximasFim) : null,
            feriasUltimoPeriodo: funcionarioInputData.feriasUltimoPeriodo,
            updatedAt: new Date()
          })
          .onConflictDoUpdate({
            target: dadosFuncionario.pessoaId,
            set: {
              cargo: funcionarioInputData.cargo,
              departamento: funcionarioInputData.departamento,
              dataAdmissao: funcionarioInputData.dataAdmissao ? new Date(funcionarioInputData.dataAdmissao) : null,
              dataDemissao: funcionarioInputData.dataDemissao ? new Date(funcionarioInputData.dataDemissao) : null,
              salario: funcionarioInputData.salario,
              cargaHoraria: funcionarioInputData.cargaHoraria,
              registroProfissional: funcionarioInputData.registroProfissional,
              observacoes: funcionarioInputData.observacoes,
              banco: funcionarioInputData.banco,
              agencia: funcionarioInputData.agencia,
              conta: funcionarioInputData.conta,
              tipoConta: funcionarioInputData.tipoConta,
              chavePix: funcionarioInputData.chavePix,
              tipoChavePix: funcionarioInputData.tipoChavePix,
              feriasProximasInicio: funcionarioInputData.feriasProximasInicio ? new Date(funcionarioInputData.feriasProximasInicio) : null,
              feriasProximasFim: funcionarioInputData.feriasProximasFim ? new Date(funcionarioInputData.feriasProximasFim) : null,
              feriasUltimoPeriodo: funcionarioInputData.feriasUltimoPeriodo,
              updatedAt: new Date()
            }
          });
      }
    });

    invalidateUserPermissionsCache(id);
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao atualizar pessoa:', error);
    return { success: false, error: error.message };
  }
}

export async function deletePessoa(id: string, motivo: string) {
  try {
    const { user, unidadeId } = await requirePermission('isAdmin')
    
    const [p] = await db.select().from(pessoa).where(eq(pessoa.id, id));
    if (!p) {
      return { success: false, error: 'Pessoa não encontrada' };
    }
    
    await db.transaction(async (tx) => {
      await tx.update(pessoa)
        .set({ situacao: 'inativo', updatedAt: new Date() })
        .where(eq(pessoa.id, id));
      await registrarAuditoria(
        {
          unidadeId,
          usuarioId: user.id,
          categoria: 'operacao',
          acao: 'update',
          tabela: 'pessoa',
          registroId: id,
          dadosAntigos: p,
          dadosNovos: { situacao: 'inativo' },
          motivo: motivo || 'Inativação administrativa',
        },
        tx
      );
    });
    
    invalidateUserPermissionsCache(id);
    revalidatePath('/cadastros/pessoas');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao inativar pessoa:', error);
    return { success: false, error: 'Erro ao inativar pessoa no sistema.' };
  }
}

function isFuncionarioPedagogico(dados?: { cargo?: string | null; departamento?: string | null } | null): boolean {
  if (!dados) return true;
  const cargo = (dados.cargo || '').toLowerCase();
  const depto = (dados.departamento || '').toLowerCase();
  const palavrasPedagogicas = [
    'professor', 'professora', 'docente', 'coordenador', 'coordenadora',
    'coordenação', 'aee', 'auxiliar de sala', 'pedagogico', 'pedagógico',
  ];
  return palavrasPedagogicas.some((word) => cargo.includes(word) || depto.includes(word));
}

const CAMPOS_SENSIVEIS_FUNCIONARIO = [
  'salario',
  'banco',
  'agencia',
  'conta',
  'tipoConta',
  'chavePix',
  'tipoChavePix',
  'pisPasep',
  'ctps',
  'dataDemissao',
] as const;

export async function getPessoaById(id: string) {
  try {
    const { permissions } = await requirePermission('canAccessCadastros')
    const podeVerFinanceiroRh = Boolean(permissions.isAdmin || permissions.canAccessRh)

    const alunoSelect = {
      id: dadosAluno.id,
      pessoaId: dadosAluno.pessoaId,
      numeroMatricula: dadosAluno.numeroMatricula,
      ra: dadosAluno.ra,
      codigoBarras: dadosAluno.codigoBarras,
      turmaAtualId: dadosAluno.turmaAtualId,
      loginPortal: dadosAluno.loginPortal,
      cartaoCatraca: dadosAluno.cartaoCatraca,
      permitirBiblioteca: dadosAluno.permitirBiblioteca,
      createdAt: dadosAluno.createdAt,
      updatedAt: dadosAluno.updatedAt,
    };

    const funcionarioSelect = podeVerFinanceiroRh
      ? undefined
      : {
          id: dadosFuncionario.id,
          pessoaId: dadosFuncionario.pessoaId,
          cargo: dadosFuncionario.cargo,
          departamento: dadosFuncionario.departamento,
          dataAdmissao: dadosFuncionario.dataAdmissao,
          cargaHoraria: dadosFuncionario.cargaHoraria,
          registroProfissional: dadosFuncionario.registroProfissional,
          perfilAcesso: dadosFuncionario.perfilAcesso,
          createdAt: dadosFuncionario.createdAt,
          updatedAt: dadosFuncionario.updatedAt,
        };

    const [
      pessoaRows,
      classificacoes,
      enderecos,
      contatos,
      anexos,
      alunoRows,
      funcionarioRows,
      habilitacoes,
      vinculos,
    ] = await Promise.all([
      db.select().from(pessoa).where(eq(pessoa.id, id)),
      db.select().from(pessoaClassificacao).where(eq(pessoaClassificacao.pessoaId, id)),
      db.select().from(endereco).where(eq(endereco.pessoaId, id)),
      db.select().from(contato).where(eq(contato.pessoaId, id)),
      db.select().from(anexo).where(eq(anexo.pessoaId, id)),
      db.select(alunoSelect).from(dadosAluno).where(eq(dadosAluno.pessoaId, id)),
      (funcionarioSelect
        ? db.select(funcionarioSelect).from(dadosFuncionario).where(eq(dadosFuncionario.pessoaId, id))
        : db.select().from(dadosFuncionario).where(eq(dadosFuncionario.pessoaId, id))),
      db.select().from(funcionarioHabilitacao).where(eq(funcionarioHabilitacao.funcionarioId, id)),
      db.select({
        id: vinculoResponsavelAluno.id,
        responsavelId: vinculoResponsavelAluno.responsavelId,
        grauParentesco: vinculoResponsavelAluno.grauParentesco,
        responsavelFinanceiro: vinculoResponsavelAluno.responsavelFinanceiro,
        responsavelPedagogico: vinculoResponsavelAluno.responsavelPedagogico,
        autorizadoRetirada: vinculoResponsavelAluno.autorizadoRetirada,
        responsavelNome: pessoa.nomeCompleto,
        responsavelCpf: pessoa.cpf,
      })
      .from(vinculoResponsavelAluno)
      .innerJoin(pessoa, eq(pessoa.id, vinculoResponsavelAluno.responsavelId))
      .where(eq(vinculoResponsavelAluno.alunoId, id)),
    ]);

    const p = pessoaRows[0];
    if (!p) {
      return { success: true, data: null };
    }

    const tiposClassificacao = classificacoes.map(c => c.tipo);
    const rawFuncionario = funcionarioRows[0] as Record<string, any> | undefined;

    if (
      tiposClassificacao.includes('funcionario') &&
      !podeVerFinanceiroRh &&
      !isFuncionarioPedagogico(rawFuncionario)
    ) {
      return { success: false, error: 'Forbidden' };
    }

    let alunoData: Record<string, any> | null = null;
    if (alunoRows[0]) {
      const sanitizedAluno = { ...(alunoRows[0] as Record<string, any>) };
      delete sanitizedAluno.senhaPortalHash;
      alunoData = { ...sanitizedAluno, vinculos };
    }

    let funcionarioData: Record<string, any> | null = null;
    if (rawFuncionario) {
      funcionarioData = { ...rawFuncionario };
      if (!podeVerFinanceiroRh) {
        for (const field of CAMPOS_SENSIVEIS_FUNCIONARIO) {
          delete funcionarioData[field];
        }
      }
    }

    const result = {
      ...p,
      classificacoes: tiposClassificacao,
      endereco: enderecos[0] || null,
      contatos,
      anexos,
      dadosAluno: alunoData,
      dadosFuncionario: funcionarioData,
      habilitacoes: habilitacoes.map(h => h.disciplinaId)
    };

    return { success: true, data: result };
  } catch (error: any) {
    console.error('Erro ao buscar pessoa por ID:', error);
    return { success: false, error: error.message };
  }
}

export async function searchResponsaveis(query: string) {
  try {
    await requirePermission('canAccessCadastros');
    const cleanQuery = sanitizeText(query, { maxLength: 100, allowNewlines: false });
    if (!cleanQuery || !cleanQuery.replace(/[\\%_\s]/g, '')) {
      return { success: true, data: [] };
    }
    const safeTerm = sanitizeSearchTerm(cleanQuery, 100);
    const searchTerm = `%${safeTerm}%`;
    const data = await db
      .select({
        id: pessoa.id,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
      })
      .from(pessoa)
      .innerJoin(pessoaClassificacao, eq(pessoa.id, pessoaClassificacao.pessoaId))
      .where(
        and(
          eq(pessoaClassificacao.tipo, 'responsavel'),
          or(
            ilike(pessoa.nomeCompleto, searchTerm),
            ilike(pessoa.cpf, searchTerm)
          )
        )
      )
      .limit(10)
      .orderBy(pessoa.nomeCompleto);

    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar responsáveis:', error);
    return { success: false, error: error.message };
  }
}
