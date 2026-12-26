import { config } from 'dotenv';
config({ path: '.env.local' });

import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import postgres from 'postgres';

const TENANT_TABLES = [
  'usuario_unidade',
  'anexo',
  'nivel_ensino',
  'serie',
  'disciplina',
  'grade_curricular',
  'funcionario_habilitacao',
  'ano_letivo',
  'sala',
  'turma',
  'quadro_horario',
  'turma_docente',
  'matricula',
  'ocorrencia_aluno',
  'historico_escolar',
  'periodo_avaliativo',
  'avaliacao',
  'nota',
  'diario_classe',
  'frequencia_aluno',
  'contrato_escolar',
  'documento_gerado',
  'audit_log',
  'aee_prontuario',
  'aee_prontuario_evolucao',
  'aee_pei',
  'aee_pei_meta',
  'aee_atendimento',
  'aee_documento',
  'vinculo_responsavel_aluno',
  'mural_aviso',
  'aviso_ciente',
  'calendario_pedagogico',
  'plano_contas',
  'centro_custo',
  'titulo_financeiro',
  'rh_documento_colaborador',
  'rh_ferias',
  'rh_ocorrencia_funcional',
];

function parseArg(prefix: string): string | null {
  const arg = process.argv.slice(2).find(a => a.startsWith(prefix));
  return arg ? arg.slice(prefix.length).trim() : null;
}

function sha256(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

async function main() {
  const unidadeRef = parseArg('--unidade=');
  const outDir = parseArg('--out=');
  const isDryRun = process.argv.includes('--dry-run') || !outDir;

  if (!unidadeRef) {
    console.error('Uso: npx tsx scripts/export_unidade.ts --unidade=<slug-ou-uuid> [--dry-run | --out=<dir>]');
    process.exit(1);
  }

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DATABASE_URL não configurada.');
  }

  const sql = postgres(dbUrl, { prepare: false, ssl: 'require' });

  try {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(unidadeRef);
    const [unidade] = isUuid
      ? await sql`SELECT * FROM public.unidade_negocio WHERE id = ${unidadeRef} LIMIT 1`
      : await sql`SELECT * FROM public.unidade_negocio WHERE slug = ${unidadeRef} LIMIT 1`;

    if (!unidade) {
      throw new Error(`Unidade não encontrada: ${unidadeRef}`);
    }

    const unidadeId = unidade.id as string;
    console.log(`\n=== Exportação Isolada de Unidade ===`);
    console.log(`Unidade : ${unidade.nome} (${unidade.slug})`);
    console.log(`ID      : ${unidadeId}`);
    console.log(`Modo    : ${isDryRun ? 'DRY-RUN (somente contagem)' : `EXPORT -> ${outDir}`}\n`);

    const manifestFiles: Array<{ file: string; table: string; rows: number; sha256?: string }> = [];
    const pessoaIds = new Set<string>();

    const collectPessoaId = (val: unknown) => {
      if (typeof val === 'string' && val.length === 36) pessoaIds.add(val);
    };

    const writeTable = (table: string, rows: any[]) => {
      if (isDryRun) {
        manifestFiles.push({ file: `${table}.json`, table, rows: rows.length });
        console.log(`  ${table.padEnd(28)} : ${rows.length} registros`);
        return;
      }

      const targetDir = path.resolve(process.cwd(), outDir!);
      fs.mkdirSync(targetDir, { recursive: true });
      const content = JSON.stringify(rows, null, 2);
      const filePath = path.join(targetDir, `${table}.json`);
      fs.writeFileSync(filePath, content, 'utf-8');
      manifestFiles.push({
        file: `${table}.json`,
        table,
        rows: rows.length,
        sha256: sha256(content),
      });
      console.log(`  ${table.padEnd(28)} : ${rows.length} registros (sha256 OK)`);
    };

    // 1. Unidade
    writeTable('unidade_negocio', [unidade]);

    // 2. Tabelas operacionais estritamente filtradas por unidade_id
    for (const table of TENANT_TABLES) {
      const rows = await sql.unsafe(
        `SELECT * FROM public.${table} WHERE unidade_id = $1`,
        [unidadeId]
      );
      for (const r of rows) {
        collectPessoaId(r.pessoa_id);
        collectPessoaId(r.aluno_id);
        collectPessoaId(r.responsavel_id);
        collectPessoaId(r.responsavel_financeiro_id);
        collectPessoaId(r.funcionario_id);
        collectPessoaId(r.docente_id);
        collectPessoaId(r.profissional_id);
        collectPessoaId(r.autor_id);
        collectPessoaId(r.cadastrado_por_id);
        collectPessoaId(r.gerado_por_id);
        collectPessoaId(r.criado_por_id);
        collectPessoaId(r.registrado_por_id);
        collectPessoaId(r.lancada_por_id);
        collectPessoaId(r.usuario_id);
      }
      writeTable(table, rows);
    }

    // 3. Tabelas de pessoa filtradas EXCLUSIVAMENTE pelos IDs referenciados por esta unidade
    const ids = Array.from(pessoaIds);
    console.log(`\nPessoas exclusivas referenciadas pela unidade: ${ids.length}`);

    if (ids.length > 0) {
      const pessoasRows = await sql`SELECT * FROM public.pessoa WHERE id = ANY(${ids}::uuid[])`;
      const classifRows = await sql`SELECT * FROM public.pessoa_classificacao WHERE pessoa_id = ANY(${ids}::uuid[])`;
      const endRows = await sql`SELECT * FROM public.endereco WHERE pessoa_id = ANY(${ids}::uuid[])`;
      const contatoRows = await sql`SELECT * FROM public.contato WHERE pessoa_id = ANY(${ids}::uuid[])`;
      const alunoRows = await sql`SELECT * FROM public.dados_aluno WHERE pessoa_id = ANY(${ids}::uuid[])`;
      const funcRows = await sql`SELECT * FROM public.dados_funcionario WHERE pessoa_id = ANY(${ids}::uuid[])`;

      writeTable('pessoa', pessoasRows);
      writeTable('pessoa_classificacao', classifRows);
      writeTable('endereco', endRows);
      writeTable('contato', contatoRows);
      writeTable('dados_aluno', alunoRows);
      writeTable('dados_funcionario', funcRows);
    }

    if (!isDryRun) {
      const manifest = {
        exportedAt: new Date().toISOString(),
        unidadeId,
        unidadeSlug: unidade.slug,
        unidadeNome: unidade.nome,
        totalTables: manifestFiles.length,
        totalRows: manifestFiles.reduce((acc, f) => acc + f.rows, 0),
        files: manifestFiles,
      };
      fs.writeFileSync(
        path.join(path.resolve(process.cwd(), outDir!), 'manifest.json'),
        JSON.stringify(manifest, null, 2),
        'utf-8'
      );
      console.log(`\n✅ Exportação isolada concluída em "${outDir}" com manifest.json (SHA-256).`);
    } else {
      const totalRows = manifestFiles.reduce((acc, f) => acc + f.rows, 0);
      console.log(`\n✅ Dry-run concluído: ${totalRows} registros pertencem exclusivamente à unidade "${unidade.slug}".`);
    }
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error('❌ Erro ao exportar unidade:', err);
  process.exit(1);
});
