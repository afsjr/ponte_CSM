---
name: csm-virada-ano-letivo
description: >-
  Use ao planejar, auditar ou executar a virada de ano letivo na Secretaria CSM
  (ex.: 2026 → 2027), cobrindo consolidação de históricos, criação de períodos,
  clonagem de matriz curricular, validação de horários e rematrícula em lote.
---

# CSM — Runbook de Virada de Ano Letivo

Sequência segura, idempotente e auditável para encerrar o ano letivo atual e preparar o próximo ano sem perder históricos nem duplicar registros.

## Checklist Obrigatório (na ordem)

### 1. Diagnóstico Inicial (somente leitura)
Execute o verificador antes de qualquer mutação:
```bash
npx tsx scripts/check_virada_ano.ts --ano <ANO_ATUAL>
```
Confira:
- Total de turmas e matrículas ativas.
- Alunos sem CPF ou sem vínculo de responsável (`Auditoria / Censo` na Secretaria).
- Se o próximo ano (`<ANO_ATUAL + 1>`) já foi criado e possui `grade_curricular` clonada.

### 2. Fechamento Pedagógico do Ano Atual
- Abra **Pedagógico > Auditoria & Alertas** (Coordenação/Admin) e zere **Notas em Aberto** nas turmas regulares (Fundamental/Técnico).
- Revise alunos em **Risco Acadêmico** (`< 75%` frequência ou média oficial `< 6,0`) antes de fechar o último período/recuperação.

### 3. Consolidação Automática do Histórico Escolar
- Em **Secretaria > Histórico Escolar**, use a consolidação automática (`consolidarHistoricoAutomatico`) — nunca digite notas internas manualmente.
- Garanta que a média oficial considere apenas disciplinas `obrigatoria && compoeMedia && tipoBase === 'basica'`.

### 4. Criação do Novo Ano Letivo e Períodos Avaliativos
- Em **Secretaria > Ano Letivo**, crie `<ANO_ATUAL + 1>` confirmando `data_encerramento_contratos = 30/12/<ANO_ATUAL + 1>` (vigência EB).
- Configure os períodos avaliativos (`4 bimestres` ou `3 trimestres`) via `configurarPeriodosAnoLetivo` sem sobreposição de datas.

### 5. Clonagem da Matriz Curricular
- Em **Pedagógico > Grades Curriculares**, use **Clonar Matriz** (`clonarMatrizCurricular`) de `<ANO_ATUAL>` para `<ANO_ATUAL + 1>`.
- Revise `obrigatoria`, `compoeMedia` e `formaAvaliacao` das disciplinas complementares.

### 6. Turmas, Professores e Quadro de Horários
- Crie as turmas do novo ano letivo e vincule apenas professores reais em `turma_docente`.
- Monte o `quadro_horario` de cada turma verificando o validador automático no modal: **0 conflitos de professor**, **0 sobreposições na turma** e carga semanal alinhada à grade curricular.

### 7. Rematrícula Individual ou em Lote
- Em **Secretaria > Matrículas**, utilize `rematricularAluno` ou `rematricularTurmaEmLote`:
  - Sincroniza `dados_aluno.turma_atual_id`.
  - Renova contrato opcionalmente até `30/12/<ANO_ATUAL + 1>`.
  - Clona PEI do AEE quando aplicável.
  - Grava trilha completa em `audit_log`.

### 8. Auditoria Pós-Virada & Segurança
- Rode novamente `npx tsx scripts/check_virada_ano.ts --ano <ANO_ATUAL>`.
- Confira na aba **Matrículas** os alunos com status derivado `Não matriculado` no próximo ano (evasão/transferência/renovação pendente) — **nunca apague** cadastros antigos.
- Valide o isolamento com `npx tsx scripts/test_rls.ts`.
