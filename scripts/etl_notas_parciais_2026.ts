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
import {
  calcularDataAplicacaoParcial,
  getDataRecuperacaoBimestral,
  normalizarNomeAvaliacaoSponte,
  parseNotaParcialSponte,
  type TipoAvaliacaoDb,
} from '../src/lib/etl/notas-parciais-mapper';
import { notaParaCentesimos } from '../src/lib/utils/pedagogico';
import { DEFAULT_UNIDADE_EB_ID } from '../src/lib/auth/unidade-constants';

type Row = Record<string, any>;

const DADOS_DIR = path.resolve(process.cwd(), 'dados_brutos');
const ANO_LETIVO = 2026;
const UNIDADE_ID = DEFAULT_UNIDADE_EB_ID;
const BATCH_SIZE = 250;

function readSheet(fileName: string): Row[] {
  const fullPath = path.join(DADOS_DIR, fileName);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Arquivo legado não encontrado: ${fullPath}`);
  }
  const wb = xlsx.readFile(fullPath);
  return xlsx.utils.sheet_to_json<Row>(wb.Sheets[wb.SheetNames[0]], { defval: '' });
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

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
  tipo: TipoAvaliacaoDb;
  eh_recuperacao: boolean;
  eh_recuperacao_final: boolean;
  ativo: boolean;
};

type NotaRow = {
  id: string;
  unidade_id: string;
  avaliacao_id: string;
  matricula_id: string;
  valor: number;
  observacao: string | null;
  lancada_por_id: string;
};

async function main() {
  const args = process.argv.slice(2);
  const isApply = args.includes('--apply');
  const isConfirmed = args.includes('--confirm-parciais-2026');
  const isDryRun = !isApply || args.includes('--dry-run');

  if (isApply && !isConfirmed) {
    throw new Error('Para gravar no Supabase, passe também --confirm-parciais-2026.');
  }

  console.log('\n=== ETL Avaliações, Notas Parciais e Recuperações 2026 — Educação Básica ===');
  console.log(
    `Modo: ${isDryRun ? 'DRY-RUN (somente leitura / relatório)' : 'APPLY (gravação transacional no Supabase)'}\n`
  );

  const cursosRaw = readSheet('Cursos.xlsx');
  const turmasRaw = readSheet('Turmas.xlsx');
  const avaliacoesRaw = readSheet('Avaliacoes.xlsx');
  const parciaisRaw = readSheet('NotasParciais.xlsx');
  const notasRaw = readSheet('Notas.xlsx');

  const cursoMap = new Map<string, Row>(cursosRaw.map((c) => [String(c.CursoID), c]));
  const turmasEB2026 = turmasRaw.filter((t) => {
    if (String(t.AnoLetivo) !== String(ANO_LETIVO)) return false;
    const curso = cursoMap.get(String(t.CursoID));
    return curso && isEducacaoBasicaTipoCurso(curso.TipoCursoID);
  });

  const turmaByLegacyId = new Map<string, { id: string; nome: string }>(
    turmasEB2026.map((t) => [
      String(t.TurmaID),
      {
        id: deterministicUuid('turma', t.TurmaID),
        nome: normalizeTurmaNome(String(t.Nome || `Turma ${t.TurmaID}`)),
      },
    ])
  );

  const avLegacyById = new Map<string, Row>(
    avaliacoesRaw
      .filter((a) => turmaByLegacyId.has(String(a.TurmaID)))
      .map((a) => [String(a.AvaliacaoID), a])
  );

  const parciaisEB2026 = parciaisRaw.filter((p) => turmaByLegacyId.has(String(p.TurmaID)));
  const notasEB2026 = notasRaw.filter((n) => turmaByLegacyId.has(String(n.TurmaID)));

  // Descobrir DisciplinaID e Periodo de cada AvaliacaoID a partir de NotasParciais.xlsx
  const metaByAvLegacyId = new Map<string, { turmaLeg: string; discLeg: string; periodo: number }>();
  for (const p of parciaisEB2026) {
    const avLeg = String(p.AvaliacaoID || '').trim();
    const turmaLeg = String(p.TurmaID || '').trim();
    const discLeg = String(p.DisciplinaID || '').trim();
    const periodo = Number(p.Periodo);
    if (!avLeg || !turmaLeg || !discLeg || !Number.isInteger(periodo) || periodo < 1 || periodo > 4) {
      continue;
    }
    if (!metaByAvLegacyId.has(avLeg)) {
      metaByAvLegacyId.set(avLeg, { turmaLeg, discLeg, periodo });
    }
  }

  const avaliacoesMap = new Map<string, AvaliacaoRow>();
  const notasMap = new Map<string, NotaRow>();
  const bucketsComParciais = new Set<string>();
  const idsNotaBimestralParaInativar = new Set<string>();
  const porTurmaStats = new Map<string, { avs: number; notas: number; ignoradas: number }>();

  let skippedOrphanAv = 0;
  let ignoradasSemNota = 0;
  let countAvParciais = 0;
  let countNotasParciais = 0;
  let countAvRecBim = 0;
  let countNotasRecBim = 0;
  let countAvRecFinal = 0;
  let countNotasRecFinal = 0;
  let skippedNoTaDisc = 0;

  // 1. Avaliações parciais (Avaliacoes.xlsx + metadados de NotasParciais.xlsx)
  for (const [avLegId, avRow] of avLegacyById.entries()) {
    const meta = metaByAvLegacyId.get(avLegId);
    if (!meta) {
      skippedOrphanAv++;
      continue;
    }
    const turmaInfo = turmaByLegacyId.get(meta.turmaLeg);
    if (!turmaInfo) {
      skippedOrphanAv++;
      continue;
    }

    const { descricao, tipo } = normalizarNomeAvaliacaoSponte(String(avRow.Nome || ''));
    const ordem = Number(avRow.Ordem) || 1;
    const rawPeso = Number(String(avRow.Peso || '1').replace(',', '.'));
    const peso = Number.isFinite(rawPeso) && rawPeso >= 1 ? Math.round(rawPeso) : 1;

    const avId = deterministicUuid('avaliacao_parcial_2026', avLegId);
    const periodoId = deterministicUuid('periodo', `${ANO_LETIVO}:${meta.periodo}`);
    const disciplinaId = deterministicUuid('disciplina', meta.discLeg);

    avaliacoesMap.set(avId, {
      id: avId,
      unidade_id: UNIDADE_ID,
      turma_id: turmaInfo.id,
      disciplina_id: disciplinaId,
      periodo_avaliativo_id: periodoId,
      descricao,
      peso,
      valor_maximo: 1000,
      data_aplicacao: calcularDataAplicacaoParcial(ANO_LETIVO, meta.periodo, ordem),
      tipo,
      eh_recuperacao: false,
      eh_recuperacao_final: false,
      ativo: true,
    });
    countAvParciais++;

    const bucketKey = `${meta.turmaLeg}:${meta.discLeg}:${meta.periodo}`;
    bucketsComParciais.add(bucketKey);

    const st = porTurmaStats.get(turmaInfo.nome) ?? { avs: 0, notas: 0, ignoradas: 0 };
    st.avs += 1;
    porTurmaStats.set(turmaInfo.nome, st);
  }

  // 2. Notas parciais (NotasParciais.xlsx) — -1/inválido é ignorado (não vira 0)
  for (const p of parciaisEB2026) {
    const npLegId = String(p.NotaParcialID || '').trim();
    const avLegId = String(p.AvaliacaoID || '').trim();
    const taLegId = String(p.TurmaAlunoID || '').trim();
    const turmaLegId = String(p.TurmaID || '').trim();
    const turmaInfo = turmaByLegacyId.get(turmaLegId);
    if (!turmaInfo) continue;

    if (!npLegId || !avLegId || !taLegId || taLegId === '0') {
      skippedNoTaDisc++;
      continue;
    }

    const avId = deterministicUuid('avaliacao_parcial_2026', avLegId);
    if (!avaliacoesMap.has(avId)) {
      skippedOrphanAv++;
      continue;
    }

    const notaArredondada = parseNotaParcialSponte(p.Nota);
    if (notaArredondada === null) {
      ignoradasSemNota++;
      const st = porTurmaStats.get(turmaInfo.nome) ?? { avs: 0, notas: 0, ignoradas: 0 };
      st.ignoradas += 1;
      porTurmaStats.set(turmaInfo.nome, st);
      continue;
    }

    const valorCentesimos = notaParaCentesimos(notaArredondada);
    if (valorCentesimos === null) continue;

    const notaId = deterministicUuid('nota_parcial_2026', npLegId);
    const matriculaId = deterministicUuid('matricula', taLegId);

    notasMap.set(notaId, {
      id: notaId,
      unidade_id: UNIDADE_ID,
      avaliacao_id: avId,
      matricula_id: matriculaId,
      valor: valorCentesimos,
      observacao: null,
      lancada_por_id: '',
    });
    countNotasParciais++;

    const st = porTurmaStats.get(turmaInfo.nome) ?? { avs: 0, notas: 0, ignoradas: 0 };
    st.notas += 1;
    porTurmaStats.set(turmaInfo.nome, st);
  }

  // 3. Recuperações estruturadas a partir de Notas.xlsx (bimestral e final)
  //    + coleta dos IDs de "Nota Bimestral" antiga apenas dos buckets com parciais
  const bucketsNotasTotais = new Set<string>();
  for (const n of notasEB2026) {
    const turmaLeg = String(n.TurmaID || '').trim();
    const discLeg = String(n.DisciplinaID || '').trim();
    const taLeg = String(n.TurmaAlunoID || '').trim();
    const turmaInfo = turmaByLegacyId.get(turmaLeg);
    if (!turmaInfo || !discLeg || discLeg === '0' || !taLeg || taLeg === '0') continue;

    const disciplinaId = deterministicUuid('disciplina', discLeg);
    const matriculaId = deterministicUuid('matricula', taLeg);

    for (const b of [1, 2, 3, 4] as const) {
      const valAposRec = parseNotaParcialSponte(n[`NotaAposRec${b}`]);
      const valBase = parseNotaParcialSponte(n[`Nota${b}`]);
      if (valAposRec !== null || valBase !== null) {
        const bKey = `${turmaLeg}:${discLeg}:${b}`;
        bucketsNotasTotais.add(bKey);
        if (bucketsComParciais.has(bKey)) {
          idsNotaBimestralParaInativar.add(deterministicUuid('avaliacao_bimestral_2026', bKey));
        }
      }

      const recBim = parseNotaParcialSponte(n[`Recuperacao${b}`]);
      if (recBim !== null) {
        const avRecBimKey = `${turmaLeg}:${discLeg}:${b}`;
        const avRecBimId = deterministicUuid('avaliacao_rec_bim_2026', avRecBimKey);
        const periodoId = deterministicUuid('periodo', `${ANO_LETIVO}:${b}`);

        if (!avaliacoesMap.has(avRecBimId)) {
          avaliacoesMap.set(avRecBimId, {
            id: avRecBimId,
            unidade_id: UNIDADE_ID,
            turma_id: turmaInfo.id,
            disciplina_id: disciplinaId,
            periodo_avaliativo_id: periodoId,
            descricao: 'Recuperação Bimestral',
            peso: 1,
            valor_maximo: 1000,
            data_aplicacao: getDataRecuperacaoBimestral(ANO_LETIVO, b),
            tipo: 'recuperacao',
            eh_recuperacao: true,
            eh_recuperacao_final: false,
            ativo: true,
          });
          countAvRecBim++;
        }

        const notaRecBimId = deterministicUuid('nota_rec_bim_2026', `${taLeg}:${discLeg}:${b}`);
        notasMap.set(notaRecBimId, {
          id: notaRecBimId,
          unidade_id: UNIDADE_ID,
          avaliacao_id: avRecBimId,
          matricula_id: matriculaId,
          valor: notaParaCentesimos(recBim)!,
          observacao: 'Importado do Sponte (Recuperação Bimestral)',
          lancada_por_id: '',
        });
        countNotasRecBim++;
      }
    }

    const recFinal = parseNotaParcialSponte(n.RecuperacaoFinal);
    if (recFinal !== null) {
      const avRecFinalKey = `${turmaLeg}:${discLeg}`;
      const avRecFinalId = deterministicUuid('avaliacao_rec_final_2026', avRecFinalKey);
      const periodo4Id = deterministicUuid('periodo', `${ANO_LETIVO}:4`);

      if (!avaliacoesMap.has(avRecFinalId)) {
        avaliacoesMap.set(avRecFinalId, {
          id: avRecFinalId,
          unidade_id: UNIDADE_ID,
          turma_id: turmaInfo.id,
          disciplina_id: disciplinaId,
          periodo_avaliativo_id: periodo4Id,
          descricao: 'Recuperação Final',
          peso: 1,
          valor_maximo: 1000,
          data_aplicacao: new Date(Date.UTC(ANO_LETIVO, 11, 14, 12, 0, 0)),
          tipo: 'recuperacao',
          eh_recuperacao: false,
          eh_recuperacao_final: true,
          ativo: true,
        });
        countAvRecFinal++;
      }

      const notaRecFinalId = deterministicUuid('nota_rec_final_2026', `${taLeg}:${discLeg}`);
      notasMap.set(notaRecFinalId, {
        id: notaRecFinalId,
        unidade_id: UNIDADE_ID,
        avaliacao_id: avRecFinalId,
        matricula_id: matriculaId,
        valor: notaParaCentesimos(recFinal)!,
        observacao: 'Importado do Sponte (Recuperação Final)',
        lancada_por_id: '',
      });
      countNotasRecFinal++;
    }
  }

  let bucketsPreservados = 0;
  for (const bKey of bucketsNotasTotais) {
    if (!bucketsComParciais.has(bKey)) bucketsPreservados++;
  }

  console.log('📊 Resumo — Avaliações, Notas Parciais e Recuperações EB 2026');
  console.log('-------------------------------------------------------------');
  console.log(`Unidade de Negócio                 : ${UNIDADE_ID}`);
  console.log(`Avaliações parciais                : ${countAvParciais}`);
  console.log(`Notas parciais válidas (0..10/0.5) : ${countNotasParciais}`);
  console.log(`Notas -1/vazias ignoradas (null)   : ${ignoradasSemNota}`);
  console.log(`Avaliações Rec. Bimestral          : ${countAvRecBim} (notas: ${countNotasRecBim})`);
  console.log(`Avaliações Rec. Final              : ${countAvRecFinal} (notas: ${countNotasRecFinal})`);
  console.log(`"Nota Bimestral" a inativar        : ${idsNotaBimestralParaInativar.size} blocos`);
  console.log(`"Nota Bimestral" preservadas       : ${bucketsPreservados} blocos (sem parciais)`);
  console.log(`Órfãs / sem TA ou Disc ignoradas   : ${skippedOrphanAv} / ${skippedNoTaDisc}`);

  console.log('\nPor turma:');
  for (const [nome, st] of Array.from(porTurmaStats.entries()).sort((a, b) =>
    a[0].localeCompare(b[0])
  )) {
    console.log(
      `  - ${nome.padEnd(20)}: ${String(st.avs).padStart(3)} avs | ${String(st.notas).padStart(4)} notas | ${String(st.ignoradas).padStart(3)} -1 ignoradas`
    );
  }

  if (isDryRun) {
    console.log('\n✅ Dry-run concluído sem alterar o banco de dados.');
    console.log(
      '   Para aplicar: npx tsx scripts/etl_notas_parciais_2026.ts --apply --confirm-parciais-2026'
    );
    return;
  }

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DATABASE_URL não configurada.');
  }

  const sql = postgres(dbUrl, { prepare: false, ssl: 'require' });
  const startedAt = Date.now();

  try {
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

    const anoUuid = deterministicUuid('ano_letivo', ANO_LETIVO);
    const [turmasDb, discsDb, matsDb, periodosDb] = await Promise.all([
      sql`SELECT id FROM public.turma WHERE unidade_id = ${UNIDADE_ID}`,
      sql`SELECT id FROM public.disciplina WHERE unidade_id = ${UNIDADE_ID}`,
      sql`SELECT id FROM public.matricula WHERE unidade_id = ${UNIDADE_ID} AND ano_letivo_id = ${anoUuid}`,
      sql`SELECT id FROM public.periodo_avaliativo WHERE unidade_id = ${UNIDADE_ID} AND ano_letivo_id = ${anoUuid}`,
    ]);

    const validTurmas = new Set(turmasDb.map((r) => String(r.id)));
    const validDiscs = new Set(discsDb.map((r) => String(r.id)));
    const validMats = new Set(matsDb.map((r) => String(r.id)));
    const validPeriodos = new Set(periodosDb.map((r) => String(r.id)));

    const avaliacoesToInsert = Array.from(avaliacoesMap.values()).filter(
      (a) =>
        validTurmas.has(a.turma_id) &&
        validDiscs.has(a.disciplina_id) &&
        validPeriodos.has(a.periodo_avaliativo_id)
    );
    const validAvIds = new Set(avaliacoesToInsert.map((a) => a.id));

    const notasToInsert = Array.from(notasMap.values())
      .filter((n) => validAvIds.has(n.avaliacao_id) && validMats.has(n.matricula_id))
      .map((n) => ({
        ...n,
        lancada_por_id: lancadaPorId!,
      }));

    const orphanAv = avaliacoesMap.size - avaliacoesToInsert.length;
    const orphanNotas = notasMap.size - notasToInsert.length;
    const orphanPct = notasMap.size > 0 ? (orphanNotas / notasMap.size) * 100 : 0;

    console.log('\n🔎 Validação de FKs no Supabase:');
    console.log(`   lancada_por_id : ${lancadaPorId}`);
    console.log(`   Avaliações OK  : ${avaliacoesToInsert.length} (órfãs ignoradas: ${orphanAv})`);
    console.log(
      `   Notas OK       : ${notasToInsert.length} (órfãs ignoradas: ${orphanNotas} / ${orphanPct.toFixed(2)}%)`
    );

    if (orphanPct > 5) {
      throw new Error(`Abortado: ${orphanPct.toFixed(2)}% de notas órfãs (> 5%).`);
    }

    const avChunks = chunk(avaliacoesToInsert, BATCH_SIZE);
    const notaChunks = chunk(notasToInsert, BATCH_SIZE);
    const idsToInactivate = Array.from(idsNotaBimestralParaInativar);

    let inativadasCount = 0;

    await sql.begin(async (tx) => {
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
            tipo = EXCLUDED.tipo,
            eh_recuperacao = EXCLUDED.eh_recuperacao,
            eh_recuperacao_final = EXCLUDED.eh_recuperacao_final,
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

      if (idsToInactivate.length > 0) {
        const resInact = await tx`
          UPDATE public.avaliacao
          SET ativo = false, updated_at = NOW()
          WHERE unidade_id = ${UNIDADE_ID}
            AND ativo = true
            AND id = ANY(${idsToInactivate})
        `;
        inativadasCount = resInact.count;
      }

      await tx`
        INSERT INTO public.audit_log (
          unidade_id,
          usuario_id,
          acao,
          tabela,
          registro_id,
          dados_antigos,
          motivo
        ) VALUES (
          ${UNIDADE_ID},
          ${lancadaPorId!},
          'insert',
          'avaliacao',
          ${anoUuid},
          ${tx.json({
            avaliacoesParciais: countAvParciais,
            notasParciais: countNotasParciais,
            ignoradasSemNota,
            avaliacoesRecBim: countAvRecBim,
            notasRecBim: countNotasRecBim,
            avaliacoesRecFinal: countAvRecFinal,
            notasRecFinal: countNotasRecFinal,
            notasBimestraisInativadas: inativadasCount,
            bucketsPreservados,
          })},
          'ETL Sponte 2026: avaliações parciais e recuperações estruturadas (regras Ponte CSM)'
        )
      `;
    });

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(
      `\n✅ ETL aplicado com sucesso em ${elapsedSec}s! ("Nota Bimestral" inativadas: ${inativadasCount}, preservadas: ${bucketsPreservados})`
    );
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error('❌ Erro no ETL Notas Parciais 2026:', err);
  process.exit(1);
});
