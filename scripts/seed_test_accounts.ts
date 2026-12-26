import { config } from 'dotenv';
config({ path: '.env.local' });

import { createClient } from '@supabase/supabase-js';
import postgres from 'postgres';
import { createHash } from 'crypto';

type PerfilAcesso =
  | 'admin'
  | 'secretaria'
  | 'coordenacao'
  | 'professor'
  | 'aee'
  | 'financeiro'
  | 'rh';

type TestAccountSpec = {
  email: string;
  nome: string;
  classificacao: 'funcionario' | 'aluno' | 'responsavel';
  situacao: 'ativo' | 'inativo';
  perfilAcesso?: PerfilAcesso;
  cargo?: string;
  departamento?: string;
};

const TEST_ACCOUNTS: TestAccountSpec[] = [
  {
    email: 'admin@csmeducacao.com',
    nome: 'Teste Administrador CSM',
    classificacao: 'funcionario',
    situacao: 'ativo',
    perfilAcesso: 'admin',
    cargo: 'Administrador',
    departamento: 'Direção',
  },
  {
    email: 'secretaria@csmeducacao.com',
    nome: 'Teste Secretaria',
    classificacao: 'funcionario',
    situacao: 'ativo',
    perfilAcesso: 'secretaria',
    cargo: 'Secretária',
    departamento: 'Secretaria',
  },
  {
    email: 'coordenacao@csmeducacao.com',
    nome: 'Teste Coordenação',
    classificacao: 'funcionario',
    situacao: 'ativo',
    perfilAcesso: 'coordenacao',
    cargo: 'Coordenadora Pedagógica',
    departamento: 'Coordenação',
  },
  {
    email: 'professor@csmeducacao.com',
    nome: 'Teste Professor Liberado',
    classificacao: 'funcionario',
    situacao: 'ativo',
    perfilAcesso: 'professor',
    cargo: 'Professor',
    departamento: 'Pedagógico',
  },
  {
    email: 'professor.pendente@csmeducacao.com',
    nome: 'Teste Professor Pendente',
    classificacao: 'funcionario',
    situacao: 'inativo', // Deve cair em /em-analise até liberação pelo Admin em /configuracoes
    perfilAcesso: 'professor',
    cargo: 'Professor',
    departamento: 'Pedagógico',
  },
  {
    email: 'aee@csmeducacao.com',
    nome: 'Teste Especialista AEE',
    classificacao: 'funcionario',
    situacao: 'ativo',
    perfilAcesso: 'aee',
    cargo: 'Especialista AEE',
    departamento: 'AEE',
  },
  {
    email: 'financeiro@csmeducacao.com',
    nome: 'Teste Financeiro',
    classificacao: 'funcionario',
    situacao: 'ativo',
    perfilAcesso: 'financeiro',
    cargo: 'Analista Financeiro',
    departamento: 'Financeiro',
  },
  {
    email: 'rh@csmeducacao.com',
    nome: 'Teste RH',
    classificacao: 'funcionario',
    situacao: 'ativo',
    perfilAcesso: 'rh',
    cargo: 'Analista de RH',
    departamento: 'RH',
  },
  {
    email: 'aluno@csmeducacao.com',
    nome: 'Teste Aluno EB',
    classificacao: 'aluno',
    situacao: 'ativo',
  },
  {
    email: 'responsavel@csmeducacao.com',
    nome: 'Teste Responsável EB',
    classificacao: 'responsavel',
    situacao: 'ativo',
  },
];

const DEFAULT_UNIDADE_EB_ID = '00000000-0000-5000-8000-000000000001';

function deterministicMatricula(email: string): string {
  const hash = createHash('sha256').update(email).digest('hex').slice(0, 8).toUpperCase();
  return `TST-${hash}`;
}

async function main() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const dbUrl = process.env.DATABASE_URL;
  const password = process.env.TEST_USERS_PASSWORD || 'Teste#12345';

  if (!supabaseUrl || !serviceRoleKey || !dbUrl) {
    throw new Error('Variáveis NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e DATABASE_URL são obrigatórias.');
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const sql = postgres(dbUrl, { prepare: false, ssl: 'require' });

  try {
    console.log('Garantindo unidade padrão CSM - Educação Básica...');
    await sql`
      INSERT INTO public.unidade_negocio (id, nome, slug, tipo, ativa, created_at, updated_at)
      VALUES (${DEFAULT_UNIDADE_EB_ID}, 'CSM - Educação Básica', 'educacao-basica', 'educacao_basica', true, NOW(), NOW())
      ON CONFLICT (id) DO NOTHING
    `;

    console.log('Listando usuários existentes no Supabase Auth...');
    const existingAuthUsers = new Map<string, string>(); // email -> id
    let page = 1;
    while (true) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw error;
      for (const u of data.users) {
        if (u.email) existingAuthUsers.set(u.email.toLowerCase(), u.id);
      }
      if (data.users.length < 200) break;
      page += 1;
    }

    const userIdsByEmail = new Map<string, string>();

    for (const acc of TEST_ACCOUNTS) {
      const emailKey = acc.email.toLowerCase();
      let userId = existingAuthUsers.get(emailKey);

      if (!userId) {
        const { data, error } = await admin.auth.admin.createUser({
          email: acc.email,
          password,
          email_confirm: true,
          user_metadata: { nome: acc.nome, conta_teste: true },
        });
        if (error || !data.user) {
          throw new Error(`Falha ao criar ${acc.email} no Auth: ${error?.message}`);
        }
        userId = data.user.id;
        console.log(`  [+] Auth criado: ${acc.email} (${userId})`);
      } else {
        const { error } = await admin.auth.admin.updateUserById(userId, {
          password,
          email_confirm: true,
          user_metadata: { nome: acc.nome, conta_teste: true },
        });
        if (error) {
          throw new Error(`Falha ao atualizar ${acc.email} no Auth: ${error.message}`);
        }
        console.log(`  [=] Auth atualizado: ${acc.email} (${userId})`);
      }

      userIdsByEmail.set(emailKey, userId);

      // Upsert idempotente em public.pessoa
      await sql`
        INSERT INTO public.pessoa (id, nome_completo, situacao, created_at, updated_at)
        VALUES (${userId}, ${acc.nome}, ${acc.situacao}, NOW(), NOW())
        ON CONFLICT (id) DO UPDATE SET
          nome_completo = EXCLUDED.nome_completo,
          situacao = EXCLUDED.situacao,
          updated_at = NOW()
      `;

      // Upsert idempotente em public.usuario_unidade (vínculo por unidade de negócio)
      await sql`
        INSERT INTO public.usuario_unidade (
          pessoa_id, unidade_id, perfil_acesso, situacao, cargo, departamento, created_at, updated_at
        ) VALUES (
          ${userId}, ${DEFAULT_UNIDADE_EB_ID}, ${acc.perfilAcesso ?? null}, ${acc.situacao},
          ${acc.cargo ?? null}, ${acc.departamento ?? null}, NOW(), NOW()
        )
        ON CONFLICT (pessoa_id, unidade_id) DO UPDATE SET
          perfil_acesso = EXCLUDED.perfil_acesso,
          situacao = EXCLUDED.situacao,
          cargo = EXCLUDED.cargo,
          departamento = EXCLUDED.departamento,
          updated_at = NOW()
      `;

      // Garantir classificação
      const existingClassif = await sql`
        SELECT id FROM public.pessoa_classificacao
        WHERE pessoa_id = ${userId} AND tipo = ${acc.classificacao}
        LIMIT 1
      `;
      if (existingClassif.length === 0) {
        await sql`
          INSERT INTO public.pessoa_classificacao (pessoa_id, tipo, created_at, updated_at)
          VALUES (${userId}, ${acc.classificacao}, NOW(), NOW())
        `;
      }

      // Garantir contato de e-mail
      const existingEmail = await sql`
        SELECT id FROM public.contato
        WHERE pessoa_id = ${userId} AND tipo = 'email' AND lower(valor) = ${emailKey}
        LIMIT 1
      `;
      if (existingEmail.length === 0) {
        await sql`
          INSERT INTO public.contato (pessoa_id, tipo, valor, principal, created_at, updated_at)
          VALUES (${userId}, 'email', ${acc.email}, true, NOW(), NOW())
        `;
      }

      // Dados específicos
      if (acc.classificacao === 'funcionario') {
        await sql`
          INSERT INTO public.dados_funcionario (
            pessoa_id, perfil_acesso, cargo, departamento, created_at, updated_at
          ) VALUES (
            ${userId}, ${acc.perfilAcesso ?? null}, ${acc.cargo ?? null}, ${acc.departamento ?? null}, NOW(), NOW()
          )
          ON CONFLICT (pessoa_id) DO UPDATE SET
            perfil_acesso = EXCLUDED.perfil_acesso,
            cargo = EXCLUDED.cargo,
            departamento = EXCLUDED.departamento,
            updated_at = NOW()
        `;
      } else if (acc.classificacao === 'aluno') {
        const numMat = deterministicMatricula(acc.email);
        await sql`
          INSERT INTO public.dados_aluno (
            pessoa_id, numero_matricula, login_portal, permitir_biblioteca, created_at, updated_at
          ) VALUES (
            ${userId}, ${numMat}, ${acc.email}, true, NOW(), NOW()
          )
          ON CONFLICT (pessoa_id) DO UPDATE SET
            numero_matricula = COALESCE(public.dados_aluno.numero_matricula, EXCLUDED.numero_matricula),
            login_portal = EXCLUDED.login_portal,
            updated_at = NOW()
        `;
      }
    }

    // Vincular Responsável <-> Aluno
    const alunoId = userIdsByEmail.get('aluno@csmeducacao.com')!;
    const respId = userIdsByEmail.get('responsavel@csmeducacao.com')!;
    const profId = userIdsByEmail.get('professor@csmeducacao.com')!;

    const existingVinculo = await sql`
      SELECT id FROM public.vinculo_responsavel_aluno
      WHERE responsavel_id = ${respId} AND aluno_id = ${alunoId}
      LIMIT 1
    `;
    if (existingVinculo.length === 0) {
      await sql`
        INSERT INTO public.vinculo_responsavel_aluno (
          unidade_id, responsavel_id, aluno_id, grau_parentesco,
          responsavel_financeiro, responsavel_pedagogico, autorizado_retirada,
          created_at, updated_at
        ) VALUES (
          ${DEFAULT_UNIDADE_EB_ID}, ${respId}, ${alunoId}, 'Responsável',
          true, true, true,
          NOW(), NOW()
        )
      `;
      console.log('  [+] Vínculo criado: responsavel@ -> aluno@');
    }

    // Buscar Ano Letivo 2026 + Turma de Educação Básica (não técnica) + Disciplina
    const [anoRow] = await sql`SELECT id FROM public.ano_letivo WHERE ano = 2026 LIMIT 1`;
    const [turmaRow] = await sql`
      SELECT t.id, t.nome
      FROM public.turma t
      LEFT JOIN public.serie s ON s.id = t.serie_id
      LEFT JOIN public.nivel_ensino n ON n.id = s.nivel_ensino_id
      WHERE (n.nome IS NULL OR n.nome NOT ILIKE '%técnico%' AND n.nome NOT ILIKE '%tecnico%')
      ORDER BY t.nome
      LIMIT 1
    `;
    const [discRow] = await sql`SELECT id FROM public.disciplina ORDER BY nome LIMIT 1`;

    if (anoRow && turmaRow) {
      const matCode = deterministicMatricula('aluno@csmeducacao.com');
      const existingMat = await sql`
        SELECT id FROM public.matricula WHERE aluno_id = ${alunoId} AND ano_letivo_id = ${anoRow.id} LIMIT 1
      `;
      if (existingMat.length === 0) {
        await sql`
          INSERT INTO public.matricula (
            unidade_id, aluno_id, turma_id, ano_letivo_id, numero_matricula, status, created_at, updated_at
          ) VALUES (
            ${DEFAULT_UNIDADE_EB_ID}, ${alunoId}, ${turmaRow.id}, ${anoRow.id}, ${matCode}, 'ativo', NOW(), NOW()
          )
          ON CONFLICT (unidade_id, ano_letivo_id, numero_matricula) DO NOTHING
        `;
        console.log(`  [+] Matrícula de teste criada em "${turmaRow.nome}"`);
      }
      await sql`
        UPDATE public.dados_aluno
        SET turma_atual_id = ${turmaRow.id}, updated_at = NOW()
        WHERE pessoa_id = ${alunoId}
      `;

      if (discRow) {
        const existingAlloc = await sql`
          SELECT id FROM public.turma_docente
          WHERE turma_id = ${turmaRow.id} AND disciplina_id = ${discRow.id} AND funcionario_id = ${profId}
          LIMIT 1
        `;
        if (existingAlloc.length === 0) {
          await sql`
            INSERT INTO public.turma_docente (
              unidade_id, turma_id, disciplina_id, funcionario_id, titular, created_at, updated_at
            ) VALUES (
              ${DEFAULT_UNIDADE_EB_ID}, ${turmaRow.id}, ${discRow.id}, ${profId}, true, NOW(), NOW()
            )
          `;
          console.log(`  [+] Alocação docente criada: professor@ em "${turmaRow.nome}"`);
        }
      }
    } else {
      console.log('  [!] Ano Letivo 2026 ou turma EB não encontrada — matrícula/alocação de teste pulada.');
    }

    console.log('\n✅ 10 contas teste provisionadas/atualizadas com sucesso (sem TRUNCATE e via GoTrue Admin API).');
    console.log('   Obs.: professor.pendente@csmeducacao.com está INATIVO para testar aprovação do Admin em /configuracoes.');
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error('❌ Erro ao provisionar contas teste:', err);
  process.exit(1);
});
