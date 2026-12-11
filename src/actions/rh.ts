'use server';

import { db } from '@/db';
import { 
  pessoa, 
  pessoaClassificacao,
  dadosFuncionario, 
  rhDocumentoColaborador, 
  rhFerias, 
  rhOcorrenciaFuncional,
  auditLog
} from '@/db/schema';
import { eq, desc } from 'drizzle-orm';
import { requirePermission } from '@/lib/auth/guards';
import { invalidateUserPermissionsCache } from '@/lib/auth/rbac';
import { revalidatePath } from 'next/cache';

async function checkAuth() {
  const { user } = await requirePermission('canAccessRh');
  return user;
}

// --- DOSSIÊ DO COLABORADOR (UNIFICADO EM dados_funcionario) ---
export async function getColaboradoresRh() {
  await checkAuth();

  return await db
    .select({
      pessoaId: pessoa.id,
      nomeCompleto: pessoa.nomeCompleto,
      cpf: pessoa.cpf,
      rg: pessoa.rg,
      genero: pessoa.genero,
      situacao: pessoa.situacao,
      cargo: dadosFuncionario.cargo,
      salarioBase: dadosFuncionario.salario,
      jornadaSemanalHoras: dadosFuncionario.cargaHoraria,
      dataAdmissao: dadosFuncionario.dataAdmissao,
      dossieId: dadosFuncionario.id,
      perfilAcesso: dadosFuncionario.perfilAcesso,
    })
    .from(pessoa)
    .innerJoin(pessoaClassificacao, eq(pessoa.id, pessoaClassificacao.pessoaId))
    .leftJoin(dadosFuncionario, eq(pessoa.id, dadosFuncionario.pessoaId))
    .where(eq(pessoaClassificacao.tipo, 'funcionario'))
    .orderBy(pessoa.nomeCompleto);
}

export async function getDossieColaborador(pessoaId: string) {
  await checkAuth();

  const [dadosPessoa] = await db.select().from(pessoa).where(eq(pessoa.id, pessoaId));
  if (!dadosPessoa) throw new Error('Pessoa não encontrada');

  const [dossie] = await db.select().from(dadosFuncionario).where(eq(dadosFuncionario.pessoaId, pessoaId));

  return {
    pessoa: dadosPessoa,
    dossie: dossie || null,
  };
}

export async function upsertDossieColaborador(data: {
  pessoaId: string;
  cargo: string;
  salarioBaseCentavos: number;
  jornadaSemanalHoras?: number;
  dadosBancarios?: any;
  dataAdmissao: Date;
}) {
  const user = await checkAuth();

  const [existente] = await db.select().from(dadosFuncionario).where(eq(dadosFuncionario.pessoaId, data.pessoaId));

  let resultado;

  if (existente) {
    [resultado] = await db.update(dadosFuncionario)
      .set({
        cargo: data.cargo,
        salario: data.salarioBaseCentavos,
        cargaHoraria: data.jornadaSemanalHoras ?? 40,
        dataAdmissao: data.dataAdmissao,
        updatedAt: new Date(),
      })
      .where(eq(dadosFuncionario.id, existente.id))
      .returning();

    await db.insert(auditLog).values({
      usuarioId: user.id,
      tabela: 'dados_funcionario',
      acao: 'update',
      registroId: existente.id,
      dadosAntigos: existente,
    });
  } else {
    [resultado] = await db.insert(dadosFuncionario)
      .values({
        pessoaId: data.pessoaId,
        cargo: data.cargo,
        salario: data.salarioBaseCentavos,
        cargaHoraria: data.jornadaSemanalHoras ?? 40,
        dataAdmissao: data.dataAdmissao,
      })
      .returning();

    await db.insert(auditLog).values({
      usuarioId: user.id,
      tabela: 'dados_funcionario',
      acao: 'insert',
      registroId: resultado.id,
    });
  }

  invalidateUserPermissionsCache(data.pessoaId);
  revalidatePath('/rh');
  return resultado;
}

// --- DOCUMENTOS DIGITAIS DO COLABORADOR ---
export async function getDocumentosColaborador(pessoaId: string) {
  await checkAuth();
  return await db.select().from(rhDocumentoColaborador).where(eq(rhDocumentoColaborador.pessoaId, pessoaId)).orderBy(desc(rhDocumentoColaborador.createdAt));
}

export async function saveDocumentoColaborador(data: {
  pessoaId: string;
  tipoDocumento: string;
  urlStorage: string;
  dataValidade?: Date;
}) {
  await checkAuth();

  const [novo] = await db.insert(rhDocumentoColaborador).values({
    pessoaId: data.pessoaId,
    tipoDocumento: data.tipoDocumento,
    urlStorage: data.urlStorage,
    dataValidade: data.dataValidade || null,
  }).returning();

  await db.insert(auditLog).values({
    tabela: 'rh_documento_colaborador',
    acao: 'insert',
    registroId: novo.id,
  });

  revalidatePath('/rh');
  return novo;
}

// --- FÉRIIAS DO COLABORADOR ---
export async function getFeriasColaborador(pessoaId: string) {
  await checkAuth();
  return await db.select().from(rhFerias).where(eq(rhFerias.pessoaId, pessoaId)).orderBy(desc(rhFerias.periodoAquisitivoInicio));
}

export async function saveFeriasColaborador(data: {
  pessoaId: string;
  periodoAquisitivoInicio: Date;
  periodoAquisitivoFim: Date;
  dataInicioGozo: Date;
  dataFimGozo: Date;
  status?: 'programada' | 'em_gozo' | 'concluida' | 'cancelada';
}) {
  await checkAuth();

  const [novo] = await db.insert(rhFerias).values({
    pessoaId: data.pessoaId,
    periodoAquisitivoInicio: data.periodoAquisitivoInicio,
    periodoAquisitivoFim: data.periodoAquisitivoFim,
    dataInicioGozo: data.dataInicioGozo,
    dataFimGozo: data.dataFimGozo,
    status: data.status || 'programada',
  }).returning();

  await db.insert(auditLog).values({
    tabela: 'rh_ferias',
    acao: 'insert',
    registroId: novo.id,
  });

  revalidatePath('/rh');
  return novo;
}

// --- OCORRÊNCIAS FUNCIONAIS E HISTÓRICO ---
export async function getOcorrenciasColaborador(pessoaId: string) {
  await checkAuth();
  return await db
    .select({
      id: rhOcorrenciaFuncional.id,
      tipo: rhOcorrenciaFuncional.tipo,
      descricao: rhOcorrenciaFuncional.descricao,
      valorImpacto: rhOcorrenciaFuncional.valorImpacto,
      registradoPorId: rhOcorrenciaFuncional.registradoPorId,
      createdAt: rhOcorrenciaFuncional.createdAt,
    })
    .from(rhOcorrenciaFuncional)
    .where(eq(rhOcorrenciaFuncional.pessoaId, pessoaId))
    .orderBy(desc(rhOcorrenciaFuncional.createdAt));
}

export async function saveOcorrenciaColaborador(data: {
  pessoaId: string;
  tipo: 'advertencia_verbal' | 'advertencia_escrita' | 'suspensao' | 'promocao' | 'gratificacao' | 'elogio';
  descricao: string;
  valorImpactoCentavos?: number;
}) {
  const user = await checkAuth();

  const [novo] = await db.insert(rhOcorrenciaFuncional).values({
    pessoaId: data.pessoaId,
    tipo: data.tipo,
    descricao: data.descricao,
    valorImpacto: data.valorImpactoCentavos || null,
    registradoPorId: user.id,
  }).returning();

  await db.insert(auditLog).values({
    tabela: 'rh_ocorrencia_funcional',
    acao: 'insert',
    registroId: novo.id,
  });

  revalidatePath('/rh');
  return novo;
}

// --- RELATÓRIO DE FOLHA DE PAGAMENTO ---
export async function getFolhaPagamentoRelatorio() {
  await checkAuth();

  const colaboradores = await getColaboradoresRh();
  
  return colaboradores.map(c => ({
    pessoaId: c.pessoaId,
    nomeCompleto: c.nomeCompleto,
    cpf: c.cpf,
    cargo: c.cargo || 'Não informado',
    salarioBaseCentavos: c.salarioBase || 0,
    dataAdmissao: c.dataAdmissao,
  }));
}
