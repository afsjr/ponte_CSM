# Guia de Deploy — Vercel + Supabase (CSM Educação Básica)

## 1. Variáveis de Ambiente na Vercel

Configure em **Project Settings → Environment Variables** (Production e Preview):

| Variável | Onde encontrar | Uso |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | Cliente SSR/Browser e Auth |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API | Cliente público (respeita RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API | **Apenas server-side** (vínculo seguro de signup / Admin API) |
| `DATABASE_URL` | Supabase → Connect → **Transaction Pooler (porta `6543`)** | Drizzle ORM (`prepare: false`, `ssl: 'require'`, `max: 5`) |
| `NEXT_PUBLIC_SITE_URL` | URL pública fixa da Vercel (ex.: `https://ponte-csm.vercel.app`) | Links seguros de redefinição de senha e origem confiável |
| `DOCUMENTO_HMAC_SECRET` | Gerado via `openssl rand -hex 32` | Assinatura HMAC-SHA256 de snapshots imutáveis de documentos |
| `AUDIT_HMAC_SECRET` | Gerado via `openssl rand -hex 32` | Encadeamento criptográfico (hash chain) da tabela `audit_log` |

> [!CAUTION]
> Nunca exponha `SUPABASE_SERVICE_ROLE_KEY` com prefixo `NEXT_PUBLIC_`. Nunca faça commit de `.env.local` ou `dados_brutos/`.

## 2. Configuração do Supabase Auth

1. **Authentication → URL Configuration**
   - **Site URL:** `https://seu-dominio.vercel.app`
   - **Redirect URLs:**
     - `https://seu-dominio.vercel.app/auth/callback`
     - `https://seu-dominio.vercel.app/atualizar-senha`
     - `https://*.vercel.app/auth/callback` (opcional para Previews)
2. **SMTP Customizado (recomendado antes da Onda 3 — Portais):**
   - O SMTP padrão do Supabase possui limite baixo por hora para e-mails de redefinição de senha/convite.

## 3. Checklist de Banco, RLS e Contas Teste (Ordem Segura)

```bash
# 1. Aplicar migrações Drizzle (inclui tabela idempotency_key)
npx tsx scripts/migrate.ts

# 2. Aplicar RLS estrito (deny-by-default + políticas restritas de portal)
npx tsx scripts/setup_rls.ts

# 3. Criar/atualizar as 10 contas teste por área (via GoTrue Admin API)
npx tsx scripts/seed_test_accounts.ts

# 4. Validar isolamento de RLS com todas as contas teste
npx tsx scripts/test_rls.ts
```

### Validação manual do fluxo de liberação do Professor
1. Faça login com `professor.pendente@csmeducacao.com` (senha padrão de teste) → deve cair em **`/em-analise`**.
2. Faça login com `admin@csmeducacao.com` → acesse **`/configuracoes`**.
3. Na aba **Pendentes**, localize *Teste Professor Pendente*, confirme o perfil `Professor` e clique em **Liberar Acesso**.
4. Volte para a sessão de `professor.pendente@` → deve acessar o painel normalmente com permissões restritas de professor.
5. No admin, teste **Bloquear** com um motivo → conta volta a ficar barrada e a ação fica gravada em `audit_log`.

## 4. Migração Onda 1 (Educação Básica 2026)

```bash
# Dry-run (não altera o banco)
npx tsx scripts/etl_onda1_educacao_basica.ts --dry-run

# Carga real (somente após revisar relatório e aprovar RLS)
npx tsx scripts/etl_onda1_educacao_basica.ts --apply --confirm-onda1
```

Consulte detalhes em [MIGRACAO_ONDA1_EDUCACAO_BASICA.md](./MIGRACAO_ONDA1_EDUCACAO_BASICA.md).

## 5. Proteções Ativas em Produção (Ondas 1, 2 e 3)
- **Account Takeover & Auth:** vínculo de CPF existente no `/signup` exige e-mail idêntico ao cadastrado na secretaria; senha mínima de 8 caracteres; timeout de inatividade de 5 minutos validado também em `requireUser()`; Open Redirect bloqueado em `/auth/callback`.
- **RBAC, Anti-IDOR & LGPD:** projeção explícita em `getPessoaById` (nunca expõe `senhaPortalHash`/salário/banco/PIX fora de Admin/RH); vínculo em `turma_docente` exigido no Diário e no AEE para professores; Zod estrito contra mass assignment no prontuário AEE; portais derivam `turmaId` da matrícula real e bloqueiam contas inativas/suspensas.
- **Documentos Imutáveis & Validador Público:** `documento_gerado` congela `payload_snapshot` (JSONB) com `HMAC-SHA256` v2 + nonce + revogação com justificativa + consulta pública mascarada em `/validar/[hash]`.
- **Trilha de Auditoria Pericial:** `audit_log` `append-only` garantido por trigger PostgreSQL `trg_audit_log_append_only`, hash chain `HMAC-SHA256`, redação automática de PII/segredos e painel administrativo em `/configuracoes?tab=auditoria`.
- **Defesa de Borda & Multi-Unidade:** `Content-Security-Policy` (CSP) + `Cross-Origin-Opener-Policy` + HSTS/XFO/nosniff em `next.config.ts`; validação `assertSameOrigin` em `/api/*`; `rateLimitDistributed` em PostgreSQL (`rate_limit_bucket`); `withIdempotency` escopado por `unidadeId + userId`; `route-policy.ts` e `getActiveUnidadeId` sensíveis à unidade ativa.
- **Simuladores/endpoints dev:** `/api/alunos-dev` retorna `403` fora de `NODE_ENV=development` e exige `isAdmin` mesmo em dev (CPF mascarado).
