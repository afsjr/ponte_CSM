import { config } from 'dotenv';
config({ path: '.env.local' });

import * as fs from 'fs';
import * as path from 'path';
import * as xlsx from 'xlsx';
import postgres from 'postgres';
import {
  deterministicUuid,
  isEducacaoBasicaTipoCurso,
  normalizeTurmaNome,
} from '../src/lib/etl/sponte-mapper';
import { DEFAULT_UNIDADE_EB_ID } from '../src/lib/auth/unidade-constants';

type Row = Record<string, any>;

const DADOS_DIR = path.resolve(process.cwd(), 'dados_brutos');
const ANO_LETIVO = 2026;
const UNIDADE_ID = DEFAULT_UNIDADE_EB_ID;
const BATCH_SIZE = 250;

const DATA_APLICACAO_BIMESTRE: Record<number, Date> = {
  1: new Date('2026-04-25T12:00:00Z'),
  2: new Date('2026-07-10T12:00:00Z'),
  3: new Date('2026-09-25T12:00:00Z'),
  4: new Date('2026-12-10T12:00:00Z'),
};

function readSheet(fileName: string): Row[] {
  const fullPath = path.join(DADOS_DIR, fileName);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Arquivo legado não encontrado: ${fullPath}`);
  }
  const wb = xlsx.readFile(fullPath);
  return xlsx.utils.sheet_to_json<Row>(wb.Sheets[wb.SheetNames[0]], { defval: '' });
}

function parseSponteNota(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim().replace(',', '.');
  if (!text) return null;
  const val = Number(text);
  if (!Number.isFinite(val) || val < 0 || val > 10) return null;
  return val;
}

function parseNonNegativeInt(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim().replace(',', '.');
  if (!text) return null;
  const val = Number(text);
  if (!Number.isFinite(val) || val <= 0) return null;
  return Math.round(val);
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const isApply = args.includes('--apply');
  const isConfirmed = args.includes('--confirm-notas-2026');
  const isDryRun = !isApply || args.includes('--dry-run');

  if (isApply && !isConfirmed) {
    throw new Error('Para gravar no Supabase, passe também --confirm-notas-2026.');
  }

  console.log('\n=== ETL Notas 2026 — Educação Básica ===');
  console.log(`Modo: ${isDryRun ? 'DRY-RUN (somente leitura / relatório)' : 'APPLY (gravação em lote no Supabase)'}\n`);

  const cursosRaw = readSheet('Cursos.xlsx');
  const turmasRaw = readSheet('Turmas.xlsx');
  const notasRaw = readSheet('Notas.xlsx');

  const cursoMap = new Map<string, Row>(cursosRaw.map(c => [String(c.CursoID), c]));
  const turmasEB2026 = turmasRaw.filter(t => {
    if (String(t.AnoLetivo) !== String(ANO_LETIVO)) return false;
    const curso = cursoMap.get(String(t.CursoID));
    return curso && isEducacaoBasicaTipoCurso(curso.TipoCursoID);
  });

  const turmaByLegacyId = new Map<string, { id: string; nome: string }>(
    turmasEB2026.map(t => [
      String(t.TurmaID),
      {
        id: deterministicUuid('turma', t.TurmaID),
        nome: normalizeTurmaNome(String(t.Nome || `Turma ${t.TurmaID}`)),
      },
    ])
  );

  const notasEB2026 = notasRaw.filter(n => turmaByLegacyId.has(String(n.TurmaID)));

  type AvaliacaoRow = {
    id: string;
    unidade_id: string;
    turma_id: string;
    disciplina_id: string;
    periodo_avaliativo_id: string;
    descricao: string;
    peso: number;
    valor_maximo: number;
    data_aplicacao: Date;
    tipo: 'prova';
    eh_recuperacao: boolean;
    eh_recuperacao_final: boolean;
    ativo: boolean;
  };

  type NotaRow = {
    id: string;
    unidade_id: string;
    avaliacao_id: string;
    matricula_id: string;
    turma_id: string;
    disciplina_id: string;
    periodo_avaliativo_id: string;
    valor: number;
    observacao: string | null;
    lancada_por_id: string;
  };

  const avaliacoesMap = new Map<string, AvaliacaoRow>();
  const notasMap = new Map<string, NotaRow>();
  const porTurmaStats = new Map<string, { linhas: number; notasBimestrais: number }>();

  let skippedNoTaId = 0;
  let skippedNoDisc = 0;
  let comRecFinalObs = 0;
  let comFaltasObs = 0;

  for (const n of notasEB2026) {
    const turmaLeg = String(n.TurmaID || '').trim();
    const discLeg = String(n.DisciplinaID || '').trim();
    const taLeg = String(n.TurmaAlunoID || '').trim();
    const turmaInfo = turmaByLegacyId.get(turmaLeg);
    if (!turmaInfo) continue;

    if (!taLeg || taLeg === '0') {
      skippedNoTaId++;
      continue;
    }
    if (!discLeg || discLeg === '0') {
      skippedNoDisc++;
      continue;
    }

    const stat = porTurmaStats.get(turmaInfo.nome) ?? { linhas: 0, notasBimestrais: 0 };
    stat.linhas += 1;

    const disciplinaId = deterministicUuid('disciplina', discLeg);
    const matriculaId = deterministicUuid('matricula', taLeg);

    const recFinal = parseSponteNota(n.RecuperacaoFinal);
    const mediaFinalSponte = parseSponteNota(n.MediaFinal);
    const totalFaltasAno = parseNonNegativeInt(n.TotalFaltas);

    for (const b of [1, 2, 3, 4] as const) {
      const valAposRec = parseSponteNota(n[`NotaAposRec${b}`]);
      const valBase = parseSponteNota(n[`Nota${b}`]);
      const val = valAposRec ?? valBase;
      if (val === null) continue;

      const periodoId = deterministicUuid('periodo', `${ANO_LETIVO}:${b}`);
      const avKey = `${turmaLeg}:${discLeg}:${b}`;
      const avId = deterministicUuid('avaliacao_bimestral_2026', avKey);

      if (!avaliacoesMap.has(avId)) {
        avaliacoesMap.set(avId, {
          id: avId,
          unidade_id: UNIDADE_ID,
          turma_id: turmaInfo.id,
          disciplina_id: disciplinaId,
          periodo_avaliativo_id: periodoId,
          descricao: 'Nota Bimestral',
          peso: 1,
          valor_maximo: 1000,
          data_aplicacao: DATA_APLICACAO_BIMESTRE[b],
          tipo: 'prova',
          eh_recuperacao: false,
          eh_recuperacao_final: false,
          ativo: true,
        });
      }

      const obsParts: string[] = [];
      const faltasBim = parseNonNegativeInt(n[`Faltas${b}`]);
      if (faltasBim !== null) {
        obsParts.push(`Faltas ${b}º bim: ${faltasBim}`);
        comFaltasObs++;
      }
      if (b === 4) {
        if (recFinal !== null) {
          obsParts.push(`Rec. Final Sponte: ${recFinal.toFixed(1)}`);
          comRecFinalObs++;
        }
        if (mediaFinalSponte !== null) {
          obsParts.push(`Média Final Sponte: ${mediaFinalSponte.toFixed(1)}`);
        }
        if (totalFaltasAno !== null) {
          obsParts.push(`Faltas ano: ${totalFaltasAno}`);
        }
      }

      const notaId = deterministicUuid('nota_bimestral_2026', `${taLeg}:${discLeg}:${b}`);
      notasMap.set(notaId, {
        id: notaId,
        unidade_id: UNIDADE_ID,
        avaliacao_id: avId,
        matricula_id: matriculaId,
        turma_id: turmaInfo.id,
        disciplina_id: disciplinaId,
        periodo_avaliativo_id: periodoId,
        valor: Math.round(val * 100),
        observacao: obsParts.length > 0 ? obsParts.join(' | ') : null,
        lancada_por_id: '', // resolvido no modo --apply
      });

      stat.notasBimestrais += 1;
    }

    porTurmaStats.set(turmaInfo.nome, stat);
  }

  console.log('📊 Resumo — Notas EB 2026 (Sponte → avaliacao + nota)');
  console.log('----------------------------------------------------');
  console.log(`Unidade de Negócio      : ${UNIDADE_ID}`);
  console.log(`Linhas Notas.xlsx (EB)  : ${notasEB2026.length}`);
  console.log(`Avaliações ("Nota Bim."): ${avaliacoesMap.size}`);
  console.log(`Notas bimestrais        : ${notasMap.size}`);
  console.log(`Obs. c/ Rec. Final      : ${comRecFinalObs}`);
  console.log(`Obs. c/ Faltas bim.     : ${comFaltasObs}`);
  console.log(`Descartadas sem TA/Disc : ${skippedNoTaId} / ${skippedNoDisc}`);
  console.log('\nPor turma:');
  for (const [nome, st] of Array.from(porTurmaStats.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`  - ${nome.padEnd(20)}: ${String(st.linhas).padStart(4)} linhas | ${String(st.notasBimestrais).padStart(4)} notas bimestrais`);
  }

  if (isDryRun) {
    console.log('\n✅ Dry-run concluído sem alterar o banco de dados.');
    console.log('   Para aplicar: npx tsx scripts/etl_notas_2026.ts --apply --confirm-notas-2026');
    return;
  }

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DATABASE_URL não configurada.');
  }

  const sql = postgres(dbUrl, { prepare: false, ssl: 'require' });
  const startedAt = Date.now();

  try {
    // 1. Resolver lancada_por_id e validar FKs existentes no banco
    const [adminContato] = await sql`
      SELECT pessoa_id FROM public.contato
      WHERE tipo = 'email' AND lower(valor) = 'admin@csmeducacao.com'
      LIMIT 1
    `;
    let lancadaPorId: string | undefined = adminContato?.pessoa_id;
    if (!lancadaPorId) {
      const [fallbackPessoa] = await sql`SELECT id FROM public.pessoa LIMIT 1`;
      lancadaPorId = fallbackPessoa?.id;
    }
    if (!lancadaPorId) {
      throw new Error('Nenhuma pessoa encontrada para atribuir em nota.lancada_por_id.');
    }

    const [turmasDb, discsDb, matsDb, periodosDb] = await Promise.all([
      sql`SELECT id FROM public.turma WHERE unidade_id = ${UNIDADE_ID}`,
      sql`SELECT id FROM public.disciplina WHERE unidade_id = ${UNIDADE_ID}`,
      sql`SELECT id FROM public.matricula WHERE unidade_id = ${UNIDADE_ID} AND ano_letivo_id = ${deterministicUuid('ano_letivo', ANO_LETIVO)}`,
      sql`SELECT id FROM public.periodo_avaliativo WHERE unidade_id = ${UNIDADE_ID} AND ano_letivo_id = ${deterministicUuid('ano_letivo', ANO_LETIVO)}`,
    ]);

    const validTurmas = new Set(turmasDb.map(r => String(r.id)));
    const validDiscs = new Set(discsDb.map(r => String(r.id)));
    const validMats = new Set(matsDb.map(r => String(r.id)));
    const validPeriodos = new Set(periodosDb.map(r => String(r.id)));

    const avaliacoesToInsert = Array.from(avaliacoesMap.values()).filter(
      a => validTurmas.has(a.turma_id) && validDiscs.has(a.disciplina_id) && validPeriodos.has(a.periodo_avaliativo_id)
    );
    const validAvIds = new Set(avaliacoesToInsert.map(a => a.id));

    const notasToInsert = Array.from(notasMap.values())
      .filter(n => validAvIds.has(n.avaliacao_id) && validMats.has(n.matricula_id))
      .map(({ id, unidade_id, avaliacao_id, matricula_id, valor, observacao }) => ({
        id,
        unidade_id,
        avaliacao_id,
        matricula_id,
        valor,
        observacao,
        lancada_por_id: lancadaPorId!,
      }));

    const orphanAv = avaliacoesMap.size - avaliacoesToInsert.length;
    const orphanNotas = notasMap.size - notasToInsert.length;
    const orphanPct = notasMap.size > 0 ? (orphanNotas / notasMap.size) * 100 : 0;

    console.log(`\n🔎 Validação de FKs no Supabase:`);
    console.log(`   lancada_por_id : ${lancadaPorId}`);
    console.log(`   Avaliações OK  : ${avaliacoesToInsert.length} (órfãs ignoradas: ${orphanAv})`);
    console.log(`   Notas OK       : ${notasToInsert.length} (órfãs ignoradas: ${orphanNotas} / ${orphanPct.toFixed(2)}%)`);

    if (orphanPct > 5) {
      throw new Error(`Abortado: ${orphanPct.toFixed(2)}% de notas órfãs (> 5%).`);
    }

    // 2. Gravação em lote multi-row dentro de uma única transação
    const avChunks = chunk(avaliacoesToInsert, BATCH_SIZE);
    const notaChunks = chunk(notasToInsert, BATCH_SIZE);

    await sql.begin(async tx => {
      for (const batch of avChunks) {
        await tx`
          INSERT INTO public.avaliacao ${tx(
            batch,
            'id',
            'unidade_id',
            'turma_id',
            'disciplina_id',
            'periodo_avaliativo_id',
            'descricao',
            'peso',
            'valor_maximo',
            'data_aplicacao',
            'tipo',
            'eh_recuperacao',
            'eh_recuperacao_final',
            'ativo'
          )}
          ON CONFLICT (id) DO UPDATE SET
            descricao = EXCLUDED.descricao,
            peso = EXCLUDED.peso,
            valor_maximo = EXCLUDED.valor_maximo,
            data_aplicacao = EXCLUDED.data_aplicacao,
            ativo = EXCLUDED.ativo,
            updated_at = NOW()
        `;
      }

      for (const batch of notaChunks) {
        await tx`
          INSERT INTO public.nota ${tx(
            batch,
            'id',
            'unidade_id',
            'avaliacao_id',
            'matricula_id',
            'valor',
            'observacao',
            'lancada_por_id'
          )}
          ON CONFLICT (id) DO UPDATE SET
            valor = EXCLUDED.valor,
            observacao = EXCLUDED.observacao,
            lancada_por_id = EXCLUDED.lancada_por_id,
            updated_at = NOW()
        `;
      }
    });

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`\n✅ Notas de 2026 carregadas com sucesso em ${elapsedSec}s! (${avChunks.length} lotes avaliacao + ${notaChunks.length} lotes nota)`);
  } finally {
    await sql.end();
  }
}

main().catch(err => {
  console.error('❌ Erro no ETL Notas 2026:', err);
  process.exit(1);
});
