# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Usuários prioritários:** equipe da **Secretaria Escolar** e **Professores** no uso cotidiano — desktop na escola para operação administrativa e lançamento em lote, e celular para acompanhamento de diário, horários e consultas rápidas.
- **Usuários internos secundários:** **Coordenação Pedagógica**, **Equipe AEE**, **Financeiro**, **RH** e **Administração**, cada um com módulos e ações restritos por perfil (RBAC).
- **Usuários externos (portais mobile-first):** **Responsáveis legais** e **Alunos**, consultando boletim, frequência, quadro de horários, ocorrências e comunicados escolares.

## Product Purpose

**Ponte CSM** é a plataforma unificada de gestão escolar da Secretaria CSM (atualmente em operação na **Educação Básica**, substituindo gradualmente o sistema legado **Sponte**). Existe para centralizar cadastros, vida acadêmica, documentos oficiais, AEE, financeiro, RH e comunicação com famílias em uma única fonte da verdade, eliminando retrabalho manual, planilhas paralelas e inconsistências entre secretaria e sala de aula.

**Sucesso significa:** lançamentos rápidos e confiáveis no dia a dia, histórico escolar e boletins gerados sem digitação duplicada, detecção antecipada de pendências (Censo Escolar, notas em aberto, choques de horário, risco de reprovação) e uso intuitivo sem treinamento complexo para usuários pouco técnicos.

## Positioning

Diferente de ERPs escolares genéricos e sistemas legados fragmentados (como o Sponte):
- **Fonte única da verdade acadêmica:** o Histórico Escolar de alunos internos é consolidado automaticamente a partir dos lançamentos pedagógicos, impedindo duplicidade ou divergência de médias.
- **Segurança e transparência por desenho:** controle de acesso granular por perfil (RBAC) e isolamento multi-unidade com Assistente Flutuante local (custo zero de API, regra *deny-wins* e ajuda contextual campo a campo por tela).
- **Foco em eficiência e clareza operacional:** nenhuma funcionalidade entra sem dor real validada em campo, priorizando telas limpas, intuitivas e robustas acima de volume de recursos.

## Operating Context

- **Ambiente escolar real:** secretaria operando em computadores desktop durante picos de matrícula, emissão de documentos e fechamento de bimestre; professores registrando chamadas, conteúdos e notas entre aulas (desktop e celular); famílias acompanhando a vida escolar pelo celular.
- **Documentos e rituais críticos:** fechamento de bimestres/trimestres, emissão e impressão A4 de boletins, declarações e históricos com hash de validação, conferência de cadastros para o Censo Escolar (Educacenso/INEP), montagem de quadro de horários sem choques e virada anual de ano letivo (`2026 → 2027`) com renovação de matrículas e contratos (vigência EB até `30/12`).
- **Infraestrutura em operação:** aplicação web publicada em produção na Vercel integrada ao Supabase (PostgreSQL + Auth + Storage) com dados reais da Onda 1 (Educação Básica 2026: 12 turmas, ~186 alunos ativos, equipe docente/administrativa).

## Capabilities and Constraints

- **Módulos ativos:** Cadastros de Pessoas, Pedagógico (Níveis, Séries, Grades Curriculares versionadas com clonagem anual, Turmas, Salas, Disciplinas, Diário de Classe, Boletins Individuais, Planilha de Coordenação, Calendário, Quadro de Horários com validador de choques e Auditoria & Alertas), Secretaria (Ano Letivo, Matrículas/Rematrícula em lote, Emissão A4, Ocorrências, Histórico Automático, Mural de Avisos, Vínculos Familiares e Auditoria/Censo), AEE (Prontuário, PEI, Metas, Atendimentos, Documentos e Evolução docente), Financeiro, RH (Dossiê, Férias, Ocorrências, Folha e Alertas), Configurações (Aprovação de Acessos/RBAC), Portais do Aluno e Responsável, e Assistente Flutuante local.
- **Regras pedagógicas inegociáveis:**
  - Fundamental/Técnico: notas `0–10` arredondadas no `0,5` mais próximo; recuperação = `(Média Anterior + Nota Recuperação) / 2`.
  - Educação Infantil: avaliação conceitual (rubricas/habilidades).
  - Aprovação exige frequência `>= 75%`.
  - Média geral e resultado oficial consideram apenas disciplinas obrigatórias da base comum (`obrigatoria && compoeMedia && tipoBase === 'basica'`); complementares ficam visíveis sem alterar média/resultado.
  - Contratos da Educação Básica encerram em `30/12` do ano letivo.
- **Restrições técnicas e de compliance:**
  - **Retenção de dados:** proibida exclusão automática (soft-delete ou hard-delete); inativações/exclusões são manuais e auditadas em `audit_log`.
  - **Multi-unidade & RBAC/RLS:** isolamento estrito por `unidade_id`, RLS *deny-by-default*, proteção centralizada de rotas e privacidade LGPD (CPF mascarado no assistente; sem exposição de salários, dados bancários, `chavePix` ou hashes de senha).
  - **Evoluções futuras com IA (em aberto / estacionadas):** mantidas no backlog (`docs/BACKLOG_EVOLUCAO_IA_E_OPERACAO.md`) até validação de dor real na Onda 1; expansão para **Ensino Técnico (Onda 2)** prevista na mesma arquitetura multi-unidade.

## Brand Commitments

- **Nome oficial do produto:** **Ponte CSM** *(observação: algumas telas atuais ainda exibem "CSM Gestão" — unificar gradualmente para "Ponte CSM" em futuras revisões de texto)*.
- **Tom de voz:** institucional, claro, objetivo e acolhedor — adequado tanto à equipe interna da escola quanto às famílias.
- **Ativos existentes no repositório:** tokens de identidade CSM já definidos em `src/app/globals.css` e brasão institucional vetorial inline utilizado nos documentos oficiais imprimíveis A4. *(Ativo oficial de logotipo em arquivo dedicado em `public/` ainda não foi fornecido; não fabricar novos emblemas.)*

## Evidence on Hand

- `PROJECT_STATE.md` — ledger completo de entregas (Blocos 000–044) e regras do domínio.
- `GEMINI.md` — diretrizes permanentes de engenharia, segurança e regras pedagógicas.
- `docs/ARCHITECTURE.md`, `docs/DEPLOY_VERCEL_SUPABASE.md`, `docs/MIGRACAO_ONDA1_EDUCACAO_BASICA.md` e `docs/BACKLOG_EVOLUCAO_IA_E_OPERACAO.md`.
- `src/app/apresentacao/` — páginas de apresentação por perfil já existentes no app.
- **Ausências declaradas (não fabricar):** não há depoimentos públicos de pais/alunos, estudos de caso externos ou métricas de marketing — não inventar nenhum desses elementos.

## Product Principles

1. **Eficiência e robustez antes de volume:** manter o sistema enxuto; priorizar estabilidade, velocidade e clareza em vez de acumular funcionalidades pouco usadas.
2. **Simplicidade para usuários pouco técnicos:** fluxos autoexplicativos, zero poluição visual e baixa curva de aprendizado no dia a dia da escola.
3. **Fonte única da verdade:** eliminar retrabalho e digitação duplicada (histórico automático, auditorias contínuas e dados consistentes entre secretaria, diário e portais).
4. **Segurança e privacidade por padrão:** cada perfil vê e age estritamente no seu escopo (RBAC, RLS, multi-unidade e LGPD), com trilha auditável.
5. **Crescer por unidade sem multiplicar sistemas:** evoluir da Educação Básica para o Ensino Técnico sobre a mesma fundação compartilhada.

## Accessibility & Inclusion

- **Padrão alvo:** **WCAG AA** — alto contraste legível em modos claro e escuro, leitura confortável em telas móveis (celulares de professores, alunos e responsáveis) e navegação funcional por teclado.
- Sinais já presentes no código: suporte a `:focus-visible`, `@media (prefers-reduced-motion: reduce)` e folhas A4 forçadas em alto contraste claro para impressão (`src/app/globals.css`).
