# Backlog de Evolução — IA Assistida, Skills e Automação Operacional

> **Data de registro:** 2026-12-26  
> **Status:** Estacionamento de ideias / Backlog futuro *(fora do escopo imediato)*

---

## Princípio de Produto

**Eficiência, usabilidade intuitiva e robustez vêm sempre antes de volume de funcionalidades.**  
Nada sai deste backlog sem uma dor real, recorrente e comprovada pela equipe da escola em uso cotidiano.

### Critérios de Entrada (*Definition of Ready*)

Antes de puxar qualquer item deste documento para desenvolvimento, confirme todos os pontos abaixo:

1. **Dor comprovada:** relato recorrente da secretaria, coordenação, professores, financeiro ou RH (não apenas "seria legal ter").
2. **Interface limpa:** não polui fluxos principais nem adiciona passos obrigatórios para quem não usa o recurso.
3. **Aprovação humana obrigatória:** a IA/automação apenas sugere ou aponta exceções; nunca grava dados finais sem revisão.
4. **Conformidade total:** respeita LGPD, isolamento multi-unidade (`unidadeId`), RBAC server-side e auditoria (`audit_log`).
5. **Custo previsível:** quando envolver API externa de LLM, há estimativa e teto mensal de uso.

---

## Trilha 1 — Evoluções no Produto (LLM Assistida com Revisão Humana)

| ID | Prioridade | Módulo | Ideia | Gatilho de Ativação |
| :--- | :--- | :--- | :--- | :--- |
| `BLG-IA-01` | Alta | Infantil & AEE | Rascunho assistido de pareceres descritivos e PEI/evolução | Fechamento do 1º bimestre com alto tempo gasto na redação manual |
| `BLG-IA-02` | Alta | Secretaria (Matrícula) | Extração por foto/PDF de documentos e histórico escolar externo | Pico de matrículas/transferências gerando gargalo ou erro de digitação |
| `BLG-IA-03` | Média | Coordenação / Diário | Alerta precoce de risco acadêmico (`< 75%` freq. / queda de notas) | **Parte determinística concluída (R$ 0/mês)** — síntese por LLM opcional permanece no backlog |
| `BLG-IA-04` | Média | Secretaria & Coordenação | Revisão de tom e estruturação de comunicados, atas e ocorrências | Retrabalho frequente na redação institucional (`AvisosTab`/`OcorrenciaTab`) |
| `BLG-IA-05` | Baixa | Financeiro | Sugestão de plano de contas/centro de custo e mensagens de cobrança | Volume mensal de lançamentos e inadimplência justificar automação |
| `BLG-IA-06` | Baixa | RH | Resumo mensal de pendências de dossiê e vencimento de férias | **Parte determinística concluída (R$ 0/mês)** — banner recolhível em `RhTabs` |

### Fichas Resumidas

#### `BLG-IA-01` — Pareceres (Infantil) e PEI/Evolução (AEE)
- **Dor real:** redigir 20–30 pareceres por turma no fim do bimestre e transformar anotações soltas em relatórios estruturados de PEI/evolução.
- **Solução enxuta:** a partir de rubricas/habilidades marcadas e 3–4 tópicos rápidos, gerar um rascunho no tom institucional para revisão e edição antes de salvar.
- **Guardrail:** enviar apenas iniciais/primeiro nome; nunca enviar CPF, contatos ou laudos brutos completos para API externa.

#### `BLG-IA-02` — Extração de Documentos e Histórico Escolar Externo
- **Dor real:** digitação manual de RG/CPF/comprovante e dezenas de notas vindas em PDF/foto de transferências.
- **Solução enxuta:** upload → extração via *Structured Outputs* (JSON) pré-preenchendo o formulário e destacando campos ilegíveis ou ausentes.
- **Guardrail:** apenas pré-preenchimento (sem gravação automática); respeitar o fato de que o histórico interno permanece 100% consolidado automaticamente.

#### `BLG-IA-03` — Alerta Precoce de Risco Acadêmico
- **Dor real:** cruzar notas e faltas de todas as turmas para agir antes do fechamento do ano.
- **Solução enxuta:** cálculo determinístico no banco identifica risco (`< 75%` de frequência ou queda brusca entre bimestres); LLM entra apenas (opcional) para sintetizar um resumo semanal acionável por turma.
- **Guardrail:** regras matemáticas sempre no código/SQL, nunca delegadas à LLM.

#### `BLG-IA-04` — Comunicados, Atas e Ocorrências
- **Dor real:** padronizar linguagem e evitar textos ríspidos ou com erros em registros enviados às famílias.
- **Solução enxuta:** botão opcional *"Estruturar / Revisar tom"* dentro de `AvisosTab` e `OcorrenciaTab`, mantendo bloqueio de links externos.
- **Guardrail:** sanitização com `sanitizeText` / `sanitizeForPrompt` antes e depois do processamento.

#### `BLG-IA-05` — Categorização Financeira e Cobrança
- **Dor real:** classificar despesas recorrentes e redigir abordagens de renegociação.
- **Solução enxuta:** sugestão de categoria com confirmação em 1 clique + rascunho de mensagem por faixa de atraso.
- **Guardrail:** nunca alterar valores, vencimentos ou baixas automaticamente.

#### `BLG-IA-06` — Pendências de RH
- **Dor real:** monitorar documentos vencendo no dossiê e períodos de férias.
- **Solução enxuta:** varredura determinística de datas + resumo mensal opcional para o RH.
- **Guardrail:** nunca enviar salários, dados bancários ou `chavePix` para LLM externa.

---

## Trilha 2 — Operação, Auditoria e Automação (Skills / Agentes / Custo Zero de API)

| ID | Prioridade | Tipo | Ideia | Gatilho de Ativação |
| :--- | :--- | :--- | :--- | :--- |
| `BLG-OP-01` | Alta | Agente / Rotina SQL | Auditoria contínua (Censo Escolar + notas/faltas em aberto pré-boletim) | **Concluído (R$ 0/mês)** — abas `Auditoria / Censo` (Secretaria) e `Auditoria & Alertas` (Pedagógico) |
| `BLG-OP-02` | Alta | Skill / Script | Validador de Quadro de Horários (choque de professor e carga vs. matriz) | **Concluído (R$ 0/mês)** — alerta inline em `QuadroHorarioModal` + visão na unidade |
| `BLG-OP-03` | Média | Skill local | `csm-virada-ano-letivo` (runbook seguro `2026 → 2027`) | **Concluído (R$ 0/mês)** — skill `.agents/skills/csm-virada-ano-letivo` + `scripts/check_virada_ano.ts` |
| `BLG-OP-04` | Média | Evolução local | Expansão do FAQ institucional no Assistente Flutuante local | **Concluído (R$ 0/mês)** — regras de aprovação, 2ª chamada, atestado, declarações e auditorias |
| `BLG-OP-05` | Sob demanda | Skills adiadas | `etl-excel-legado-supabase` + agente `legacy-etl-analyst`; `print-a4-nextjs-tailwind` | Abertura da Onda 2 (Ensino Técnico/legado) ou novo projeto com impressão A4 |

### Notas da Trilha 2
- **`BLG-OP-01` (Auditoria Contínua):** varre cadastros sem CPF/CEP/vínculo de responsável, turmas sem grade e alunos sem nota/falta lançada antes da emissão de boletins.
- **`BLG-OP-02` (Validador de Horários):** detecta professor alocado em duas turmas no mesmo horário, janelas excessivas e divergência entre aulas alocadas no `quadro_horario` e carga prevista na `grade_curricular`.
- **`BLG-OP-03` (`csm-virada-ano-letivo`):** padroniza a sequência anual (consolidar históricos → criar ano/períodos → clonar matrizes → rematricular turmas → renovar contratos até `30/12` → auditar não matriculados).
- **`BLG-OP-04` (FAQ no Assistente):** amplia `src/lib/assistente/conhecimento.ts` com dúvidas operacionais da escola (segunda chamada, declarações, uniforme, regras de falta) mantendo custo zero e *deny-wins*.
- **`BLG-OP-05` (Skills adiadas):** mantidas fora das customizações ativas até que a demanda real apareça, evitando excesso de contexto para manter.

---

## Guardrails Obrigatórios para Qualquer Feature com LLM

1. **Anonimização de PII:** nunca enviar CPF, RG completo, telefone, endereço, laudo clínico bruto, salários, dados bancários ou `chavePix` a provedores externos.
2. **Segurança contra Prompt Injection:** usar `sanitizeForPrompt` (`src/lib/security/sanitize.ts`), separar instruções de dados (*Structured Outputs*) e **nunca** executar SQL ou código gerado por IA/usuário.
3. **Revisão humana:** todo conteúdo gerado nasce como rascunho editável; gravação apenas por ação explícita do usuário autenticado.
4. **RBAC, Multi-Unidade e Custo:** validar `requirePermission`, filtrar por `unidadeId`, aplicar `rateLimit`, auditar ações relevantes e configurar teto de custo mensal na API.

---

## Cadência de Revisão

- Revisitar este backlog **somente após estabilizar a operação real da Onda 1 (Educação Básica)** e coletar feedback concreto da equipe.
- Ao decidir evoluir, puxar **no máximo 1 item por ciclo**, validando adoção real antes de iniciar o próximo.
