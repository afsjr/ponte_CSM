import { config } from 'dotenv';
config({ path: '.env.local' });

import { createClient } from '@supabase/supabase-js';
import postgres from 'postgres';

const PASSWORD = process.env.TEST_USERS_PASSWORD || 'Teste#12345';

const INTERNAL_DENY_TABLES = [
  'pessoa',
  'dados_funcionario',
  'aee_prontuario',
  'titulo_financeiro',
  'audit_log',
  'idempotency_key',
  'unidade_negocio',
  'usuario_unidade',
  'rate_limit_bucket',
];

const TEST_EMAILS = [
  'admin@csmeducacao.com',
  'secretaria@csmeducacao.com',
  'coordenacao@csmeducacao.com',
  'professor@csmeducacao.com',
  'professor.pendente@csmeducacao.com',
  'aee@csmeducacao.com',
  'financeiro@csmeducacao.com',
  'rh@csmeducacao.com',
  'aluno@csmeducacao.com',
  'responsavel@csmeducacao.com',
];

type CheckResult = { name: string; ok: boolean; detail: string };

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const dbUrl = process.env.DATABASE_URL;

  if (!supabaseUrl || !anonKey || !dbUrl) {
    throw new Error('Variáveis NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY e DATABASE_URL são obrigatórias.');
  }

  const results: CheckResult[] = [];
  const sql = postgres(dbUrl, { prepare: false, ssl: 'require' });

  const record = (name: string, ok: boolean, detail: string) => {
    results.push({ name, ok, detail });
    console.log(`${ok ? '✅' : '❌'} ${name} — ${detail}`);
  };

  try {
    // 1. Verificação anônima (deny-by-default)
    const anonClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    for (const table of INTERNAL_DENY_TABLES) {
      const { data, error } = await anonClient.from(table).select('*').limit(5);
      const count = data?.length ?? 0;
      const blocked = Boolean(error) || count === 0;
      record(`anon SELECT ${table}`, blocked, error ? `bloqueado (${error.code})` : `${count} linhas`);
    }

    // 2. Buscar ID do aluno teste para validação de escopo
    const [alunoDb] = await sql`
      SELECT p.id FROM public.pessoa p
      JOIN public.contato c ON c.pessoa_id = p.id
      WHERE c.tipo = 'email' AND lower(c.valor) = 'aluno@csmeducacao.com'
      LIMIT 1
    `;
    const alunoId = alunoDb?.id as string | undefined;

    // 3. Testar cada conta autenticada via PostgREST
    for (const email of TEST_EMAILS) {
      const client = createClient(supabaseUrl, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      const { data: authData, error: authErr } = await client.auth.signInWithPassword({
        email,
        password: PASSWORD,
      });

      if (authErr || !authData.user) {
        record(`auth login ${email}`, false, authErr?.message || 'sem usuário retornado');
        continue;
      }
      record(`auth login ${email}`, true, `uid=${authData.user.id.slice(0, 8)}...`);

      // Deny-by-default em tabelas internas (acesso interno é somente server-side via Drizzle)
      for (const table of INTERNAL_DENY_TABLES) {
        const { data, error } = await client.from(table).select('*').limit(5);
        const count = data?.length ?? 0;
        const blocked = Boolean(error) || count === 0;
        if (!blocked) {
          record(`${email} SELECT ${table}`, false, `VAZAMENTO: retornou ${count} linhas!`);
        }
      }

      // Tentativas de escrita direta via PostgREST devem ser bloqueadas
      const { error: insertAuditErr } = await client.from('audit_log').insert({
        acao: 'insert',
        tabela: 'teste_rls',
        registro_id: authData.user.id,
        motivo: 'Tentativa indevida via PostgREST',
      });
      record(
        `${email} INSERT audit_log bloqueado`,
        Boolean(insertAuditErr),
        insertAuditErr ? `recusado (${insertAuditErr.code})` : 'PERMITIU INSERT INDEVIDO!'
      );

      const { error: deletePessoaErr } = await client
        .from('pessoa')
        .delete()
        .eq('id', authData.user.id);
      // Em deny-by-default, delete retorna erro ou 0 linhas afetadas
      const [stillExists] = await sql`SELECT id FROM public.pessoa WHERE id = ${authData.user.id} LIMIT 1`;
      record(
        `${email} DELETE pessoa bloqueado`,
        Boolean(deletePessoaErr) || Boolean(stillExists),
        stillExists ? 'registro intacto' : 'REGISTRO APAGADO!'
      );

      // Escopo de Portal para aluno e responsável
      if (email === 'aluno@csmeducacao.com' && alunoId) {
        const { data: mats, error: matErr } = await client.from('matricula').select('aluno_id');
        if (matErr) {
          record('aluno@ SELECT própria matricula', false, matErr.message);
        } else {
          const allOwn = (mats ?? []).every(m => m.aluno_id === alunoId);
          record(
            'aluno@ SELECT matricula (escopo próprio)',
            allOwn,
            `${mats?.length ?? 0} linhas, todas próprias=${allOwn}`
          );
        }
      }

      if (email === 'responsavel@csmeducacao.com' && alunoId) {
        const { data: vincs, error: vincErr } = await client
          .from('vinculo_responsavel_aluno')
          .select('responsavel_id, aluno_id');
        if (vincErr) {
          record('responsavel@ SELECT próprio vínculo', false, vincErr.message);
        } else {
          const allOwn = (vincs ?? []).every(
            v => v.responsavel_id === authData.user.id && v.aluno_id === alunoId
          );
          record(
            'responsavel@ SELECT vinculo_responsavel_aluno (escopo próprio)',
            allOwn,
            `${vincs?.length ?? 0} linhas, todas próprias=${allOwn}`
          );
        }

        const { data: mats, error: matErr } = await client.from('matricula').select('aluno_id');
        if (matErr) {
          record('responsavel@ SELECT matricula do filho', false, matErr.message);
        } else {
          const allOwn = (mats ?? []).every(m => m.aluno_id === alunoId);
          record(
            'responsavel@ SELECT matricula (somente filho vinculado)',
            allOwn,
            `${mats?.length ?? 0} linhas, todas do filho=${allOwn}`
          );
        }
      }

      // Professor pendente deve estar inativo no banco para barrar no DashboardLayout / RBAC
      if (email === 'professor.pendente@csmeducacao.com') {
        const [pRow] = await sql`SELECT situacao FROM public.pessoa WHERE id = ${authData.user.id} LIMIT 1`;
        record(
          'professor.pendente@ aguardando liberação do admin',
          pRow?.situacao === 'inativo',
          `situacao=${pRow?.situacao ?? 'ausente'}`
        );
      }

      await client.auth.signOut();
    }

    // Verificação Onda 2: trigger append-only em audit_log e índice único uq_doc_gerado_hash
    const [triggerRow] = await sql`
      SELECT t.tgname
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = 'audit_log'
        AND t.tgname = 'trg_audit_log_append_only'
        AND NOT t.tgisinternal
      LIMIT 1
    `;
    record(
      'trigger trg_audit_log_append_only presente em audit_log',
      Boolean(triggerRow?.tgname),
      triggerRow?.tgname ? 'ok' : 'ausente'
    );

    const [auditSample] = await sql`SELECT id FROM public.audit_log LIMIT 1`;
    if (auditSample?.id) {
      let blockedByTrigger = false;
      let triggerErr = '';
      try {
        await sql.begin(async (tx) => {
          await tx`UPDATE public.audit_log SET motivo = 'tamper' WHERE id = ${auditSample.id}`;
          throw new Error('UPDATE_SHOULD_HAVE_FAILED');
        });
      } catch (err: any) {
        const msg = String(err?.message || '');
        blockedByTrigger = err?.code === '42501' || msg.includes('append-only');
        triggerErr = `${err?.code ?? ''} ${msg}`.trim();
      }
      record(
        'audit_log bloqueia UPDATE via trigger append-only',
        blockedByTrigger,
        triggerErr
      );
    }

    const [uqDocRow] = await sql`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'documento_gerado'
        AND indexname = 'uq_doc_gerado_hash'
      LIMIT 1
    `;
    record(
      'índice único uq_doc_gerado_hash presente em documento_gerado',
      Boolean(uqDocRow?.indexname),
      uqDocRow?.indexname ? 'ok' : 'ausente'
    );

    const failed = results.filter(r => !r.ok);
    console.log(`\nResumo RLS: ${results.length - failed.length}/${results.length} verificações OK.`);
    if (failed.length > 0) {
      console.error('❌ Falhas detectadas:');
      failed.forEach(f => console.error(`  - ${f.name}: ${f.detail}`));
      process.exit(1);
    }
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error('❌ Erro ao executar testes de RLS:', err);
  process.exit(1);
});
