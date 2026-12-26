'use server';

import { db } from '@/db';
import {
  anoLetivo,
  matricula,
  pessoa,
  pessoaClassificacao,
  turma,
  serie,
  nivelEnsino,
  contratoEscolar,
  documentoGerado,
  auditLog,
  ocorrenciaAluno,
  historicoEscolar,
  vinculoResponsavelAluno,
  dadosAluno,
  aeePei,
  aeePeiMeta,
  periodoAvaliativo,
  avaliacao,
  nota,
  disciplina,
  gradeCurricular,
  diarioClasse,
  frequenciaAluno,
  unidadeNegocio,
} from '@/db/schema';
import { eq, and, desc, asc } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { revalidatePath } from 'next/cache';
import { createHash } from 'crypto';
import { requirePermission } from '@/lib/auth/guards';
import { sanitizeText, sanitizeOptionalText } from '@/lib/security/sanitize';
import { withIdempotency, buildDeterministicIdempotencyKey } from '@/lib/security/idempotency';
import {
  montarBoletimDocumento,
  calcularConsolidacaoHistorico,
  type BoletimDocumento,
  type ConsolidacaoHistoricoCalculada,
  type HistoricoAnoDocumento,
} from '@/lib/academico/documento-escolar';
import {
  defaultDataEncerramentoContratos,
  resolveVigenciaContratoEducacaoBasica,
  resolveStatusEstudante,
  gerarNumeroMatriculaAnual,
} from '@/lib/academico/ciclo-letivo';

async function checkAuth() {
  const { user, unidadeId } = await requirePermission('canAccessSecretaria');
  return { user, unidadeId };
}

// --- ANO LETIVO ---

export async function getAnosLetivos() {
  try {
    const { unidadeId } = await requirePermission('isFuncionario');
    const anos = await db.select().from(anoLetivo).where(eq(anoLetivo.unidadeId, unidadeId)).orderBy(desc(anoLetivo.ano));
    return anos;
  } catch (error) {
    console.error('Erro ao buscar anos letivos:', error);
    return [];
  }
}

export async function createAnoLetivo(data: { ano: number; dataInicio: Date; dataFim: Date; dataEncerramentoContratos?: Date | null; ativo: boolean }) {
  try {
    const { unidadeId } = await checkAuth();
    const dataEncerramentoContratos =
      data.dataEncerramentoContratos ?? defaultDataEncerramentoContratos(data.ano);
    const novoAno = await db
      .insert(anoLetivo)
      .values({ ...data, dataEncerramentoContratos, unidadeId })
      .returning();
    revalidatePath('/secretaria');
    return { success: true, ano: novoAno[0] };
  } catch (error) {
    console.error('Erro ao criar ano letivo:', error);
    return { success: false, error: 'Erro ao criar ano letivo' };
  }
}

export async function updateAnoLetivo(id: string, data: { ano: number; dataInicio: Date; dataFim: Date; dataEncerramentoContratos?: Date | null; ativo: boolean }) {
  try {
    await checkAuth();
    const dataEncerramentoContratos =
      data.dataEncerramentoContratos ?? defaultDataEncerramentoContratos(data.ano);
    const atualizado = await db.update(anoLetivo)
      .set({ ...data, dataEncerramentoContratos, updatedAt: new Date() })
      .where(eq(anoLetivo.id, id))
      .returning();
    revalidatePath('/secretaria');
    return { success: true, ano: atualizado[0] };
  } catch (error) {
    console.error('Erro ao atualizar ano letivo:', error);
    return { success: false, error: 'Erro ao atualizar ano letivo' };
  }
}

// --- MATRÍCULA ---

export async function getMatriculas() {
  try {
    const { unidadeId } = await checkAuth();
    const matriculasList = await db
      .select({
        id: matricula.id,
        alunoId: matricula.alunoId,
        turmaId: matricula.turmaId,
        anoLetivoId: matricula.anoLetivoId,
        numeroMatricula: matricula.numeroMatricula,
        dataMatricula: matricula.dataMatricula,
        status: matricula.status,
        alunoNome: pessoa.nomeCompleto,
        alunoCpf: pessoa.cpf,
        turmaNome: turma.nome,
        serieId: serie.id,
        serieNome: serie.nome,
        nivelNome: nivelEnsino.nome,
        ano: anoLetivo.ano,
        dataFimAno: anoLetivo.dataFim,
        dataEncerramentoContratos: anoLetivo.dataEncerramentoContratos,
      })
      .from(matricula)
      .innerJoin(pessoa, eq(matricula.alunoId, pessoa.id))
      .innerJoin(turma, eq(matricula.turmaId, turma.id))
      .innerJoin(serie, eq(turma.serieId, serie.id))
      .innerJoin(nivelEnsino, eq(serie.nivelEnsinoId, nivelEnsino.id))
      .innerJoin(anoLetivo, eq(matricula.anoLetivoId, anoLetivo.id))
      .where(eq(matricula.unidadeId, unidadeId))
      .orderBy(desc(matricula.dataMatricula));

    return matriculasList.map(m => ({
      ...m,
      statusVigencia: resolveStatusEstudante({
        matriculas: [
          {
            id: m.id,
            turmaId: m.turmaId,
            turmaNome: m.turmaNome,
            anoLetivoId: m.anoLetivoId,
            ano: m.ano,
            status: m.status,
            dataFimAno: m.dataFimAno,
            dataEncerramentoContratos: m.dataEncerramentoContratos,
          },
        ],
      }),
    }));
  } catch (error) {
    console.error('Erro ao buscar matriculas:', error);
    return [];
  }
}

export async function createMatricula(data: { 
  alunoId: string; 
  turmaId: string; 
  anoLetivoId: string; 
  numeroMatricula: string; 
  dataMatricula: Date;
  status: 'ativo' | 'trancado' | 'cancelado' | 'concluido' | 'transferido';
  idempotencyKey?: string;
}) {
  try {
    const { user, unidadeId } = await checkAuth();
    const { idempotencyKey: reqKey, ...matriculaInput } = data;
    const cleanNumeroMatricula = sanitizeText(matriculaInput.numeroMatricula, { maxLength: 50 });
    const effectiveKey =
      reqKey ||
      buildDeterministicIdempotencyKey('create_matricula', [
        unidadeId,
        matriculaInput.alunoId,
        matriculaInput.turmaId,
        matriculaInput.anoLetivoId,
        cleanNumeroMatricula,
      ]);

    return await withIdempotency(
      {
        key: effectiveKey,
        userId: user.id,
        action: 'create_matricula',
        payload: {
          unidadeId,
          alunoId: matriculaInput.alunoId,
          turmaId: matriculaInput.turmaId,
          anoLetivoId: matriculaInput.anoLetivoId,
          numeroMatricula: cleanNumeroMatricula,
          status: matriculaInput.status,
        },
      },
      async () => {
        const [respFinanceiro] = await db
          .select({ id: vinculoResponsavelAluno.id })
          .from(vinculoResponsavelAluno)
          .where(
            and(
              eq(vinculoResponsavelAluno.unidadeId, unidadeId),
              eq(vinculoResponsavelAluno.alunoId, matriculaInput.alunoId),
              eq(vinculoResponsavelAluno.responsavelFinanceiro, true)
            )
          )
          .limit(1);

        if (!respFinanceiro) {
          return {
            success: false,
            error: 'Aluno precisa possuir um responsável financeiro vinculado antes da matrícula.',
          };
        }

        const novaMatricula = await db.insert(matricula).values({
          ...matriculaInput,
          unidadeId,
          numeroMatricula: cleanNumeroMatricula,
        }).returning();

        // Sincroniza turma_atual_id do aluno quando matrícula é ativa (guarda segura p/ mocks unitários)
        if (matriculaInput.status === 'ativo' && typeof db.update === 'function') {
          try {
            await db
              .update(dadosAluno)
              .set({ turmaAtualId: matriculaInput.turmaId, updatedAt: new Date() })
              .where(eq(dadosAluno.pessoaId, matriculaInput.alunoId));
          } catch {
            // Não invalida criação da matrícula se dados_aluno ainda não existir
          }
        }

        revalidatePath('/secretaria');
        return { success: true, matricula: novaMatricula[0] };
      }
    );
  } catch (error) {
    console.error('Erro ao criar matrícula:', error);
    return { success: false, error: 'Erro ao criar matrícula' };
  }
}

export async function updateMatricula(id: string, data: {
  status: 'ativo' | 'trancado' | 'cancelado' | 'concluido' | 'transferido';
  dataSaida?: Date | null;
  motivoSaida?: 'desistencia' | 'inadimplencia' | 'transferencia' | 'conclusao' | 'expulsao' | 'outro' | null;
}) {
  try {
    await checkAuth();
    const atualizado = await db.update(matricula)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(matricula.id, id))
      .returning();
    revalidatePath('/secretaria');
    return { success: true, matricula: atualizado[0] };
  } catch (error) {
    console.error('Erro ao atualizar matrícula:', error);
    return { success: false, error: 'Erro ao atualizar matrícula' };
  }
}

// --- UTILS PARA SELECTS ---

export async function getAlunosDaTurma(turmaId: string) {
  try {
    await requirePermission('isFuncionario');
    const alunos = await db
      .select({
        id: pessoa.id,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
        numeroMatricula: matricula.numeroMatricula,
        status: matricula.status,
      })
      .from(matricula)
      .innerJoin(pessoa, eq(matricula.alunoId, pessoa.id))
      .where(eq(matricula.turmaId, turmaId))
      .orderBy(pessoa.nomeCompleto);

    return { success: true, data: alunos };
  } catch (error: any) {
    console.error('Erro ao buscar alunos da turma:', error);
    return { success: false, error: error.message };
  }
}

export async function getAlunosList() {
  try {
    await requirePermission('isFuncionario');
    const alunos = await db
      .select({
        id: pessoa.id,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
      })
      .from(pessoa)
      .innerJoin(pessoaClassificacao, eq(pessoa.id, pessoaClassificacao.pessoaId))
      .where(
        and(
          eq(pessoaClassificacao.tipo, 'aluno'),
          eq(pessoa.situacao, 'ativo')
        )
      )
      .orderBy(pessoa.nomeCompleto);
    return alunos;
  } catch (error) {
    console.error('Erro ao buscar alunos:', error);
    return [];
  }
}

// --- CONTRATO ESCOLAR ---

export async function getContratos() {
  try {
    await checkAuth();
    const agora = new Date();
    
    // 1. Busca todos os contratos ativos
    const contratosAtivos = await db
      .select()
      .from(contratoEscolar)
      .where(eq(contratoEscolar.status, 'ativo'));
      
    // 2. Lazy evaluation: atualiza os que venceram
    const vencidos = contratosAtivos.filter(c => c.dataVigenciaFim < agora);
    if (vencidos.length > 0) {
      await db.transaction(async (tx) => {
        for (const contrato of vencidos) {
          await tx
            .update(contratoEscolar)
            .set({ status: 'encerrado', updatedAt: new Date() })
            .where(eq(contratoEscolar.id, contrato.id));
        }
      });
    }

    // 3. Define aliases para a tabela pessoa para fazer double-join
    const aluno = alias(pessoa, 'aluno');
    const responsavel = alias(pessoa, 'responsavel');

    const contratosList = await db
      .select({
        id: contratoEscolar.id,
        alunoNome: aluno.nomeCompleto,
        alunoId: contratoEscolar.alunoId,
        responsavelNome: responsavel.nomeCompleto,
        responsavelId: contratoEscolar.responsavelFinanceiroId,
        ano: anoLetivo.ano,
        dataAssinatura: contratoEscolar.dataAssinatura,
        dataVigenciaInicio: contratoEscolar.dataVigenciaInicio,
        dataVigenciaFim: contratoEscolar.dataVigenciaFim,
        status: contratoEscolar.status,
        valorMensalidade: contratoEscolar.valorMensalidade,
        percentualDesconto: contratoEscolar.percentualDesconto,
        observacoes: contratoEscolar.observacoes,
        urlDocumentoAssinado: contratoEscolar.urlDocumentoAssinado,
      })
      .from(contratoEscolar)
      .innerJoin(aluno, eq(contratoEscolar.alunoId, aluno.id))
      .innerJoin(responsavel, eq(contratoEscolar.responsavelFinanceiroId, responsavel.id))
      .innerJoin(anoLetivo, eq(contratoEscolar.anoLetivoId, anoLetivo.id))
      .orderBy(desc(contratoEscolar.createdAt));

    return contratosList;
  } catch (error) {
    console.error('Erro ao buscar contratos:', error);
    return [];
  }
}

export async function createContrato(data: {
  alunoId: string;
  responsavelFinanceiroId: string;
  anoLetivoId: string;
  dataAssinatura?: Date | null;
  dataVigenciaInicio: Date;
  dataVigenciaFim: Date;
  status: 'rascunho' | 'ativo' | 'encerrado' | 'cancelado' | 'renovado';
  valorMensalidade: number; // em centavos
  percentualDesconto?: number;
  observacoes?: string | null;
  urlDocumentoAssinado?: string | null;
}) {
  try {
    const { unidadeId } = await checkAuth();
    const novoContrato = await db.insert(contratoEscolar).values({
      ...data,
      unidadeId,
      percentualDesconto: data.percentualDesconto || 0,
      dataAssinatura: data.dataAssinatura || null,
      observacoes: sanitizeOptionalText(data.observacoes, { allowNewlines: true, maxLength: 2000 }),
      urlDocumentoAssinado: sanitizeOptionalText(data.urlDocumentoAssinado, { maxLength: 500 }),
    }).returning();
    revalidatePath('/secretaria');
    return { success: true, contrato: novoContrato[0] };
  } catch (error: any) {
    console.error('Erro ao criar contrato:', error);
    return { success: false, error: error.message };
  }
}

export async function updateContrato(id: string, data: Partial<{
  status: 'rascunho' | 'ativo' | 'encerrado' | 'cancelado' | 'renovado';
  dataAssinatura: Date | null;
  dataVigenciaInicio: Date;
  dataVigenciaFim: Date;
  valorMensalidade: number;
  percentualDesconto: number;
  observacoes: string | null;
  urlDocumentoAssinado: string | null;
}>) {
  try {
    await checkAuth();
    const atualizado = await db.update(contratoEscolar)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(contratoEscolar.id, id))
      .returning();
    revalidatePath('/secretaria');
    return { success: true, contrato: atualizado[0] };
  } catch (error: any) {
    console.error('Erro ao atualizar contrato:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteContrato(id: string, motivo: string) {
  try {
    const { user, unidadeId } = await checkAuth();
    const [contrato] = await db.select().from(contratoEscolar).where(eq(contratoEscolar.id, id));
    if (!contrato) {
      return { success: false, error: 'Contrato não encontrado' };
    }
    
    await db.transaction(async (tx) => {
      await tx.update(contratoEscolar)
        .set({ status: 'cancelado', updatedAt: new Date() })
        .where(eq(contratoEscolar.id, id));
      await tx.insert(auditLog).values({
        unidadeId,
        usuarioId: user.id,
        acao: 'update',
        tabela: 'contrato_escolar',
        registroId: id,
        dadosAntigos: contrato,
        motivo: motivo || 'Cancelamento de contrato',
      });
    });
    
    revalidatePath('/secretaria');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir contrato:', error);
    return { success: false, error: 'Não é possível excluir este contrato pois ele possui vínculos ou ocorreu um erro no servidor.' };
  }
}

// --- DOCUMENTO GERADO (COORDENAÇÃO) ---

export async function getDocumentosGerados() {
  try {
    await checkAuth();
    const aluno = alias(pessoa, 'aluno');
    const funcionario = alias(pessoa, 'funcionario');

    const lista = await db
      .select({
        id: documentoGerado.id,
        tipo: documentoGerado.tipo,
        titulo: documentoGerado.titulo,
        urlArquivo: documentoGerado.urlArquivo,
        hashVerificacao: documentoGerado.hashVerificacao,
        geradoEm: documentoGerado.geradoEm,
        alunoNome: aluno.nomeCompleto,
        alunoCpf: aluno.cpf,
        alunoId: documentoGerado.pessoaId,
        geradoPorNome: funcionario.nomeCompleto,
        geradoPorId: documentoGerado.geradoPorId,
      })
      .from(documentoGerado)
      .innerJoin(aluno, eq(documentoGerado.pessoaId, aluno.id))
      .innerJoin(funcionario, eq(documentoGerado.geradoPorId, funcionario.id))
      .where(eq(documentoGerado.ativo, true))
      .orderBy(desc(documentoGerado.geradoEm));

    return lista;
  } catch (error) {
    console.error('Erro ao buscar documentos gerados:', error);
    return [];
  }
}

export async function getDocumentoByHash(hash: string) {
  try {
    await requirePermission('isFuncionario');
    const aluno = alias(pessoa, 'aluno');
    const funcionario = alias(pessoa, 'funcionario');

    const result = await db
      .select({
        id: documentoGerado.id,
        tipo: documentoGerado.tipo,
        titulo: documentoGerado.titulo,
        hashVerificacao: documentoGerado.hashVerificacao,
        geradoEm: documentoGerado.geradoEm,
        alunoNome: aluno.nomeCompleto,
        alunoCpf: aluno.cpf,
        alunoId: documentoGerado.pessoaId,
        geradoPorNome: funcionario.nomeCompleto,
      })
      .from(documentoGerado)
      .innerJoin(aluno, eq(documentoGerado.pessoaId, aluno.id))
      .innerJoin(funcionario, eq(documentoGerado.geradoPorId, funcionario.id))
      .where(eq(documentoGerado.hashVerificacao, hash));

    return result[0] || null;
  } catch (error) {
    console.error('Erro ao buscar documento por hash:', error);
    return null;
  }
}

async function carregarBoletimECargaPorMatricula(
  unidadeId: string,
  mat: { id: string; turmaId: string; anoLetivoId: string; serieId: string | null }
): Promise<{
  boletim: BoletimDocumento;
  cargaHorariaSemanalPorDisciplina: Record<string, number>;
}> {
  const [periodos, avs, gradeRows, notasRows, diariosRows, freqRows] = await Promise.all([
    db
      .select({
        id: periodoAvaliativo.id,
        nome: periodoAvaliativo.nome,
      })
      .from(periodoAvaliativo)
      .where(
        and(
          eq(periodoAvaliativo.anoLetivoId, mat.anoLetivoId),
          eq(periodoAvaliativo.unidadeId, unidadeId)
        )
      )
      .orderBy(asc(periodoAvaliativo.dataInicio)),
    db
      .select({
        id: avaliacao.id,
        disciplinaId: avaliacao.disciplinaId,
        disciplinaNome: disciplina.nome,
        periodoAvaliativoId: avaliacao.periodoAvaliativoId,
        peso: avaliacao.peso,
        ehRecuperacao: avaliacao.ehRecuperacao,
        ehRecuperacaoFinal: avaliacao.ehRecuperacaoFinal,
        formaAvaliacaoDisciplina: disciplina.formaAvaliacao,
        tipoBaseDisciplina: disciplina.tipoBase,
      })
      .from(avaliacao)
      .innerJoin(disciplina, eq(avaliacao.disciplinaId, disciplina.id))
      .where(
        and(
          eq(avaliacao.turmaId, mat.turmaId),
          eq(avaliacao.unidadeId, unidadeId),
          eq(avaliacao.ativo, true)
        )
      ),
    mat.serieId
      ? db
          .select({
            disciplinaId: gradeCurricular.disciplinaId,
            obrigatoria: gradeCurricular.obrigatoria,
            compoeMedia: gradeCurricular.compoeMedia,
            formaAvaliacao: gradeCurricular.formaAvaliacao,
            cargaHorariaSemanal: gradeCurricular.cargaHorariaSemanal,
          })
          .from(gradeCurricular)
          .where(
            and(
              eq(gradeCurricular.serieId, mat.serieId),
              eq(gradeCurricular.anoLetivoId, mat.anoLetivoId),
              eq(gradeCurricular.unidadeId, unidadeId)
            )
          )
      : Promise.resolve([]),
    db
      .select({
        avaliacaoId: nota.avaliacaoId,
        valor: nota.valor,
        observacao: nota.observacao,
      })
      .from(nota)
      .where(and(eq(nota.matriculaId, mat.id), eq(nota.unidadeId, unidadeId))),
    db
      .select({
        id: diarioClasse.id,
        disciplinaId: diarioClasse.disciplinaId,
      })
      .from(diarioClasse)
      .where(and(eq(diarioClasse.turmaId, mat.turmaId), eq(diarioClasse.unidadeId, unidadeId))),
    db
      .select({
        diarioClasseId: frequenciaAluno.diarioClasseId,
        presente: frequenciaAluno.presente,
      })
      .from(frequenciaAluno)
      .where(and(eq(frequenciaAluno.matriculaId, mat.id), eq(frequenciaAluno.unidadeId, unidadeId))),
  ]);

  const cargaHorariaSemanalPorDisciplina: Record<string, number> = {};
  for (const row of gradeRows) {
    cargaHorariaSemanalPorDisciplina[row.disciplinaId] = row.cargaHorariaSemanal;
  }

  const boletim = montarBoletimDocumento({
    periodos,
    avaliacoes: avs,
    notas: notasRows,
    gradeConfig: gradeRows,
    diarios: diariosRows,
    frequencias: freqRows,
  });

  return { boletim, cargaHorariaSemanalPorDisciplina };
}

export async function getDocumentoCompletoByHash(hash: string) {
  try {
    const { unidadeId } = await requirePermission('isFuncionario');
    const aluno = alias(pessoa, 'aluno');
    const funcionario = alias(pessoa, 'funcionario');

    const [doc] = await db
      .select({
        id: documentoGerado.id,
        tipo: documentoGerado.tipo,
        titulo: documentoGerado.titulo,
        hashVerificacao: documentoGerado.hashVerificacao,
        geradoEm: documentoGerado.geradoEm,
        alunoNome: aluno.nomeCompleto,
        alunoCpf: aluno.cpf,
        alunoId: documentoGerado.pessoaId,
        geradoPorNome: funcionario.nomeCompleto,
        unidadeNome: unidadeNegocio.nome,
        unidadeCnpj: unidadeNegocio.cnpj,
      })
      .from(documentoGerado)
      .innerJoin(aluno, eq(documentoGerado.pessoaId, aluno.id))
      .innerJoin(funcionario, eq(documentoGerado.geradoPorId, funcionario.id))
      .innerJoin(unidadeNegocio, eq(documentoGerado.unidadeId, unidadeNegocio.id))
      .where(
        and(
          eq(documentoGerado.hashVerificacao, hash),
          eq(documentoGerado.unidadeId, unidadeId)
        )
      );

    if (!doc) {
      return null;
    }

    const matriculasAluno = await db
      .select({
        id: matricula.id,
        numeroMatricula: matricula.numeroMatricula,
        status: matricula.status,
        dataMatricula: matricula.dataMatricula,
        turmaId: turma.id,
        turmaNome: turma.nome,
        turno: turma.turno,
        serieId: serie.id,
        serieNome: serie.nome,
        nivelNome: nivelEnsino.nome,
        anoLetivoId: anoLetivo.id,
        ano: anoLetivo.ano,
      })
      .from(matricula)
      .innerJoin(turma, eq(matricula.turmaId, turma.id))
      .innerJoin(anoLetivo, eq(matricula.anoLetivoId, anoLetivo.id))
      .leftJoin(serie, eq(turma.serieId, serie.id))
      .leftJoin(nivelEnsino, eq(serie.nivelEnsinoId, nivelEnsino.id))
      .where(
        and(
          eq(matricula.alunoId, doc.alunoId),
          eq(matricula.unidadeId, unidadeId)
        )
      )
      .orderBy(desc(anoLetivo.ano), desc(matricula.dataMatricula));

    const matriculaAtual =
      matriculasAluno.find((m) => m.status === 'ativo') ?? matriculasAluno[0] ?? null;

    let boletim: BoletimDocumento | null = null;
    let historicos: HistoricoAnoDocumento[] = [];

    if (doc.tipo === 'boletim' || doc.tipo === 'historico_escolar') {
      if (matriculaAtual) {
        const carregado = await carregarBoletimECargaPorMatricula(unidadeId, {
          id: matriculaAtual.id,
          turmaId: matriculaAtual.turmaId,
          anoLetivoId: matriculaAtual.anoLetivoId,
          serieId: matriculaAtual.serieId,
        });
        boletim = carregado.boletim;
      }

      if (doc.tipo === 'historico_escolar') {
        const histRows = await db
          .select({
            id: historicoEscolar.id,
            ano: anoLetivo.ano,
            serieNome: serie.nome,
            mediaFinal: historicoEscolar.mediaFinal,
            frequenciaFinal: historicoEscolar.frequenciaFinal,
            resultado: historicoEscolar.resultado,
            disciplinasNotas: historicoEscolar.disciplinasNotas,
            observacoes: historicoEscolar.observacoes,
          })
          .from(historicoEscolar)
          .innerJoin(anoLetivo, eq(historicoEscolar.anoLetivoId, anoLetivo.id))
          .innerJoin(serie, eq(historicoEscolar.serieId, serie.id))
          .where(
            and(
              eq(historicoEscolar.alunoId, doc.alunoId),
              eq(historicoEscolar.unidadeId, unidadeId),
              eq(historicoEscolar.ativo, true)
            )
          )
          .orderBy(desc(anoLetivo.ano));

        historicos = histRows.map((item) => ({
          id: item.id,
          ano: item.ano,
          serieNome: item.serieNome,
          mediaFinal: item.mediaFinal / 100,
          frequenciaFinal: item.frequenciaFinal / 100,
          resultado: item.resultado,
          observacoes: item.observacoes,
          disciplinasNotas: Array.isArray(item.disciplinasNotas)
            ? (item.disciplinasNotas as HistoricoAnoDocumento['disciplinasNotas'])
            : [],
        }));
      }
    }

    return {
      ...doc,
      matriculaAtual,
      boletim,
      historicos,
    };
  } catch (error) {
    console.error('Erro ao buscar documento completo por hash:', error);
    return null;
  }
}

export async function createDocumentoGerado(data: {
  pessoaId: string;
  tipo: 'declaracao_matricula' | 'boletim' | 'historico_escolar' | 'declaracao_transferencia' | 'declaracao_conclusao';
  titulo: string;
  urlArquivo: string;
}) {
  try {
    const { user, unidadeId } = await checkAuth();
    // Geração automática do hash de autenticidade SHA256
    const secretSalt = process.env.SUPABASE_JWT_SECRET || 'csm-secret-salt-key';
    const hashData = `${unidadeId}-${data.pessoaId}-${data.tipo}-${Date.now()}-${secretSalt}`;
    const hashVerificacao = createHash('sha256').update(hashData).digest('hex');

    const novoDoc = await db.insert(documentoGerado).values({
      ...data,
      unidadeId,
      geradoPorId: user.id,
      hashVerificacao,
    }).returning();

    return { success: true, documento: novoDoc[0] };
  } catch (error: any) {
    console.error('Erro ao registrar documento gerado:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteDocumentoGerado(id: string, motivo: string) {
  try {
    const { user, unidadeId } = await checkAuth();
    const [doc] = await db.select().from(documentoGerado).where(eq(documentoGerado.id, id));
    if (!doc) {
      return { success: false, error: 'Documento não encontrado' };
    }
    
    await db.transaction(async (tx) => {
      await tx.update(documentoGerado)
        .set({ ativo: false })
        .where(eq(documentoGerado.id, id));
      await tx.insert(auditLog).values({
        unidadeId,
        usuarioId: user.id,
        acao: 'update',
        tabela: 'documento_gerado',
        registroId: id,
        dadosAntigos: doc,
        motivo: motivo || 'Inativação de documento',
      });
    });
    
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir documento:', error);
    return { success: false, error: error.message };
  }
}

// --- EXCLUSÕES AUDITADAS (ANO LETIVO E MATRÍCULA) ---

export async function deleteMatricula(id: string, motivo: string) {
  try {
    const { user, unidadeId } = await checkAuth();
    const [matr] = await db.select().from(matricula).where(eq(matricula.id, id));
    if (!matr) {
      return { success: false, error: 'Matrícula não encontrada' };
    }
    
    await db.transaction(async (tx) => {
      await tx.update(matricula)
        .set({ status: 'cancelado', dataSaida: new Date(), updatedAt: new Date() })
        .where(eq(matricula.id, id));
      await tx.insert(auditLog).values({
        unidadeId,
        usuarioId: user.id,
        acao: 'update',
        tabela: 'matricula',
        registroId: id,
        dadosAntigos: matr,
        motivo: motivo || 'Cancelamento de matrícula',
      });
    });
    
    revalidatePath('/secretaria');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir matrícula:', error);
    return { success: false, error: 'Não é possível excluir esta matrícula devido a restrições de integridade.' };
  }
}

export async function deleteAnoLetivo(id: string, motivo: string) {
  try {
    const { user, unidadeId } = await checkAuth();
    const [ano] = await db.select().from(anoLetivo).where(eq(anoLetivo.id, id));
    if (!ano) {
      return { success: false, error: 'Ano letivo não encontrado' };
    }
    
    await db.transaction(async (tx) => {
      await tx.update(anoLetivo)
        .set({ ativo: false, updatedAt: new Date() })
        .where(eq(anoLetivo.id, id));
      await tx.insert(auditLog).values({
        unidadeId,
        usuarioId: user.id,
        acao: 'update',
        tabela: 'ano_letivo',
        registroId: id,
        dadosAntigos: ano,
        motivo: motivo || 'Inativação de ano letivo',
      });
    });
    
    revalidatePath('/secretaria');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir ano letivo:', error);
    return { success: false, error: 'Não é possível excluir este ano letivo. Verifique se existem turmas ou matrículas associadas.' };
  }
}

// --- OCORRÊNCIAS ---

export async function createOcorrencia(data: {
  alunoId: string;
  data: Date;
  titulo: string;
  descricao: string;
  providencia?: string;
}) {
  try {
    const { user, unidadeId } = await checkAuth();
    const [novaOcorrencia] = await db.insert(ocorrenciaAluno).values({
      ...data,
      unidadeId,
      titulo: sanitizeText(data.titulo, { maxLength: 150 }),
      descricao: sanitizeText(data.descricao, { allowNewlines: true, maxLength: 4000 }),
      providencia: sanitizeOptionalText(data.providencia, { allowNewlines: true, maxLength: 2000 }) ?? undefined,
      data: new Date(data.data),
      cadastradoPorId: user.id,
    }).returning();
    revalidatePath('/secretaria');
    return { success: true, ocorrencia: novaOcorrencia };
  } catch (error: any) {
    console.error('Erro ao criar ocorrência:', error);
    return { success: false, error: error.message };
  }
}

export async function getOcorrencias(alunoId?: string) {
  try {
    await checkAuth();
    const cadastradoPor = alias(pessoa, 'cadastradoPor');
    const aluno = alias(pessoa, 'aluno');

    let baseQuery = db
      .select({
        id: ocorrenciaAluno.id,
        data: ocorrenciaAluno.data,
        titulo: ocorrenciaAluno.titulo,
        descricao: ocorrenciaAluno.descricao,
        providencia: ocorrenciaAluno.providencia,
        alunoId: ocorrenciaAluno.alunoId,
        alunoNome: aluno.nomeCompleto,
        cadastradoPorId: ocorrenciaAluno.cadastradoPorId,
        cadastradoPorNome: cadastradoPor.nomeCompleto,
      })
      .from(ocorrenciaAluno)
      .innerJoin(aluno, eq(ocorrenciaAluno.alunoId, aluno.id))
      .innerJoin(cadastradoPor, eq(ocorrenciaAluno.cadastradoPorId, cadastradoPor.id));

    if (alunoId) {
      baseQuery = baseQuery.where(and(eq(ocorrenciaAluno.alunoId, alunoId), eq(ocorrenciaAluno.ativo, true))) as any;
    } else {
      baseQuery = baseQuery.where(eq(ocorrenciaAluno.ativo, true)) as any;
    }

    const data = await baseQuery.orderBy(desc(ocorrenciaAluno.data));
    return { success: true, data };
  } catch (error: any) {
    console.error('Erro ao buscar ocorrências:', error);
    return { success: false, error: error.message };
  }
}

export async function updateOcorrencia(id: string, data: Partial<{
  data: Date;
  titulo: string;
  descricao: string;
  providencia: string;
}>) {
  try {
    await checkAuth();
    const updateData: any = { ...data, updatedAt: new Date() };
    if (data.data) {
      updateData.data = new Date(data.data);
    }
    const [atualizado] = await db.update(ocorrenciaAluno)
      .set(updateData)
      .where(eq(ocorrenciaAluno.id, id))
      .returning();
    revalidatePath('/secretaria');
    return { success: true, ocorrencia: atualizado };
  } catch (error: any) {
    console.error('Erro ao atualizar ocorrência:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteOcorrencia(id: string, motivo: string) {
  try {
    const { user, unidadeId } = await checkAuth();
    const [ocorrenciaData] = await db.select().from(ocorrenciaAluno).where(eq(ocorrenciaAluno.id, id));
    if (!ocorrenciaData) {
      return { success: false, error: 'Ocorrência não encontrada' };
    }

    await db.transaction(async (tx) => {
      await tx.update(ocorrenciaAluno)
        .set({ ativo: false, updatedAt: new Date() })
        .where(eq(ocorrenciaAluno.id, id));
      await tx.insert(auditLog).values({
        unidadeId,
        usuarioId: user.id,
        acao: 'update',
        tabela: 'ocorrencia_aluno',
        registroId: id,
        dadosAntigos: ocorrenciaData,
        motivo: motivo || 'Inativação de ocorrência',
      });
    });

    revalidatePath('/secretaria');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir ocorrência:', error);
    return { success: false, error: error.message };
  }
}

// --- HISTÓRICO ESCOLAR ---

export type HistoricoEmAbertoItem = {
  matriculaId: string;
  anoLetivoId: string;
  ano: number;
  serieId: string | null;
  serieNome: string | null;
  turmaId: string;
  turmaNome: string;
  statusMatricula: string;
  boletim: BoletimDocumento;
  resumoConsolidacao: ConsolidacaoHistoricoCalculada;
};

export async function getHistoricoCompletoAluno(alunoId: string) {
  try {
    const { unidadeId } = await checkAuth();

    const [consolidadosRaw, matriculasRaw] = await Promise.all([
      db
        .select({
          id: historicoEscolar.id,
          alunoId: historicoEscolar.alunoId,
          anoLetivoId: historicoEscolar.anoLetivoId,
          ano: anoLetivo.ano,
          serieId: historicoEscolar.serieId,
          serieNome: serie.nome,
          mediaFinal: historicoEscolar.mediaFinal,
          frequenciaFinal: historicoEscolar.frequenciaFinal,
          resultado: historicoEscolar.resultado,
          disciplinasNotas: historicoEscolar.disciplinasNotas,
          observacoes: historicoEscolar.observacoes,
        })
        .from(historicoEscolar)
        .innerJoin(anoLetivo, eq(historicoEscolar.anoLetivoId, anoLetivo.id))
        .innerJoin(serie, eq(historicoEscolar.serieId, serie.id))
        .where(
          and(
            eq(historicoEscolar.alunoId, alunoId),
            eq(historicoEscolar.unidadeId, unidadeId),
            eq(historicoEscolar.ativo, true)
          )
        )
        .orderBy(desc(anoLetivo.ano)),
      db
        .select({
          id: matricula.id,
          anoLetivoId: matricula.anoLetivoId,
          ano: anoLetivo.ano,
          turmaId: turma.id,
          turmaNome: turma.nome,
          serieId: serie.id,
          serieNome: serie.nome,
          status: matricula.status,
          dataMatricula: matricula.dataMatricula,
        })
        .from(matricula)
        .innerJoin(turma, eq(matricula.turmaId, turma.id))
        .innerJoin(anoLetivo, eq(matricula.anoLetivoId, anoLetivo.id))
        .leftJoin(serie, eq(turma.serieId, serie.id))
        .where(
          and(
            eq(matricula.alunoId, alunoId),
            eq(matricula.unidadeId, unidadeId)
          )
        )
        .orderBy(desc(anoLetivo.ano), desc(matricula.dataMatricula)),
    ]);

    const consolidados = consolidadosRaw.map((item) => ({
      ...item,
      mediaFinal: item.mediaFinal / 100,
      frequenciaFinal: item.frequenciaFinal / 100,
      disciplinasNotas: Array.isArray(item.disciplinasNotas)
        ? (item.disciplinasNotas as ConsolidacaoHistoricoCalculada['disciplinasNotas'])
        : [],
    }));

    const anosConsolidados = new Set(consolidados.map((c) => c.anoLetivoId));

    // Deduplica matrículas por ano letivo (prioriza status 'ativo')
    const matriculaPorAno = new Map<string, (typeof matriculasRaw)[number]>();
    for (const mat of matriculasRaw) {
      if (anosConsolidados.has(mat.anoLetivoId)) continue;
      const existente = matriculaPorAno.get(mat.anoLetivoId);
      if (!existente) {
        matriculaPorAno.set(mat.anoLetivoId, mat);
      } else if (existente.status !== 'ativo' && mat.status === 'ativo') {
        matriculaPorAno.set(mat.anoLetivoId, mat);
      }
    }

    const emAberto: HistoricoEmAbertoItem[] = [];
    for (const mat of matriculaPorAno.values()) {
      const { boletim, cargaHorariaSemanalPorDisciplina } = await carregarBoletimECargaPorMatricula(
        unidadeId,
        {
          id: mat.id,
          turmaId: mat.turmaId,
          anoLetivoId: mat.anoLetivoId,
          serieId: mat.serieId,
        }
      );
      const resumoConsolidacao = calcularConsolidacaoHistorico(
        boletim,
        cargaHorariaSemanalPorDisciplina
      );
      emAberto.push({
        matriculaId: mat.id,
        anoLetivoId: mat.anoLetivoId,
        ano: mat.ano,
        serieId: mat.serieId,
        serieNome: mat.serieNome,
        turmaId: mat.turmaId,
        turmaNome: mat.turmaNome,
        statusMatricula: mat.status,
        boletim,
        resumoConsolidacao,
      });
    }

    return {
      success: true,
      data: {
        consolidados,
        emAberto,
      },
    };
  } catch (error: any) {
    console.error('Erro ao buscar histórico completo do aluno:', error);
    return { success: false, error: error.message };
  }
}

export async function consolidarHistoricoAutomatico(input: {
  alunoId: string;
  anoLetivoId: string;
  observacoes?: string;
}) {
  try {
    const { user, unidadeId } = await checkAuth();

    // Anti-duplicidade: bloqueia se já existir histórico ativo para o mesmo aluno e ano letivo
    const existente = await db
      .select({ id: historicoEscolar.id })
      .from(historicoEscolar)
      .where(
        and(
          eq(historicoEscolar.unidadeId, unidadeId),
          eq(historicoEscolar.alunoId, input.alunoId),
          eq(historicoEscolar.anoLetivoId, input.anoLetivoId),
          eq(historicoEscolar.ativo, true)
        )
      )
      .limit(1);

    if (existente.length > 0) {
      return {
        success: false,
        error:
          'Este ano letivo já possui histórico escolar consolidado para este aluno. Para reconsolidar, exclua o registro anterior com justificativa.',
      };
    }

    const matriculasDoAno = await db
      .select({
        id: matricula.id,
        turmaId: turma.id,
        anoLetivoId: matricula.anoLetivoId,
        serieId: turma.serieId,
        status: matricula.status,
      })
      .from(matricula)
      .innerJoin(turma, eq(matricula.turmaId, turma.id))
      .where(
        and(
          eq(matricula.unidadeId, unidadeId),
          eq(matricula.alunoId, input.alunoId),
          eq(matricula.anoLetivoId, input.anoLetivoId)
        )
      )
      .orderBy(desc(matricula.dataMatricula));

    const mat =
      matriculasDoAno.find((m) => m.status === 'ativo') ?? matriculasDoAno[0] ?? null;

    if (!mat) {
      return {
        success: false,
        error: 'Nenhuma matrícula encontrada para este aluno no ano letivo selecionado.',
      };
    }

    if (!mat.serieId) {
      return {
        success: false,
        error: 'A turma desta matrícula não possui série vinculada para gerar o histórico oficial.',
      };
    }

    const { boletim, cargaHorariaSemanalPorDisciplina } = await carregarBoletimECargaPorMatricula(
      unidadeId,
      {
        id: mat.id,
        turmaId: mat.turmaId,
        anoLetivoId: mat.anoLetivoId,
        serieId: mat.serieId,
      }
    );

    if (boletim.disciplinas.length === 0) {
      return {
        success: false,
        error: 'Não há notas ou conceitos lançados neste ano letivo para consolidar.',
      };
    }

    const resumo = calcularConsolidacaoHistorico(boletim, cargaHorariaSemanalPorDisciplina);
    const observacoesSanitizadas = sanitizeOptionalText(input.observacoes, {
      allowNewlines: true,
      maxLength: 1000,
    });

    const novoHistorico = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(historicoEscolar)
        .values({
          unidadeId,
          alunoId: input.alunoId,
          anoLetivoId: input.anoLetivoId,
          serieId: mat.serieId!,
          mediaFinal: Math.round(resumo.mediaFinal * 100),
          frequenciaFinal: Math.round(resumo.frequenciaFinal * 100),
          resultado: resumo.resultado,
          disciplinasNotas: resumo.disciplinasNotas,
          observacoes: observacoesSanitizadas,
        })
        .returning();

      await tx.insert(auditLog).values({
        unidadeId,
        usuarioId: user.id,
        acao: 'insert',
        tabela: 'historico_escolar',
        registroId: inserted.id,
        dadosAntigos: null,
        motivo: 'Consolidação oficial automática a partir dos registros pedagógicos',
      });

      return inserted;
    });

    revalidatePath('/secretaria');
    return { success: true, historico: novoHistorico };
  } catch (error: any) {
    console.error('Erro ao consolidar histórico escolar automaticamente:', error);
    return { success: false, error: error.message };
  }
}

export async function consolidarHistorico(data: {
  alunoId: string;
  anoLetivoId: string;
  serieId: string;
  mediaFinal: number;
  frequenciaFinal: number;
  resultado: string;
  disciplinasNotas: Array<{
    disciplinaId: string;
    disciplinaNome: string;
    mediaFinal: number;
    frequencia: number;
    cargaHoraria: number;
  }>;
  observacoes?: string;
}) {
  try {
    const { unidadeId } = await checkAuth();

    // Anti-duplicidade: bloqueia se já existir histórico ativo para o mesmo aluno e ano letivo
    const existente = await db
      .select({ id: historicoEscolar.id })
      .from(historicoEscolar)
      .where(
        and(
          eq(historicoEscolar.unidadeId, unidadeId),
          eq(historicoEscolar.alunoId, data.alunoId),
          eq(historicoEscolar.anoLetivoId, data.anoLetivoId),
          eq(historicoEscolar.ativo, true)
        )
      )
      .limit(1);

    if (existente.length > 0) {
      return {
        success: false,
        error: 'Este ano letivo já possui histórico escolar consolidado para este aluno.',
      };
    }

    // Blindagem antifraude: impede lançamento manual quando o aluno possui matrícula interna no ano
    const matriculaInterna = await db
      .select({ id: matricula.id })
      .from(matricula)
      .where(
        and(
          eq(matricula.unidadeId, unidadeId),
          eq(matricula.alunoId, data.alunoId),
          eq(matricula.anoLetivoId, data.anoLetivoId)
        )
      )
      .limit(1);

    if (matriculaInterna.length > 0) {
      return {
        success: false,
        error:
          'Este aluno possui matrícula neste ano letivo. Por segurança e integridade, use a consolidação automática a partir das notas lançadas.',
      };
    }

    const payload = {
      unidadeId,
      alunoId: data.alunoId,
      anoLetivoId: data.anoLetivoId,
      serieId: data.serieId,
      mediaFinal: Math.round(data.mediaFinal * 100),
      frequenciaFinal: Math.round(data.frequenciaFinal * 100),
      resultado: data.resultado,
      disciplinasNotas: data.disciplinasNotas,
      observacoes: data.observacoes || null,
    };

    const [novoHistorico] = await db.insert(historicoEscolar).values(payload).returning();
    revalidatePath('/secretaria');
    return { success: true, historico: novoHistorico };
  } catch (error: any) {
    console.error('Erro ao consolidar histórico escolar:', error);
    return { success: false, error: error.message };
  }
}

export async function getHistoricoAluno(alunoId: string) {
  try {
    await checkAuth();
    const data = await db
      .select({
        id: historicoEscolar.id,
        alunoId: historicoEscolar.alunoId,
        anoLetivoId: historicoEscolar.anoLetivoId,
        ano: anoLetivo.ano,
        serieId: historicoEscolar.serieId,
        serieNome: serie.nome,
        mediaFinal: historicoEscolar.mediaFinal,
        frequenciaFinal: historicoEscolar.frequenciaFinal,
        resultado: historicoEscolar.resultado,
        disciplinasNotas: historicoEscolar.disciplinasNotas,
        observacoes: historicoEscolar.observacoes,
      })
      .from(historicoEscolar)
      .innerJoin(anoLetivo, eq(historicoEscolar.anoLetivoId, anoLetivo.id))
      .innerJoin(serie, eq(historicoEscolar.serieId, serie.id))
      .where(and(eq(historicoEscolar.alunoId, alunoId), eq(historicoEscolar.ativo, true)))
      .orderBy(desc(anoLetivo.ano));

    const formattedData = data.map(item => ({
      ...item,
      mediaFinal: item.mediaFinal / 100,
      frequenciaFinal: item.frequenciaFinal / 100,
    }));

    return { success: true, data: formattedData };
  } catch (error: any) {
    console.error('Erro ao buscar histórico escolar:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteHistorico(id: string, motivo: string) {
  try {
    const { user, unidadeId } = await checkAuth();
    const [historicoData] = await db.select().from(historicoEscolar).where(eq(historicoEscolar.id, id));
    if (!historicoData) {
      return { success: false, error: 'Histórico não encontrado' };
    }

    await db.transaction(async (tx) => {
      await tx.update(historicoEscolar)
        .set({ ativo: false, updatedAt: new Date() })
        .where(eq(historicoEscolar.id, id));
      await tx.insert(auditLog).values({
        unidadeId,
        usuarioId: user.id,
        acao: 'update',
        tabela: 'historico_escolar',
        registroId: id,
        dadosAntigos: historicoData,
        motivo: motivo || 'Inativação de histórico escolar',
      });
    });

    revalidatePath('/secretaria');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir histórico:', error);
    return { success: false, error: error.message };
  }
}

// --- REMATRÍCULA INDIVIDUAL E EM LOTE ---

export async function rematricularAluno(input: {
  alunoId: string;
  anoOrigemId?: string;
  anoDestinoId: string;
  turmaDestinoId: string;
  encerrarMatriculaAnterior?: boolean;
  renovarContrato?: boolean;
  valorMensalidadeCentavos?: number;
  clonarPeiAee?: boolean;
  idempotencyKey?: string;
}) {
  try {
    const { user, unidadeId } = await checkAuth();
    const effectiveKey =
      input.idempotencyKey ||
      buildDeterministicIdempotencyKey('rematricular_aluno', [
        unidadeId,
        input.alunoId,
        input.anoDestinoId,
        input.turmaDestinoId,
      ]);

    return await withIdempotency(
      {
        key: effectiveKey,
        userId: user.id,
        action: 'rematricular_aluno',
        payload: { ...input, unidadeId },
        ttlSeconds: 300,
      },
      async () => {
        const result = await db.transaction(async (tx) => {
          const [respFin] = await tx
            .select({ responsavelId: vinculoResponsavelAluno.responsavelId })
            .from(vinculoResponsavelAluno)
            .where(
              and(
                eq(vinculoResponsavelAluno.unidadeId, unidadeId),
                eq(vinculoResponsavelAluno.alunoId, input.alunoId),
                eq(vinculoResponsavelAluno.responsavelFinanceiro, true)
              )
            )
            .limit(1);

          if (!respFin) {
            return {
              success: false as const,
              error: 'Aluno precisa possuir um responsável financeiro vinculado antes da rematrícula.',
            };
          }

          const [jaMatriculado] = await tx
            .select({ id: matricula.id })
            .from(matricula)
            .where(
              and(
                eq(matricula.unidadeId, unidadeId),
                eq(matricula.alunoId, input.alunoId),
                eq(matricula.anoLetivoId, input.anoDestinoId),
                eq(matricula.status, 'ativo')
              )
            )
            .limit(1);

          if (jaMatriculado) {
            return {
              success: false as const,
              error: 'Aluno já possui matrícula ativa para o ano letivo de destino.',
            };
          }

          const [anoDestino] = await tx
            .select()
            .from(anoLetivo)
            .where(eq(anoLetivo.id, input.anoDestinoId))
            .limit(1);

          if (!anoDestino) {
            return { success: false as const, error: 'Ano letivo de destino não encontrado.' };
          }

          const [alunoExtra] = await tx
            .select()
            .from(dadosAluno)
            .where(eq(dadosAluno.pessoaId, input.alunoId))
            .limit(1);

          const codigoBase = alunoExtra?.numeroMatricula || input.alunoId.slice(0, 8).toUpperCase();
          const numeroMatricula = gerarNumeroMatriculaAnual(anoDestino.ano, codigoBase);

          if (input.encerrarMatriculaAnterior !== false && input.anoOrigemId) {
            await tx
              .update(matricula)
              .set({ status: 'concluido', updatedAt: new Date() })
              .where(
                and(
                  eq(matricula.unidadeId, unidadeId),
                  eq(matricula.alunoId, input.alunoId),
                  eq(matricula.anoLetivoId, input.anoOrigemId),
                  eq(matricula.status, 'ativo')
                )
              );
          }

          const [novaMat] = await tx
            .insert(matricula)
            .values({
              unidadeId,
              alunoId: input.alunoId,
              turmaId: input.turmaDestinoId,
              anoLetivoId: input.anoDestinoId,
              numeroMatricula,
              dataMatricula: new Date(),
              status: 'ativo',
            })
            .returning();

          if (alunoExtra) {
            await tx
              .update(dadosAluno)
              .set({ turmaAtualId: input.turmaDestinoId, updatedAt: new Date() })
              .where(eq(dadosAluno.pessoaId, input.alunoId));
          } else {
            await tx.insert(dadosAluno).values({
              pessoaId: input.alunoId,
              numeroMatricula,
              turmaAtualId: input.turmaDestinoId,
              permitirBiblioteca: true,
            });
          }

          if (input.renovarContrato) {
            if (input.anoOrigemId) {
              await tx
                .update(contratoEscolar)
                .set({ status: 'renovado', updatedAt: new Date() })
                .where(
                  and(
                    eq(contratoEscolar.unidadeId, unidadeId),
                    eq(contratoEscolar.alunoId, input.alunoId),
                    eq(contratoEscolar.anoLetivoId, input.anoOrigemId),
                    eq(contratoEscolar.status, 'ativo')
                  )
                );
            }

            const vigencia = resolveVigenciaContratoEducacaoBasica({
              dataInicio: new Date(),
              ano: anoDestino.ano,
              dataEncerramentoContratos: anoDestino.dataEncerramentoContratos,
            });

            await tx.insert(contratoEscolar).values({
              unidadeId,
              alunoId: input.alunoId,
              responsavelFinanceiroId: respFin.responsavelId,
              anoLetivoId: input.anoDestinoId,
              dataVigenciaInicio: vigencia.dataVigenciaInicio,
              dataVigenciaFim: vigencia.dataVigenciaFim,
              status: 'ativo',
              valorMensalidade: input.valorMensalidadeCentavos ?? 0,
              percentualDesconto: 0,
              observacoes: 'Contrato gerado automaticamente na rematrícula',
            });
          }

          let peiClonado = false;
          if (input.clonarPeiAee && input.anoOrigemId) {
            const [peiOrigem] = await tx
              .select()
              .from(aeePei)
              .where(
                and(
                  eq(aeePei.unidadeId, unidadeId),
                  eq(aeePei.alunoId, input.alunoId),
                  eq(aeePei.anoLetivoId, input.anoOrigemId)
                )
              )
              .limit(1);

            if (peiOrigem) {
              const [novoPei] = await tx
                .insert(aeePei)
                .values({
                  unidadeId,
                  alunoId: input.alunoId,
                  anoLetivoId: input.anoDestinoId,
                  objetivosGerais: peiOrigem.objetivosGerais,
                  recursosNecessarios: peiOrigem.recursosNecessarios,
                  adaptacoesLaboratorio: peiOrigem.adaptacoesLaboratorio,
                  dataInicio: anoDestino.dataInicio,
                  dataFim: anoDestino.dataFim,
                })
                .returning();

              const metasOrigem = await tx
                .select()
                .from(aeePeiMeta)
                .where(eq(aeePeiMeta.peiId, peiOrigem.id));

              if (metasOrigem.length > 0) {
                await tx.insert(aeePeiMeta).values(
                  metasOrigem.map(meta => ({
                    unidadeId,
                    peiId: novoPei.id,
                    area: meta.area,
                    descricaoMeta: meta.descricaoMeta,
                    estrategiasPedagogicas: meta.estrategiasPedagogicas,
                    status: 'nao_iniciado' as const,
                  }))
                );
              }
              peiClonado = true;
            }
          }

          await tx.insert(auditLog).values({
            unidadeId,
            usuarioId: user.id,
            acao: 'insert',
            tabela: 'matricula',
            registroId: novaMat.id,
            motivo: `Rematrícula para ano ${anoDestino.ano} (contrato=${Boolean(input.renovarContrato)}, peiClonado=${peiClonado})`,
          });

          return { success: true as const, matricula: novaMat, peiClonado };
        });

        revalidatePath('/secretaria');
        revalidatePath('/aluno');
        revalidatePath('/responsavel');
        revalidatePath('/aee');
        return result;
      }
    );
  } catch (error: any) {
    console.error('Erro ao rematricular aluno:', error);
    return { success: false as const, error: error?.message || 'Erro ao rematricular aluno.' };
  }
}

export async function rematricularTurmaEmLote(input: {
  turmaOrigemId: string;
  anoOrigemId: string;
  turmaDestinoId: string;
  anoDestinoId: string;
  alunoIds?: string[];
  encerrarMatriculaAnterior?: boolean;
  renovarContrato?: boolean;
  clonarPeiAee?: boolean;
}) {
  try {
    const { unidadeId } = await checkAuth();
    const matriculasOrigem = await db
      .select({ alunoId: matricula.alunoId })
      .from(matricula)
      .where(
        and(
          eq(matricula.unidadeId, unidadeId),
          eq(matricula.turmaId, input.turmaOrigemId),
          eq(matricula.anoLetivoId, input.anoOrigemId),
          eq(matricula.status, 'ativo')
        )
      );

    const filtroSet = input.alunoIds ? new Set(input.alunoIds) : null;
    const alvos = matriculasOrigem
      .map(m => m.alunoId)
      .filter(id => !filtroSet || filtroSet.has(id));

    let rematriculados = 0;
    const falhas: Array<{ alunoId: string; erro: string }> = [];

    for (const alunoId of alvos) {
      const res = await rematricularAluno({
        alunoId,
        anoOrigemId: input.anoOrigemId,
        anoDestinoId: input.anoDestinoId,
        turmaDestinoId: input.turmaDestinoId,
        encerrarMatriculaAnterior: input.encerrarMatriculaAnterior,
        renovarContrato: input.renovarContrato,
        clonarPeiAee: input.clonarPeiAee,
      });

      if (res.success) {
        rematriculados += 1;
      } else {
        falhas.push({ alunoId, erro: res.error });
      }
    }

    return {
      success: true as const,
      total: alvos.length,
      rematriculados,
      falhas,
    };
  } catch (error: any) {
    console.error('Erro na rematrícula em lote:', error);
    return { success: false as const, error: error?.message || 'Erro na rematrícula em lote.' };
  }
}

