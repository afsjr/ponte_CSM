import { describe, it, expect, vi, beforeEach } from 'vitest';
import { validarDocumentoPublico } from './validar-documento';
import { computeDocumentSignature } from './documento-hash';
import { db } from '@/db';

vi.mock('@/db', () => ({
  db: {
    select: vi.fn(),
  },
}));

function chainable(rows: any[]) {
  const obj: any = {};
  for (const m of ['from', 'innerJoin', 'where', 'limit']) {
    obj[m] = vi.fn(() => obj);
  }
  obj.then = (resolve: (v: unknown) => unknown) => resolve(rows);
  return obj;
}

describe('validarDocumentoPublico', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('retorna nao_encontrado sem consultar banco quando formato de hash é inválido', async () => {
    const res = await validarDocumentoPublico('hash-invalido', '10.0.0.1');
    expect(res).toEqual({ status: 'nao_encontrado' });
    expect(db.select).not.toHaveBeenCalled();
  });

  it('retorna valido com dados estritamente mascarados para documento v2 íntegro', async () => {
    const snapshot = { alunoNome: 'Maria Fernanda Oliveira', mediaFinal: 9.0 };
    const hash = computeDocumentSignature({
      unidadeId: 'un-1',
      pessoaId: 'p-1',
      tipo: 'boletim',
      nonce: 'nonce-123',
      payloadSnapshot: snapshot,
    });

    vi.mocked(db.select).mockReturnValueOnce(
      chainable([
        {
          unidadeId: 'un-1',
          pessoaId: 'p-1',
          tipo: 'boletim',
          titulo: 'Boletim Escolar',
          hashVerificacao: hash,
          payloadSnapshot: snapshot,
          signatureVersion: 2,
          nonce: 'nonce-123',
          ativo: true,
          revogadoEm: null,
          geradoEm: new Date('2027-01-01T10:00:00.000Z'),
          alunoNome: 'Maria Fernanda Oliveira',
          alunoCpf: '123.456.789-01',
          unidadeNome: 'CSM - Educação Básica',
        },
      ]) as any
    );

    const res = await validarDocumentoPublico(hash, '10.0.0.2');
    expect(res.status).toBe('valido');
    if (res.status === 'valido') {
      expect(res.alunoMascarado).toBe('Maria F. O.');
      expect(res.cpfMascarado).toBe('***.456.789-**');
      expect(res.tipoLabel).toBe('Boletim Escolar');
      expect(res).not.toHaveProperty('payloadSnapshot');
      expect(res).not.toHaveProperty('alunoNome');
      expect(res).not.toHaveProperty('alunoCpf');
    }
  });

  it('retorna revogado quando documento foi invalidado pela secretaria', async () => {
    const snapshot = { alunoNome: 'João Silva' };
    const hash = computeDocumentSignature({
      unidadeId: 'un-1',
      pessoaId: 'p-2',
      tipo: 'declaracao_matricula',
      nonce: 'nonce-rev',
      payloadSnapshot: snapshot,
    });

    vi.mocked(db.select).mockReturnValueOnce(
      chainable([
        {
          unidadeId: 'un-1',
          pessoaId: 'p-2',
          tipo: 'declaracao_matricula',
          titulo: 'Declaração de Matrícula',
          hashVerificacao: hash,
          payloadSnapshot: snapshot,
          signatureVersion: 2,
          nonce: 'nonce-rev',
          ativo: false,
          revogadoEm: new Date('2027-01-02T12:00:00.000Z'),
          geradoEm: new Date('2027-01-01T10:00:00.000Z'),
          alunoNome: 'João Silva',
          alunoCpf: '111.222.333-44',
          unidadeNome: 'CSM - Educação Básica',
        },
      ]) as any
    );

    const res = await validarDocumentoPublico(hash, '10.0.0.3');
    expect(res.status).toBe('revogado');
    if (res.status === 'revogado') {
      expect(res.revogadoEm).toBe('2027-01-02T12:00:00.000Z');
    }
  });

  it('retorna adulterado quando payloadSnapshot diverge do HMAC armazenado', async () => {
    const hash = computeDocumentSignature({
      unidadeId: 'un-1',
      pessoaId: 'p-3',
      tipo: 'boletim',
      nonce: 'nonce-bad',
      payloadSnapshot: { mediaFinal: 5.0 },
    });

    vi.mocked(db.select).mockReturnValueOnce(
      chainable([
        {
          unidadeId: 'un-1',
          pessoaId: 'p-3',
          tipo: 'boletim',
          titulo: 'Boletim Escolar',
          hashVerificacao: hash,
          payloadSnapshot: { mediaFinal: 9.5 }, // adulterado
          signatureVersion: 2,
          nonce: 'nonce-bad',
          ativo: true,
          revogadoEm: null,
          geradoEm: new Date('2027-01-01T10:00:00.000Z'),
          alunoNome: 'Carlos Lima',
          alunoCpf: null,
          unidadeNome: 'CSM - Educação Básica',
        },
      ]) as any
    );

    const res = await validarDocumentoPublico(hash, '10.0.0.4');
    expect(res.status).toBe('adulterado');
  });
});
