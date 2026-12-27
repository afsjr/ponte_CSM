---
name: csm-novo-modulo
description: >-
  Use ao criar ou expandir módulos, abas, formulários ou Server Actions no sistema
  Secretaria CSM (Educação Básica / Gestão Escolar), garantindo aderência a multi-unidade,
  migrações seguras, RLS, RBAC, Assistente Flutuante, regras pedagógicas e testes.
---

# CSM — Checklist de Novo Módulo / Evolução

Siga esta sequência na ordem para evitar regressões entre banco, segurança, UI e Assistente Flutuante.

## 1. Banco de Dados (`src/db/schema.ts`)
- Leia `src/db/schema.ts` antes de editar; não altere tabelas existentes fora do escopo.
- Toda tabela operacional deve incluir `unidadeId` (`unidade_id NOT NULL`) e índice composto começando por `unidade_id`.
- Respeite a regra de retenção: **nenhum** soft-delete ou hard-delete automático.

## 2. Migração Segura
- **NUNCA** rode `drizzle-kit push`.
- Execute:
  1. `npx drizzle-kit generate`
  2. `npx tsx scripts/migrate.ts` (com `DATABASE_URL` exportado)

## 3. Row Level Security (`scripts/setup_rls.ts`)
- Adicione todas as novas tabelas ao array `tables` em `scripts/setup_rls.ts` (*deny-by-default*).
- Adicione política `SELECT` restrita apenas se o Portal do Aluno/Responsável consultar a tabela diretamente via Supabase client.
- Execute `npx tsx scripts/setup_rls.ts` e valide com `npx tsx scripts/test_rls.ts`.

## 4. RBAC & Blindagem de Rotas
- Atualize `src/lib/auth/rbac.ts` (e `src/lib/auth/guards.ts`) se houver nova permissão granular.
- Se for um **novo módulo** em `src/app/(dashboard)/<modulo>/` (ou portal):
  1. Registre em `DASHBOARD_MODULE_PERMISSIONS` em `src/lib/auth/route-policy.ts`.
  2. Crie `src/app/(dashboard)/<modulo>/layout.tsx` chamando `assertDashboardModuleAccess('<modulo>')` (ou `assertPortalRouteAccess`).
  3. Adicione card em `src/app/(dashboard)/page.tsx` condicionado à permissão.
  4. Atualize `src/lib/auth/route-policy.test.ts` se necessário (ele falhará automaticamente se faltar registro ou `layout.tsx`).

## 5. Server Actions (`src/actions/<modulo>.ts`)
- Primeira linha de toda ação: `const { user, permissions, unidadeId } = await requirePermission('...')` (ou `requireUser` / `requirePortalAccess`).
- Filtre **todas** as leituras e escritas por `unidadeId` obtido do servidor.
- Sanitize inputs com `src/lib/security/sanitize.ts` (incluindo `sanitizeSearchTerm` em buscas `LIKE/ILIKE`).
- Envolva mutações críticas com `withIdempotency` (`src/lib/security/idempotency.ts`).
- Registre `audit_log` em mutações sensíveis e inativações manuais.
- Chame `invalidateUserPermissionsCache` se alterar papel ou situação de usuário.

## 6. Interface (`src/app/(dashboard)/<modulo>/`)
- `page.tsx` como Server Component enxuto.
- Abas e modais pesados carregados com `next/dynamic` (mantenha o bundle inicial leve).
- Esconda botões/abas de gestão para perfis de consulta (lembrando que o bloqueio real está nas Server Actions).
- Marque controles de navegação/ação não imprimíveis com `print:hidden`.
- Se tocar notas, frequência, boletim ou histórico: valide arredondamento `0.5`, recuperação `(média + rec) / 2`, frequência `>= 75%`, média oficial só com `obrigatoria && compoeMedia && tipoBase === 'basica'`, histórico consolidado automaticamente e vigência EB `30/12`.

## 7. Assistente Flutuante
- Atualize `src/lib/assistente/campos-guia.ts` com os novos formulários/campos e permissões exatas.
- Atualize `src/lib/assistente/conhecimento.ts` se houver novo procedimento ou intenção de perfil (preservando regra *deny-wins* e `ACESSO NEGADO A ESSE PERFIL DE USUÁRIO`).
- Garanta que nenhum campo proibido (`senhaPortalHash`, salário, dados bancários, `chavePix`) seja exposto e que CPF seja mascarado.

## 8. Testes, Verificação & Ledger
- Crie/atualize testes Vitest cobrindo lógica de domínio e casos **negativos** de RBAC.
- Execute:
  - `npx tsc --noEmit`
  - `npx vitest run`
  - `npx tsx scripts/test_rls.ts` (quando houver mudança de banco/RLS)
- Registre novo bloco *append-only* em `PROJECT_STATE.md`.
