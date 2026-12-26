---
schema_version: 1
id: OPP-20261226-9p4x
verb: restructure
state: applied
safety_net:
  kind: existing
  green_before: true
  green_after: true
preservation:
  method: tests
  evidence:
    - safety-net/before.txt
    - safety-net/after.txt
measurement:
  before: "src/actions/secretaria.ts: 1710 linhas; 6 funcoes delete* duplicadas (~180 linhas); rematricularAluno: 240 linhas"
  after: "src/actions/secretaria.ts: 1735 linhas (com tipos e assinaturas explicitas dos helpers); 6 funcoes delete* delegando para 1 helper auditado; rematricularAluno orquestrando 4 helpers coesos"
change_set:
  - chg: CHG-001
    file: src/actions/secretaria.ts
    purpose: Extrair helper inativarRegistroComAuditoria e eliminar duplicacao nas 6 funcoes delete*
  - chg: CHG-002
    file: src/actions/secretaria.ts
    purpose: Decompor rematricularAluno em 4 helpers privados mantendo ordem exata das queries transacionais
approval:
  by: user
  at: 2026-12-26T18:44:11-03:00
reversible_via:
  - CHG-001.diff
  - CHG-002.diff
---

## O que foi feito

1. **CHG-001 (Remove Duplication / Extract Method)**: criado `inativarRegistroComAuditoria` em `src/actions/secretaria.ts` e delegadas `deleteContrato`, `deleteDocumentoGerado`, `deleteMatricula`, `deleteAnoLetivo`, `deleteOcorrencia` e `deleteHistorico`, preservando exatamente mensagens, `setValues`, `auditLog` e `revalidatePath`.
2. **CHG-002 (Extract Method)**: decomposto o miolo transacional de `rematricularAluno` em `validarPreRequisitosRematricula`, `sincronizarDadosAlunoRematricula`, `renovarContratoNaRematricula` e `clonarPeiNaRematricula`, mantendo ordem de queries, idempotência e revalidações.

## Evidências

- Antes: [safety-net/before.txt](safety-net/before.txt) (3/3 suites, 18/18 testes passando)
- Depois: [safety-net/after.txt](safety-net/after.txt) (0 erros TypeScript, 3/3 suites, 18/18 testes passando)
- Diffs reversíveis: [CHG-001.diff](CHG-001.diff) e [CHG-002.diff](CHG-002.diff)
