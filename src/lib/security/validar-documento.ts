import { db } from '@/db';
import { documentoGerado, pessoa, unidadeNegocio } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { rateLimitDistributed } from '@/lib/rateLimit';
import {
  DOCUMENTO_TIPO_LABELS,
  isSafeDocumentHashFormat,
  maskPersonNameForValidation,
  verifyDocumentSignature,
} from './documento-hash';
import { maskCpfValue } from './audit-trail';

export type ValidacaoDocumentoResult =
  | { status: 'rate_limited' }
  | { status: 'nao_encontrado' }
  | {
      status: 'valido' | 'revogado' | 'adulterado';
      titulo: string;
      tipoLabel: string;
      unidadeNome: string;
      alunoMascarado: string;
      cpfMascarado: string | null;
      geradoEm: string;
      revogadoEm: string | null;
      signatureVersion: number;
      ehLegado: boolean;
      hashVerificacao: string;
    };

export async function validarDocumentoPublico(
  hashRaw: string,
  ip = '127.0.0.1'
): Promise<ValidacaoDocumentoResult> {
  const safeIp = ip.split(',')[0]?.trim() || '127.0.0.1';
  if (!(await rateLimitDistributed(`${safeIp}_validar_doc`, 30, 60 * 1000))) {
    return { status: 'rate_limited' };
  }

  const hash = (hashRaw || '').trim().toLowerCase();
  if (!isSafeDocumentHashFormat(hash)) {
    return { status: 'nao_encontrado' };
  }

  const rows = await db
    .select({
      unidadeId: documentoGerado.unidadeId,
      pessoaId: documentoGerado.pessoaId,
      tipo: documentoGerado.tipo,
      titulo: documentoGerado.titulo,
      hashVerificacao: documentoGerado.hashVerificacao,
      payloadSnapshot: documentoGerado.payloadSnapshot,
      signatureVersion: documentoGerado.signatureVersion,
      nonce: documentoGerado.nonce,
      ativo: documentoGerado.ativo,
      revogadoEm: documentoGerado.revogadoEm,
      geradoEm: documentoGerado.geradoEm,
      alunoNome: pessoa.nomeCompleto,
      alunoCpf: pessoa.cpf,
      unidadeNome: unidadeNegocio.nome,
    })
    .from(documentoGerado)
    .innerJoin(pessoa, eq(documentoGerado.pessoaId, pessoa.id))
    .innerJoin(unidadeNegocio, eq(documentoGerado.unidadeId, unidadeNegocio.id))
    .where(eq(documentoGerado.hashVerificacao, hash))
    .limit(1);

  const doc = rows[0];
  if (!doc) {
    return { status: 'nao_encontrado' };
  }

  const sigCheck = verifyDocumentSignature({
    hashVerificacao: doc.hashVerificacao,
    unidadeId: doc.unidadeId,
    pessoaId: doc.pessoaId,
    tipo: doc.tipo,
    nonce: doc.nonce,
    signatureVersion: doc.signatureVersion,
    payloadSnapshot:
      doc.payloadSnapshot && typeof doc.payloadSnapshot === 'object'
        ? (doc.payloadSnapshot as Record<string, unknown>)
        : null,
  });

  const base = {
    titulo: doc.titulo,
    tipoLabel: DOCUMENTO_TIPO_LABELS[doc.tipo] ?? doc.tipo,
    unidadeNome: doc.unidadeNome,
    alunoMascarado: maskPersonNameForValidation(doc.alunoNome),
    cpfMascarado: maskCpfValue(doc.alunoCpf),
    geradoEm:
      doc.geradoEm instanceof Date ? doc.geradoEm.toISOString() : String(doc.geradoEm),
    revogadoEm: doc.revogadoEm
      ? doc.revogadoEm instanceof Date
        ? doc.revogadoEm.toISOString()
        : String(doc.revogadoEm)
      : null,
    signatureVersion: doc.signatureVersion,
    ehLegado: sigCheck.legacy,
    hashVerificacao: doc.hashVerificacao,
  };

  if (!sigCheck.valid) {
    return { status: 'adulterado', ...base };
  }

  if (!doc.ativo) {
    return { status: 'revogado', ...base };
  }

  return { status: 'valido', ...base };
}
