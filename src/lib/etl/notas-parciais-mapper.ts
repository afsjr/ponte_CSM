import { arredondarNotaEscolar } from '@/lib/utils/pedagogico';

export type TipoAvaliacaoDb =
  | 'prova'
  | 'trabalho'
  | 'seminario'
  | 'recuperacao'
  | 'participacao'
  | 'outro';

function normalizeLabel(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizarNomeAvaliacaoSponte(raw: string): {
  descricao: string;
  tipo: TipoAvaliacaoDb;
} {
  const clean = String(raw ?? '').replace(/\s+/g, ' ').trim();
  const norm = normalizeLabel(clean);

  if (
    norm === 'mp' ||
    norm === 'monica prev' ||
    norm === 'monica pre4v' ||
    norm.startsWith('monica prev') ||
    norm.startsWith('monica pre4v')
  ) {
    return { descricao: 'Mônica Prev', tipo: 'prova' };
  }

  if (norm === 'nl' || norm === 'nota livre' || norm.startsWith('nota livre')) {
    return { descricao: 'Nota Livre', tipo: 'participacao' };
  }

  if (
    norm === 'ab' ||
    norm === 'av' ||
    norm === 'avaliacao' ||
    norm === 'avaliacao bimestral' ||
    norm.startsWith('avaliacao bimestral')
  ) {
    return { descricao: 'Avaliação Bimestral', tipo: 'prova' };
  }

  if (norm === 'prova' || norm.startsWith('prova ')) {
    return { descricao: 'Prova', tipo: 'prova' };
  }

  if (norm === 'trabalho' || norm.startsWith('trabalho ')) {
    return { descricao: 'Trabalho', tipo: 'trabalho' };
  }

  if (norm === 'seminario' || norm.startsWith('seminario ')) {
    return { descricao: 'Seminário', tipo: 'seminario' };
  }

  const fallback = clean.slice(0, 255).trim();
  return {
    descricao: fallback || 'Avaliação Parcial',
    tipo: 'outro',
  };
}

/**
 * Converte nota parcial do Sponte respeitando as regras de negócio do Ponte CSM:
 * - Vazio, NaN, negativo (incluindo -1 sentinela do Sponte) ou > 10 => null (não lançada)
 * - Nota 0 real => 0
 * - Valores válidos 0..10 => arredondados para cima no 0.5 mais próximo
 */
export function parseNotaParcialSponte(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim().replace(',', '.');
  if (!text) return null;
  const num = Number(text);
  if (!Number.isFinite(num) || num < 0 || num > 10) return null;
  return arredondarNotaEscolar(num);
}

const BIMESTRE_SLOTS: Record<number, Array<[number, number]>> = {
  1: [
    [3, 15],
    [4, 5],
    [4, 20],
  ],
  2: [
    [5, 20],
    [6, 15],
    [7, 5],
  ],
  3: [
    [8, 18],
    [9, 5],
    [9, 20],
  ],
  4: [
    [10, 20],
    [11, 15],
    [12, 5],
  ],
};

const BIMESTRE_FIM: Record<number, [number, number]> = {
  1: [4, 29],
  2: [7, 14],
  3: [9, 29],
  4: [12, 12],
};

export function calcularDataAplicacaoParcial(
  ano: number,
  bimestre: number,
  ordem: number
): Date {
  const safeBim = bimestre >= 1 && bimestre <= 4 ? bimestre : 1;
  const safeOrdem = Math.max(1, Math.round(Number.isFinite(ordem) ? ordem : 1));
  const slots = BIMESTRE_SLOTS[safeBim];

  if (safeOrdem <= slots.length) {
    const [month, day] = slots[safeOrdem - 1];
    return new Date(Date.UTC(ano, month - 1, day, 12, 0, 0));
  }

  const [lastMonth, lastDay] = slots[slots.length - 1];
  const [fimMonth, fimDay] = BIMESTRE_FIM[safeBim];
  const base = Date.UTC(ano, lastMonth - 1, lastDay, 12, 0, 0);
  const max = Date.UTC(ano, fimMonth - 1, fimDay, 12, 0, 0);
  const extraDays = safeOrdem - slots.length;
  const computed = Math.min(max, base + extraDays * 24 * 60 * 60 * 1000);
  return new Date(computed);
}

export function getDataRecuperacaoBimestral(ano: number, bimestre: number): Date {
  const safeBim = bimestre >= 1 && bimestre <= 4 ? bimestre : 4;
  const [month, day] = BIMESTRE_FIM[safeBim];
  return new Date(Date.UTC(ano, month - 1, day, 12, 0, 0));
}
