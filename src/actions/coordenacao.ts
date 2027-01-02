'use server';

import { db } from '@/db';
import {
  calendarioPedagogico,
  pessoa,
  disciplina,
  anoLetivo,
  matricula,
  periodoAvaliativo,
  avaliacao,
  nota,
  turma,
  gradeCurricular,
} from '@/db/schema';
import { eq, and, asc, inArray } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { requirePermission } from '@/lib/auth/guards';
import { sanitizeOptionalText, sanitizeText } from '@/lib/security/sanitize';
import { registrarAuditoria } from '@/actions/audit';
import {
  arredondarNotaEscolar,
  calcularMediaBimestral,
  parseNotaEscolar,
} from '@/lib/utils/pedagogico';

async function ensurePeriodosAno(anoLetivoId: string, unidadeId: string) {
  let periodos = await db
    .select()
    .from(periodoAvaliativo)
    .where(
      and(
        eq(periodoAvaliativo.anoLetivoId, anoLetivoId),
        eq(periodoAvaliativo.unidadeId, unidadeId)
      )
    )
    .orderBy(asc(periodoAvaliativo.numero));

  if (periodos.length === 0) {
    const [anoObj] = await db
      .select()
      .from(anoLetivo)
      .where(eq(anoLetivo.id, anoLetivoId));

    const anoInt = anoObj?.ano ?? new Date().getFullYear();

    await db.insert(periodoAvaliativo).values([
      {
        unidadeId,
        anoLetivoId,
        nome: '1º Bimestre',
        numero: 1,
        dataInicio: new Date(`${anoInt}-02-01`),
        dataFim: new Date(`${anoInt}-04-30`),
        tipo: 'bimestre' as const,
      },
      {
        unidadeId,
        anoLetivoId,
        nome: '2º Bimestre',
        numero: 2,
        dataInicio: new Date(`${anoInt}-05-01`),
        dataFim: new Date(`${anoInt}-07-15`),
        tipo: 'bimestre' as const,
      },
      {
        unidadeId,
        anoLetivoId,
        nome: '3º Bimestre',
        numero: 3,
        dataInicio: new Date(`${anoInt}-08-01`),
        dataFim: new Date(`${anoInt}-09-30`),
        tipo: 'bimestre' as const,
      },
      {
        unidadeId,
        anoLetivoId,
        nome: '4º Bimestre',
        numero: 4,
        dataInicio: new Date(`${anoInt}-10-01`),
        dataFim: new Date(`${anoInt}-12-15`),
        tipo: 'bimestre' as const,
      },
    ]);

    periodos = await db
      .select()
      .from(periodoAvaliativo)
      .where(
        and(
          eq(periodoAvaliativo.anoLetivoId, anoLetivoId),
          eq(periodoAvaliativo.unidadeId, unidadeId)
        )
      )
      .orderBy(asc(periodoAvaliativo.numero));
  }

  return periodos;
}

// --- NOTAS (BOLETIM DINÂMICO POR PERÍODO: BIMESTRES / TRIMESTRES / SEMESTRES) ---

export async function getNotasAluno(alunoId: string, anoLetivoId: string) {
  try {
    const { unidadeId } = await requirePermission('canAccessPedagogico');

    const [mat] = await db
      .select({ id: matricula.id, turmaId: matricula.turmaId })
      .from(matricula)
      .where(
        and(
          eq(matricula.alunoId, alunoId),
          eq(matricula.anoLetivoId, anoLetivoId),
          eq(matricula.status, 'ativo'),
          ...(unidadeId ? [eq(matricula.unidadeId, unidadeId)] : [])
        )
      )
      .limit(1);

    if (!mat) {
      return { success: true, data: [] };
    }

    const periodos = await ensurePeriodosAno(anoLetivoId, unidadeId);
    const periodoById = new Map(periodos.map(p => [p.id, p.numero]));
    const periodoIds = periodos.map(p => p.id);

    if (periodoIds.length === 0) {
      return { success: true, data: [] };
    }

    const avs = await db
      .select({
        id: avaliacao.id,
        disciplinaId: avaliacao.disciplinaId,
        periodoAvaliativoId: avaliacao.periodoAvaliativoId,
        peso: avaliacao.peso,
        disciplinaNome: disciplina.nome,
        disciplinaSigla: disciplina.sigla,
      })
      .from(avaliacao)
      .innerJoin(disciplina, eq(avaliacao.disciplinaId, disciplina.id))
      .where(
        and(
          eq(avaliacao.turmaId, mat.turmaId),
          eq(avaliacao.ativo, true),
          inArray(avaliacao.periodoAvaliativoId, periodoIds)
        )
      );

    const avIds = avs.map(a => a.id);
    const notasAluno =
      avIds.length > 0
        ? await db
            .select()
            .from(nota)
            .where(
              and(
                eq(nota.matriculaId, mat.id),
                inArray(nota.avaliacaoId, avIds)
              )
            )
        : [];

    const notaByAv = new Map(notasAluno.map(n => [n.avaliacaoId, n.valor]));

    const porDisciplina = new Map<
      string,
      {
        disciplinaId: string;
        disciplinaNome: string;
        disciplinaSigla: string | null;
        porBimestre: Record<number, Array<{ valor: number | null; peso: number }>>;
      }
    >();

    for (const av of avs) {
      const bim = periodoById.get(av.periodoAvaliativoId);
      if (!bim) continue;

      let entry = porDisciplina.get(av.disciplinaId);
      if (!entry) {
        entry = {
          disciplinaId: av.disciplinaId,
          disciplinaNome: av.disciplinaNome,
          disciplinaSigla: av.disciplinaSigla,
          porBimestre: { 1: [], 2: [], 3: [], 4: [] },
        };
        porDisciplina.set(av.disciplinaId, entry);
      }

      const rawVal = notaByAv.get(av.id);
      const valEscalaDez = rawVal !== null && rawVal !== undefined ? rawVal / 100 : null;
      entry.porBimestre[bim].push({ valor: valEscalaDez, peso: av.peso });
    }

    const resultado = Array.from(porDisciplina.values()).map(d => {
      const m1 = calcularMediaBimestral(d.porBimestre[1]).media;
      const m2 = calcularMediaBimestral(d.porBimestre[2]).media;
      const m3 = calcularMediaBimestral(d.porBimestre[3]).media;
      const m4 = calcularMediaBimestral(d.porBimestre[4]).media;

      const mediaFinalCalc = calcularMediaBimestral([
        { valor: m1 },
        { valor: m2 },
        { valor: m3 },
        { valor: m4 },
      ]);

      return {
        id: `${mat.id}-${d.disciplinaId}`,
        disciplinaId: d.disciplinaId,
        disciplinaNome: d.disciplinaNome,
        disciplinaSigla: d.disciplinaSigla,
        bimestre1: m1 !== null ? Math.round(m1 * 100) : null,
        bimestre2: m2 !== null ? Math.round(m2 * 100) : null,
        bimestre3: m3 !== null ? Math.round(m3 * 100) : null,
        bimestre4: m4 !== null ? Math.round(m4 * 100) : null,
        mediaFinal:
          mediaFinalCalc.media !== null
            ? Math.round(mediaFinalCalc.media * 100)
            : null,
      };
    });

    return { success: true, data: resultado };
  } catch (error: any) {
    console.error('Erro ao buscar notas do aluno:', error);
    return { success: false, error: error.message };
  }
}

export async function upsertNotasBoletim(data: {
  alunoId: string;
  anoLetivoId: string;
  disciplinaId: string;
  bimestre1?: number | string | null;
  bimestre2?: number | string | null;
  bimestre3?: number | string | null;
  bimestre4?: number | string | null;
  notasPorPeriodo?: Record<number, number | string | null | undefined>;
  conceitosPorPeriodo?: Record<number, string | null | undefined>;
}) {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');

    const [mat] = await db
      .select({ id: matricula.id, turmaId: matricula.turmaId })
      .from(matricula)
      .where(
        and(
          eq(matricula.alunoId, data.alunoId),
          eq(matricula.anoLetivoId, data.anoLetivoId),
          eq(matricula.status, 'ativo')
        )
      )
      .limit(1);

    if (!mat) {
      return { success: false, error: 'Matrícula ativa não encontrada para o aluno neste ano letivo' };
    }

    const periodos = await ensurePeriodosAno(data.anoLetivoId, unidadeId);

    // Fluxo conceitual (disciplinas não obrigatórias ou configuradas como conceituais)
    if (data.conceitosPorPeriodo) {
      for (const [numStr, rawConceito] of Object.entries(data.conceitosPorPeriodo)) {
        if (rawConceito === undefined) continue;
        const num = Number(numStr);
        const periodo = periodos.find(p => p.numero === num);
        if (!periodo) continue;

        const conceito = sanitizeOptionalText(String(rawConceito ?? ''), { maxLength: 250 });

        let [av] = await db
          .select()
          .from(avaliacao)
          .where(
            and(
              eq(avaliacao.turmaId, mat.turmaId),
              eq(avaliacao.disciplinaId, data.disciplinaId),
              eq(avaliacao.periodoAvaliativoId, periodo.id),
              eq(avaliacao.descricao, 'Nota Bimestral'),
              eq(avaliacao.ativo, true)
            )
          )
          .limit(1);

        if (!av) {
          [av] = await db
            .insert(avaliacao)
            .values({
              unidadeId,
              turmaId: mat.turmaId,
              disciplinaId: data.disciplinaId,
              periodoAvaliativoId: periodo.id,
              descricao: 'Nota Bimestral',
              peso: 1,
              valorMaximo: 1000,
              dataAplicacao: new Date(),
              tipo: 'prova',
            })
            .returning();
        }

        const [notaExistente] = await db
          .select({ id: nota.id })
          .from(nota)
          .where(
            and(
              eq(nota.avaliacaoId, av.id),
              eq(nota.matriculaId, mat.id)
            )
          )
          .limit(1);

        if (notaExistente) {
          await db
            .update(nota)
            .set({
              valor: null,
              observacao: conceito,
              lancadaPorId: user.id,
              lancadaEm: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(nota.id, notaExistente.id));
        } else if (conceito !== null) {
          await db.insert(nota).values({
            unidadeId,
            avaliacaoId: av.id,
            matriculaId: mat.id,
            valor: null,
            observacao: conceito,
            lancadaPorId: user.id,
          });
        }
      }

      revalidatePath('/pedagogico');
      return { success: true };
    }

    const entradas: Array<{ numero: number; raw: number | string | null | undefined }> = data.notasPorPeriodo
      ? Object.entries(data.notasPorPeriodo).map(([num, raw]) => ({ numero: Number(num), raw }))
      : [
          { numero: 1, raw: data.bimestre1 },
          { numero: 2, raw: data.bimestre2 },
          { numero: 3, raw: data.bimestre3 },
          { numero: 4, raw: data.bimestre4 },
        ];

    for (const item of entradas) {
      const parsed = parseNotaEscolar(item.raw);
      if (!parsed.valid) {
        return { success: false, error: `Período ${item.numero}: ${parsed.error}` };
      }
    }

    for (const item of entradas) {
      if (item.raw === undefined) continue;
      const periodo = periodos.find(p => p.numero === item.numero);
      if (!periodo) continue;

      const parsed = parseNotaEscolar(item.raw);
      if (!parsed.valid) continue;

      const valorCentavos =
        parsed.value !== null
          ? Math.round((arredondarNotaEscolar(parsed.value) ?? 0) * 100)
          : null;

      let [av] = await db
        .select()
        .from(avaliacao)
        .where(
          and(
            eq(avaliacao.turmaId, mat.turmaId),
            eq(avaliacao.disciplinaId, data.disciplinaId),
            eq(avaliacao.periodoAvaliativoId, periodo.id),
            eq(avaliacao.descricao, 'Nota Bimestral'),
            eq(avaliacao.ativo, true)
          )
        )
        .limit(1);

      if (!av) {
        [av] = await db
          .insert(avaliacao)
          .values({
            unidadeId,
            turmaId: mat.turmaId,
            disciplinaId: data.disciplinaId,
            periodoAvaliativoId: periodo.id,
            descricao: 'Nota Bimestral',
            peso: 1,
            valorMaximo: 1000,
            dataAplicacao: new Date(),
            tipo: 'prova',
          })
          .returning();
      }

      const [notaExistente] = await db
        .select({ id: nota.id })
        .from(nota)
        .where(
          and(
            eq(nota.avaliacaoId, av.id),
            eq(nota.matriculaId, mat.id)
          )
        )
        .limit(1);

      if (notaExistente) {
        await db
          .update(nota)
          .set({
            valor: valorCentavos,
            lancadaPorId: user.id,
            lancadaEm: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(nota.id, notaExistente.id));
      } else if (valorCentavos !== null) {
        await db.insert(nota).values({
          unidadeId,
          avaliacaoId: av.id,
          matriculaId: mat.id,
          valor: valorCentavos,
          lancadaPorId: user.id,
        });
      }
    }

    revalidatePath('/pedagogico');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao salvar notas do boletim:', error);
    return { success: false, error: error.message };
  }
}

export async function upsertNotasBoletimLote(data: {
  turmaId: string;
  anoLetivoId: string;
  disciplinaId: string;
  modo: 'numerica' | 'conceitual';
  itens: Array<{
    alunoId: string;
    notasPorPeriodo?: Record<number, number | string | null | undefined>;
    conceitosPorPeriodo?: Record<number, string | null | undefined>;
  }>;
}) {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');

    if (!data.turmaId || !data.anoLetivoId || !data.disciplinaId) {
      return { success: false, error: 'Turma, ano letivo e disciplina são obrigatórios.' };
    }

    if (!Array.isArray(data.itens) || data.itens.length === 0) {
      return { success: true, totalSalvos: 0 };
    }

    if (data.modo === 'numerica') {
      for (const item of data.itens) {
        if (!item.notasPorPeriodo) continue;
        for (const [numStr, raw] of Object.entries(item.notasPorPeriodo)) {
          if (raw === undefined) continue;
          const parsed = parseNotaEscolar(raw);
          if (!parsed.valid) {
            return { success: false, error: `Período ${Number(numStr)}: ${parsed.error}` };
          }
        }
      }
    }

    const periodos = await ensurePeriodosAno(data.anoLetivoId, unidadeId);
    const periodoByNumero = new Map(periodos.map(p => [p.numero, p]));
    const alunoIds = Array.from(new Set(data.itens.map(i => i.alunoId).filter(Boolean)));

    if (alunoIds.length === 0) {
      return { success: true, totalSalvos: 0 };
    }

    const periodoNumsSet = new Set<number>();
    for (const item of data.itens) {
      const mapa = data.modo === 'conceitual' ? item.conceitosPorPeriodo : item.notasPorPeriodo;
      if (!mapa) continue;
      for (const [numStr, raw] of Object.entries(mapa)) {
        if (raw === undefined) continue;
        const num = Number(numStr);
        if (periodoByNumero.has(num)) {
          periodoNumsSet.add(num);
        }
      }
    }

    const txResult = await db.transaction(async (tx) => {
      const mats = await tx
        .select({ id: matricula.id, alunoId: matricula.alunoId })
        .from(matricula)
        .where(
          and(
            eq(matricula.turmaId, data.turmaId),
            eq(matricula.anoLetivoId, data.anoLetivoId),
            eq(matricula.status, 'ativo'),
            eq(matricula.unidadeId, unidadeId),
            inArray(matricula.alunoId, alunoIds)
          )
        );

      if (mats.length === 0) {
        return { success: false as const, error: 'Nenhuma matrícula ativa encontrada para a turma/ano letivo.' };
      }

      const matByAlunoId = new Map(mats.map(m => [m.alunoId, m]));
      const periodoNums = Array.from(periodoNumsSet);
      const periodoIds = periodoNums
        .map(num => periodoByNumero.get(num)?.id)
        .filter((id): id is string => Boolean(id));

      if (periodoIds.length === 0) {
        return { success: true as const, totalSalvos: mats.length };
      }

      const avsExistentes = await tx
        .select({ id: avaliacao.id, periodoAvaliativoId: avaliacao.periodoAvaliativoId })
        .from(avaliacao)
        .where(
          and(
            eq(avaliacao.turmaId, data.turmaId),
            eq(avaliacao.disciplinaId, data.disciplinaId),
            eq(avaliacao.unidadeId, unidadeId),
            eq(avaliacao.descricao, 'Nota Bimestral'),
            eq(avaliacao.ativo, true),
            inArray(avaliacao.periodoAvaliativoId, periodoIds)
          )
        );

      const avByPeriodoId = new Map(avsExistentes.map(a => [a.periodoAvaliativoId, a.id]));
      const now = new Date();

      for (const pId of periodoIds) {
        if (!avByPeriodoId.has(pId)) {
          const [createdAv] = await tx
            .insert(avaliacao)
            .values({
              unidadeId,
              turmaId: data.turmaId,
              disciplinaId: data.disciplinaId,
              periodoAvaliativoId: pId,
              descricao: 'Nota Bimestral',
              peso: 1,
              valorMaximo: 1000,
              dataAplicacao: now,
              tipo: 'prova',
            })
            .returning({ id: avaliacao.id });
          if (createdAv) {
            avByPeriodoId.set(pId, createdAv.id);
          }
        }
      }

      const avByPeriodoNum = new Map<number, string>();
      for (const num of periodoNums) {
        const p = periodoByNumero.get(num);
        if (!p) continue;
        const avId = avByPeriodoId.get(p.id);
        if (avId) avByPeriodoNum.set(num, avId);
      }

      const allAvIds = Array.from(new Set(avByPeriodoNum.values()));
      const allMatIds = mats.map(m => m.id);

      const notasExistentes =
        allAvIds.length > 0 && allMatIds.length > 0
          ? await tx
              .select({
                id: nota.id,
                avaliacaoId: nota.avaliacaoId,
                matriculaId: nota.matriculaId,
              })
              .from(nota)
              .where(
                and(
                  inArray(nota.avaliacaoId, allAvIds),
                  inArray(nota.matriculaId, allMatIds)
                )
              )
          : [];

      const notaIdByKey = new Map(
        notasExistentes.map(n => [`${n.avaliacaoId}::${n.matriculaId}`, n.id])
      );

      const novasNotas: Array<typeof nota.$inferInsert> = [];

      for (const item of data.itens) {
        const mat = matByAlunoId.get(item.alunoId);
        if (!mat) continue;

        if (data.modo === 'conceitual') {
          if (!item.conceitosPorPeriodo) continue;
          for (const [numStr, rawConceito] of Object.entries(item.conceitosPorPeriodo)) {
            if (rawConceito === undefined) continue;
            const avId = avByPeriodoNum.get(Number(numStr));
            if (!avId) continue;

            const conceito = sanitizeOptionalText(String(rawConceito ?? ''), { maxLength: 250 });
            const key = `${avId}::${mat.id}`;
            const existingId = notaIdByKey.get(key);

            if (existingId) {
              await tx
                .update(nota)
                .set({
                  valor: null,
                  observacao: conceito,
                  lancadaPorId: user.id,
                  lancadaEm: now,
                  updatedAt: now,
                })
                .where(eq(nota.id, existingId));
            } else if (conceito !== null) {
              novasNotas.push({
                unidadeId,
                avaliacaoId: avId,
                matriculaId: mat.id,
                valor: null,
                observacao: conceito,
                lancadaPorId: user.id,
              });
            }
          }
        } else {
          if (!item.notasPorPeriodo) continue;
          for (const [numStr, raw] of Object.entries(item.notasPorPeriodo)) {
            if (raw === undefined) continue;
            const avId = avByPeriodoNum.get(Number(numStr));
            if (!avId) continue;

            const parsed = parseNotaEscolar(raw);
            if (!parsed.valid) continue;

            const valorCentavos =
              parsed.value !== null
                ? Math.round((arredondarNotaEscolar(parsed.value) ?? 0) * 100)
                : null;
            const key = `${avId}::${mat.id}`;
            const existingId = notaIdByKey.get(key);

            if (existingId) {
              await tx
                .update(nota)
                .set({
                  valor: valorCentavos,
                  lancadaPorId: user.id,
                  lancadaEm: now,
                  updatedAt: now,
                })
                .where(eq(nota.id, existingId));
            } else if (valorCentavos !== null) {
              novasNotas.push({
                unidadeId,
                avaliacaoId: avId,
                matriculaId: mat.id,
                valor: valorCentavos,
                lancadaPorId: user.id,
              });
            }
          }
        }
      }

      if (novasNotas.length > 0) {
        await tx.insert(nota).values(novasNotas);
      }

      return { success: true as const, totalSalvos: mats.length };
    });

    if (!txResult.success) {
      return txResult;
    }

    revalidatePath('/pedagogico');
    return txResult;
  } catch (error: any) {
    console.error('Erro ao salvar notas do boletim em lote:', error);
    return { success: false, error: error.message };
  }
}

// --- CALENDÁRIO PEDAGÓGICO ---

export async function getEventosCalendario(anoLetivoId: string) {
  try {
    const { unidadeId } = await requirePermission('canAccessPedagogico');
    const eventos = await db
      .select()
      .from(calendarioPedagogico)
      .where(
        and(
          eq(calendarioPedagogico.anoLetivoId, anoLetivoId),
          ...(unidadeId ? [eq(calendarioPedagogico.unidadeId, unidadeId)] : [])
        )
      )
      .orderBy(asc(calendarioPedagogico.dataInicio));

    return { success: true, data: eventos };
  } catch (error: any) {
    console.error('Erro ao buscar eventos do calendário:', error);
    return { success: false, error: error.message };
  }
}

export async function upsertEventoCalendario(data: any) {
  try {
    const { unidadeId } = await requirePermission('canManagePedagogico');
    const titulo = sanitizeText(String(data.titulo ?? ''), { maxLength: 200 });
    if (!titulo) {
      return { success: false, error: 'Informe o título do evento.' };
    }
    const descricao = sanitizeOptionalText(data.descricao, { maxLength: 2000, allowNewlines: true });
    if (data.id) {
      await db
        .update(calendarioPedagogico)
        .set({
          titulo,
          descricao,
          dataInicio: new Date(data.dataInicio),
          dataFim: new Date(data.dataFim),
          tipoEvento: data.tipoEvento,
          corHex: data.corHex,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(calendarioPedagogico.id, data.id),
            ...(unidadeId ? [eq(calendarioPedagogico.unidadeId, unidadeId)] : [])
          )
        );
    } else {
      await db.insert(calendarioPedagogico).values({
        ...(unidadeId ? { unidadeId } : {}),
        anoLetivoId: data.anoLetivoId,
        titulo,
        descricao,
        dataInicio: new Date(data.dataInicio),
        dataFim: new Date(data.dataFim),
        tipoEvento: data.tipoEvento,
        corHex: data.corHex,
      });
    }

    revalidatePath('/calendario');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao salvar evento no calendário:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteEventoCalendario(id: string) {
  try {
    const { user, unidadeId } = await requirePermission('canManagePedagogico');
    const whereClause = and(
      eq(calendarioPedagogico.id, id),
      ...(unidadeId ? [eq(calendarioPedagogico.unidadeId, unidadeId)] : [])
    );
    const [existente] = await db.select().from(calendarioPedagogico).where(whereClause).limit(1);
    if (existente) {
      await registrarAuditoria({
        unidadeId,
        usuarioId: user.id,
        categoria: 'academico',
        acao: 'delete',
        tabela: 'calendario_pedagogico',
        registroId: id,
        dadosAntigos: existente,
        motivo: 'Remoção de evento do calendário pedagógico',
        bestEffort: true,
      });
    }
    await db.delete(calendarioPedagogico).where(whereClause);
    revalidatePath('/calendario');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir evento do calendário:', error);
    return { success: false, error: error.message };
  }
}

// --- PLANILHA DA TURMA (DINÂMICA POR PERÍODO DO ANO LETIVO) ---

export async function getPlanilhaNotasTurma(turmaId: string, anoLetivoId: string) {
  try {
    const { unidadeId } = await requirePermission('canManagePedagogico');

    const alunos = await db
      .select({
        id: pessoa.id,
        matriculaId: matricula.id,
        nomeCompleto: pessoa.nomeCompleto,
        numeroMatricula: matricula.numeroMatricula,
      })
      .from(matricula)
      .innerJoin(pessoa, eq(matricula.alunoId, pessoa.id))
      .where(
        and(
          eq(matricula.turmaId, turmaId),
          eq(matricula.anoLetivoId, anoLetivoId),
          eq(matricula.status, 'ativo')
        )
      )
      .orderBy(asc(pessoa.nomeCompleto));

    const matriculaIds = alunos.map(a => a.matriculaId);
    const periodos = await ensurePeriodosAno(anoLetivoId, unidadeId);
    const periodoById = new Map(periodos.map(p => [p.id, p.numero]));
    const periodoIds = periodos.map(p => p.id);

    const avs =
      periodoIds.length > 0
        ? await db
            .select()
            .from(avaliacao)
            .where(
              and(
                eq(avaliacao.turmaId, turmaId),
                eq(avaliacao.ativo, true),
                inArray(avaliacao.periodoAvaliativoId, periodoIds)
              )
            )
        : [];

    const avIds = avs.map(a => a.id);
    const todasNotas =
      matriculaIds.length > 0 && avIds.length > 0
        ? await db
            .select()
            .from(nota)
            .where(
              and(
                inArray(nota.matriculaId, matriculaIds),
                inArray(nota.avaliacaoId, avIds)
              )
            )
        : [];

    // Buscar configuração de avaliação por disciplina na grade curricular da série/ano da turma
    const configPorDisciplina: Record<
      string,
      { obrigatoria: boolean; compoeMedia: boolean; formaAvaliacao: string }
    > = {};

    const [turmaRow] = await db
      .select({ serieId: turma.serieId })
      .from(turma)
      .where(eq(turma.id, turmaId))
      .limit(1);

    if (turmaRow?.serieId) {
      const gradeRows = await db
        .select({
          disciplinaId: gradeCurricular.disciplinaId,
          obrigatoria: gradeCurricular.obrigatoria,
          compoeMedia: gradeCurricular.compoeMedia,
          formaAvaliacaoGrade: gradeCurricular.formaAvaliacao,
          formaAvaliacaoDisc: disciplina.formaAvaliacao,
        })
        .from(gradeCurricular)
        .innerJoin(disciplina, eq(gradeCurricular.disciplinaId, disciplina.id))
        .where(
          and(
            eq(gradeCurricular.unidadeId, unidadeId),
            eq(gradeCurricular.serieId, turmaRow.serieId),
            eq(gradeCurricular.anoLetivoId, anoLetivoId)
          )
        );

      for (const row of gradeRows) {
        configPorDisciplina[row.disciplinaId] = {
          obrigatoria: row.obrigatoria,
          compoeMedia: row.compoeMedia,
          formaAvaliacao: row.formaAvaliacaoGrade ?? row.formaAvaliacaoDisc,
        };
      }
    }

    const notasPorAluno: Record<string, any[]> = {};

    for (const aluno of alunos) {
      const notasDoAluno = todasNotas.filter(n => n.matriculaId === aluno.matriculaId);
      const notaByAv = new Map(notasDoAluno.map(n => [n.avaliacaoId, n]));

      const porDisc = new Map<
        string,
        Record<number, Array<{ valor: number | null; peso: number; observacao: string | null }>>
      >();

      for (const av of avs) {
        const numPeriodo = periodoById.get(av.periodoAvaliativoId);
        if (!numPeriodo) continue;

        if (!porDisc.has(av.disciplinaId)) {
          const initMap: Record<number, Array<{ valor: number | null; peso: number; observacao: string | null }>> = {};
          for (const p of periodos) {
            initMap[p.numero] = [];
          }
          porDisc.set(av.disciplinaId, initMap);
        }
        const nRow = notaByAv.get(av.id);
        const rawVal = nRow?.valor;
        const val = rawVal !== null && rawVal !== undefined ? rawVal / 100 : null;
        porDisc.get(av.disciplinaId)![numPeriodo].push({
          valor: val,
          peso: av.peso,
          observacao: nRow?.observacao ?? null,
        });
      }

      notasPorAluno[aluno.id] = Array.from(porDisc.entries()).map(([disciplinaId, buckets]) => {
        const notasPorPeriodo: Record<number, number | null> = {};
        const conceitosPorPeriodo: Record<number, string | null> = {};
        const mediasParaFinal: Array<{ valor: number | null }> = [];

        for (const p of periodos) {
          const itemsPeriodo = buckets[p.numero] ?? [];
          const mediaP = calcularMediaBimestral(itemsPeriodo).media;
          notasPorPeriodo[p.numero] = mediaP !== null ? Math.round(mediaP * 100) : null;
          const obsItem = itemsPeriodo.find(i => i.observacao && i.observacao.trim().length > 0);
          conceitosPorPeriodo[p.numero] = obsItem?.observacao ?? null;
          mediasParaFinal.push({ valor: mediaP });
        }

        const mf = calcularMediaBimestral(mediasParaFinal);

        return {
          alunoId: aluno.id,
          disciplinaId,
          notasPorPeriodo,
          conceitosPorPeriodo,
          bimestre1: notasPorPeriodo[1] ?? null,
          bimestre2: notasPorPeriodo[2] ?? null,
          bimestre3: notasPorPeriodo[3] ?? null,
          bimestre4: notasPorPeriodo[4] ?? null,
          mediaFinal: mf.media !== null ? Math.round(mf.media * 100) : null,
        };
      });
    }

    const planilha = alunos.map(aluno => ({
      ...aluno,
      notas: notasPorAluno[aluno.id] || [],
    }));

    return {
      success: true,
      data: planilha,
      configPorDisciplina,
      periodos: periodos.map(p => ({
        id: p.id,
        numero: p.numero,
        nome: p.nome,
        tipo: p.tipo,
      })),
    };
  } catch (error: any) {
    console.error('Erro ao buscar planilha da turma:', error);
    return { success: false, error: error.message };
  }
}
