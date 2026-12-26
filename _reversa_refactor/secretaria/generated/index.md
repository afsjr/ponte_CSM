# Índice de Qualidade de Código: secretaria

> GENERATED view por `/reversa-refactor`. Não edite manualmente; regenere via pipeline.

- **Contexto**: `secretaria`
- **Políticas ativas**: `control_mode: gated` | `safety_net_policy: require-characterization`
- **Atualizado em**: 2026-12-26

## Oportunidades (ordenadas por ROI)

| # | ID | Verbo | Confiança | Custo | Estado | Especialista | Título |
|---|----|-------|-----------|-------|--------|--------------|--------|
| 1 | `OPP-20261226-9p4x` | `restructure` | green | low | `applied` | `/reversa-restructure` | Unificar inativação auditada duplicada e decompor rematricularAluno |
| 2 | `OPP-20261226-7k2m` | `modularize` | green | medium | `proposed` | `/reversa-modularize` | Modularizar o arquivo monolítico src/actions/secretaria.ts por subdomínio |
| 3 | `OPP-20261226-3v8q` | `optimize` | yellow | medium | `proposed` | `/reversa-optimize` | Eliminar loops N+1 em rematricularTurmaEmLote, getContratos e getHistoricoCompletoAluno |
| 4 | `OPP-20261226-5m1c` | `standardize` | yellow | low | `proposed` | `/reversa-standardize` | Padronizar filtro multi-tenant (unidadeId) e sanitização nas actions legadas de secretaria |
| 5 | `OPP-20261226-2h6n` | `restructure` | yellow | medium | `proposed` | `/reversa-restructure` | Decompor telas longas da Secretaria e extrair modal de exclusão auditada e formatadores |
| 6 | `OPP-20261226-8r9t` | `prune` | red | low | `proposed` | `/reversa-prune` | Auditar código candidato a morto na Secretaria (actions legadas e botão runSeedMock) |

## Ordem sugerida de encadeamento

1. `OPP-20261226-9p4x` (`restructure` em `src/actions/secretaria.ts`)
2. `OPP-20261226-7k2m` (`modularize` em `src/actions/secretaria.ts`)
3. `OPP-20261226-3v8q` (`optimize` contra loops N+1)
4. `OPP-20261226-5m1c` (`standardize` de `unidadeId` e sanitização)
5. `OPP-20261226-2h6n` (`restructure` das telas e componentes de UI)
6. `OPP-20261226-8r9t` (`prune` com `death-proof` e confirmação do usuário)

## Transformações aplicadas

- `OPP-20261226-9p4x` (`restructure`, `applied` em 2026-12-26): [transformation.md](../transformations/OPP-20261226-9p4x-inativacao-e-rematricula/transformation.md) (`CHG-001.diff`, `CHG-002.diff`, 18/18 testes verdes antes e depois).
