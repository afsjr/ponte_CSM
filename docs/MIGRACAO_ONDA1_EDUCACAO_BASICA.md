# Mapeamento Onda 1 — Migração Sponte → Supabase (Educação Básica 2026)

> Documento gerado com base na inspeção real dos arquivos em `dados_brutos/` (285 arquivos `.xlsx`, fora do Git).

## 1. Escopo e Recortes Fechados

| Domínio | Status na Onda 1 | Regra / Motivo |
| :--- | :--- | :--- |
| **Educação Básica 2026** (`TiposCursoID IN (-1, -2, -3, -4)`) | **INCLUÍDO** | Educação Infantil, Ensino Fundamental I, Ensino Fundamental II (e Ensino Médio caso haja turmas). |
| **Técnico / Profissionalizantes / Livres** (`TiposCursoID IN (1, 2, 3)`) | **EXCLUÍDO** | Fora do escopo atual (Enfermagem, Flebotomia, APH, cursos livres). |
| **AEE (Atendimento Educacional Especializado)** | **EXCLUÍDO** | Módulo novo, inexistente no legado Sponte. |
| **Financeiro Legado** (`ContasReceber*`, `Lancamentos*`, `CNAB*`, `AlunosInadimplentes*`) | **EXCLUÍDO** | Pertence a alunos antigos — não será migrado na Onda 1. |
| **Senhas legadas** (`SenhaSponteNet`, `Usuarios.Senha`) | **EXCLUÍDO** | Nunca importar senhas/hashes legados; contas novas usam Supabase Auth (GoTrue). |

## 2. De-Para Oficial (Ordem Topológica de Carga)

| Ordem | Tabela Destino ([schema.ts](../src/db/schema.ts)) | Fonte Legada (`dados_brutos/`) | Regra Principal / Filtro |
| :---: | :--- | :--- | :--- |
| 1 | `ano_letivo` | `Turmas.xlsx` | Ano Letivo `2026` (`ativo = true`). |
| 2 | `nivel_ensino` / `serie` | `TiposCurso.xlsx`, `Series.xlsx`, `Turmas.xlsx` | Desdobra `CursoID=25 ("Fundamental 1º à 9º Ano")`: `Infantil 03/04/05` → Infantil (`ehInfantil=true`); `1º–5º Ano` → Fund I; `6º–9º Ano` → Fund II. |
| 3 | `sala` | `Salas.xlsx` | Salas referenciadas por EB 2026 + ativas não técnicas. |
| 4 | `disciplina` | `Disciplinas.xlsx` | Somente disciplinas usadas em `GradeTurmas`/`GradeDisciplinas`, `QuadroHorarios` ou `HabilitacoesProfessores` de EB 2026. |
| 5 | `turma` | `Turmas.xlsx` | 12 turmas EB 2026 (IDs `209..220`). `TurnoID`: `-1→manha`, `-2→tarde`, `-3→noite`, `-4→integral`. `Situacao`: `-1/-3→aberta`, `-2→encerrada`. |
| 6 | `grade_curricular` | `GradeTurmas.xlsx`, `GradeDisciplinas.xlsx` | Deduplicada por `serieId + disciplinaId`. |
| 7 | `pessoa`, `pessoa_classificacao`, `dados_funcionario`, `endereco`, `contato` | `Funcionarios.xlsx`, `Cargos.xlsx`, `Cidades.xlsx`, `Bairros.xlsx`, `EmailsPessoas.xlsx` | 31 funcionários ativos (22 professores). **Regra de segurança:** entram com `situacao = 'inativo'` até liberação explícita pelo Admin em `/configuracoes`. |
| 8 | `pessoa`, `pessoa_classificacao`, `dados_aluno`, `endereco`, `contato` | `Alunos.xlsx`, `AlunosEmpresas.xlsx` | 185 alunos únicos matriculados nas 12 turmas EB 2026. |
| 9 | `pessoa`, `pessoa_classificacao`, `endereco`, `contato` | `Responsaveis.xlsx` | 159 responsáveis vinculados aos alunos EB 2026. |
| 10 | `vinculo_responsavel_aluno` | `AlunosResponsaveis.xlsx`, `TiposResponsaveis.xlsx`, `Alunos.xlsx` | Consolida grau de parentesco (`-1→Pai`, `-2→Mãe`, `-3→Responsável`), `responsavelFinanceiro`, `responsavelPedagogico` e `autorizadoRetirada`. |
| 11 | `matricula` | `TurmaAlunos.xlsx`, `ContratosTurmas.xlsx` | 189 registros EB 2026; `Removido=1 → cancelado`, `Transferido=1 → transferido`. |
| 12 | `turma_docente` | `HabilitacoesProfessores.xlsx` | Somente combinações válidas de turma EB 2026 + disciplina EB 2026 + funcionário ativo. |
| 13 | `quadro_horario` | `QuadroHorarios.xlsx` | Agrupado por `turmaId + disciplinaId + diaSemana` → `quantidadeAulas`. |
| 14 | `calendario_pedagogico` | `CalendarioDetalhes.xlsx` | Eventos/feriados do ano `2026`. |

## 3. Anomalias Conhecidas e Higienização Automática

1. **Typo em nome de turma:** `3º AN0 - 2026` (zero no lugar de `O`) é normalizado para `3º Ano - 2026`.
2. **CPFs inválidos ou duplicados:** `000.000.000-00` e CPFs com dígito inválido viram `null`. Em duplicidade, o primeiro registro mantém o CPF e os demais recebem `null` com registro de anomalia (respeitando `UNIQUE` em `pessoa.cpf`).
3. **Múltiplos registros de matrícula em 2026:** 4 alunos possuem mais de 1 linha em `TurmaAlunos`; o código de matrícula recebe sufixo `-<TurmaAlunoID>` em caso de colisão e o status respeita `Removido`/`Transferido`.
4. **Salas não vinculadas no legado:** 8 das 12 turmas EB 2026 possuem `SalaID=0`; entram com `salaId = null` para vínculo manual pela Coordenação.
5. **Sanitização:** todos os textos importados passam por `sanitizeText` / `sanitizeEmail` ([sanitize.ts](../src/lib/security/sanitize.ts)).

## 4. Estratégia de Idempotência

- **Sem `TRUNCATE`:** o script nunca apaga dados existentes.
- **UUID v5 determinístico:** `sponte:<entidade>:<id_legado>` gera sempre o mesmo UUID (RFC 4122 v5).
- **`ON CONFLICT DO UPDATE / DO NOTHING`:** reexecuções atualizam ou ignoram registros sem duplicação.

## 5. Como Executar

```bash
# 1. Dry-run (somente leitura + relatório de conciliação)
npx tsx scripts/etl_onda1_educacao_basica.ts --dry-run

# 2. Carga real (somente após aprovação do relatório e testes de RLS!)
npx tsx scripts/etl_onda1_educacao_basica.ts --apply --confirm-onda1
```
