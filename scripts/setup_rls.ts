import { config } from "dotenv";
config({ path: ".env.local" });

import postgres from "postgres";

async function main() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is not set in .env.local");
  }

  const sql = postgres(connectionString);

  console.log("Habilitando Row Level Security (RLS) estrito nas tabelas...");

  const tables = [
    'pessoa',
    'pessoa_classificacao',
    'anexo',
    'contato',
    'endereco',
    'nivel_ensino',
    'serie',
    'disciplina',
    'funcionario_habilitacao',
    'turma',
    'quadro_horario',
    'turma_docente',
    'ano_letivo',
    'matricula',
    'periodo_avaliativo',
    'avaliacao',
    'nota',
    'diario_classe',
    'frequencia_aluno',
    'contrato_escolar',
    'documento_gerado',
    'audit_log',
    'aee_prontuario',
    'dados_aluno',
    'dados_funcionario',
    'sala',
    'grade_curricular',
    'ocorrencia_aluno',
    'historico_escolar',
    'vinculo_responsavel_aluno',
    'mural_aviso',
    'aviso_ciente',
    'aee_pei',
    'aee_pei_meta',
    'aee_atendimento',
    'aee_documento',
    'aee_prontuario_evolucao',
    'calendario_pedagogico',
    'plano_contas',
    'centro_custo',
    'titulo_financeiro',
    'rh_documento_colaborador',
    'rh_ferias',
    'rh_ocorrencia_funcional',
    'idempotency_key',
    'unidade_negocio',
    'usuario_unidade',
    'rate_limit_bucket'
  ];

  // Deny-by-default para API pública PostgREST (anon / authenticated):
  // Todas as leituras/escritas internas rodam no servidor via Drizzle (service/owner).
  // Remover qualquer política permissiva legada (USING (true) / WITH CHECK (true)).
  for (const table of tables) {
    await sql.unsafe(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    await sql.unsafe(`DROP POLICY IF EXISTS "Usuários autenticados podem ver ${table}" ON public.${table};`);
    await sql.unsafe(`DROP POLICY IF EXISTS "Usuários autenticados podem inserir ${table}" ON public.${table};`);
    await sql.unsafe(`DROP POLICY IF EXISTS "Usuários autenticados podem atualizar ${table}" ON public.${table};`);
    await sql.unsafe(`DROP POLICY IF EXISTS "Portal: aluno/responsável vê apenas próprios dados de ${table}" ON public.${table};`);
  }

  // Políticas restritas de leitura apenas para o Portal do Aluno/Responsável quando acessado via cliente Supabase
  await sql.unsafe(`
    CREATE POLICY "Portal: aluno/responsável vê apenas próprios dados de matricula"
    ON public.matricula FOR SELECT TO authenticated
    USING (
      aluno_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.vinculo_responsavel_aluno v
        WHERE v.aluno_id = public.matricula.aluno_id
        AND v.responsavel_id = auth.uid()
      )
    );
  `);

  await sql.unsafe(`
    CREATE POLICY "Portal: aluno/responsável vê apenas próprios dados de nota"
    ON public.nota FOR SELECT TO authenticated
    USING (
      EXISTS (
        SELECT 1 FROM public.matricula m
        WHERE m.id = public.nota.matricula_id
        AND (
          m.aluno_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.vinculo_responsavel_aluno v
            WHERE v.aluno_id = m.aluno_id
            AND v.responsavel_id = auth.uid()
          )
        )
      )
    );
  `);

  await sql.unsafe(`
    CREATE POLICY "Portal: aluno/responsável vê apenas próprios dados de vinculo_responsavel_aluno"
    ON public.vinculo_responsavel_aluno FOR SELECT TO authenticated
    USING (responsavel_id = auth.uid() OR aluno_id = auth.uid());
  `);

  await sql.unsafe(`
    CREATE POLICY "Portal: aluno/responsável vê apenas próprios dados de aviso_ciente"
    ON public.aviso_ciente FOR SELECT TO authenticated
    USING (responsavel_id = auth.uid() OR aluno_id = auth.uid());
  `);

  console.log("✅ RLS estrito (deny-by-default) e políticas restritas de portal configuradas com sucesso!");
  console.log("Nota: audit_log não possui política de UPDATE ou DELETE; apenas o servidor (Drizzle) insere registros.");

  process.exit(0);
}

main().catch((err) => {
  console.error("Erro ao configurar RLS:", err);
  process.exit(1);
});
