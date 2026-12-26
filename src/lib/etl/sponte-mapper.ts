import { createHash } from 'crypto';
import { isValidCpf, formatCpf } from '@/lib/validators/cpf';
import { sanitizeText } from '@/lib/security/sanitize';

const SPONTE_NAMESPACE = 'csm-educacao-basica-sponte-v1';

/**
 * Gera um UUID determinístico (RFC 4122 v5 layout via SHA-256) para garantir idempotência total no ETL.
 */
export function deterministicUuid(entity: string, legacyId: string | number): string {
  const hash = createHash('sha256')
    .update(`${SPONTE_NAMESPACE}:${entity}:${String(legacyId).trim()}`)
    .digest();

  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 1

  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Retorna true apenas para TiposCursoID da Educação Básica:
 * -1 Educação Infantil | -2 Ensino Fundamental I | -3 Ensino Médio | -4 Ensino Fundamental II
 * Exclui 1 (Técnico Enfermagem), 2 (Cursos Profissionalizantes), 3 (Cursos Livres).
 */
export function isEducacaoBasicaTipoCurso(tipoCursoId: string | number | null | undefined): boolean {
  const id = String(tipoCursoId ?? '').trim();
  return id === '-1' || id === '-2' || id === '-3' || id === '-4';
}

export type ResolvedNivelSerie = {
  nivelKey: 'infantil' | 'fundamental_1' | 'fundamental_2' | 'medio';
  nivelNome: string;
  ehInfantil: boolean;
  serieNome: string;
  ordemSerie: number;
};

/**
 * Normaliza typos conhecidos em nomes de turma do Sponte (ex.: "3º AN0 - 2026" -> "3º Ano - 2026").
 */
export function normalizeTurmaNome(rawNome: string): string {
  const clean = sanitizeText(rawNome, { maxLength: 100 });
  return clean.replace(/\bAN0\b/gi, 'Ano');
}

/**
 * Resolve Nível de Ensino e Série corretos para uma turma de Educação Básica.
 * Trata o caso real do Sponte onde CursoID=25 ("Fundamental 1º à 9º Ano") agrupa 1º–5º (Fund I) e 6º–9º (Fund II).
 */
export function resolveNivelESerieFromTurma(
  nomeTurmaRaw: string,
  tipoCursoId: string | number
): ResolvedNivelSerie {
  const normalized = normalizeTurmaNome(nomeTurmaRaw).toLowerCase();
  const tipo = String(tipoCursoId).trim();

  // Infantil
  const infantilMatch = normalized.match(/infantil\s*0?([3-5])/i);
  if (tipo === '-1' || infantilMatch) {
    const num = infantilMatch ? Number(infantilMatch[1]) : 0;
    if (num >= 3 && num <= 5) {
      return {
        nivelKey: 'infantil',
        nivelNome: 'Educação Infantil',
        ehInfantil: true,
        serieNome: `Infantil 0${num}`,
        ordemSerie: num - 2,
      };
    }
    return {
      nivelKey: 'infantil',
      nivelNome: 'Educação Infantil',
      ehInfantil: true,
      serieNome: normalizeTurmaNome(nomeTurmaRaw).replace(/\s*[-/]\s*20\d{2}.*$/, '').trim() || 'Infantil',
      ordemSerie: 1,
    };
  }

  // Ensino Fundamental (1º ao 9º ano)
  const fundMatch = normalized.match(/\b([1-9])\s*[º°o]?\s*ano\b/i);
  if (fundMatch) {
    const anoNum = Number(fundMatch[1]);
    if (anoNum <= 5) {
      return {
        nivelKey: 'fundamental_1',
        nivelNome: 'Ensino Fundamental I',
        ehInfantil: false,
        serieNome: `${anoNum}º Ano`,
        ordemSerie: anoNum + 3,
      };
    }
    return {
      nivelKey: 'fundamental_2',
      nivelNome: 'Ensino Fundamental II',
      ehInfantil: false,
      serieNome: `${anoNum}º Ano`,
      ordemSerie: anoNum + 3,
    };
  }

  // Ensino Médio
  const emMatch = normalized.match(/\b([1-3])\s*[ºª°]?\s*s[eé]rie\b/i);
  if (tipo === '-3' || emMatch) {
    const num = emMatch ? Number(emMatch[1]) : 1;
    return {
      nivelKey: 'medio',
      nivelNome: 'Ensino Médio',
      ehInfantil: false,
      serieNome: `${num}ª Série EM`,
      ordemSerie: num + 12,
    };
  }

  if (tipo === '-4') {
    return {
      nivelKey: 'fundamental_2',
      nivelNome: 'Ensino Fundamental II',
      ehInfantil: false,
      serieNome: normalizeTurmaNome(nomeTurmaRaw),
      ordemSerie: 99,
    };
  }

  return {
    nivelKey: 'fundamental_1',
    nivelNome: 'Ensino Fundamental I',
    ehInfantil: false,
    serieNome: normalizeTurmaNome(nomeTurmaRaw),
    ordemSerie: 99,
  };
}

export function mapTurno(turnoId: string | number | null | undefined): 'manha' | 'tarde' | 'noite' | 'integral' {
  switch (String(turnoId ?? '').trim()) {
    case '-2':
      return 'tarde';
    case '-3':
      return 'noite';
    case '-4':
      return 'integral';
    case '-1':
    default:
      return 'manha';
  }
}

export function mapSituacaoTurma(
  situacaoId: string | number | null | undefined
): 'aberta' | 'em_andamento' | 'encerrada' | 'cancelada' {
  switch (String(situacaoId ?? '').trim()) {
    case '-2':
      return 'encerrada';
    case '-1':
    case '-3':
    default:
      return 'aberta';
  }
}

export function mapEstadoCivil(
  estadoCivilId: string | number | null | undefined
): 'solteiro' | 'casado' | 'divorciado' | 'viuvo' | 'uniao_estavel' | 'separado' {
  switch (String(estadoCivilId ?? '').trim()) {
    case '-2':
      return 'casado';
    case '-3':
      return 'viuvo';
    case '-4':
      return 'separado';
    case '-1':
    default:
      return 'solteiro';
  }
}

export function mapGenero(
  sexo: string | null | undefined,
  generoId?: string | number | null | undefined
): 'masculino' | 'feminino' | 'outro' | 'nao_informado' {
  const s = String(sexo ?? '').trim().toUpperCase();
  if (s === 'M') return 'masculino';
  if (s === 'F') return 'feminino';

  const g = String(generoId ?? '').trim();
  if (g === '1') return 'feminino';
  if (g === '2') return 'masculino';
  if (g === '3' || g === '4' || g === '5') return 'outro';
  return 'nao_informado';
}

export function mapDiaSemana(
  diaRaw: string | number | null | undefined
): 'segunda' | 'terca' | 'quarta' | 'quinta' | 'sexta' | 'sabado' | 'domingo' | null {
  const n = String(diaRaw ?? '').trim();
  switch (n) {
    case '1':
      return 'domingo';
    case '2':
      return 'segunda';
    case '3':
      return 'terca';
    case '4':
      return 'quarta';
    case '5':
      return 'quinta';
    case '6':
      return 'sexta';
    case '7':
      return 'sabado';
    default:
      return null;
  }
}

export function parseSponteDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === '') return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw;
  }

  // Serial Excel
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const text = String(raw).trim();
  if (!text) return null;

  // Formato Sponte exportado em inglês: M/D/YYYY H:MM:SS AM/PM
  const usMatch = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (usMatch) {
    const month = Number(usMatch[1]);
    const day = Number(usMatch[2]);
    const year = Number(usMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 1900 && year <= 2100) {
      return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    }
  }

  // Formato ISO
  const iso = new Date(text);
  return Number.isNaN(iso.getTime()) ? null : iso;
}

export function sanitizeAndNormalizeCpf(raw: unknown): {
  cpf: string | null;
  reason?: 'empty' | 'invalid';
} {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return { cpf: null, reason: 'empty' };
  if (!isValidCpf(digits)) return { cpf: null, reason: 'invalid' };
  return { cpf: formatCpf(digits) };
}

export function mapPerfilFromCargo(
  cargoRaw: string | null | undefined,
  ehProfessor: boolean
): 'admin' | 'secretaria' | 'coordenacao' | 'professor' | 'aee' | 'financeiro' | 'rh' | null {
  const cargo = String(cargoRaw ?? '').toLowerCase();
  if (/diretor|gerente/.test(cargo)) return 'admin';
  if (/secret[aá]ri|atendente/.test(cargo)) return 'secretaria';
  if (/coordenador/.test(cargo)) return 'coordenacao';
  if (/aee|inclus/.test(cargo)) return 'aee';
  if (/financeir|tesoureir/.test(cargo)) return 'financeiro';
  if (/\brh\b|recursos humanos/.test(cargo)) return 'rh';
  if (ehProfessor || /professor|docente|assistente de professor/.test(cargo)) return 'professor';
  return null;
}

export function normalizeCep(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length !== 8) return '00000-000';
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

export function normalizePhone(raw: unknown): string | null {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) return null;
  return digits;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Converte horários do Sponte (ex.: "1/1/1900 7:30:00 AM", "1/1/1900 12:00:00 PM",
 * "07:30", fração numérica Excel) para "HH:MM" (24h).
 * Descarta o marcador sentinela "12:00:01 AM" usado pelo Sponte para horários vazios.
 */
export function parseSponteTime(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;

  // Fração numérica Excel (0 <= n < 1)
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw < 1) {
    const totalMinutes = Math.round(raw * 24 * 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    return `${pad2(hours)}:${pad2(minutes)}`;
  }

  const text = String(raw).trim();
  if (!text) return null;

  // Marcador sentinela do Sponte para horário não preenchido
  if (/12:00:01\s*AM\b/i.test(text)) {
    return null;
  }

  // Formato 12h com AM/PM (ex.: "1/1/1900 7:30:00 AM" ou "1:15 PM")
  const ampmMatch = text.match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)\b/i);
  if (ampmMatch) {
    let hour = Number(ampmMatch[1]);
    const minute = Number(ampmMatch[2]);
    const period = ampmMatch[4].toUpperCase();
    if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
    if (period === 'AM') {
      hour = hour === 12 ? 0 : hour;
    } else {
      hour = hour === 12 ? 12 : hour + 12;
    }
    return `${pad2(hour)}:${pad2(minute)}`;
  }

  // Formato 24h ("07:30", "7:30", "07:30:00")
  const h24Match = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (h24Match) {
    const hour = Number(h24Match[1]);
    const minute = Number(h24Match[2]);
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
    return `${pad2(hour)}:${pad2(minute)}`;
  }

  return null;
}

export type ScheduleSlotInput = {
  horarioInicio: string | null;
  horarioFim: string | null;
  ordemOriginal?: number;
};

export type ScheduleSlotWithIntervals<T extends ScheduleSlotInput> =
  | (T & { ehIntervalo: false; ordemAula: number; rotuloIntervalo: null })
  | {
      ehIntervalo: true;
      ordemAula: number;
      horarioInicio: string;
      horarioFim: string;
      rotuloIntervalo: string;
    };

/**
 * Ordena os tempos de aula de um mesmo dia/turma por horário de início e insere
 * automaticamente um slot de intervalo sempre que houver lacuna (prev.horarioFim < next.horarioInicio).
 */
export function detectIntervalSlots<T extends ScheduleSlotInput>(
  slots: T[]
): ScheduleSlotWithIntervals<T>[] {
  const sorted = [...slots].sort((a, b) => {
    if (a.horarioInicio && b.horarioInicio) {
      if (a.horarioInicio !== b.horarioInicio) {
        return a.horarioInicio.localeCompare(b.horarioInicio);
      }
    } else if (a.horarioInicio) {
      return -1;
    } else if (b.horarioInicio) {
      return 1;
    }
    return (a.ordemOriginal ?? 0) - (b.ordemOriginal ?? 0);
  });

  const result: ScheduleSlotWithIntervals<T>[] = [];
  let ordem = 1;

  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i];
    if (i > 0) {
      const prev = sorted[i - 1];
      if (
        prev.horarioFim &&
        current.horarioInicio &&
        prev.horarioFim < current.horarioInicio
      ) {
        result.push({
          ehIntervalo: true,
          ordemAula: ordem++,
          horarioInicio: prev.horarioFim,
          horarioFim: current.horarioInicio,
          rotuloIntervalo: 'Intervalo',
        });
      }
    }
    result.push({
      ...current,
      ehIntervalo: false,
      ordemAula: ordem++,
      rotuloIntervalo: null,
    });
  }

  return result;
}
