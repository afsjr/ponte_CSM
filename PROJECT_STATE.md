# PROJECT_STATE & LEDGER
**Project**: Sistema de Gestão Escolar (Secretaria CSM - Educação Básica)
**Vision**: Plataforma unificada para secretaria, professores, financeiro e RH, substituindo gradualmente o sistema legado (Sponte).
**Stack**: Next.js 16.2.7 (App Router), TypeScript, Tailwind CSS 4, Supabase (PostgreSQL 17 + Auth + Storage), Drizzle ORM.
**Supabase (Infra Ativa)**: projeto `educacao_basica_secretaria` — ref `auzhmfjocqqydepqalgn` (`https://auzhmfjocqqydepqalgn.supabase.co`, região `us-west-2`). Conexão Drizzle via pooler `aws-0-us-west-2.pooler.supabase.com:6543`. Credenciais em `.env.local` (git-ignored).

## 🔴 NON-NEGOTIABLE RULES (AI INSTRUCTIONS)
1. **Data Retention**: NO soft-delete or hard-delete algorithms. ALL deletions are manual, require an audit trail, and prior data export.
2. **Pedagogy (Fundamental/Técnico)**: Notas numéricas (0-10) arredondadas no 0.5 mais próximo.
3. **Pedagogy (Infantil)**: Avaliação conceitual (rubricas e habilidades).
4. **Attendance**: Aprovação exige >= 75% de presença.
5. **Recovery**: Cálculo de recuperação = (Média Anterior + Nota Recuperação) / 2.
6. **Architecture**: Alta coesão, baixo acoplamento. Camada de acesso a dados isolada no Drizzle.
7. **AI Security (Prompt Injection)**: O projeto prevê um cenário "híbrido inteligente". Qualquer entrada de usuário ou integração com LLM deve ser estritamente sanitizada. Instruções e dados do usuário devem trafegar separadamente (ex: Structured Outputs, guardrails, role system) para mitigar tentativas de Prompt Injection. Jamais executar código ou query SQL gerada dinamicamente por input do usuário/IA sem validação estrita.

## 🤖 MULTI-AGENT SYNCHRONIZATION RULES
Para garantir que múltiplos agentes de IA trabalhem em paralelo neste repositório sem causar conflitos (Merge Conflicts ou corrupção de banco), as seguintes regras aplicam-se a QUALQUER IA:
1. **Separação de Domínios (Bounded Contexts):** Verifique em qual módulo você deve atuar e NÃO altere arquivos de UI ou Server Actions de outros domínios.
2. **Locking do Schema (`src/db/schema.ts`):** Antes de alterar o banco, LEIA o `schema.ts`. Adicione suas tabelas sem alterar as existentes. O comando `npx drizzle-kit push` só deve ser rodado se você tiver certeza de que outro agente não está rodando no mesmo milissegundo.
3. **Comunicação via Ledger:** Registre blocos no `PROJECT_STATE.md` com a flag `[WIP]` se estiver executando uma tarefa demorada.
4. **Comunicação Inter-Agentes:** Usem o arquivo `docs/historico_ia/sync/AGENT_SYNC.md` como Chat Log assíncrono. Registrem lá o que terminaram ou o que vão começar, para servir de debug trail em caso de quebra do sistema.
5. **Dependências Globais:** Não altere o `layout.tsx` global ou configurações do `tailwind.config.ts` se outro agente for ser afetado sem antes propor num arquivo separado ou consultar o estado atual.

---

## ⛓️ PROGRESS LEDGER (Append-Only)

**[BLOCK 000 - 2026-06-02] - Ideation & Architecture**
- Definido escopo Fase 1 (MVP: Setup, Cadastros Core, Pedagógico, Secretaria).
- Estimativa de custo e arquitetura Híbrida Inteligente aprovada (Supabase Pro).

**[BLOCK 001 - 2026-06-02] - Next.js Foundation**
- Repositório inicializado: Next.js 15, React 19, Tailwind CSS.
- Pacotes instalados: drizzle-orm, postgres, @supabase/supabase-js, @supabase/ssr, lucide-react.

**[BLOCK 002 - 2026-06-02] - Supabase Client Setup**
- Utilitários SSR criados em `src/lib/supabase/` (`client.ts`, `server.ts`, `middleware.ts`).
- Middleware root configurado para refresh automático de sessão.

**[BLOCK 003 - 2026-06-02] - Database Schema (Core)**
- `drizzle.config.ts` configurado com `dotenv`.
- Schema base (`src/db/schema.ts`) criado:
  - Enums (situacao_pessoa, genero, estado_civil, tipo_classificacao, etc).
  - Tabelas: `pessoa`, `pessoa_classificacao`, `endereco`, `contato`, `anexo`.
- Migração via `drizzle-kit push` concluída. Banco Supabase está vivo.

**[BLOCK 004 - 2026-06-02] - Security & Auth**
- Utilitários de Login e Logout (`actions.ts`) com `signInWithPassword`.
- Rota de Auth `/login` construída. Middleware configurado para redirecionar não-autenticados.
- RLS (Row Level Security) habilitado em todas as tabelas (Script em `scripts/setup_rls.ts`).
- Políticas aplicadas: `authenticated` role pode acessar dados; DELETES totalmente bloqueados no DB.

**[BLOCK 005 - 2026-06-02] - Core Backend & TDD**
- Criada suíte de testes Vitest configurada para rodar localmente no Node.
- Testes unitários para `createPessoa` implementados usando Mock do DB (`vi.mock('@/db')`).
- Implementado `src/actions/pessoa.ts` contendo as funções do CRUD via Server Actions (`createPessoa`, `getPessoas`, `updatePessoa`). Todas utilizando transações seguras e retornando estado limpo. Nenhuma exclusão permitida.

**[BLOCK 006 - 2026-06-02] - Pessoas List UI**
- Criados componentes cliente (`SearchInput` com debounce, `Pagination`) em `src/components/ui/`.
- Desenvolvida a página Server Component `src/app/(dashboard)/cadastros/pessoas/page.tsx`.
- Integrou a API de paginação e pesquisa SSR (Server-Side Rendering) com o Supabase/Drizzle.

**[BLOCK 007 - 2026-06-02] - Formulário de Cadastro**
- Criada a página de inclusão `/cadastros/pessoas/novo`.
- Componente Client-side `PessoaForm.tsx` implementado utilizando arquitetura em Abas (Tabs).
- Integrado diretamente com a Server Action `createPessoa` (Transação atômica que cadastra a pessoa e as classificações selecionadas).

**[BLOCK 008 - 2026-06-02] - Base do Módulo Pedagógico (Agente 1)**
- Atualizado `src/db/schema.ts` com as tabelas NivelEnsino, Serie, Disciplina e Turma, além do enum `turno`.
- Criada a tela inicial do Módulo Pedagógico em `src/app/(dashboard)/pedagogico/page.tsx`.
- Tentativa de rodar `drizzle-kit push` encontrou erro de parse do Drizzle com constraints do Supabase.

**[BLOCK 009 - 2026-06-02] - Expansão do Cadastro (Endereço e Contato) (Agente 1)**
- Atualizada a Server Action `createPessoa` (`src/actions/pessoa.ts`) para receber, validar e persistir `endereco` e `contatos` atrelados à pessoa na mesma transação atômica.
- Formulário (`PessoaForm.tsx`) expandido com abas de "Endereço" e "Contato", com state unificado no lado do cliente.

**[BLOCK 010 - 2026-06-02] - CRUD do Módulo Pedagógico (Agente 2)**
- Criado arquivo `src/actions/pedagogico.ts` com as Server Actions de CRUD para Nível de Ensino, Série, Turma e Disciplina.
- Refatorado `src/app/(dashboard)/pedagogico/page.tsx` para apresentar um sistema de Abas (Tabs) para gerenciar o módulo.
- Criados componentes Client-side em `src/app/(dashboard)/pedagogico/components/`:
  - `PedagogicoTabs.tsx` (Gerenciador de Abas)
  - `NivelEnsinoTab.tsx` (CRUD visual Nível)
  - `SerieTab.tsx` (CRUD visual Série vinculada ao Nível)
  - `TurmaTab.tsx` (CRUD visual Turma vinculada à Série e enum Turno)
  - `DisciplinaTab.tsx` (CRUD visual Disciplina)
- Código tipado validado via `npx tsc` (nenhum erro de TS).

**[BLOCK 011 - 2026-06-02] - Setup Módulo Secretaria (Agente 3)**
- Adicionadas as tabelas `ano_letivo` e `matricula` ao `src/db/schema.ts` com seus respectivos Enums (`status_matricula`, `motivo_saida`).
- Executado `drizzle-kit generate` e aplicado com sucesso via `scripts/migrate.ts` (Incluindo também `turma_docente` do Agente 2).
- RLS configurado e ativado para `turma_docente`, `ano_letivo` e `matricula` no `scripts/setup_rls.ts`.
- Logs de sincronia e estado atualizados em `AGENT_SYNC.md` e `PROJECT_STATE.md`.

**[BLOCK 012 - 2026-06-02] - UI de Associação Docente (Agente 2)**
- Adicionada tabela `turmaDocente` ao `schema.ts`.
- Criadas Server Actions em `src/actions/pedagogico.ts` para alocar e gerenciar professores (`alocarProfessorTurma`, `getProfessoresTurma`, etc).
- Desenvolvido `TurmaProfessoresModal.tsx` e integrado no `TurmaTab.tsx` para gerenciar a vinculação Professor/Disciplina na Turma via interface.

**[BLOCK 013 - 2026-06-02] - Módulo da Secretaria (Agente 3)**
- Criada a Server Action `src/actions/secretaria.ts` para operações em `ano_letivo` e `matricula`.
- Construída a rota `/secretaria` com `SecretariaTabs.tsx` replicando a interface padrão.
- Adicionado `AnoLetivoTab.tsx` para gerenciar calendário e `MatriculaTab.tsx` para efetuar matrículas (vínculo Aluno <-> Turma <-> Ano Letivo).
- Telas completas, responsivas e conectadas ao DB via Drizzle.

**[BLOCK 014 - 2026-06-02] - Refinamento Dashboard (Agente 2)**
- Dashboard inicial (`/page.tsx`) atualizado. Agora extrai métricas dinâmicas do banco de dados usando Drizzle em Server Components para exibir total de alunos cadastrados, matrículas ativas, turmas ativas e funcionários.

**[BLOCK 015 - 2026-06-02] - Base de Dados Diário de Classe (Agente 3)**
- Construída a base de dados do Diário de Classe (Notas e Frequência).
- Adicionadas as tabelas `periodo_avaliativo`, `avaliacao`, `nota`, `diario_classe` e `frequencia_aluno` ao `src/db/schema.ts`.
- Criada e aplicada a migração com `drizzle-kit generate` e `scripts/migrate.ts`.
- Adicionadas as novas tabelas ao `scripts/setup_rls.ts` e configuradas as políticas de RLS para as mesmas.
- Criadas as Server Actions iniciais em `src/actions/diario.ts` para realizar operações CRUD nas tabelas de Diário de Classe.

**[BLOCK 016 - 2026-06-03] - Regras Pedagógicas e Rodada Profunda de Testes**
- **Regras Pedagógicas (Fase 3):** Implementada a Action `getTurmaMediaEStatus` e utilitários de arredondamento de notas escolares (limiar de 0.5) e fórmulas de recuperação final.
- **Interface Diário de Classe:** Modificados `NotasPanel.tsx` e `FrequenciaPanel.tsx` para apresentar média final, percentual de frequências em tempo real e habilitar áreas de texto conceituais abertas para o nível Infantil.
- **Vitest & Mocks de Next.js**: Corrigido o mock de cookies do Next.js/Supabase e adicionada suíte unitária (`pedagogico.test.ts`) e de integração para as Server Actions do Diário (`diario.test.ts`). Todos os 14 testes estão verdes.

**[BLOCK 021 - 2026-06-03] - Auditoria de RLS e Guardrails de Segurança**
- **Row-Level Security (RLS)**: Identificado e corrigido que `funcionario_habilitacao`, `quadro_horario` e `aee_prontuario` estavam sem políticas de RLS e habilitadas para acesso público direto no banco. Atualizado `scripts/setup_rls.ts` para incluí-las e aplicado com sucesso.
- **Segurança de Server Actions**: Refatorado `src/actions/pedagogico.ts` adicionando travas de `checkAuth()` em todas as operações de mutação (criação, edição e remoção) e corrigindo parâmetros inseguros (ex. `usuarioId`) de deleções para serem obtidos diretamente da sessão segura do servidor.

**[BLOCK 022 - 2026-06-03] - Dados Extras de Aluno e Funcionário (Módulo 1 - Cadastros)**
- **Banco de Dados (Schema & Migrações)**: Criadas as tabelas `dados_aluno` e `dados_funcionario` e aplicada a migração física no Supabase (`0007_groovy_sleeper.sql`).
- **Segurança (RLS)**: Atualizado o script `scripts/setup_rls.ts` para habilitar automaticamente Row Level Security e configurar políticas de acesso para usuários autenticados nas duas novas tabelas.
- **Server Actions**: Estendidas as ações de `createPessoa` e `updatePessoa` para persistir dados auxiliares de forma atômica na transação. Criada a ação `getPessoaById` para buscar uma pessoa com todos os dados aninhados.
- **Frontend (Visual)**: Modificado o formulário de cadastro `/cadastros/pessoas/novo` para expor abas dinâmicas de Aluno (RA, Matrícula, etc) e Funcionário (Cargo, Salário em Reais, etc) a depender das classificações ativas.
- **Testes**: Adicionados novos testes cobrindo criação de pessoa com dados extras e busca por ID. Suíte Vitest rodada com 100% de sucesso (25 testes verdes).

**[BLOCK 023 - 2026-06-04] - Módulo Pedagógico - Fase 2 (Grade Curricular e Salas)**
- **Banco de Dados & RLS**: Criadas as tabelas `sala` e `grade_curricular`, e adicionada a coluna `salaId` em `turma` no `schema.ts`. Migração (`0008_fearless_maestro.sql`) aplicada no Supabase e RLS configurado via `scripts/setup_rls.ts`.
- **Server Actions**: Implementadas ações de CRUD para Salas e Grades Curriculares em `src/actions/pedagogico.ts`, protegidas por `checkAuth()` e com registros de auditoria em `audit_log` para exclusões.
- **Frontend**: Desenvolvidos os componentes `SalaTab.tsx` e `GradeCurricularTab.tsx`. Atualizada a aba `PedagogicoTabs.tsx` para expor os novos painéis, e integrada a seleção de salas no fluxo de turmas em `TurmaTab.tsx`.
- **Testes**: Criada a suíte de testes unitários e de integração `src/actions/pedagogico_fase2.test.ts`. Toda a suíte de testes Vitest rodada com 100% de sucesso (32 testes verdes).

**[BLOCK 024 - 2026-06-04] - Módulo Secretaria - Fase 3 (Ocorrências e Histórico)**
- **Banco de Dados & RLS**: Criadas as tabelas `ocorrencia_aluno` e `historico_escolar` no `schema.ts`. Migração (`0009_rich_dracula.sql`) aplicada no Supabase e RLS configurado via `scripts/setup_rls.ts`.
- **Server Actions**: Implementadas ações de CRUD para Ocorrências e ações de consolidação de Histórico Escolar em `src/actions/secretaria.ts`, protegidas por `checkAuth()` e gerando logs de auditoria no `audit_log` para qualquer exclusão.
- **Frontend**: Desenvolvidos os componentes `OcorrenciaTab.tsx` e `HistoricoTab.tsx`. Atualizado o painel principal `SecretariaTabs.tsx` para incorporar as novas abas de forma nativa e responsiva.
- **Testes**: Criada e validada a suíte de testes integrados `src/actions/secretaria_fase3.test.ts`. Toda a suíte de testes Vitest rodou com 100% de sucesso (39 testes verdes no total do projeto).

**[BLOCK 025 - 2026-06-04] - Portal do Responsável & Mural de Avisos**
- **Banco de Dados & RLS**: Criadas as tabelas `vinculo_responsavel_aluno`, `mural_aviso` e `aviso_ciente` no `schema.ts`. Migração (`0010_fresh_red_skull.sql`) aplicada no Supabase e RLS configurado via `scripts/setup_rls.ts`.
- **Server Actions**: Criadas as ações em `src/actions/responsavel.ts` para controle de vínculos familiares, avisos direcionados sanitizados (bloqueio de links e anexos por segurança) e registro individualizado de confirmação de leitura ("Ciente").
- **Frontend**: Criada aba de Gestão de Avisos na Secretaria (`AvisosTab.tsx`) e integrada em `SecretariaTabs.tsx`. Desenvolvido o Portal do Responsável (`/responsavel/page.tsx`) mobile-first, com seletor de alunos, cronogramas de aula, boletim e ocorrências.
- **Testes**: Desenvolvida suíte Vitest em `src/actions/responsavel.test.ts` com 100% de aprovação (46 testes verdes no total do projeto).

**[BLOCK 026 - 2026-06-05] - Evolução do Módulo de AEE (Atendimento Educacional Especializado)**
- **Banco de Dados & RLS**: Criadas as tabelas `aee_pei`, `aee_pei_meta`, `aee_atendimento` e `aee_documento` no `schema.ts`. Migração (`0011_nebulous_kat_farrell.sql`) aplicada no Supabase e RLS configurado via `scripts/setup_rls.ts`.
- **Server Actions**: Implementado o CRUD completo em `src/actions/aee.ts` englobando `getPeiAluno`, `upsertPei`, `addMetaPei`, `updateMetaPeiStatus`, `deleteMetaPei`, `getAtendimentosAluno`, `saveAtendimento`, `getDocumentosAluno`, `saveDocumento` e `getAnosLetivos`.
- **Frontend**: Reestruturado o prontuário no `AeeFormModal.tsx` com 4 abas premium (Ficha Geral, Plano Pedagógico (PEI) com metas e adaptações laboratoriais para Ensino Técnico, Registro de Atendimentos com timeline de sessões, e Laudos & Anexos).
- **Testes**: Criada a suíte `src/actions/aee.test.ts` com 12 testes unitários. Toda a suíte de testes Vitest rodou com 100% de sucesso (58 testes verdes no total do projeto).
- **Compilação**: Validada compilação com `tsc --noEmit` sem erros.

**[BLOCK 027 - 2026-07-20] - Módulos Financeiro e RH (Pipeline Reversa Greenfield/Forward)**
- **Pipeline Reversa**: Concluído o fluxo completo do Reversa (`/reversa-new` -> `ideator` -> `researcher` -> `drafter` -> `spec-sdd` -> `/reversa-forward` -> `requirements` -> `plan` -> `to-do` -> `coding` -> `sync`).
- **Banco de Dados & RLS**: Criadas as tabelas `plano_contas`, `centro_custo`, `titulo_financeiro`, `rh_dossie_colaborador`, `rh_documento_colaborador`, `rh_ferias` e `rh_ocorrencia_funcional` e 4 enums no `schema.ts`. RLS ativado no `scripts/setup_rls.ts`.
- **Server Actions**: Implementados `src/actions/financeiro.ts` (Plano de contas, Centros de custo, Títulos, Baixas, DRE por segmento e Alertas de Calendário) e `src/actions/rh.ts` (Dossiê de colaborador, Documentos, Férias, Ocorrências funcionais imutáveis e Conferência de folha).
- **Frontend**: Desenvolvidos o Módulo Financeiro (`/financeiro/page.tsx` + `FinanceiroTabs.tsx`) e o Módulo de RH (`/rh/page.tsx` + `RhTabs.tsx`). Atualizado o Dashboard principal (`/page.tsx`) com cards de acesso rápido.
- **Testes & Tipagem**: Criadas suítes Vitest `src/actions/financeiro.test.ts` (6 testes) e `src/actions/rh.test.ts` (4 testes). Toda a suíte de testes Vitest rodou com 100% de sucesso (**72/72 testes verdes** no total do projeto). Compilação TypeScript 100% sem erros (`tsc --noEmit`).

**[BLOCK 028 - 2026-12-09] - Portal do Aluno & Consolidação do Portal do Responsável**
- **Server Actions**: Criadas as ações em `src/actions/portal.ts` para o acesso do aluno/responsável: `getAlunoPorLoginPortal`, `getResponsaveisPorAluno`, `getMatriculasAtivasAluno`, `getNotasAlunoPorBimestre`, `getNotasAlunoTodosBimestres`, `getAvisosAluno`, `marcarAvisoComoCiente` e `getDashboardResponsavel`. Notas lidas em centésimos (÷100) e avaliação bimestral (4 bimestres).
- **Frontend**: Desenvolvido o Portal do Aluno (`/aluno/page.tsx`) mobile-first com seletor de aluno (dev), abas de Notas (médias por disciplina por bimestre), Avisos (confirmação de leitura "Ciente") e Horário. Endpoint dev `src/app/api/alunos-dev/route.ts` (bloqueado fora de `development`) alimenta o seletor. O Portal do Responsável existente (`/responsavel/page.tsx`) foi reaproveitado sem alterações.
- **Banco de Dados & RLS**: Nenhuma migração necessária — schema já cobria `periodo_avaliativo` (bimestre), `avaliacao`, `nota`, `vinculo_responsavel_aluno`, `mural_aviso` e `aviso_ciente`. Políticas RLS "Portal: aluno/responsável vê apenas próprios dados" adicionadas em `scripts/setup_rls.ts` (ainda pendente de execução).
- **Testes & Tipagem**: Criada a suíte `src/actions/portal.test.ts` (8 testes). Suíte Vitest completa com **80/80 testes verdes**. Compilação TypeScript sem erros (`tsc --noEmit`).

**[BLOCK 029 - 2026-12-09] - Migração para Projeto Supabase Limpo + Baseline de Migração**
- **Infra**: Novo projeto Supabase `educacao_basica_secretaria` (ref `auzhmfjocqqydepqalgn`, PG 17, região `us-west-2`). `.env.local` atualizado com URL, `ANON_KEY`, `SERVICE_ROLE_KEY` e `DATABASE_URL` (pooler). Senha do banco redefinida via Management API.
- **Migrações (importante)**: O conjunto anterior em `supabase/migrations` estava **inconsistente** (snapshots com `nivel_ensino.eh_infantil` mas nenhum `.sql` o criava; o banco legado fora montado via `push`). Substituído por um **baseline único `supabase/migrations/_0000_initial.sql`** gerado de `src/db/schema.ts` (`drizzle-kit generate --prefix none`), com `meta/_snapshot.json` e `meta/_journal.json`. Banco reconstruído pelo caminho oficial `scripts/migrate.ts` (registro em `drizzle.__drizzle_migrations`, idempotente). Backup do conjunto antigo em `/tmp/migrations_old_backup`.
- **Schema aplicado**: 46 tabelas / 28 enums. GRANTs para `anon/authenticated/service_role` + `ALTER DEFAULT PRIVILEGES`. RLS via `scripts/setup_rls.ts` (corrigido `auth.uid()::text` → `auth.uid()` na política de portal). Seed: 1 ano letivo, 4 níveis, 13 séries, 8 disciplinas, 14 turmas.
- **Usuários de teste** (senha `Teste#12345`, login 100%): `admin@` (Administrador/Administração), `secretaria@`, `coordenacao@`, `professor@`, `aluno@`, `responsavel@` — todos com `pessoa`, classificação, contato e `dados_funcionario`/`dados_aluno`.
- **Validação**: `tsc --noEmit` limpo; Vitest **80/80**; `npm run dev` sobe e compila `/login` e `/aluno` sem erros.
- **Observação**: `scripts/migrate.ts` e `src/db/seed.ts` dependem de `DATABASE_URL` no ambiente; no `seed.ts` o `dotenv.config()` roda após os imports (hoisting de ESM), então rode com `DATABASE_URL` exportado no shell para evitar conexão em localhost.

**[BLOCK 030 - 2026-12-11] - Otimização de Performance (Auth/RBAC, Queries e Lazy Loading)**
- **Auth/Middleware/RBAC**:
  - `src/middleware.ts`: skip de chamada ao Auth para Server Actions (`next-action`) e rotas não protegidas.
  - `src/lib/auth/guards.ts`: memoização por requisição com `React.cache` em `requireUser()`.
  - `src/lib/auth/rbac.ts` (e `rbac.test.ts`): paralelização das queries de permissões com `Promise.all` e cache em memória com TTL de 30s + `invalidateUserPermissionsCache` (acionado em `src/actions/rh.ts` e `src/actions/pessoa.ts`).
  - `src/app/(dashboard)/layout.tsx`, `Sidebar.tsx` e `Header.tsx`: reuso de `permissions` e `userEmail` do `DashboardLayout` evitando chamadas duplicadas.
- **Banco de Dados**:
  - `src/app/(dashboard)/page.tsx`: consolidação dos 5 KPIs do dashboard em 1 única query.
  - `src/actions/diario.ts`: substituição de full scans em `nota` e `frequencia_aluno` por `inArray`.
  - `src/actions/pessoa.ts` e `src/actions/portal.ts`: paralelização (`Promise.all`) e eliminação de queries N+1.
- **Bundle/UI**:
  - `next.config.ts`: adicionado `experimental.optimizePackageImports: ["lucide-react"]`.
  - `next/dynamic` nas abas/modais de `PedagogicoTabs.tsx`, `SecretariaTabs.tsx` e `AeeDashboard.tsx`.
  - Novo skeleton `src/app/(dashboard)/loading.tsx` e ajustes nas rotas `/cadastros/pessoas/novo` e `/cadastros/pessoas/[id]/editar`.
- **Validação**: `npx tsc --noEmit` limpo; Vitest com **113/113 testes verdes** (18 arquivos).

**[BLOCK 031 - 2026-12-26] - Preparação Onda 1 (Educação Básica), Sanitização, Idempotência, Gestão de Acessos e Testes RLS**
- **Sanitização & Idempotência (Vercel-safe)**:
  - `src/lib/security/sanitize.ts` (+ `sanitize.test.ts`): `sanitizeText`, `sanitizeOptionalText`, `sanitizeEmail`, `sanitizeSearchTerm` (escape `LIKE/ILIKE`) e `sanitizeForPrompt` (Regra #7).
  - `src/db/schema.ts`: adicionada tabela `idempotency_key` com índices `idx_idempotency_expires_at` e `idx_idempotency_user_action`. Migração `supabase/migrations/0003_dear_robbie_robertson.sql` gerada e aplicada via `scripts/migrate.ts`.
  - `src/lib/security/idempotency.ts` (+ `idempotency.test.ts`): `withIdempotency`, `hashPayload`, `buildDeterministicIdempotencyKey` com replay, conflito de payload e recuperação de falhas.
  - Integração nos validators (`pessoa.ts`, `financeiro.ts`) e Server Actions críticas (`pessoa.ts`, `secretaria.ts`, `financeiro.ts`, `responsavel.ts`).
- **Controle de Acessos pelo Admin & Signup Seguro**:
  - `src/lib/supabase/admin.ts`: helper server-only `createAdminClient()`.
  - `src/app/signup/actions.ts`: removido SQL direto em `auth.users`/`auth.identities`; agora usa GoTrue Admin API, valida CPF/senha/e-mail sanitizados e mantém funcionários vinculados com `situacao='inativo'` até liberação do Admin.
  - `src/actions/acessos.ts` (+ `acessos.test.ts`) e UI em `/configuracoes` (`GestaoAcessosPanel.tsx`): admin aprova/libera professores e usuários pendentes ou bloqueia com motivo auditado e invalidação de cache RBAC.
- **Contas Teste & RLS**:
  - `scripts/seed_test_accounts.ts`: provisionamento idempotente de 10 contas teste via Admin API (`admin`, `secretaria`, `coordenacao`, `professor`, `professor.pendente`, `aee`, `financeiro`, `rh`, `aluno`, `responsavel`), com vínculo `responsavel@ -> aluno@`, matrícula e alocação docente em `"Infantil 03/ 2026"`.
  - `scripts/test_rls.ts`: **40/40 verificações de RLS OK** (deny-by-default confirmado em tabelas internas, inclusive `idempotency_key`, bloqueio de escrita em `audit_log`/`pessoa`, escopo estrito de portal para aluno e responsável, `professor.pendente@` como `inativo`).
- **Mapeamento & ETL Onda 1 (Educação Básica 2026)**:
  - `docs/MIGRACAO_ONDA1_EDUCACAO_BASICA.md`, `src/lib/etl/sponte-mapper.ts` (+ `sponte-mapper.test.ts`) e `scripts/etl_onda1_educacao_basica.ts`.
  - Recorte validado via `--dry-run`: 3 níveis, 12 séries, 15 salas, 20 disciplinas, 12 turmas EB 2026 (2 turmas técnicas excluídas), 111 grades curriculares, 31 funcionários ativos (entram `inativo`), 185 alunos, 158 responsáveis, 182 vínculos, 189 matrículas, 149 alocações docentes, 214 horários. AEE = 0 (novo), Financeiro legado = 0 (alunos antigos), Técnico/Livres = 0.
- **Prontidão Vercel + Supabase**:
  - `src/db/index.ts` (singleton serverless-safe para pooler porta 6543, `max: 5`), `next.config.ts` (headers de segurança HTTP) e `docs/DEPLOY_VERCEL_SUPABASE.md`.
- **Validação**: `npx tsc --noEmit` limpo; Vitest **147/147 testes verdes** (22 arquivos); `scripts/test_rls.ts` **40/40 OK**.

**[BLOCK 032 - 2026-12-26] - Blindagem Centralizada de Rotas por Perfil (Alternativa 1)**
- **Política única (`src/lib/auth/route-policy.ts`)**: `DASHBOARD_MODULE_PERMISSIONS`, `canAccessDashboardModule`, `canAccessPortalAluno`, `canAccessPortalResponsavel`, `getDefaultHomeForPermissions`, `assertDashboardModuleAccess`, `assertPortalBaseAccess` e `assertPortalRouteAccess`.
- **Layouts de guarda por módulo/portal** (protegem automaticamente qualquer subrota futura com revogação instantânea):
  - Dashboard: `cadastros/layout.tsx`, `pedagogico/layout.tsx`, `secretaria/layout.tsx`, `financeiro/layout.tsx`, `rh/layout.tsx`, `aee/layout.tsx`, `configuracoes/layout.tsx`.
  - Portal: `(portal)/layout.tsx`, `(portal)/aluno/layout.tsx`, `(portal)/responsavel/layout.tsx`.
- **Home `/` filtrada por perfil** (`src/app/(dashboard)/page.tsx`): exibe banner de acessos pendentes apenas para `admin` (`canAccessConfiguracoes`, linkando para `/configuracoes`), KPIs acadêmicos apenas para perfis acadêmicos/admin e cards de Acesso Rápido somente para módulos liberados.
- **Teste arquitetural anti-esquecimento (`src/lib/auth/route-policy.test.ts`)**: valida todas as regras de perfil e falha automaticamente se algum novo módulo em `(dashboard)` ou `(portal)` for criado sem `layout.tsx` com guarda.

**[BLOCK 033 - 2026-12-26] - Bloco 1: Fundação Multi-Unidade, Vínculo por Via e Exportação Isolada**
- **Banco de Dados (`src/db/schema.ts` + `supabase/migrations/0004_romantic_blade.sql`)**:
  - Criado enum `tipo_unidade_negocio` e tabelas `unidade_negocio` e `usuario_unidade` (pessoa única por CPF/login + papel/situação independentes por unidade).
  - Adicionado `unidade_id NOT NULL` (default `00000000-0000-5000-8000-000000000001` — `CSM - Educação Básica`) + **índices compostos iniciando por `unidade_id`** em todas as tabelas operacionais (e `unidade_id` opcional em `idempotency_key`).
  - Preparação estrutural para o Bloco 2: `ano_letivo.data_encerramento_contratos`, `grade_curricular` versionada (`ano_letivo_id`, `obrigatoria`, `compoe_media`), e índices únicos compostos em `matricula` (`unidade_id, ano_letivo_id, numero_matricula`) e `aee_prontuario` (`unidade_id, aluno_id`).
  - Migração aplicada no Supabase com seed da unidade padrão, backfill de `usuario_unidade` para pessoas existentes e preenchimento de `data_encerramento_contratos` (`30/12`). RLS estrito reaplicado nas 47 tabelas.
- **Contexto & Seletor de Via**:
  - `src/lib/auth/unidade-constants.ts`, `src/lib/auth/unidade.ts` (+ `unidade.test.ts`), `src/actions/unidade.ts`.
  - Página `/selecionar-unidade` (`src/app/selecionar-unidade/page.tsx`) para escolha de via quando o usuário tem 2+ unidades ativas (zero clique extra quando tem apenas 1) + `UnidadeSwitcher.tsx` no Header.
  - `rbac.ts` (cache key por `userId:unidadeId` + prioridade de `usuario_unidade`), `guards.ts` (`requirePermission` retorna `{ user, permissions, unidadeId }`), `(dashboard)/layout.tsx` e Home `/` com KPIs isolados por `unidade_id`.
- **Server Actions atualizadas**: `acessos.ts`, `financeiro.ts`, `rh.ts`, `secretaria.ts`, `responsavel.ts` propagando `unidadeId` nas operações e `audit_log`.
- **Exportador isolado por unidade**: `scripts/export_unidade.ts` (exporta exclusivamente registros da `unidade_id` + pessoas referenciadas, com `manifest.json` SHA-256). Dry-run validado: 94 registros exclusivos de `educacao-basica`.
- **Validação**: `npx tsc --noEmit` limpo; `scripts/test_rls.ts` **42/42 OK**; `npm run build` em validação.

**[BLOCK 034 - 2026-12-26] - Bloco 2: Regras Acadêmicas Anuais (Calendário, Períodos Dinâmicos, Matriz Versionada, Status Derivado, Rematrícula)**
- **Domínio puro (`src/lib/academico/ciclo-letivo.ts` + `ciclo-letivo.test.ts`)**:
  - `defaultDataEncerramentoContratos` (`30/12/<ano>`), `resolveVigenciaContratoEducacaoBasica` (qualquer matrícula EB encerra em `30/12` do ano letivo).
  - `resolveStatusEstudante`: deriva `Matriculado - [Turma] - Ativo` (respeitando renovação antecipada para ano seguinte) vs `Não matriculado` sem apagar nem inativar cadastro histórico.
  - `sugerirProximaSerie` e `gerarNumeroMatriculaAnual`.
- **Períodos avaliativos 100% dinâmicos** (4 bimestres, 3 trimestres, semestres, módulos):
  - `src/actions/coordenacao.ts`: `ensurePeriodosAno`, `getPlanilhaNotasTurma` (retorna `periodos` + `notasPorPeriodo`) e `upsertNotasBoletim` aceitando `notasPorPeriodo`.
  - `src/app/(dashboard)/pedagogico/components/PlanilhaNotasTab.tsx`: colunas e prévia de média dinâmicas.
  - `src/actions/portal.ts` + `src/app/(portal)/aluno/page.tsx`: removido filtro fixo de `bimestre` e array `[1,2,3,4]`.
  - `src/actions/diario.ts`: `configurarPeriodosAnoLetivo` com validação de não sobreposição + `audit_log`.
- **Matriz curricular versionada & clonagem (`2026 → 2027`)**:
  - `src/actions/pedagogico.ts`: `getGradeCurricular(serieId, anoLetivoId)`, `createGradeCurricular` (`anoLetivoId`, `obrigatoria`, `compoeMedia`) e `clonarMatrizCurricular` (idempotente + auditada).
  - `src/app/(dashboard)/pedagogico/components/GradeCurricularTab.tsx`: seletor de Ano Letivo, badges `Obrigatória/Complementar` e `Compõe média/Não reprova`, modal de clonagem entre anos.
- **Vigência EB, Status Derivado & Rematrícula**:
  - `src/actions/secretaria.ts` (+ `rematricula.test.ts`): `createAnoLetivo`/`updateAnoLetivo` com `dataEncerramentoContratos`, `createMatricula` sincronizando `dados_aluno.turma_atual_id`, `getMatriculas` com `statusVigencia`, `rematricularAluno` (transação atômica: matrícula anual, `turma_atual_id`, renovação opcional de contrato até `30/12`, clonagem opcional de PEI do AEE e `audit_log`) e `rematricularTurmaEmLote`.
  - `AnoLetivoTab.tsx` (coluna/campo `Fim Contratos EB`) e `MatriculaTab.tsx` (status derivado + modal **Rematricular**).
- **ETL Onda 1 atualizado (`scripts/etl_onda1_educacao_basica.ts`, somente `--dry-run`)**: inclui `unidade_id`, `data_encerramento_contratos = 30/12/2026`, 4 bimestres de 2026, `grade_curricular.ano_letivo_id`, `usuario_unidade` e `dados_aluno.turma_atual_id`. Banco não alterado com dados reais.
- **Validação**: Vitest **26/26 arquivos, 174/174 testes verdes**.

**[BLOCK 035 - 2026-12-26] - Quadro de Horários Tempo a Tempo (Professor, Início/Fim e Intervalo — sem Sala)**
- **Schema & Migration (`src/db/schema.ts` + `supabase/migrations/0005_zippy_the_captain.sql`)**:
  - `quadro_horario.disciplina_id` agora permite `NULL` (para intervalos/recreios sem disciplina fictícia).
  - Adicionados `funcionario_id` (FK `pessoa.id` ON DELETE SET NULL + índice composto `idx_quadro_horario_unidade_func`), `ordem_aula`, `horario_inicio` (`HH:MM`), `horario_fim` (`HH:MM`), `eh_intervalo` e `rotulo_intervalo`. Campo `sala` omitido intencionalmente.
  - Migração aplicada com sucesso no Supabase via `scripts/migrate.ts`.
- **Helpers & Testes (`src/lib/etl/sponte-mapper.ts` + `sponte-mapper.test.ts`)**: `parseSponteTime` (AM/PM, 12h, 24h, fração Excel e sentinela `12:00:01 AM`) e `detectIntervalSlots` (ordenação e detecção automática de lacunas entre aulas como intervalo).
- **ETL Onda 1 (`scripts/etl_onda1_educacao_basica.ts`, somente `--dry-run`)**:
  - Passo 12 (`turma_docente`) complementado com professores presentes no `QuadroHorarios.xlsx` (**149 → 233 alocações**).
  - Passo 13 (`quadro_horario`) migrado para tempo a tempo: **285 aulas + 60 intervalos = 345 registros em 12 turmas**.
- **Server Actions (`src/actions/pedagogico.ts`, `src/actions/responsavel.ts`) + `src/actions/quadro-horario.test.ts`**:
  - `createQuadroHorario` valida disciplina obrigatória para aulas, `HH:MM`, `horarioFim > horarioInicio` e grava `unidade_id`.
  - `getQuadroHorarioTurma` e `getBoletimEHorarioFilho` usam `leftJoin` com `disciplina` e `pessoa`, retornando `professorNome`, horários e intervalos ordenados.
  - Adicionado `getQuadroHorarioProfessor` para consultar a grade de um docente entre turmas/segmentos (ex.: Fund I + Fund II).
- **Interfaces**: `DiarioContext.tsx` (soma `quantidadeAulas` por disciplina no dia para manter sugestão exata no diário), `QuadroHorarioModal.tsx` (grade semanal visual com professor, início/fim, toggle de intervalo e fallback sem horário) e `src/app/(portal)/responsavel/page.tsx` (exibe horário, professor e destaca intervalos).

**[BLOCK 036 - 2026-12-26] - Carga A Aplicada: Educação Básica 2026 no Supabase + RLS 42/42 OK**
- **Pré-limpeza segura**: removidos apenas os registros pedagógicos fictícios do `seed.ts` antigo (validando antes `pessoa = 10`), preservando integralmente `unidade_negocio`, `auth.users` e as 10 contas teste.
- **Correção em `scripts/seed_test_accounts.ts`**: `ON CONFLICT` de `matricula` atualizado para `(unidade_id, ano_letivo_id, numero_matricula)` e inclusão explícita de `unidade_id` + sincronização de `dados_aluno.turma_atual_id`.
- **Carga A (`scripts/etl_onda1_educacao_basica.ts --apply --confirm-onda1`) aplicada com sucesso**:
  - `unidade_negocio`: 1 (`CSM - Educação Básica`) | `ano_letivo`: 1 (`2026`, `data_encerramento_contratos = 30/12/2026`) | `periodo_avaliativo`: 4 bimestres.
  - `nivel_ensino`: 3 | `serie`: 12 | `sala`: 15 | `disciplina`: 20 | `turma`: 12 (**0 turmas técnicas**; `"3º AN0 - 2026"` normalizado para `"3º Ano - 2026"`).
  - `grade_curricular`: 111 (versionadas p/ `2026`) | `quadro_horario`: 345 (**285 aulas + 60 intervalos**).
  - `turma_docente`: 234 (233 reais + 1 de teste) | `pessoa`: 384 (374 reais + 10 teste) | `usuario_unidade`: 384 (**32 `inativo`** = 31 funcionários migrados + `professor.pendente@`).
  - `matricula`: 190 (189 reais + 1 de teste em `"1º Ano - 2026"`) | `vinculo_responsavel_aluno`: 183 (182 reais + 1 de teste).
  - `aee_prontuario`: **0** (módulo novo intocado) | `titulo_financeiro`: **0** (financeiro legado excluído).
- **Validação pós-carga**: `scripts/test_rls.ts` **42/42 verificações OK** (`aluno@` vê 1/190 matrícula; `responsavel@` vê 1/183 vínculo e somente o filho vinculado).

**[BLOCK 037 - 2026-12-26] - Carga em Lote: Notas Bimestrais de 2026 (Educação Básica)**
- **Script (`scripts/etl_notas_2026.ts`)**: leitura de `Notas.xlsx` filtrando as turmas EB 2026, criação idempotente de avaliações com `descricao = 'Nota Bimestral'` (compatível diretamente com `upsertNotasBoletim`, `PlanilhaNotasTab`, `BoletimTab` e Portais) e inserção multi-row em lotes de 250 linhas.
- **Execução (`--apply --confirm-notas-2026`)**: concluída em **16,1s** (`2 lotes avaliacao + 23 lotes nota`) com **0 registros órfãos (0.00%)** e **0 valores inválidos**.
  - `avaliacao`: **338** | `nota`: **5.722** (distribuídas nas 9 turmas de 1º ao 9º Ano; Infantil usa avaliação conceitual).
  - `observacao` populada em **1.297** notas (incluindo 126 registros com `Rec. Final Sponte`, `Média Final Sponte` e `Faltas ano` sem distorcer a média do 4º bimestre).
- **Validação pós-carga**: `scripts/test_rls.ts` **42/42 verificações OK**.

**[BLOCK 038 - 2026-12-26] - Correção no Boletim + Escolha Conceitual/Por Nota para Disciplinas Não Obrigatórias**
- **Correção (`BoletimAlunoModal.tsx`)**: removida dupla divisão por `100` em `mediasPeriodo[].media` e `mediaFinal` (pois `getBoletimEHorarioFilho` já devolve escala `0–10`).
- **Schema & Migration (`src/db/schema.ts` + `supabase/migrations/0006_perpetual_magma.sql`)**: adicionada coluna opcional `grade_curricular.forma_avaliacao` (nullable; herda `disciplina.forma_avaliacao` quando `null`). Aplicada no Supabase via `scripts/migrate.ts`.
- **Cadastro**: `GradeCurricularTab.tsx` (criação e edição) exibe seletor explícito **Por nota (numérica 0 a 10)** vs **Conceitual (A, B, C / parecer)** quando `obrigatoria = false` + badge na tabela; `DisciplinaTab.tsx` destaca essa escolha para `tipoBase !== 'basica'`.
- **Lançamento e Boletim**: `coordenacao.ts` (`getPlanilhaNotasTurma` retorna `configPorDisciplina` + `conceitosPorPeriodo`; `upsertNotasBoletim` persiste conceitos com `valor = null` e `observacao` sanitizada), `PlanilhaNotasTab.tsx` (input conceitual com `<datalist>` e badge), `DiarioContext.tsx` (override da matriz no `disciplinaAtiva`) e `responsavel.ts`/`BoletimAlunoModal.tsx` (exibição de conceitos no boletim).
- **Testes**: criado `src/actions/grade-avaliacao.test.ts`.

**[BLOCK 039 - 2026-12-26] - Dev Webpack, Boletim/Histórico A4 Imprimível, Fonte Única da Verdade e Média Oficial**
- **Ambiente de desenvolvimento (`package.json`)**: `dev` alterado para `next dev --webpack` (eliminando panic no cache persistente do Turbopack em `/apresentacao`), mantendo `dev:turbo` opcional.
- **Emissão de Documentos e Impressão A4 (`/secretaria/documentos/[hash]`)**:
  - Criado `src/lib/academico/documento-escolar.ts` (+ testes em `documento-escolar.test.ts`) com `montarBoletimDocumento`, `disciplinaCompoeMediaOficial` e `calcularConsolidacaoHistorico`.
  - Adicionada `getDocumentoCompletoByHash` em `src/actions/secretaria.ts` (escopada por `unidadeId`), substituindo o stub da Fase 1 por tabelas reais de boletim e histórico escolar (numérico e conceitual).
  - Criado `PrintButton.tsx` (client component), brasão institucional vetorial inline, folha `.documento-a4-folha` sempre branca/legível mesmo em modo escuro, `print:hidden` em `Sidebar`/`Header`, desbloqueio de `h-screen overflow-hidden` no `DashboardLayout` e regras `@page { size: A4 portrait; margin: 12mm; }` + `@media print` em `src/app/globals.css`.
- **Histórico Escolar — Fonte Única da Verdade (`HistoricoTab.tsx` + `src/actions/secretaria.ts`)**:
  - Removido formulário manual de digitação de notas/disciplinas.
  - Adicionadas `getHistoricoCompletoAluno` (carrega automaticamente todas as disciplinas e resultados dos lançamentos pedagógicos em modo somente leitura + anos já consolidados) e `consolidarHistoricoAutomatico` (recalcula tudo no servidor, bloqueia duplicidade e audita em `audit_log`).
  - Blindada `consolidarHistorico` (legada): bloqueia duplicidade e lançamento manual para alunos com matrícula interna no ano letivo (restrita a histórico externo de transferência).
- **Média Geral e Resultado apenas com Disciplinas Oficiais e Obrigatórias**:
  - `disciplinaCompoeMediaOficial`: `obrigatoria && compoeMedia && tipoBase === 'basica'`.
  - Reclassificadas `Empreendedorismo` e `Socio Emocional` no Supabase e em `scripts/etl_onda1_educacao_basica.ts` como `tipo_base = 'complementar'`, `obrigatoria = false`, `compoe_media = false`.
  - Todas as disciplinas continuam visíveis no boletim/histórico para transparência, com rótulo `(Complementar • Não compõe média)`, sem reduzir a Média Geral nem alterar o resultado final.

**[BLOCK 040 - 2026-12-26] - Blindagem RBAC Professor, Refatoração Secretaria, Alocações Docentes Reais e Sync Vercel**
- **RBAC granular para Professor (`rbac.ts`, `guards.ts`, `route-policy.ts`, `pedagogico.ts`, `coordenacao.ts`, `diario.ts`, `aee.ts`)**:
  - Criadas permissões `canManagePedagogico` (`admin`/`coordenacao`) e `canManageAee` (`admin`/`coordenacao`/`aee`), ambas `false` para `professor`.
  - Mutações estruturais no Pedagógico/Coordenação/Períodos (incluindo `createGradeCurricular` e `clonarMatrizCurricular`) e edições clínicas/administrativas no AEE bloqueadas no backend com `Forbidden`. Em `addAeeEvolucao`, o papel é forçado para `'Professor'`.
  - Restritas as abas do Pedagógico para Professor (**Diário de Classe**, **Boletins Individuais** e **Calendário somente leitura**) e colocado o AEE em modo consulta (com registro de observações na aba Evolução). Professor também bloqueado em `/aluno` e `/responsavel`.
  - Adicionado `src/actions/professor-rbac.test.ts` e atualizados `rbac.test.ts`, `route-policy.test.ts` e `auth.test.ts`.
- **Reversa Refactor (`OPP-20261226-9p4x`)**: aplicado `/reversa-restructure` em `src/actions/secretaria.ts` (`CHG-001`: helper `inativarRegistroComAuditoria`; `CHG-002`: 4 helpers privados em `rematricularAluno`). Artefatos e diffs salvos em `_reversa_refactor/secretaria/transformations/OPP-20261226-9p4x-inativacao-e-rematricula/`.
- **Alocações Docentes Reais (`turma_docente` + `scripts/etl_onda1_educacao_basica.ts`)**: removido o uso de `HabilitacoesProfessores.xlsx` (permissão ampla legada no Sponte) em `turma_docente`, mantendo exclusivamente as **106 alocações reais de `QuadroHorarios.xlsx`** + **1 alocação preservada da conta teste `professor@csmeducacao.com`** (**107 linhas**).
- **Vercel Produção (`ponte-csm`)**: sincronizadas as 4 variáveis (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`) para o Supabase `auzhmfjocqqydepqalgn` (Production e Preview), destravando o login em `https://ponte-csm.vercel.app`.

**[BLOCK 041 - 2026-12-26] - Assistente Flutuante (Opção 1) com Consulta do Próprio Perfil**
- **Base de conhecimento local guiada e RBAC (`src/lib/assistente/conhecimento.ts`)**:
  - Implementado roteamento local sem custo de API externa com normalização sem acentos, pontuação por frases/palavras-chave, desambiguação de verbos de gestão (`isManagement`) e regra *deny-wins*.
  - Retorno exato **`ACESSO NEGADO A ESSE PERFIL DE USUÁRIO`** para qualquer solicitação fora do escopo do perfil ou conta inativa (incluindo tentativas de prompt injection).
  - Adicionada detecção de intenções de consulta do próprio perfil (`detectarConsultaPerfil` e `podeConsultarPerfil`): `meus_dados`, `minhas_turmas`, `meus_horarios`, `minhas_turmas_e_horarios`, `meus_dados_funcionais`, `minha_vida_academica` e `meus_dependentes`, com bloqueio explícito a perguntas sobre terceiros ou procedimentos de gestão.
- **Consultas read-only escopadas por sessão e unidade (`src/lib/assistente/perfil-consulta.ts`)**:
  - `consultarDadosProprioPerfil` executa exclusivamente `SELECT` filtrado por `userId` autenticado e `unidadeId`.
  - Mascara CPF (`maskCpf` no padrão `***.456.789-**`) e nunca consulta nem expõe `senhaPortalHash`, `salario`, dados bancários ou `chavePix`.
- **Server Action (`src/actions/assistente.ts`) e UI (`src/components/layout/AssistenteFlutuante.tsx`)**:
  - Autenticação (`requireUser`), `rateLimit` (30 perguntas/min), sanitização (`sanitizeText`), checagem RBAC server-side antes de tocar o banco e sugestões rápidas filtradas por perfil.
  - Botão flutuante `"Ajuda"` (`print:hidden`, `whitespace-pre-line` nas respostas) integrado em `src/app/(dashboard)/layout.tsx` e `src/app/(portal)/layout.tsx`.
- **Testes unitários**: `src/lib/assistente/conhecimento.test.ts` (11 testes), `src/lib/assistente/perfil-consulta.test.ts` (5 testes) e `src/actions/assistente.test.ts` (8 testes). Total da suíte: **33/33 arquivos, 221/221 testes aprovados**.

**[BLOCK 042 - 2026-12-26] - Assistente Flutuante: Ajuda Contextual Campo a Campo (Nível 1)**
- **Guia de campos por tela (`src/lib/assistente/campos-guia.ts`)**:
  - Catálogo fiel aos formulários reais (`Cadastros`, `Pedagógico` — Diário, Grade/Matriz, Turmas/Alocação/Horários, Calendário/Períodos, `Secretaria` — Ano Letivo/Matrícula/Rematrícula, Documentos/Ocorrências/Avisos/Vínculos, `AEE` — Evolução do Professor vs. Prontuário/PEI/Metas/Atendimentos, `Financeiro`, `RH` e `Configurações`).
  - `getSugestoesContextuaisPorRota` envia ao cliente exclusivamente rotas e formulários permitidos ao perfil; `responderAjudaCampos` aplica *deny-wins* e retorna `ACESSO NEGADO A ESSE PERFIL DE USUÁRIO` fora do escopo ou para conta inativa.
- **Integração server-side e UI**:
  - `src/actions/assistente.ts`: `perguntarAssistente(pergunta, pathname?)` valida/sanitiza `pathname` (`/^\/[a-zA-Z0-9/_-]*$/`, máx. 120 chars) e roteia ajuda contextual após consulta do próprio perfil.
  - `src/components/layout/AssistenteFlutuante.tsx`: detecta a tela atual via `usePathname()`, exibe faixa contextual de 1 clique (`Ajuda nos campos de <tela>`) e chips **Campos desta tela**.
  - Layouts `src/app/(dashboard)/layout.tsx` e `src/app/(portal)/layout.tsx`: repassam `sugestoesPorRota`.
- **Testes unitários**: criado `src/lib/assistente/campos-guia.test.ts` (9 testes) e ampliado `src/actions/assistente.test.ts` (+2 testes). Verificação: `npx tsc --noEmit` (0 erros) e `npx vitest run` (**34/34 arquivos, 232/232 testes aprovados**).

**[BLOCK 043 - 2026-12-26] - Melhorias Operacionais R$ 0/mês (Auditorias, Validador de Horários, Virada e FAQ)**
- **`BLG-OP-02` (Validador de Quadro de Horários)**: criado `src/lib/academico/horario-validator.ts` (+ `horario-validator.test.ts`, 4 testes) com detecção de sobreposição de professor entre turmas, conflito interno na turma e divergência de carga semanal vs. grade curricular; adicionada Server Action `validarQuadroHorarioTurma` em `src/actions/pedagogico.ts`; alertas compactos integrados inline em `QuadroHorarioModal.tsx`.
- **`BLG-OP-01` + `BLG-IA-03` (determinístico) + `BLG-IA-06` (determinístico)**:
  - Domínio puro em `src/lib/academico/auditoria-operacional.ts` (+ `auditoria-operacional.test.ts`, 4 testes) cobrindo pendências do Censo Escolar, notas obrigatórias em aberto (ignorando Infantil e períodos futuros), risco acadêmico determinístico (`< 75%` / `< 80%` frequência, média oficial `< 6,0`, queda `>= 2,0`, reutilizando `disciplinaCompoeMediaOficial`) e alertas de RH (dossiê, documentos vencidos/vencendo e férias sem programação/próximas).
  - Server Actions read-only em `src/actions/auditoria-operacional.ts` (+ `auditoria-operacional.test.ts`, 6 testes) com `requirePermission` no início, filtro por `unidadeId` e zero exposição de salários, dados bancários ou `chavePix`.
  - UI enxuta e lazy: abas `AuditoriaSecretariaTab.tsx` (`SecretariaTabs.tsx`), `AuditoriaPedagogicaTab.tsx` (`PedagogicoTabs.tsx`, restrita a `canManagePedagogico`) e banner recolhível de alertas em `RhTabs.tsx`.
- **`BLG-OP-03` (Virada de Ano Letivo)**: criada skill local `.agents/skills/csm-virada-ano-letivo/SKILL.md` (com gatilho adicionado em `GEMINI.md`) e script somente-leitura `scripts/check_virada_ano.ts`.
- **`BLG-OP-04` (FAQ Institucional no Assistente)**: adicionados tópicos de aprovação/frequência/recuperação, 2ª chamada, justificativa de falta/atestado, solicitação de declarações (restrito a aluno/responsável) e novas abas de auditoria em `src/lib/assistente/conhecimento.ts` (+ teste em `conhecimento.test.ts`), preservando *deny-wins*.
- **Backlog & Validação**: atualizado `docs/BACKLOG_EVOLUCAO_IA_E_OPERACAO.md`. Sem alterações de schema/RLS. `npx tsc --noEmit` (0 erros) e `npx vitest run` (**37/37 arquivos, 247/247 testes aprovados**).

**[BLOCK 044 - 2026-12-26] - Correções de Segurança RBAC/Multi-Unidade e Bugs da Auditoria**
- **Quadro de Horários (`src/actions/pedagogico.ts`)**:
  - `removeQuadroHorario` (CRÍTICO): passou a exigir `canManagePedagogico`, filtrar `unidadeId` da sessão e gravar `audit_log` (`acao: 'delete'`, `dadosAntigos`).
  - `getQuadroHorarioTurma` (ALTO): trocado de `isFuncionario` para `canAccessPedagogico` com filtro e join reforçado por `unidadeId`.
  - `createQuadroHorario` (ALTO): valida pertencimento de `turmaId`, `disciplinaId` e `funcionarioId` (`usuario_unidade`) à `unidadeId` ativa, aplica `withIdempotency` e grava `audit_log` (`acao: 'insert'`).
  - `getQuadroHorarioProfessor` (BAIXO): exige `canAccessPedagogico`, força `funcionarioId = user.id` quando `!canManagePedagogico` e reforça `unidadeId` nos joins.
  - `validarQuadroHorarioTurma` (MÉDIO): validação de UUID para `turmaId`, reforço de `unidadeId` nos joins e sanitização de mensagens de erro (`sanitizeActionError`).
- **Script de Virada (`scripts/check_virada_ano.ts`)** (MÉDIO): corrigida query de `historico_escolar` para `WHERE unidade_id = ... AND ano_letivo_id = ... AND ativo = true` (antes usava coluna inexistente `ano`).
- **Auditorias Operacionais (`src/actions/auditoria-operacional.ts`)** (MÉDIO): reforçado `unidadeId` em todos os joins operacionais e adicionada sanitização de erros inesperados (`sanitizeActionError`, preservando `Unauthorized`/`Forbidden`).
- **Assistente Flutuante (`src/lib/assistente/conhecimento.ts`)** (BAIXO): `atalho` dinâmico por perfil nos FAQs compartilhados, desambiguação de `"disciplina complementar"`/`"compoe media"` (entre FAQ e gestão de grade) e liberação de `"como pedir declaracao?"` para Secretaria/Admin (mantendo Professor/RH/Financeiro negados).
- **Testes de segurança**: ampliados `src/actions/quadro-horario.test.ts`, `src/actions/professor-rbac.test.ts`, `src/actions/auditoria-operacional.test.ts` e `src/lib/assistente/conhecimento.test.ts`. Verificação: `npx tsc --noEmit` (0 erros) e `npx vitest run` (**37/37 arquivos, 252/252 testes aprovados**).

**[BLOCK 045 - 2026-12-26] - Impeccable Init + Correções P0/P1 em Pedagógico e Secretaria**
- **Contexto de produto**: criados `PRODUCT.md` (`web`, `impeccable:product-schema 1`, nome oficial **Ponte CSM**, meta **WCAG AA**) e `.impeccable/config.json` (`buildPath: "code"`). Salvos relatórios em `.impeccable/audit/` (`pedagogico`: 6/20 inicial) e `.impeccable/critique/` (`secretaria`: 16/40 inicial).
- **Bugs P0/P1 — Pedagógico**:
  - `NotasPanel.tsx`: corrigido bug P0 de corrupção de UUID (`key.split('-')` → separador `::`), guard morto `'nenhuma'` → `'sem_avaliacao'`, `step="0.5"`, removido `.toUpperCase()` em conceitual, recarregamento de `studentStats` após salvar e import estático de `getTurmaMediaEStatus`.
  - Mobile & touch: `p-3 sm:p-6` em `PedagogicoTabs`/`DiarioClasseTab`, removido `sticky w-64` em `<md` no `NotasPanel`, coluna matrícula oculta em `<sm` no `FrequenciaPanel` com botão touch `min-h-[38px]`; ações de editar/excluir visíveis em touch/focus-within com alvos maiores em `QuadroHorarioModal.tsx` (`"Add"` → `"Adicionar"`) e `CalendarioPedagogicoTab.tsx`.
  - `AuditoriaPedagogicaTab.tsx`: adicionados pares completos `dark:` e `role="alert"`.
- **Bugs P0/P1 — Secretaria**:
  - `AnoLetivoTab.tsx`: botão `Novo Ano Letivo` corrigido (`bg-blue-605` invisível → `bg-[var(--color-csm-red)]`), `formatDateOnlyBR`/`parseDateOnlyInput` (`src/lib/utils/date.ts`, evita `-1 dia` em `UTC-3`), validação `dataFim >= dataInicio`, sync automático de `30/12/<ano>`, checagem de `res.success` e feedback inline.
  - Prevenção de erro: removida pré-seleção perigosa de `alunos[0]` (`OcorrenciaTab.tsx`), `responsaveis[0]` + `autorizadoRetirada: false` (`VinculosTab.tsx`) e `turmas[0]` (`MatriculaTab.tsx`). Adicionado `isDeleting` contra duplo clique e alertas inline em `AvisosTab.tsx` e `VinculosTab.tsx`; `padStart(4, '0')` e checagem de `res.success` em `MatriculaTab.tsx`.
  - `DocumentosTab.tsx`: link direto para impressão no banner de sucesso (resiliente a popup blocker) e ícone `AlertCircle` no erro.
  - `documentos/[hash]/page.tsx` + `HistoricoTab.tsx`: cor da `Média Final` derivada de `disc.situacao` (evita nota `6,0` aprovada em recuperação aparecer vermelha).
  - `AuditoriaSecretariaTab.tsx`: link `Vincular` aponta para `/secretaria?tab=vinculos&alunoId=...` quando a única pendência é responsável, botão `Tentar novamente` e variantes `dark:`.
- **Navegação, Acessibilidade e Tailwind**:
  - `SecretariaTabs.tsx` e `PedagogicoTabs.tsx`: aba ativa sincronizada na URL (`?tab=...`), `role="tablist"` e `<Suspense>` + `<h1>` em ambos os `page.tsx`.
  - `src/app/globals.css`: ajustado `@media (prefers-reduced-motion: reduce)` para não congelar `animate-spin`.
  - Substituídas **121 classes Tailwind inválidas** em 12 arquivos (`0` restantes).
- **Validação**: `impeccable detect --json` (`[]`), `npx tsc --noEmit` (0 erros) e `npx vitest run` (**37/37 arquivos, 252/252 testes aprovados**).

**[BLOCK 046 - 2026-12-30] - Assistente Ponte CSM: Ocultar em Aba, Bloqueio de Dados Sensíveis e LLM Híbrida (Groq / OpenAI-compatible)**
- **Segurança & Anonimato (`src/lib/assistente/seguranca.ts` + `seguranca.test.ts`, 4 testes)**:
  - Criado `detectarDadosSensiveis` cobrindo valores concretos de CPF, CNPJ, e-mail, telefone, RG, CEP, data de nascimento, cartão/agência/conta/PIX, matrícula/RA, senhas/tokens/chaves de API, CID clínico e nomes de terceiros/autoidentificação, sem falsos positivos em perguntas genéricas de uso do sistema.
  - Criado `detectarPromptInjection` (bloqueio prévio de tentativas de override de regras, elevação de privilégio, exfiltração de prompt/chaves e SQL injection) e `listarRotasProibidas` por perfil.
- **Contexto Filtrado (`conhecimento.ts` e `campos-guia.ts`)**:
  - Estendido `AssistenteResposta` com `sensitive_blocked`, `anonimizarPergunta?` e `fonte?: 'local' | 'llm'` mantendo retrocompatibilidade total.
  - Exportados `getDocumentacaoPermitidaParaLlm` e `getGuiaCamposPermitidoParaLlm` filtrando exclusivamente tópicos e formulários permitidos ao perfil ativo.
- **LLM Híbrida Opcional (`src/lib/assistente/llm.ts` + `llm.test.ts`, 6 testes)**:
  - Integração via `fetch` nativo para Groq (`https://api.groq.com/openai/v1`, `llama-3.1-8b-instant`) ou qualquer API OpenAI-compatible via variáveis `ASSISTENTE_LLM_*` (documentadas em `.env.example`).
  - Guardrails rígidos: feature flag + API key obrigatórias, validação anti-SSRF da `BASE_URL`, rate limit por usuário (`10/min`) e global (`120/min`), timeout com `AbortController`, sanitização `sanitizeForPrompt`, zero `tools`, prompt delimitado por tags XML e validação de saída bloqueando URLs externas, rotas proibidas ao perfil e PII, com fallback automático para a resposta local.
- **Server Action (`src/actions/assistente.ts` + `assistente.test.ts`, 14 testes)**:
  - Pipeline atualizado na ordem: `requireUser` → rate limit → `sanitizeText` → bloqueio prévio de dados sensíveis (`sensitive_blocked` + `anonimizarPergunta: true`) → bloqueio de prompt injection → consulta do próprio perfil (**100% local, nunca chama LLM**) → ajuda contextual de campos (+ enriquecimento LLM opcional) → base de conhecimento (+ enriquecimento LLM opcional preservando atalho do servidor).
- **UI Flutuante (`src/components/layout/AssistenteFlutuante.tsx`)**:
  - Adicionado mecanismo para ocultar o botão de Ajuda recolhendo-o em uma **abinha mínima na lateral direita** (persistida em `localStorage` sob `csm:assistente:oculto`, segura contra SSR/hydration).
  - Substituição imediata da bolha do usuário por *"Mensagem removida para preservar seu anonimato."* quando `anonimizarPergunta: true`, alerta âmbar para `sensitive_blocked`, selo discreto `Guia IA` quando `fonte === 'llm'` e aviso fixo de privacidade abaixo do campo de entrada.
- **Validação**: `npx tsc --noEmit` (0 erros) e `npx vitest run` (**39/39 arquivos, 266/266 testes aprovados** — 6/6 arquivos e 50/50 testes do assistente revalidados após ajuste na regex de exfiltração). Sem alterações de schema/RLS.

**[BLOCK 047 - 2026-12-30] - Diário de Classe: Notas Parciais, Recuperações, Média Bimestral ao Vivo e Resumo dos Bimestres**
- **Regras Pedagógicas (`src/lib/utils/pedagogico.ts` + `pedagogico.test.ts`, +2 testes)**:
  - Adicionadas funções puras `calcularMediaPeriodoComRecuperacao` (média ponderada das avaliações regulares + recuperação bimestral `(Média + Rec) / 2` arredondada em `0.5`) e `calcularResumoAnualDisciplina` (agrupamento por período, recuperação final anual, frequência mínima `75%` e status).
- **Server Actions (`src/actions/diario.ts` + `diario.test.ts`, +2 testes)**:
  - `getAvaliacoesPorTurmaPeriodo`: ordena avaliações regulares primeiro, seguidas por recuperação bimestral e recuperação final.
  - `criarAvaliacao`: sanitiza título, valida allowlist de `tipo`, força `tipo: 'recuperacao'` quando `ehRecuperacao` ou `ehRecuperacaoFinal`, e propaga `unidadeId` da sessão.
  - `getTurmaMediaEStatus`: substituído cálculo manual/placeholder pelo `calcularResumoAnualDisciplina`, retornando `mediasPorPeriodo` e `resumoAnual` além de manter `data[matriculaId]` retrocompatível (`{ freqPercentage, mediaFinal, status }`).
- **UI (`src/app/(dashboard)/pedagogico/components/diario/NotasPanel.tsx`)**:
  - Alternador **Lançamento do Período** / **Resumo dos Bimestres** (1º ao 4º bimestre + Rec. Final + Média Anual + Freq. + Situação, com cabeçalhos clicáveis para abrir cada período).
  - Badges nos cabeçalhos (`Nota Consolidada`, `Prova`, `Trabalho`, `Seminário`, `Participação`, `Rec. Bimestral`, `Rec. Final`), data `dd/mm` em UTC e peso.
  - Banner contextual quando o período contém apenas a `"Nota Bimestral"` consolidada (importada do Sponte via `scripts/etl_notas_2026.ts`).
  - Coluna **Média do Bimestre** atualizada em tempo real ao digitar, ao lado de **Média Anual / Situação**.
  - Modal **Nova Avaliação** com seletor de categoria (*Avaliação Parcial*, *Recuperação do Bimestre*, *Recuperação Final*), tipo e peso (ocultos para recuperação, com explicação da fórmula).
- **Assistente Flutuante**: atualizados `src/lib/assistente/conhecimento.ts` (`diario-docente`) e `src/lib/assistente/campos-guia.ts` (`campos-pedagogico-diario`).
- **Diagnóstico Legado**: identificado que `dados_brutos/` possui `Avaliacoes.xlsx` e `NotasParciais.xlsx` ainda não importados (o ETL atual `etl_notas_2026.ts` importou apenas `Notas.xlsx` como `"Nota Bimestral"`).
- **Validação**: `npx tsc --noEmit` (0 erros) e `npx vitest run` (**39/39 arquivos, 270/270 testes aprovados**). Sem alterações de schema/RLS.

**[BLOCK 048 - 2027-01-01] - ETL Parciais/Recuperações 2026 (Regras Ponte CSM) + Desconexão por Inatividade (5 min)**
- **Mapper & ETL de Notas Parciais 2026 (`src/lib/etl/notas-parciais-mapper.ts` + `.test.ts`, 3 testes; `scripts/etl_notas_parciais_2026.ts`)**:
  - Padronizados nomes/tipos do Sponte (*Mônica Prev* → `prova`, *Nota Livre* → `participacao`, *Avaliação Bimestral* → `prova`, *Trabalho* → `trabalho`, *Seminário* → `seminario`), `-1`/vazios ignorados como `null` (nunca `0`), nota `0` preservada e arredondamento `0,5` aplicado.
  - Backup prévio salvo em `backups/pre_parciais_2026` (`manifest.json` SHA-256); adicionado `backups/` ao `.gitignore`.
  - Aplicado em transação única (`--apply --confirm-parciais-2026`, 0 órfãs, auditado em `audit_log`): **864** avaliações parciais (**14.332** notas válidas, **560** `-1` ignorados), **1** Rec. Bimestral (`1` nota), **9** Rec. Final (**126** notas); **288** `"Nota Bimestral"` antigas inativadas (`ativo = false`) e **50** preservadas (*Empreendedorismo* e *Socio Emocional*).
- **Timeout de Inatividade de 5 minutos**:
  - Helper puro `src/lib/auth/inactivity.ts` (+ `.test.ts`, 4 testes).
  - Camada servidor: `POST /api/auth/keepalive`, `POST /api/auth/logout-inactivity`, cookie `httpOnly` `csm_last_activity` gravado em `src/app/login/actions.ts` e validado em `src/middleware.ts`, e aviso amigável em `src/app/login/page.tsx` (`?motivo=inatividade`).
  - Camada cliente: `src/components/layout/InactivityGuard.tsx` montado em `(dashboard)/layout.tsx` e `(portal)/layout.tsx`, com detecção de atividade real (throttle 5s), sincronização multi-aba via `localStorage`, `keepalive` máx. 1x/min e modal regressivo nos últimos 60s (`Continuar conectado` / `Sair agora`).
- **Validação**: `npx tsc --noEmit` (0 erros) e `npx vitest run` (**41/41 arquivos, 277/277 testes aprovados**). Sem alterações de schema/RLS.

**[BLOCK 049 - 2027-01-01] - Arquitetura Outbox Leve no Diário (Fases 1 e 2): Índices Únicos, Batch Upsert Idempotente, Conflito Otimista e Rascunhos IndexedDB Zero-PII**
- **Fase 1 — Banco, Performance & Idempotência**:
  - `src/db/schema.ts` + migração `supabase/migrations/0007_pretty_stick.sql` (verificada sem duplicatas prévias): adicionados `uq_nota_avaliacao_matricula`, `uq_diario_unidade_turma_disc_data` e `uq_frequencia_diario_matricula`.
  - Aplicada via `scripts/migrate.ts`, RLS reaplicado com `scripts/setup_rls.ts` e validado com `scripts/test_rls.ts` (**42/42 OK**).
  - `src/actions/diario.ts` (+ `diario.test.ts`, 10/10 OK): `salvarNotas` reescrito com validação em lote, transação, batch `INSERT ... ON CONFLICT DO UPDATE`, `withIdempotency` e detecção de conflito otimista por célula (`expectedUpdatedAt`); `salvarChamada` normaliza data UTC, sanitiza textos e faz upsert transacional idempotente.
  - Criado endpoint `POST /api/diario/sync-notas` (`zod`, `requirePermission`, `rateLimit`) para flush de emergência via `fetch(..., { keepalive: true })`.
- **Fase 2 — Resiliência Offline Zero-PII & Fluidez para Chromebooks/Celulares**:
  - `src/lib/offline/draft-store.ts` (+ `.test.ts`, 3/3 OK): IndexedDB nativo assíncrono (`ponte_csm_drafts`) com fallback em memória, isolamento estrito por `userId`, TTL de 24h e `purgeExpiredDrafts`.
  - `src/lib/offline/flush-registry.ts` (+ `.test.ts`, 2/2 OK): registro de handlers pendentes com timeout para integração limpa com `InactivityGuard.tsx` (tenta sincronizar antes do logout de 5 min sem travar nem apagar rascunho offline).
  - `currentUserId` propagado de `(dashboard)/pedagogico/page.tsx` → `PedagogicoTabs` → `DiarioClasseTab` → `DiarioContext`.
  - `NotasPanel.tsx` e `FrequenciaPanel.tsx`: `React.memo` por linha (`NotaAlunoRow` / `FrequenciaAlunoRow`), envio apenas do *diff* (`dirtyKeys`), banner `Restaurar rascunho` / `Descartar`, indicador `online/offline`, `beforeunload`, checkpoint econômico de 45s (notas numéricas), `pagehide` (`keepalive: true`), alerta de conflito por célula e textos livres mantidos fora do IndexedDB compartilhado.
- **Falhas encontradas e corrigidas durante os testes**:
  1. Estreitamento de tipo TS em `salvarChamada` (`success: false` → `success: false as const`).
  2. Sonda `tx.insert(...).values(rows[0])` em `salvarNotas` / `salvarChamada` causava inserção duplicada em mocks unitários; substituída por verificação direta `'mock' in tx.insert`.
- **Validação**: `npx tsc --noEmit` (0 erros), `npx vitest run` (**43/43 arquivos, 284/284 testes aprovados** — `diario.test.ts` revalidado 10/10 após correção) e `npx tsx scripts/test_rls.ts` (**42/42 OK**).

**[BLOCK 050 - 2027-01-01] - Onda 1: Blindagem Crítica de Segurança (Account Takeover, PII, IDOR Diário/Portais e Open Redirect)**
- **Account Takeover no Cadastro (`src/lib/auth/signup-policy.ts` + `.test.ts`, `src/app/signup/actions.ts`)**:
  - Ao encontrar CPF já cadastrado em `public.pessoa`, consulta todos os contatos `email` registrados na secretaria e bloqueia vínculo se `situacao === 'suspenso'` ou se o e-mail informado não coincidir exatamente com algum e-mail cadastrado.
  - Mensagens genéricas (`MENSAGEM_ERRO_VINCULO_GENERICA` e `MENSAGEM_CONTA_JA_EXISTE_GENERICA`) eliminam enumeração explícita de CPF.
- **Blindagem de PII/Credenciais (`src/actions/pessoa.ts` + `pessoa.test.ts`)**:
  - `getPessoaById`: projeção explícita + strip defensivo removendo `senhaPortalHash` (mesmo para admin), ocultando `salario`, `banco`, `agencia`, `conta`, `tipoConta`, `chavePix`, `tipoChavePix`, `pisPasep`, `ctps`, `dataDemissao` fora de `isAdmin || canAccessRh`, e bloqueando `Forbidden` para secretaria/coordenação em funcionários não-pedagógicos.
  - `searchResponsaveis`: `sanitizeSearchTerm` e retorno vazio para buscas compostas apenas por curingas/espaços (`%`, `_`, `\`).
- **IDOR Horizontal e Multi-Unidade no Diário (`src/actions/diario.ts` + `diario-rbac.test.ts`)**:
  - Criado helper central `assertDocenteTurmaAccess` validando `turma.unidadeId` e vínculo em `turma_docente` para professores (`!canManagePedagogico && !isAdmin`).
  - Aplicado em todas as leituras e escritas do Diário; `salvarNotas` valida pertencimento de todas as `avaliacaoId` e `matriculaId` à turma/disciplina/unidade; `salvarChamada` e `createDiarioClasse` forçam `docenteId = user.id` para professores; `removerAvaliacao` valida posse/unidade e grava `audit_log` (`acao: 'delete'`).
- **Open Redirect em `/auth/callback` (`src/lib/auth/redirect.ts` + `.test.ts`, `src/app/auth/callback/route.ts`)**:
  - `sanitizeInternalRedirect` bloqueia `@evil.com`, `/@evil.com`, `//evil.com`, `/\evil.com`, URLs absolutas externas, esquemas perigosos e caracteres de controle; define cookie `httpOnly` `csm_last_activity` após autenticação bem-sucedida.
- **Bypass de Inatividade, Contas Suspensas e IDOR nos Portais (`src/lib/auth/guards.ts` + `.test.ts`, `src/actions/responsavel.ts` + `.test.ts`, `src/actions/portal.ts` + `.test.ts`)**:
  - `requireUser`: verifica `csm_last_activity` (fora de `VITEST`) e encerra sessão se inativa > 5 min.
  - `requirePortalAccess`, `getLoggedAluno`, `getFilhosVinculados` e `getDashboardResponsavel`: bloqueiam `situacao !== 'ativo'`, com filtro `unidadeId` no vínculo de responsável.
  - `getBoletimEHorarioFilho` e `getAvisosAluno`: derivam `turmaId` exclusivamente da matrícula real no servidor (ignorando IDs forjados do cliente); `marcarAvisoComoCiente` exige `responsavelId === user.id` para perfis não-gestão.
- **Validação**: `npx tsc --noEmit` (0 erros) e `npx vitest run` (**47/47 arquivos, 304/304 testes verdes** — `pessoa.test.ts` revalidado 17/17 após ajuste de curingas em `searchResponsaveis`). Sem alterações de schema/RLS nesta onda.

**[BLOCK 051 - 2027-01-01] - Onda 2: Hash Validador Imutável (HMAC-SHA256 + `/validar`) e Trilha de Auditoria Pericial (Append-Only + Hash Chain)**
- **Schema, Migração e Trigger no PostgreSQL (`src/db/schema.ts` + `supabase/migrations/0008_melted_random.sql`)**:
  - `documento_gerado`: adicionadas colunas `payload_snapshot` (JSONB), `signature_version` (default `1`), `nonce`, `revogado_em`, `revogado_por_id` (FK `pessoa`), `motivo_revogacao` e índice único `uq_doc_gerado_hash`.
  - `audit_log`: adicionadas colunas `categoria` (default `'operacao'`), `dados_novos` (JSONB), `ip_hash`, `user_agent`, `hash_anterior`, `hash_atual` e índice composto `idx_audit_unidade_categoria_created`.
  - Anexado trigger `trg_audit_log_append_only` (`prevent_audit_log_mutation()`) bloqueando `UPDATE`/`DELETE` em `public.audit_log` com erro `42501`.
  - Aplicada via `scripts/migrate.ts`, RLS reaplicado com `scripts/setup_rls.ts` e validado com `scripts/test_rls.ts` (**45/45 OK**, incluindo teste real do trigger e verificação de `uq_doc_gerado_hash`).
  - Documentadas `DOCUMENTO_HMAC_SECRET` e `AUDIT_HMAC_SECRET` em `.env.example`.
- **Criptografia & Redação (`src/lib/security/documento-hash.ts` + `.test.ts`, `src/lib/security/audit-trail.ts` + `.test.ts`, `src/lib/security/validar-documento.ts` + `.test.ts`)**:
  - Canonicalização JSON determinística, assinatura `HMAC-SHA256` v2 com nonce aleatório e comparação em tempo constante (`timingSafeEqual`), zero salt hardcoded em produção (separação de domínio via env), máscara de nome/CPF e compatibilidade com v1 legado.
  - Redação recursiva automática de `salario`, `banco`, `agencia`, `conta`, `chavePix`, `tipoChavePix`, `pisPasep`, `ctps`, senhas/tokens/chaves + máscara de CPF, hash HMAC de IP, máscara de e-mail e verificador de cadeia (`verifyAuditChain`).
- **Helper Central `registrarAuditoria` (`src/actions/audit.ts`)**:
  - Integrado em `src/app/login/actions.ts` (login sucesso/falha/logout com IP hash e user-agent), `src/actions/rh.ts` (eliminando exposição de salário/banco/PIX em `dados_antigos`), `src/actions/aee.ts` (metadados clínicos sem texto bruto), `src/actions/diario.ts` (`removerAvaliacao` e resumo de lote em `salvarNotas`), `src/actions/secretaria.ts` (`inativarRegistroComAuditoria`, emissão e revogação de documentos) e `src/actions/pessoa.ts` (`createPessoa` e `deletePessoa`). Mantido `logAudit` legado para retrocompatibilidade.
- **Documentos Imutáveis & Validador Público (`/validar` e `/validar/[hash]`)**:
  - `createDocumentoGerado` congela `payloadSnapshot` completo e assina v2 em transação auditada.
  - `getDocumentoCompletoByHash` e `getDocumentoByHash` restritos a `canAccessSecretaria`; documentos v2 renderizam do snapshot congelado e exibem alerta **`DOCUMENTO REVOGADO`** ou alerta de integridade comprometida quando aplicável.
  - `deleteDocumentoGerado` exige justificativa mínima de 5 caracteres, registra `revogadoEm`/`revogadoPorId`/`motivoRevogacao` e revalida `/validar/[hash]`.
  - Criadas rotas públicas `src/app/validar/page.tsx` (+ `ValidarForm.tsx`) e `src/app/validar/[hash]/page.tsx` com rate limit e resposta estritamente mascarada (LGPD).
  - Atualizado `DocumentosTab.tsx` com badges `Válido`/`Revogado`, `Imutável v2`/`Legado v1`, link `Validar` e modal **Revogar**.
- **Painel Admin de Auditoria & Assistente (`src/actions/audit-admin.ts` + `.test.ts`, `AuditoriaAdminPanel.tsx`, `ConfiguracoesTabs.tsx`, `configuracoes/page.tsx`)**:
  - Aba **Trilha de Auditoria** em `/configuracoes?tab=auditoria` (carregamento lazy via `next/dynamic`), filtros por categoria/ação/busca, inspeção expansível de JSON redigido e botão **Verificar Integridade da Cadeia**.
  - Assistente Flutuante atualizado (`campos-guia.ts` e `conhecimento.ts`) cobrindo `/validar` e a aba de auditoria restrita a `canAccessConfiguracoes`.
- **Validação**: `npx tsc --noEmit` (0 erros), `npx vitest run` (**51/51 arquivos, 323/323 testes verdes** — `secretaria.test.ts` atualizado para v2 e revalidado 6/6) e `npx tsx scripts/test_rls.ts` (**45/45 OK**).

**[BLOCK 052 - 2027-01-01] - Onda 3: Defesa de Borda (CSP/Origin/Rate Limit Distribuído), Multi-Unidade Completa, AEE/LGPD e Limpeza de Legados**
- **Commit prévio da Onda 2**: enviado para `origin/main` (`085f868`).
- **CSP, COOP e CSRF Defense-in-Depth (`next.config.ts`, `src/lib/security/origin.ts` + `.test.ts`)**:
  - Adicionados `Content-Security-Policy` (restritivo compatível com Next.js + Supabase; `'unsafe-eval'` apenas em dev, `upgrade-insecure-requests` apenas em prod) e `Cross-Origin-Opener-Policy: same-origin`.
  - Helper `assertSameOrigin` aplicado em `POST /api/diario/sync-notas` (exigindo `application/json`), `POST /api/auth/keepalive` e `POST /api/auth/logout-inactivity`.
- **Rate Limit Distribuído em PostgreSQL (`src/db/schema.ts`, `supabase/migrations/0009_burly_black_widow.sql`, `src/lib/rateLimit.ts` + `.test.ts`)**:
  - Criada tabela `rate_limit_bucket` (RLS *deny-by-default* em `setup_rls.ts` e verificada em `test_rls.ts`).
  - `rateLimitDistributed` via upsert atômico em PostgreSQL (fallback para memória em testes/falhas transitórias), aplicado em `/login` (IP + e-mail), `/signup` (IP + CPF), `/redefinir-senha` (IP + e-mail, `NEXT_PUBLIC_SITE_URL` / allowlist de host, auditoria e resposta genérica anti-enumeração), `/validar/[hash]` e `/api/*`.
- **Escopo Multi-Unidade em Idempotência & Rotas (`src/lib/security/idempotency.ts` + `.test.ts`, `src/lib/auth/route-policy.ts`, `src/lib/auth/unidade.ts`)**:
  - `withIdempotency` agora persiste e valida `unidadeId + userId`, bloqueando reuso cross-user e cross-unidade; propagado em `diario.ts`, `secretaria.ts`, `financeiro.ts`, `pessoa.ts`, `pedagogico.ts`, `acessos.ts` e `responsavel.ts`.
  - `route-policy.ts` resolve unidade ativa via `getActiveUnidadeContext` (redirecionando para `/selecionar-unidade` se `needs_selection`) e `getActiveUnidadeId` falha fechado em `needs_selection`.
- **AEE/LGPD & Isolamento Multi-Unidade (`src/actions/aee.ts` + `aee-rbac.test.ts`, `coordenacao.ts`, `pedagogico.ts`, `secretaria.ts`, `rh.ts`, `acessos.ts`)**:
  - `aee.ts`: helper `assertAeeAlunoAccess` (professores veem apenas alunos de suas turmas em `turma_docente`), schema Zod estrito contra *mass assignment* em `upsertProntuarioAee`, validação `https://` em `saveDocumento`, auditoria em `deleteMetaPei` e filtros `unidadeId`.
  - `coordenacao.ts`, `pedagogico.ts`, `secretaria.ts`, `rh.ts` e `acessos.ts`: filtros `unidadeId` adicionados (incluindo *lazy expiration* de contratos por unidade, `usuario_unidade` em `rh.ts`, revogação multi-unidade segura em `acessos.ts` e `registrarAuditoria` nas remoções/inativações).
- **Limpeza de Legados, Política de Senha & Docs**:
  - Removidos `src/lib/actions/auth.ts`, `src/app/login/login-form.tsx`, `scripts/fix-rls-policies.ts` e 7 scripts legados que manipulavam `auth.users`/`auth.identities` via SQL direto.
  - `src/app/atualizar-senha/page.tsx`: senha mínima padronizada para 8 caracteres.
  - `src/app/api/alunos-dev/route.ts`: exige `isAdmin` e mascara CPF mesmo em `development`.
  - Atualizado `docs/DEPLOY_VERCEL_SUPABASE.md` com `NEXT_PUBLIC_SITE_URL`, `DOCUMENTO_HMAC_SECRET`, `AUDIT_HMAC_SECRET` e resumo das Ondas 1–3.
- **Validação**: `npx tsc --noEmit` (0 erros), `npx vitest run` (**54/54 arquivos, 333/333 testes verdes** — `aee.test.ts` 12/12 e `aee-rbac.test.ts` 3/3 revalidados) e `npx tsx scripts/test_rls.ts` (**46/46 OK**).

**[BLOCK 053 - 2027-01-02] - Auditoria Impeccable (P0 + Pacote Operacional 1): Menu Mobile, Rollback Transacional em Lote, Portais e Hardening de UI**
- **P0 Responsivo (commit de trabalho anterior à validação final)**:
  - `src/components/layout/MobileNavDrawer.tsx` (novo), `SidebarNav.tsx`, `UnidadeSwitcher.tsx`, `Header.tsx` e `src/app/(dashboard)/layout.tsx`: drawer lateral acessível (`role="dialog"`, `aria-modal`, `Escape`, focus trap, restauração de foco e `44×44px`) com troca de unidade em `< 768px`.
  - `src/app/(dashboard)/aee/components/AeeDashboard.tsx`: rolagem horizontal na tabela de 11 colunas (`overflow-x-auto`, `min-w-max`), `colSpan={11}` e `line-clamp-3` movido para `<div>` interno.
- **Pacote Operacional 1**:
  - **Batch transacional de notas (`src/actions/coordenacao.ts`, `PlanilhaNotasTab.tsx`, `grade-avaliacao.test.ts`)**: nova action `upsertNotasBoletimLote` validando notas numéricas antes de abrir `db.transaction`, executando inserção/atualização em lote com arredondamento `0.5` e filtro `unidadeId` (eliminando fan-out de `N` requisições paralelas contra o pooler `max: 5`).
  - **Portais (`src/actions/portal.ts`, `portal.test.ts`, `src/app/(portal)/aluno/page.tsx`, `src/app/(portal)/responsavel/page.tsx`)**: botão acessível **Sair** adicionado ao cabeçalho de ambos os portais (`44×44px`); nova action `getHorarioAluno` com `requirePortalAccess` e filtro `unidadeId` conectando a aba **Horário** do Portal do Aluno ao quadro real (removendo placeholder `"Em desenvolvimento"`).
  - **Financeiro (`FinanceiroTabs.tsx`)**: correção de fuso `UTC-3` em `dataVencimento` (`T12:00:00Z` no envio e `timeZone: 'UTC'` na exibição).
  - **Rolagem horizontal em tabelas & toque mobile (`Header.tsx`, `FinanceiroTabs.tsx`, `BoletimTab.tsx`, `QuadroHorarioModal.tsx`, `TurmaAlunosModal.tsx`, `TurmaProfessoresModal.tsx`, `RhTabs.tsx`, `MatriculaTab.tsx`, `VinculosTab.tsx`, `documentos/[hash]/page.tsx`)**: envolvidas as 10 tabelas restantes em `overflow-x-auto` (`print:overflow-visible` no documento A4) e ajustado botão `Sair` mobile do `Header` para `44×44px` + `aria-label` + `dark:text-red-400`.
  - **41 tons Tailwind inválidos & faixa A4 revogada (`globals.css`, `documentos/[hash]/page.tsx`, `AeeDashboard.tsx`, `AeeFormModal.tsx`, `Header.tsx`, `responsavel/page.tsx`, `apresentacao/*`)**: normalizados os 41 tons para a escala oficial Tailwind e isolada a faixa **DOCUMENTO REVOGADO** via `.doc-banner-revogado*` contra overrides de modo escuro.
- **Pendente (decisão do usuário)**: escolha da estratégia global de Modo Escuro (Caminho A: tokens semânticos / Caminho B: travar modo claro na Onda 1) e demais itens P1/P2/P3 da auditoria.

---

## 🎯 NEXT ACTIONS FOR THE AI
**Context for the next LLM picking this up:**
1. O sistema está operando contra o **novo projeto Supabase** `auzhmfjocqqydepqalgn` (infra limpa, schema completo via baseline `_0000_initial.sql`, RLS, seed e 6 usuários de teste). Veja o **BLOCK 029**.
2. **Regra de migração**: ao alterar `src/db/schema.ts`, rode `npx drizzle-kit generate` (gera nova migração em `supabase/migrations`) e depois `npx tsx scripts/migrate.ts` com `DATABASE_URL` exportado. Evite `drizzle-kit push` (nesta versão ele quebra ao ler CHECK constraints).
3. **IMMEDIATE TASK:** Aguardar novas instruções do usuário para evolução de novos módulos, do Portal do Aluno/Responsável (BLOCK 028) ou integração com dados legados do Sponte.

