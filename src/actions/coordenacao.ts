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
} from '@/db/schema';
import { eq, and, asc, inArray } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { requirePermission } from '@/lib/auth/guards';
import {
  arredondarNotaEscolar,
  calcularMediaBimestral,
  parseNotaEscolar,
} from '@/lib/utils/pedagogico';

async function ensureBimestres(anoLetivoId: string) {
  let periodos = await db
    .select()
    .from(periodoAvaliativo)
    .where(
      and(
        eq(periodoAvaliativo.anoLetivoId, anoLetivoId),
        eq(periodoAvaliativo.tipo, 'bimestre')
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
        anoLetivoId,
        nome: '1º Bimestre',
        numero: 1,
        dataInicio: new Date(`${anoInt}-02-01`),
        dataFim: new Date(`${anoInt}-04-30`),
        tipo: 'bimestre' as const,
      },
      {
        anoLetivoId,
        nome: '2º Bimestre',
        numero: 2,
        dataInicio: new Date(`${anoInt}-05-01`),
        dataFim: new Date(`${anoInt}-07-15`),
        tipo: 'bimestre' as const,
      },
      {
        anoLetivoId,
        nome: '3º Bimestre',
        numero: 3,
        dataInicio: new Date(`${anoInt}-08-01`),
        dataFim: new Date(`${anoInt}-09-30`),
        tipo: 'bimestre' as const,
      },
      {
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
          eq(periodoAvaliativo.tipo, 'bimestre')
        )
      )
      .orderBy(asc(periodoAvaliativo.numero));
  }

  return periodos;
}

// --- NOTAS (BOLETIM UNIFICADO - 4 BIMESTRES) ---

export async function getNotasAluno(alunoId: string, anoLetivoId: string) {
  try {
    await requirePermission('canAccessPedagogico');

    const [mat] = await db
      .select({ id: matricula.id, turmaId: matricula.turmaId })
      .from(matricula)
      .where(
        and(
          eq(matricula.alunoId, alunoId),
          eq(matricula.anoLetivoId, anoLetivoId),
          eq(matricula.status, 'ativo')
        )
      )
      .limit(1);

    if (!mat) {
      return { success: true, data: [] };
    }

    const periodos = await ensureBimestres(anoLetivoId);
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
}) {
  try {
    const { user } = await requirePermission('canAccessPedagogico');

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

    const entradas: Array<{ numero: number; raw: number | string | null | undefined }> = [
      { numero: 1, raw: data.bimestre1 },
      { numero: 2, raw: data.bimestre2 },
      { numero: 3, raw: data.bimestre3 },
      { numero: 4, raw: data.bimestre4 },
    ];

    for (const item of entradas) {
      const parsed = parseNotaEscolar(item.raw);
      if (!parsed.valid) {
        return { success: false, error: `Bimestre ${item.numero}: ${parsed.error}` };
      }
    }

    const periodos = await ensureBimestres(data.anoLetivoId);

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

// --- CALENDÁRIO PEDAGÓGICO ---

export async function getEventosCalendario(anoLetivoId: string) {
  try {
    await requirePermission('canAccessPedagogico');
    const eventos = await db
      .select()
      .from(calendarioPedagogico)
      .where(eq(calendarioPedagogico.anoLetivoId, anoLetivoId))
      .orderBy(asc(calendarioPedagogico.dataInicio));

    return { success: true, data: eventos };
  } catch (error: any) {
    console.error('Erro ao buscar eventos do calendário:', error);
    return { success: false, error: error.message };
  }
}

export async function upsertEventoCalendario(data: any) {
  try {
    await requirePermission('canAccessPedagogico');
    if (data.id) {
      await db
        .update(calendarioPedagogico)
        .set({
          titulo: data.titulo,
          descricao: data.descricao,
          dataInicio: new Date(data.dataInicio),
          dataFim: new Date(data.dataFim),
          tipoEvento: data.tipoEvento,
          corHex: data.corHex,
          updatedAt: new Date(),
        })
        .where(eq(calendarioPedagogico.id, data.id));
    } else {
      await db.insert(calendarioPedagogico).values({
        anoLetivoId: data.anoLetivoId,
        titulo: data.titulo,
        descricao: data.descricao,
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
    await requirePermission('canAccessPedagogico');
    await db.delete(calendarioPedagogico).where(eq(calendarioPedagogico.id, id));
    revalidatePath('/calendario');
    return { success: true };
  } catch (error: any) {
    console.error('Erro ao excluir evento do calendário:', error);
    return { success: false, error: error.message };
  }
}

// --- PLANILHA DA TURMA (UNIFICADA - 4 BIMESTRES) ---

export async function getPlanilhaNotasTurma(turmaId: string, anoLetivoId: string) {
  try {
    await requirePermission('canAccessPedagogico');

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
    const periodos = await ensureBimestres(anoLetivoId);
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

    const notasPorAluno: Record<string, any[]> = {};

    for (const aluno of alunos) {
      const notasDoAluno = todasNotas.filter(n => n.matriculaId === aluno.matriculaId);
      const notaByAv = new Map(notasDoAluno.map(n => [n.avaliacaoId, n.valor]));

      const porDisc = new Map<
        string,
        Record<number, Array<{ valor: number | null; peso: number }>>
      >();

      for (const av of avs) {
        const bim = periodoById.get(av.periodoAvaliativoId);
        if (!bim) continue;

        if (!porDisc.has(av.disciplinaId)) {
          porDisc.set(av.disciplinaId, { 1: [], 2: [], 3: [], 4: [] });
        }
        const rawVal = notaByAv.get(av.id);
        const val = rawVal !== null && rawVal !== undefined ? rawVal / 100 : null;
        porDisc.get(av.disciplinaId)![bim].push({ valor: val, peso: av.peso });
      }

      notasPorAluno[aluno.id] = Array.from(porDisc.entries()).map(([disciplinaId, bims]) => {
        const b1 = calcularMediaBimestral(bims[1]).media;
        const b2 = calcularMediaBimestral(bims[2]).media;
        const b3 = calcularMediaBimestral(bims[3]).media;
        const b4 = calcularMediaBimestral(bims[4]).media;
        const mf = calcularMediaBimestral([
          { valor: b1 },
          { valor: b2 },
          { valor: b3 },
          { valor: b4 },
        ]);

        return {
          alunoId: aluno.id,
          disciplinaId,
          bimestre1: b1 !== null ? Math.round(b1 * 100) : null,
          bimestre2: b2 !== null ? Math.round(b2 * 100) : null,
          bimestre3: b3 !== null ? Math.round(b3 * 100) : null,
          bimestre4: b4 !== null ? Math.round(b4 * 100) : null,
          mediaFinal: mf.media !== null ? Math.round(mf.media * 100) : null,
        };
      });
    }

    const planilha = alunos.map(aluno => ({
      ...aluno,
      notas: notasPorAluno[aluno.id] || [],
    }));

    return { success: true, data: planilha };
  } catch (error: any) {
    console.error('Erro ao buscar planilha da turma:', error);
    return { success: false, error: error.message };
  }
}
