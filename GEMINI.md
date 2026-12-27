# Diretrizes Permanentes — Secretaria CSM (Educação Básica)

Regras sempre ativas para este repositório. Em caso de dúvida ou histórico detalhado, consulte `PROJECT_STATE.md`.

## Stack & Ambiente
- **Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Supabase (PostgreSQL 17 + Auth + Storage), Drizzle ORM (`src/db/schema.ts`).
- **Dev:** `npm run dev` usa `--webpack` (`dev:turbo` é opcional).
- **Pooler Supabase:** porta `6543` com `prepare: false`, `ssl: 'require'` e `max: 5` em `src/db/index.ts`.

## Banco de Dados & Migrações
- **NUNCA** execute `drizzle-kit push` (quebra ao ler `CHECK` constraints do Supabase).
- Fluxo obrigatório ao alterar `src/db/schema.ts`:
  1. `npx drizzle-kit generate` (gera SQL em `supabase/migrations/`).
  2. `npx tsx scripts/migrate.ts` (com `DATABASE_URL` no ambiente).
  3. Atualizar e executar `npx tsx scripts/setup_rls.ts`.
  4. Validar com `npx tsx scripts/test_rls.ts`.
- Mantenha migrações idempotentes e nunca altere `auth.users` / `auth.identities` via SQL direto (use `createAdminClient()` / GoTrue Admin API).

## Multi-Unidade, RBAC & Segurança
- **Multi-unidade:** toda tabela operacional deve ter `unidade_id NOT NULL` e índice composto começando por `unidade_id`.
- **RLS *deny-by-default*:** toda tabela pública em `src/db/schema.ts` deve estar listada em `scripts/setup_rls.ts` com `ENABLE ROW LEVEL SECURITY` e sem políticas permissivas `USING (true)` / `WITH CHECK (true)`.
- **Server Actions:** toda mutação deve:
  - Validar sessão e permissão (`requirePermission`, `requireUser` ou `requirePortalAccess`) **antes** de acessar o banco.
  - Propagar e filtrar por `unidadeId` obtido no servidor (nunca confiado do cliente).
  - Sanitizar entradas com `src/lib/security/sanitize.ts` (incluindo `sanitizeSearchTerm` para `LIKE/ILIKE`).
  - Usar `withIdempotency` (`src/lib/security/idempotency.ts`) em operações críticas.
  - Gravar `audit_log` nas mutações sensíveis e inativações; chamar `invalidateUserPermissionsCache` ao alterar papel ou situação.
- **Blindagem de Rotas:** todo módulo em `src/app/(dashboard)/<modulo>/` ou `src/app/(portal)/<portal>/` deve estar registrado em `src/lib/auth/route-policy.ts` e possuir `layout.tsx` chamando `assertDashboardModuleAccess` ou `assertPortalRouteAccess`.
- **Retenção de Dados:** é proibido implementar soft-delete ou hard-delete automático. Inativações/exclusões são manuais, auditadas em `audit_log` e precedidas de exportação quando aplicável.

## Regras Pedagógicas Inegociáveis
- **Fundamental / Técnico:** notas numéricas `0–10` arredondadas no `0.5` mais próximo.
- **Recuperação:** `(Média Anterior + Nota Recuperação) / 2`.
- **Educação Infantil:** avaliação conceitual (rubricas e habilidades).
- **Frequência mínima:** aprovação exige `>= 75%` de presença.
- **Média geral e resultado oficial:** consideram exclusivamente disciplinas com `obrigatoria && compoeMedia && tipoBase === 'basica'`. Complementares permanecem visíveis no boletim/histórico sem alterar média nem resultado.
- **Histórico Escolar:** fonte única da verdade — consolidado automaticamente a partir dos lançamentos pedagógicos para alunos internos (não duplicar nem digitar manualmente).
- **Vigência EB:** contratos da Educação Básica encerram em `30/12` do ano letivo.

## Segurança de IA & Assistente Flutuante
- Sanitize entradas com `sanitizeText` / `sanitizeForPrompt`, separe instruções de dados e **nunca** execute SQL ou código gerado dinamicamente por input do usuário ou LLM.
- Mantenha regra *deny-wins* no Assistente (`ACESSO NEGADO A ESSE PERFIL DE USUÁRIO`) e nunca exponha `senhaPortalHash`, salários, dados bancários ou `chavePix`. CPF sempre mascarado.
- Ao criar ou alterar formulários, campos, permissões ou rotas, atualize `src/lib/assistente/campos-guia.ts` e `src/lib/assistente/conhecimento.ts`.

## Validação & Registro de Progresso
- Antes de encerrar entregas relevantes, rode `npx tsc --noEmit` e `npx vitest run` (e `npx tsx scripts/test_rls.ts` quando houver mudança de banco/RLS).
- Registre um novo bloco *append-only* em `PROJECT_STATE.md` ao concluir marcos ou features.

## Roteamento Automático de Skills & Agentes
- **Criar ou expandir módulos, abas, formulários ou Server Actions na CSM:** ativar a skill `csm-novo-modulo`.
- **Planejar, auditar ou executar virada de ano letivo (ex.: `2026 → 2027`):** ativar a skill `csm-virada-ano-letivo`.
- **Criar ou evoluir o Assistente Flutuante** (conhecimento local, consulta do próprio perfil ou guia de campos): ativar a skill `assistente-local-rbac`.
- **Revisar/auditar segurança, RBAC, RLS, isolamento multi-unidade, PII ou prontidão pré-deploy:** ativar a skill `rbac-rls-auditor` (delegando ao subagente isolado somente-leitura).
- **Padrões de migração Drizzle + Supabase, multi-tenancy, blindagem de rotas ou hardening de Server Actions:** consultar a skill `nextjs-supabase-drizzle-blueprint`.
