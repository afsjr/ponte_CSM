import { config } from 'dotenv';
config({ path: '.env.local' });

import postgres from 'postgres';

const DEFAULT_UNIDADE_EB_ID = '00000000-0000-5000-8000-000000000001';

function parseArg(flag: string): string | null {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return null;
  return process.argv[idx + 1];
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL não configurada no ambiente/.env.local.');
  }

  const anoArg = parseArg('--ano');
  const unidadeId = parseArg('--unidade') || DEFAULT_UNIDADE_EB_ID;

  const sql = postgres(connectionString, { max: 1, prepare: false, ssl: 'require' });

  try {
    const anos = await sql<Array<{ id: string; ano: number; ativo: boolean; data_encerramento_contratos: Date | null }>>`
      SELECT id, ano, ativo, data_encerramento_contratos
      FROM public.ano_letivo
      WHERE unidade_id = ${unidadeId}
      ORDER BY ano DESC
    `;

    if (anos.length === 0) {
      console.log('Nenhum ano letivo encontrado para a unidade:', unidadeId);
      return;
    }

    const alvo = anoArg
      ? anos.find((a) => String(a.ano) === anoArg)
      : anos.find((a) => a.ativo) ?? anos[0];

    if (!alvo) {
      console.log(`Ano letivo ${anoArg} não encontrado para a unidade ${unidadeId}.`);
      return;
    }

    const proximoAnoNum = alvo.ano + 1;
    const proximoAno = anos.find((a) => a.ano === proximoAnoNum) ?? null;

    const [turmasRow] = await sql<Array<{ total: string }>>`
      SELECT count(*)::text AS total
      FROM public.turma
      WHERE unidade_id = ${unidadeId}
        AND ano_letivo_id = ${alvo.id}
        AND situacao IN ('aberta', 'em_andamento')
    `;

    const [matRow] = await sql<Array<{ total: string; alunos_distintos: string }>>`
      SELECT count(*)::text AS total, count(DISTINCT aluno_id)::text AS alunos_distintos
      FROM public.matricula
      WHERE unidade_id = ${unidadeId}
        AND ano_letivo_id = ${alvo.id}
        AND status = 'ativo'
    `;

    const [histRow] = await sql<Array<{ consolidados: string }>>`
      SELECT count(DISTINCT aluno_id)::text AS consolidados
      FROM public.historico_escolar
      WHERE unidade_id = ${unidadeId}
        AND ano_letivo_id = ${alvo.id}
        AND ativo = true
    `;

    const [censoRow] = await sql<Array<{ sem_cpf: string; sem_nasc: string; sem_resp: string }>>`
      SELECT
        count(*) FILTER (WHERE p.cpf IS NULL OR btrim(p.cpf) = '')::text AS sem_cpf,
        count(*) FILTER (WHERE p.data_nascimento IS NULL)::text AS sem_nasc,
        count(*) FILTER (WHERE NOT EXISTS (
          SELECT 1 FROM public.vinculo_responsavel_aluno v
          WHERE v.unidade_id = ${unidadeId} AND v.aluno_id = m.aluno_id
        ))::text AS sem_resp
      FROM (
        SELECT DISTINCT aluno_id
        FROM public.matricula
        WHERE unidade_id = ${unidadeId}
          AND ano_letivo_id = ${alvo.id}
          AND status = 'ativo'
      ) m
      INNER JOIN public.pessoa p ON p.id = m.aluno_id
    `;

    let gradeProxCount = 0;
    let matProxCount = 0;
    if (proximoAno) {
      const [gRow] = await sql<Array<{ total: string }>>`
        SELECT count(*)::text AS total
        FROM public.grade_curricular
        WHERE unidade_id = ${unidadeId} AND ano_letivo_id = ${proximoAno.id}
      `;
      const [mRow] = await sql<Array<{ total: string }>>`
        SELECT count(*)::text AS total
        FROM public.matricula
        WHERE unidade_id = ${unidadeId} AND ano_letivo_id = ${proximoAno.id} AND status = 'ativo'
      `;
      gradeProxCount = Number(gRow?.total ?? 0);
      matProxCount = Number(mRow?.total ?? 0);
    }

    const totalAlunos = Number(matRow?.alunos_distintos ?? 0);
    const consolidados = Number(histRow?.consolidados ?? 0);
    const pendentesHistorico = Math.max(0, totalAlunos - consolidados);

    console.log('=== CHECK DE VIRADA DE ANO LETIVO (SOMENTE LEITURA) ===');
    console.log(`Unidade: ${unidadeId}`);
    console.log(`Ano atual analisado: ${alvo.ano} (ativo=${alvo.ativo})`);
    console.log(`- Turmas ativas (${alvo.ano}): ${turmasRow?.total ?? 0}`);
    console.log(`- Matrículas ativas (${alvo.ano}): ${matRow?.total ?? 0} (${totalAlunos} alunos distintos)`);
    console.log(`- Históricos consolidados (${alvo.ano}): ${consolidados}/${totalAlunos} (pendentes: ${pendentesHistorico})`);
    console.log(`- Pendências Censo (${alvo.ano}): sem CPF=${censoRow?.sem_cpf ?? 0} | sem nasc.=${censoRow?.sem_nasc ?? 0} | sem responsável=${censoRow?.sem_resp ?? 0}`);
    console.log('--------------------------------------------------------');
    if (proximoAno) {
      console.log(`Próximo ano (${proximoAnoNum}): CRIADO (encerramento contratos: ${proximoAno.data_encerramento_contratos ? proximoAno.data_encerramento_contratos.toISOString().slice(0, 10) : 'não definido'})`);
      console.log(`- Itens em grade_curricular (${proximoAnoNum}): ${gradeProxCount}`);
      console.log(`- Matrículas já renovadas (${proximoAnoNum}): ${matProxCount}`);
    } else {
      console.log(`Próximo ano (${proximoAnoNum}): NÃO CRIADO ainda.`);
    }
    console.log('=== FIM DO DIAGNÓSTICO (nenhum dado alterado) ===');
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error('Erro no diagnóstico de virada:', err);
  process.exit(1);
});
