'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { eq, and, inArray, or, ilike } from 'drizzle-orm';
import { db } from '@/db';
import {
  pessoa,
  pessoaClassificacao,
  dadosFuncionario,
  usuarioUnidade,
  contato,
  auditLog,
} from '@/db/schema';
import { requirePermission } from '@/lib/auth/guards';
import { invalidateUserPermissionsCache, type PerfilAcesso } from '@/lib/auth/rbac';
import { sanitizeText, sanitizeOptionalText, sanitizeSearchTerm } from '@/lib/security/sanitize';
import { withIdempotency, buildDeterministicIdempotencyKey } from '@/lib/security/idempotency';

const perfilAcessoSchema = z.enum([
  'admin',
  'secretaria',
  'coordenacao',
  'professor',
  'aee',
  'financeiro',
  'rh',
]);

const liberarAcessoSchema = z.object({
  pessoaId: z.string().uuid('ID de pessoa inválido'),
  perfilAcesso: perfilAcessoSchema,
  cargo: z.string().optional(),
  departamento: z.string().optional(),
  idempotencyKey: z.string().optional(),
});

const revogarAcessoSchema = z.object({
  pessoaId: z.string().uuid('ID de pessoa inválido'),
  situacao: z.enum(['inativo', 'suspenso']),
  motivo: z
    .string()
    .transform(v => sanitizeText(v, { maxLength: 500 }))
    .refine(v => v.length >= 5, 'Informe um motivo com ao menos 5 caracteres'),
  idempotencyKey: z.string().optional(),
});

export type UsuarioAcessoItem = {
  id: string;
  nomeCompleto: string;
  cpf: string | null;
  email: string | null;
  situacao: string;
  tipos: string[];
  perfilAcesso: PerfilAcesso | null;
  cargo: string | null;
  departamento: string | null;
  createdAt: Date;
};

export type ListarUsuariosAcessoFiltro = {
  busca?: string;
  status?: 'todos' | 'pendentes' | 'ativos' | 'bloqueados';
  apenasProfessores?: boolean;
};

export async function listarUsuariosAcesso(filtro: ListarUsuariosAcessoFiltro = {}) {
  const { unidadeId } = await requirePermission('canAccessConfiguracoes');

  const safeBusca = filtro.busca ? sanitizeSearchTerm(filtro.busca, 100) : '';

  const classifRows = await db
    .select({
      pessoaId: pessoaClassificacao.pessoaId,
      tipo: pessoaClassificacao.tipo,
    })
    .from(pessoaClassificacao)
    .where(inArray(pessoaClassificacao.tipo, ['funcionario', 'interessado']));

  const tiposByPessoa = new Map<string, string[]>();
  for (const row of classifRows) {
    const arr = tiposByPessoa.get(row.pessoaId) ?? [];
    if (!arr.includes(row.tipo)) arr.push(row.tipo);
    tiposByPessoa.set(row.pessoaId, arr);
  }

  const pessoaIds = Array.from(tiposByPessoa.keys());
  if (pessoaIds.length === 0) {
    return [] as UsuarioAcessoItem[];
  }

  const conditions = [inArray(pessoa.id, pessoaIds)];

  if (filtro.status === 'pendentes') {
    conditions.push(eq(pessoa.situacao, 'inativo'));
  } else if (filtro.status === 'ativos') {
    conditions.push(eq(pessoa.situacao, 'ativo'));
  } else if (filtro.status === 'bloqueados') {
    conditions.push(inArray(pessoa.situacao, ['suspenso', 'inativo']));
  }

  if (safeBusca) {
    const pattern = `%${safeBusca}%`;
    conditions.push(
      or(ilike(pessoa.nomeCompleto, pattern), ilike(pessoa.cpf, pattern))!
    );
  }

  const [pessoasRows, funcRows, emailRows] = await Promise.all([
    db
      .select({
        id: pessoa.id,
        nomeCompleto: pessoa.nomeCompleto,
        cpf: pessoa.cpf,
        situacao: pessoa.situacao,
        createdAt: pessoa.createdAt,
      })
      .from(pessoa)
      .where(and(...conditions))
      .orderBy(pessoa.nomeCompleto),
    db
      .select({
        pessoaId: dadosFuncionario.pessoaId,
        perfilAcesso: dadosFuncionario.perfilAcesso,
        cargo: dadosFuncionario.cargo,
        departamento: dadosFuncionario.departamento,
      })
      .from(dadosFuncionario)
      .where(inArray(dadosFuncionario.pessoaId, pessoaIds)),
    db
      .select({
        pessoaId: contato.pessoaId,
        valor: contato.valor,
        principal: contato.principal,
      })
      .from(contato)
      .where(and(inArray(contato.pessoaId, pessoaIds), eq(contato.tipo, 'email'))),
  ]);

  const funcMap = new Map(funcRows.map(f => [f.pessoaId, f]));
  const emailMap = new Map<string, string>();
  for (const e of emailRows) {
    if (!emailMap.has(e.pessoaId) || e.principal) {
      emailMap.set(e.pessoaId, e.valor);
    }
  }

  let items: UsuarioAcessoItem[] = pessoasRows.map(p => {
    const func = funcMap.get(p.id);
    return {
      id: p.id,
      nomeCompleto: p.nomeCompleto,
      cpf: p.cpf,
      email: emailMap.get(p.id) ?? null,
      situacao: p.situacao,
      tipos: tiposByPessoa.get(p.id) ?? [],
      perfilAcesso: (func?.perfilAcesso as PerfilAcesso | null) ?? null,
      cargo: func?.cargo ?? null,
      departamento: func?.departamento ?? null,
      createdAt: p.createdAt,
    };
  });

  if (filtro.apenasProfessores) {
    items = items.filter(
      item =>
        item.perfilAcesso === 'professor' ||
        /professor|docente/i.test(item.cargo ?? '')
    );
  }

  return items;
}

export async function liberarAcessoUsuario(input: {
  pessoaId: string;
  perfilAcesso: PerfilAcesso;
  cargo?: string;
  departamento?: string;
  idempotencyKey?: string;
}) {
  try {
    const { user, unidadeId } = await requirePermission('canAccessConfiguracoes');
    const parsed = liberarAcessoSchema.parse(input);
    const cleanCargo = sanitizeOptionalText(parsed.cargo, { maxLength: 100 });
    const cleanDepartamento = sanitizeOptionalText(parsed.departamento, { maxLength: 100 });

    const effectiveKey =
      parsed.idempotencyKey ||
      buildDeterministicIdempotencyKey('liberar_acesso', [
        parsed.pessoaId,
        parsed.perfilAcesso,
        cleanCargo,
        cleanDepartamento,
      ]);

    return await withIdempotency(
      {
        key: effectiveKey,
        unidadeId,
        userId: user.id,
        action: 'liberar_acesso_usuario',
        payload: {
          pessoaId: parsed.pessoaId,
          perfilAcesso: parsed.perfilAcesso,
          cargo: cleanCargo,
          departamento: cleanDepartamento,
        },
        ttlSeconds: 120,
      },
      async () => {
        const result = await db.transaction(async (tx) => {
          const [pessoaAtual] = await tx
            .select()
            .from(pessoa)
            .where(eq(pessoa.id, parsed.pessoaId))
            .limit(1);

          if (!pessoaAtual) {
            throw new Error('Usuário não encontrado.');
          }

          const [funcAtual] = await tx
            .select()
            .from(dadosFuncionario)
            .where(eq(dadosFuncionario.pessoaId, parsed.pessoaId))
            .limit(1);

          await tx
            .update(pessoa)
            .set({ situacao: 'ativo', updatedAt: new Date() })
            .where(eq(pessoa.id, parsed.pessoaId));

          const [vinculoUnidadeAtual] = await tx
            .select()
            .from(usuarioUnidade)
            .where(
              and(
                eq(usuarioUnidade.pessoaId, parsed.pessoaId),
                eq(usuarioUnidade.unidadeId, unidadeId)
              )
            )
            .limit(1);

          if (vinculoUnidadeAtual) {
            await tx
              .update(usuarioUnidade)
              .set({
                situacao: 'ativo',
                perfilAcesso: parsed.perfilAcesso,
                cargo: cleanCargo ?? vinculoUnidadeAtual.cargo,
                departamento: cleanDepartamento ?? vinculoUnidadeAtual.departamento,
                updatedAt: new Date(),
              })
              .where(eq(usuarioUnidade.id, vinculoUnidadeAtual.id));
          } else {
            await tx.insert(usuarioUnidade).values({
              pessoaId: parsed.pessoaId,
              unidadeId,
              situacao: 'ativo',
              perfilAcesso: parsed.perfilAcesso,
              cargo: cleanCargo,
              departamento: cleanDepartamento,
            });
          }

          const [classifFunc] = await tx
            .select({ id: pessoaClassificacao.id })
            .from(pessoaClassificacao)
            .where(
              and(
                eq(pessoaClassificacao.pessoaId, parsed.pessoaId),
                eq(pessoaClassificacao.tipo, 'funcionario')
              )
            )
            .limit(1);

          if (!classifFunc) {
            await tx.insert(pessoaClassificacao).values({
              pessoaId: parsed.pessoaId,
              tipo: 'funcionario',
            });
          }

          if (funcAtual) {
            await tx
              .update(dadosFuncionario)
              .set({
                perfilAcesso: parsed.perfilAcesso,
                cargo: cleanCargo ?? funcAtual.cargo,
                departamento: cleanDepartamento ?? funcAtual.departamento,
                updatedAt: new Date(),
              })
              .where(eq(dadosFuncionario.pessoaId, parsed.pessoaId));
          } else {
            await tx.insert(dadosFuncionario).values({
              pessoaId: parsed.pessoaId,
              perfilAcesso: parsed.perfilAcesso,
              cargo: cleanCargo,
              departamento: cleanDepartamento,
            });
          }

          await tx.insert(auditLog).values({
            unidadeId,
            usuarioId: user.id,
            acao: 'update',
            tabela: 'pessoa',
            registroId: parsed.pessoaId,
            dadosAntigos: {
              situacao: pessoaAtual.situacao,
              perfilAcesso: funcAtual?.perfilAcesso ?? null,
              cargo: funcAtual?.cargo ?? null,
              departamento: funcAtual?.departamento ?? null,
            },
            motivo: `Liberação de acesso pelo administrador (perfil: ${parsed.perfilAcesso})`,
          });

          return { success: true as const };
        });

        invalidateUserPermissionsCache(parsed.pessoaId);
        revalidatePath('/configuracoes');
        revalidatePath('/rh');
        return result;
      }
    );
  } catch (error: any) {
    console.error('Erro ao liberar acesso:', error);
    return {
      success: false as const,
      error: error?.message || 'Erro ao liberar acesso do usuário.',
    };
  }
}

export async function revogarAcessoUsuario(input: {
  pessoaId: string;
  situacao: 'inativo' | 'suspenso';
  motivo: string;
  idempotencyKey?: string;
}) {
  try {
    const { user, unidadeId } = await requirePermission('canAccessConfiguracoes');
    const parsed = revogarAcessoSchema.parse(input);

    if (parsed.pessoaId === user.id) {
      return {
        success: false as const,
        error: 'Não é permitido bloquear a própria conta de administrador.',
      };
    }

    const effectiveKey =
      parsed.idempotencyKey ||
      buildDeterministicIdempotencyKey('revogar_acesso', [
        parsed.pessoaId,
        parsed.situacao,
        parsed.motivo,
      ]);

    return await withIdempotency(
      {
        key: effectiveKey,
        unidadeId,
        userId: user.id,
        action: 'revogar_acesso_usuario',
        payload: {
          pessoaId: parsed.pessoaId,
          situacao: parsed.situacao,
          motivo: parsed.motivo,
        },
        ttlSeconds: 120,
      },
      async () => {
        const result = await db.transaction(async (tx) => {
          const [pessoaAtual] = await tx
            .select()
            .from(pessoa)
            .where(eq(pessoa.id, parsed.pessoaId))
            .limit(1);

          if (!pessoaAtual) {
            throw new Error('Usuário não encontrado.');
          }

          if (unidadeId) {
            await tx
              .update(usuarioUnidade)
              .set({ situacao: parsed.situacao, updatedAt: new Date() })
              .where(
                and(
                  eq(usuarioUnidade.pessoaId, parsed.pessoaId),
                  eq(usuarioUnidade.unidadeId, unidadeId)
                )
              );

            const outrosVinculosAtivos = await tx
              .select({ id: usuarioUnidade.id })
              .from(usuarioUnidade)
              .where(
                and(
                  eq(usuarioUnidade.pessoaId, parsed.pessoaId),
                  eq(usuarioUnidade.situacao, 'ativo')
                )
              )
              .limit(1);

            if (outrosVinculosAtivos.length === 0) {
              await tx
                .update(pessoa)
                .set({ situacao: parsed.situacao, updatedAt: new Date() })
                .where(eq(pessoa.id, parsed.pessoaId));
            }
          } else {
            await tx
              .update(pessoa)
              .set({ situacao: parsed.situacao, updatedAt: new Date() })
              .where(eq(pessoa.id, parsed.pessoaId));
          }

          await tx.insert(auditLog).values({
            unidadeId,
            usuarioId: user.id,
            acao: 'update',
            tabela: 'pessoa',
            registroId: parsed.pessoaId,
            dadosAntigos: { situacao: pessoaAtual.situacao },
            motivo: parsed.motivo,
          });

          return { success: true as const };
        });

        invalidateUserPermissionsCache(parsed.pessoaId);
        revalidatePath('/configuracoes');
        revalidatePath('/rh');
        return result;
      }
    );
  } catch (error: any) {
    console.error('Erro ao revogar acesso:', error);
    return {
      success: false as const,
      error: error?.message || 'Erro ao revogar acesso do usuário.',
    };
  }
}
