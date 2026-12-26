import { config } from 'dotenv';
config({ path: '.env.local' });

import * as fs from 'fs';
import * as path from 'path';
import * as xlsx from 'xlsx';
import postgres from 'postgres';
import {
  deterministicUuid,
  isEducacaoBasicaTipoCurso,
  normalizeTurmaNome,
  resolveNivelESerieFromTurma,
  mapTurno,
  mapSituacaoTurma,
  mapEstadoCivil,
  mapGenero,
  mapDiaSemana,
  parseSponteDate,
  parseSponteTime,
  detectIntervalSlots,
  sanitizeAndNormalizeCpf,
  mapPerfilFromCargo,
  normalizeCep,
  normalizePhone,
} from '../src/lib/etl/sponte-mapper';
import { sanitizeText, sanitizeEmail, sanitizeOptionalText } from '../src/lib/security/sanitize';
import { DEFAULT_UNIDADE_EB_ID } from '../src/lib/auth/unidade-constants';
import { defaultDataEncerramentoContratos } from '../src/lib/academico/ciclo-letivo';

type Row = Record<string, any>;

const DADOS_DIR = path.resolve(process.cwd(), 'dados_brutos');
const ANO_LETIVO = 2026;
const UNIDADE_ID = DEFAULT_UNIDADE_EB_ID;

const PERIODOS_2026 = [
  { numero: 1, nome: '1º Bimestre', tipo: 'bimestre' as const, dataInicio: new Date('2026-02-01T00:00:00Z'), dataFim: new Date('2026-04-30T23:59:59Z') },
  { numero: 2, nome: '2º Bimestre', tipo: 'bimestre' as const, dataInicio: new Date('2026-05-01T00:00:00Z'), dataFim: new Date('2026-07-15T23:59:59Z') },
  { numero: 3, nome: '3º Bimestre', tipo: 'bimestre' as const, dataInicio: new Date('2026-08-01T00:00:00Z'), dataFim: new Date('2026-09-30T23:59:59Z') },
  { numero: 4, nome: '4º Bimestre', tipo: 'bimestre' as const, dataInicio: new Date('2026-10-01T00:00:00Z'), dataFim: new Date('2026-12-15T23:59:59Z') },
];

function readSheet(fileName: string): Row[] {
  const fullPath = path.join(DADOS_DIR, fileName);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Arquivo legado não encontrado: ${fullPath}`);
  }
  const wb = xlsx.readFile(fullPath);
  return xlsx.utils.sheet_to_json<Row>(wb.Sheets[wb.SheetNames[0]], { defval: '' });
}

type Anomaly = { entity: string; legacyId: string; kind: string; detail: string };

async function main() {
  const args = process.argv.slice(2);
  const isApply = args.includes('--apply');
  const isConfirmed = args.includes('--confirm-onda1');
  const isDryRun = !isApply;

  if (isApply && !isConfirmed) {
    console.error('❌ Para gravar no banco, passe explicitamente: --apply --confirm-onda1');
    process.exit(1);
  }

  console.log(`\n=== ETL Onda 1 — Educação Básica (${ANO_LETIVO}) ===`);
  console.log(`Modo: ${isDryRun ? 'DRY-RUN (somente leitura / relatório)' : 'APPLY (gravação idempotente no Supabase)'}\n`);

  const anomalies: Anomaly[] = [];

  // 1. Leitura dos arquivos fonte da Onda 1 (Educação Básica)
  // Excluídos explicitamente: ContasReceber*, Lancamentos*, CNAB*, AlunosInadimplentes*, AEE (módulo novo), Cursos Técnicos/Profissionalizantes/Livres
  const cursos = readSheet('Cursos.xlsx');
  const turmasRaw = readSheet('Turmas.xlsx');
  const salasRaw = readSheet('Salas.xlsx');
  const disciplinasRaw = readSheet('Disciplinas.xlsx');
  const gradeTurmasRaw = readSheet('GradeTurmas.xlsx');
  const gradeDisciplinasRaw = readSheet('GradeDisciplinas.xlsx');
  const turmaAlunosRaw = readSheet('TurmaAlunos.xlsx');
  const contratosTurmasRaw = readSheet('ContratosTurmas.xlsx');
  const alunosRaw = readSheet('Alunos.xlsx');
  const alunosEmpresasRaw = readSheet('AlunosEmpresas.xlsx');
  const responsaveisRaw = readSheet('Responsaveis.xlsx');
  const alunosResponsaveisRaw = readSheet('AlunosResponsaveis.xlsx');
  const tiposResponsaveisRaw = readSheet('TiposResponsaveis.xlsx');
  const funcionariosRaw = readSheet('Funcionarios.xlsx');
  const cargosRaw = readSheet('Cargos.xlsx');
  const cidadesRaw = readSheet('Cidades.xlsx');
  const bairrosRaw = readSheet('Bairros.xlsx');
  const emailsPessoasRaw = readSheet('EmailsPessoas.xlsx');
  const habilitacoesProfRaw = readSheet('HabilitacoesProfessores.xlsx');
  const quadroHorariosRaw = readSheet('QuadroHorarios.xlsx');
  const calendarioDetalhesRaw = readSheet('CalendarioDetalhes.xlsx');

  // Mapas auxiliares
  const cursoMap = new Map(cursos.map(c => [String(c.CursoID), c]));
  const cidadeMap = new Map(cidadesRaw.map(c => [String(c.CidadeID), c]));
  const bairroMap = new Map(bairrosRaw.map(b => [String(b.BairroID), String(b.Nome || '')]));
  const cargoMap = new Map(cargosRaw.map(c => [String(c.CargoID), String(c.Descricao || '')]));
  const tipoRespMap = new Map(tiposResponsaveisRaw.map(t => [String(t.TipoResponsavelID), String(t.Descricao || 'Responsável')]));
  const alunoEmpresaMap = new Map(alunosEmpresasRaw.map(ae => [String(ae.AlunoID), ae]));
  const alunoById = new Map(alunosRaw.map(a => [String(a.AlunoID), a]));
  const respById = new Map(responsaveisRaw.map(r => [String(r.ResponsavelID), r]));
  const discById = new Map(disciplinasRaw.map(d => [String(d.DisciplinaID), d]));

  // Emails adicionais (EmailsPessoas.xlsx)
  const extraEmailsByAluno = new Map<string, string[]>();
  const extraEmailsByResp = new Map<string, string[]>();
  const extraEmailsByFunc = new Map<string, string[]>();
  for (const em of emailsPessoasRaw) {
    const emailClean = sanitizeEmail(String(em.Email || ''));
    if (!emailClean || !emailClean.includes('@')) continue;
    if (String(em.AlunoID) && String(em.AlunoID) !== '0') {
      const k = String(em.AlunoID);
      extraEmailsByAluno.set(k, [...(extraEmailsByAluno.get(k) ?? []), emailClean]);
    }
    if (String(em.ResponsavelID) && String(em.ResponsavelID) !== '0') {
      const k = String(em.ResponsavelID);
      extraEmailsByResp.set(k, [...(extraEmailsByResp.get(k) ?? []), emailClean]);
    }
    if (String(em.FuncionarioID) && String(em.FuncionarioID) !== '0') {
      const k = String(em.FuncionarioID);
      extraEmailsByFunc.set(k, [...(extraEmailsByFunc.get(k) ?? []), emailClean]);
    }
  }

  // 2. Filtrar Turmas: somente Educação Básica (TiposCursoID IN -1, -2, -3, -4) e AnoLetivo = 2026
  const turmasEB2026 = turmasRaw.filter(t => {
    const curso = cursoMap.get(String(t.CursoID));
    if (!curso) return false;
    return isEducacaoBasicaTipoCurso(curso.TipoCursoID) && String(t.AnoLetivo) === String(ANO_LETIVO);
  });

  const turmasExcluidas2026 = turmasRaw.filter(t => {
    if (String(t.AnoLetivo) !== String(ANO_LETIVO)) return false;
    const curso = cursoMap.get(String(t.CursoID));
    return !curso || !isEducacaoBasicaTipoCurso(curso.TipoCursoID);
  });

  const turmaEBIds = new Set(turmasEB2026.map(t => String(t.TurmaID)));

  // 3. Níveis e Séries derivados das turmas EB 2026
  const niveisMap = new Map<string, { id: string; nome: string; ehInfantil: boolean; ordem: number }>();
  const seriesMap = new Map<string, { id: string; nivelId: string; nome: string; ordem: number }>();

  const turmasMapped = turmasEB2026.map(t => {
    const curso = cursoMap.get(String(t.CursoID))!;
    const rawNome = String(t.Nome || '');
    const nomeNorm = normalizeTurmaNome(rawNome);
    if (nomeNorm !== sanitizeText(rawNome, { maxLength: 100 })) {
      anomalies.push({
        entity: 'turma',
        legacyId: String(t.TurmaID),
        kind: 'typo_normalizado',
        detail: `"${rawNome}" -> "${nomeNorm}"`,
      });
    }

    const ns = resolveNivelESerieFromTurma(nomeNorm, curso.TipoCursoID);
    const nivelId = deterministicUuid('nivel_ensino', ns.nivelKey);
    if (!niveisMap.has(ns.nivelKey)) {
      const ordemNivel =
        ns.nivelKey === 'infantil' ? 1 : ns.nivelKey === 'fundamental_1' ? 2 : ns.nivelKey === 'fundamental_2' ? 3 : 4;
      niveisMap.set(ns.nivelKey, { id: nivelId, nome: ns.nivelNome, ehInfantil: ns.ehInfantil, ordem: ordemNivel });
    }

    const serieKey = `${ns.nivelKey}:${ns.serieNome}`;
    const serieId = deterministicUuid('serie', serieKey);
    if (!seriesMap.has(serieKey)) {
      seriesMap.set(serieKey, { id: serieId, nivelId, nome: ns.serieNome, ordem: ns.ordemSerie });
    }

    const rawSalaId = String(t.SalaID || '0');
    if (rawSalaId === '0') {
      anomalies.push({
        entity: 'turma',
        legacyId: String(t.TurmaID),
        kind: 'sala_ausente',
        detail: `Turma "${nomeNorm}" sem SalaID vinculado no Sponte`,
      });
    }

    return {
      id: deterministicUuid('turma', t.TurmaID),
      legacyId: String(t.TurmaID),
      nome: nomeNorm,
      anoLetivoId: deterministicUuid('ano_letivo', ANO_LETIVO),
      serieId,
      nivelEhInfantil: ns.ehInfantil,
      turno: mapTurno(t.TurnoID),
      capacidadeMaxima: Number(t.NumeroAlunos) > 0 ? Number(t.NumeroAlunos) : 30,
      situacao: mapSituacaoTurma(t.Situacao),
      salaLegacyId: rawSalaId !== '0' ? rawSalaId : null,
      salaId: rawSalaId !== '0' ? deterministicUuid('sala', rawSalaId) : null,
      professorTitularLegacyId: String(t.FuncionarioID || '0') !== '0' ? String(t.FuncionarioID) : null,
    };
  });

  // 4. Salas referenciadas pelas turmas EB 2026 (ou salas ativas não técnicas)
  const salasReferenciadas = new Set(turmasMapped.map(t => t.salaLegacyId).filter(Boolean) as string[]);
  const salasMapped = salasRaw
    .filter(s => {
      const desc = String(s.Descricao || '').toLowerCase();
      const ehTecnico = /t[eé]c|enfermagem|extra/i.test(desc);
      return salasReferenciadas.has(String(s.SalaID)) || (String(s.Ativo) === '1' && !ehTecnico);
    })
    .map(s => ({
      id: deterministicUuid('sala', s.SalaID),
      legacyId: String(s.SalaID),
      nome: sanitizeText(String(s.Descricao || s.Sigla || `Sala ${s.SalaID}`), { maxLength: 100 }),
      capacidade: Number(s.Vagas) > 0 ? Number(s.Vagas) : 30,
      ativo: String(s.Ativo) === '1',
    }));

  // 5. Grades e Disciplinas efetivamente usadas pelas 12 turmas EB 2026
  const gradeTurmas2026 = gradeTurmasRaw.filter(gt => turmaEBIds.has(String(gt.TurmaID)));
  const gradeIds2026 = new Set(gradeTurmas2026.map(gt => String(gt.GradeID)));
  const gradeDisciplinas2026 = gradeDisciplinasRaw.filter(gd => gradeIds2026.has(String(gd.GradeID)));
  const quadro2026 = quadroHorariosRaw.filter(q => turmaEBIds.has(String(q.TurmaID)));
  const habilitacoes2026 = habilitacoesProfRaw.filter(h => turmaEBIds.has(String(h.TurmaID)));

  const discIdsUsadas = new Set<string>();
  gradeDisciplinas2026.forEach(gd => { if (gd.DisciplinaID && String(gd.DisciplinaID) !== '0') discIdsUsadas.add(String(gd.DisciplinaID)); });
  quadro2026.forEach(q => { if (q.DisciplinaID && String(q.DisciplinaID) !== '0') discIdsUsadas.add(String(q.DisciplinaID)); });
  habilitacoes2026.forEach(h => { if (h.DisciplinaID && String(h.DisciplinaID) !== '0') discIdsUsadas.add(String(h.DisciplinaID)); });

  const COMPLEMENTAR_DISCIPLINA_RE = /empreendedorismo|socio\s*emocional/i;

  const disciplinasMapped = Array.from(discIdsUsadas)
    .map(id => discById.get(id))
    .filter((d): d is Row => Boolean(d))
    .map(d => {
      const nome = sanitizeText(String(d.Nome || `Disciplina ${d.DisciplinaID}`), { maxLength: 100 });
      const ehComplementar = COMPLEMENTAR_DISCIPLINA_RE.test(nome);
      return {
        id: deterministicUuid('disciplina', d.DisciplinaID),
        legacyId: String(d.DisciplinaID),
        nome,
        sigla: sanitizeOptionalText(String(d.Sigla || ''), { maxLength: 20 }),
        tipoBase: ehComplementar ? ('complementar' as const) : ('basica' as const),
        formaAvaliacao: String(d.UtilizaHabilidades) === '1' ? ('conceitual' as const) : ('numerica' as const),
        ativo: String(d.Ativo) === '1',
      };
    });

  const discTipoBaseById = new Map(disciplinasMapped.map(d => [d.id, d.tipoBase]));

  // Grade Curricular por Série
  const gradeCurricularSet = new Set<string>();
  const gradeCurricularMapped: Array<{
    id: string;
    serieId: string;
    disciplinaId: string;
    cargaHorariaSemanal: number;
    aulasPorSemana: number;
    obrigatoria: boolean;
    compoeMedia: boolean;
  }> = [];
  const turmaByLegacyId = new Map(turmasMapped.map(t => [t.legacyId, t]));

  for (const gt of gradeTurmas2026) {
    const turmaInfo = turmaByLegacyId.get(String(gt.TurmaID));
    if (!turmaInfo) continue;
    const gds = gradeDisciplinas2026.filter(gd => String(gd.GradeID) === String(gt.GradeID));
    for (const gd of gds) {
      const discId = deterministicUuid('disciplina', gd.DisciplinaID);
      const dedupeKey = `${turmaInfo.serieId}:${discId}`;
      if (gradeCurricularSet.has(dedupeKey)) continue;
      gradeCurricularSet.add(dedupeKey);
      const ch = Math.max(1, Math.round(Number(gd.CargaHorariaSemanal) || 1));
      const ehOficial = (discTipoBaseById.get(discId) ?? 'basica') === 'basica';
      gradeCurricularMapped.push({
        id: deterministicUuid('grade_curricular', dedupeKey),
        serieId: turmaInfo.serieId,
        disciplinaId: discId,
        cargaHorariaSemanal: ch,
        aulasPorSemana: ch,
        obrigatoria: ehOficial,
        compoeMedia: ehOficial,
      });
    }
  }

  // 6. Matrículas EB 2026 (TurmaAlunos + ContratosTurmas)
  const taEB2026 = turmaAlunosRaw.filter(ta => turmaEBIds.has(String(ta.TurmaID)));
  const ctByLegacyId = new Map(contratosTurmasRaw.map(ct => [String(ct.ContratoTurmaID), ct]));
  const alunoIdsEB2026 = new Set(taEB2026.map(ta => String(ta.AlunoID)));

  // Detectar alunos com > 1 registro em 2026
  const taCountByAluno = new Map<string, number>();
  taEB2026.forEach(ta => {
    const k = String(ta.AlunoID);
    taCountByAluno.set(k, (taCountByAluno.get(k) ?? 0) + 1);
  });
  for (const [aid, qty] of taCountByAluno.entries()) {
    if (qty > 1) {
      anomalies.push({
        entity: 'matricula',
        legacyId: aid,
        kind: 'multiplos_registros_2026',
        detail: `AlunoID=${aid} possui ${qty} registros em TurmaAlunos 2026 (provável transferência interna)`,
      });
    }
  }

  // Controle global de CPF único no lote (constraint UNIQUE em public.pessoa.cpf)
  const usedCpfs = new Set<string>();
  const claimCpf = (rawCpf: unknown, entity: string, legacyId: string): string | null => {
    const res = sanitizeAndNormalizeCpf(rawCpf);
    if (!res.cpf) {
      if (res.reason === 'invalid') {
        anomalies.push({ entity, legacyId, kind: 'cpf_invalido', detail: `CPF inválido descartado: "${String(rawCpf)}"` });
      }
      return null;
    }
    if (usedCpfs.has(res.cpf)) {
      anomalies.push({ entity, legacyId, kind: 'cpf_duplicado', detail: `CPF duplicado mantido nulo no registro secundário` });
      return null;
    }
    usedCpfs.add(res.cpf);
    return res.cpf;
  };

  // 7. Funcionários ativos (professores entram com situacao='inativo' até liberação pelo Admin!)
  const funcAtivosRaw = funcionariosRaw.filter(f => String(f.Ativo) === '1');
  const funcIdsAtivos = new Set(funcAtivosRaw.map(f => String(f.FuncionarioID)));
  const funcionariosMapped = funcAtivosRaw.map(f => {
    const cargoDesc = cargoMap.get(String(f.CargoID)) || '';
    const ehProfessor = String(f.Professor) === '1';
    const perfil = mapPerfilFromCargo(cargoDesc, ehProfessor);
    const cpf = claimCpf(f.CPF, 'funcionario', String(f.FuncionarioID));
    const cidadeInfo = cidadeMap.get(String(f.CidadeID));
    const emails = Array.from(
      new Set([
        sanitizeEmail(String(f.Email || '')),
        ...(extraEmailsByFunc.get(String(f.FuncionarioID)) ?? []),
      ].filter(e => e && e.includes('@')))
    );

    return {
      id: deterministicUuid('funcionario', f.FuncionarioID),
      legacyId: String(f.FuncionarioID),
      nomeCompleto: sanitizeText(String(f.NomeCompleto || f.Nome || `Funcionário ${f.FuncionarioID}`), { maxLength: 255 }),
      cpf,
      rg: sanitizeOptionalText(String(f.RG || ''), { maxLength: 20 }),
      dataNascimento: parseSponteDate(f.DataNascimento),
      genero: mapGenero(f.Sexo, f.GeneroID),
      estadoCivil: mapEstadoCivil(f.EstadoCivilID),
      // Regra de segurança pedida pelo usuário: professores entram INATIVOS até liberação explícita pelo Admin
      situacao: 'inativo' as const,
      perfilAcesso: perfil,
      cargo: sanitizeOptionalText(cargoDesc, { maxLength: 100 }),
      departamento: perfil === 'professor' ? 'Pedagógico' : perfil === 'secretaria' ? 'Secretaria' : perfil === 'coordenacao' ? 'Coordenação' : null,
      dataAdmissao: parseSponteDate(f.DataAdmissao),
      dataDemissao: parseSponteDate(f.DataDemissao),
      salarioCentavos: Number(f.Salario) > 0 ? Math.round(Number(f.Salario) * 100) : null,
      ehProfessor,
      emails,
      telefones: [normalizePhone(f.FoneCelular), normalizePhone(f.FoneResidencial)].filter(Boolean) as string[],
      endereco: f.Endereco
        ? {
            cep: normalizeCep(f.CEP),
            logradouro: sanitizeText(String(f.Endereco), { maxLength: 255 }),
            numero: sanitizeText(String(f.NumeroEndereco || 'S/N'), { maxLength: 20 }),
            complemento: sanitizeOptionalText(String(f.ComplementoEndereco || ''), { maxLength: 100 }),
            bairro: sanitizeText(bairroMap.get(String(f.BairroID)) || 'Não informado', { maxLength: 100 }),
            cidade: sanitizeText(String(cidadeInfo?.Nome || 'Não informado'), { maxLength: 100 }),
            uf: sanitizeText(String(cidadeInfo?.Estado || 'PE'), { maxLength: 2 }).toUpperCase(),
          }
        : null,
    };
  });

  // 8. Alunos EB 2026 (185 alunos únicos)
  const alunosMapped = Array.from(alunoIdsEB2026)
    .map(id => alunoById.get(id))
    .filter((a): a is Row => Boolean(a))
    .map(a => {
      const legacyId = String(a.AlunoID);
      const ae = alunoEmpresaMap.get(legacyId);
      const cpf = claimCpf(a.CPF, 'aluno', legacyId);
      const cidadeInfo = cidadeMap.get(String(a.CidadeID));
      const emails = Array.from(
        new Set([
          sanitizeEmail(String(a.Email || '')),
          ...(extraEmailsByAluno.get(legacyId) ?? []),
        ].filter(e => e && e.includes('@')))
      );

      return {
        id: deterministicUuid('aluno', legacyId),
        legacyId,
        nomeCompleto: sanitizeText(String(a.Nome || `Aluno ${legacyId}`), { maxLength: 255 }),
        cpf,
        rg: sanitizeOptionalText(String(a.RG || ''), { maxLength: 20 }),
        orgaoExpedidorRg: sanitizeOptionalText(String(a.OrgaoExpedidorRG || ''), { maxLength: 20 }),
        dataExpedicaoRg: parseSponteDate(a.DataExpedicaoRG),
        dataNascimento: parseSponteDate(a.DataNascimento),
        genero: mapGenero(a.Sexo, a.GeneroID),
        estadoCivil: mapEstadoCivil(a.EstadoCivilID),
        situacao: String(a.Desativado) === '1' ? ('inativo' as const) : ('ativo' as const),
        estrangeiro: String(a.Estrangeiro) === '1',
        numeroMatricula: sanitizeOptionalText(String(ae?.NumeroMatricula || ''), { maxLength: 50 }),
        ra: sanitizeOptionalText(String(ae?.RA || ''), { maxLength: 50 }),
        codigoBarras: sanitizeOptionalText(String(ae?.CodigoBarras || ''), { maxLength: 100 }),
        loginPortal: sanitizeOptionalText(String(ae?.LoginSponteNet || ''), { maxLength: 100 }),
        permitirBiblioteca: String(a.PermEmpBib) !== '0',
        respFinanceiroLegacyId: String(a.ResponsavelFinanceiroID || '0') !== '0' ? String(a.ResponsavelFinanceiroID) : null,
        respDidaticoLegacyId: String(a.ResponsavelDidaticoID || '0') !== '0' ? String(a.ResponsavelDidaticoID) : null,
        emails,
        telefones: [normalizePhone(a.FoneCelular), normalizePhone(a.ContatoWhats), normalizePhone(a.FoneResidencial)].filter(Boolean) as string[],
        endereco: a.Endereco
          ? {
              cep: normalizeCep(a.CEP),
              logradouro: sanitizeText(String(a.Endereco), { maxLength: 255 }),
              numero: sanitizeText(String(a.NumeroEndereco || 'S/N'), { maxLength: 20 }),
              complemento: sanitizeOptionalText(String(a.ComplementoEndereco || ''), { maxLength: 100 }),
              bairro: sanitizeText(bairroMap.get(String(a.BairroID)) || 'Não informado', { maxLength: 100 }),
              cidade: sanitizeText(String(cidadeInfo?.Nome || 'Não informado'), { maxLength: 100 }),
              uf: sanitizeText(String(cidadeInfo?.Estado || 'PE'), { maxLength: 2 }).toUpperCase(),
            }
          : null,
      };
    });

  // 9. Responsáveis vinculados aos alunos EB 2026
  const respIdsEB2026 = new Set<string>();
  const arEB2026 = alunosResponsaveisRaw.filter(r => alunoIdsEB2026.has(String(r.AlunoID)));
  arEB2026.forEach(r => { if (r.ResponsavelID && String(r.ResponsavelID) !== '0') respIdsEB2026.add(String(r.ResponsavelID)); });
  alunosMapped.forEach(a => {
    if (a.respFinanceiroLegacyId) respIdsEB2026.add(a.respFinanceiroLegacyId);
    if (a.respDidaticoLegacyId) respIdsEB2026.add(a.respDidaticoLegacyId);
  });

  const responsaveisMapped = Array.from(respIdsEB2026)
    .map(id => respById.get(id))
    .filter((r): r is Row => Boolean(r))
    .map(r => {
      const legacyId = String(r.ResponsavelID);
      const cpf = claimCpf(r.CPF, 'responsavel', legacyId);
      const cidadeInfo = cidadeMap.get(String(r.CidadeID));
      const emails = Array.from(
        new Set([
          sanitizeEmail(String(r.Email || '')),
          ...(extraEmailsByResp.get(legacyId) ?? []),
        ].filter(e => e && e.includes('@')))
      );

      return {
        id: deterministicUuid('responsavel', legacyId),
        legacyId,
        nomeCompleto: sanitizeText(String(r.Nome || `Responsável ${legacyId}`), { maxLength: 255 }),
        cpf,
        rg: sanitizeOptionalText(String(r.RG || ''), { maxLength: 20 }),
        orgaoExpedidorRg: sanitizeOptionalText(String(r.OrgaoExpedidorRG || ''), { maxLength: 20 }),
        dataExpedicaoRg: parseSponteDate(r.DataExpedicaoRG),
        dataNascimento: parseSponteDate(r.DataNascimento),
        genero: mapGenero(r.Sexo, r.GeneroID),
        estadoCivil: mapEstadoCivil(r.EstadoCivilID),
        emails,
        telefones: [normalizePhone(r.FoneCelular), normalizePhone(r.ContatoWhats), normalizePhone(r.FoneResidencial)].filter(Boolean) as string[],
        endereco: r.Endereco
          ? {
              cep: normalizeCep(r.CEP),
              logradouro: sanitizeText(String(r.Endereco), { maxLength: 255 }),
              numero: sanitizeText(String(r.NumeroEndereco || 'S/N'), { maxLength: 20 }),
              complemento: sanitizeOptionalText(String(r.ComplementoEndereco || ''), { maxLength: 100 }),
              bairro: sanitizeText(bairroMap.get(String(r.BairroID)) || 'Não informado', { maxLength: 100 }),
              cidade: sanitizeText(String(cidadeInfo?.Nome || 'Não informado'), { maxLength: 100 }),
              uf: sanitizeText(String(cidadeInfo?.Estado || 'PE'), { maxLength: 2 }).toUpperCase(),
            }
          : null,
      };
    });

  // 10. Vínculos Responsável <-> Aluno
  const validRespLegacyIds = new Set(responsaveisMapped.map(r => r.legacyId));
  const vinculoMap = new Map<
    string,
    {
      id: string;
      responsavelId: string;
      alunoId: string;
      grauParentesco: string;
      responsavelFinanceiro: boolean;
      responsavelPedagogico: boolean;
      autorizadoRetirada: boolean;
    }
  >();

  const ensureVinculo = (alunoLegacyId: string, respLegacyId: string, patch: Partial<{ grauParentesco: string; fin: boolean; ped: boolean; ret: boolean }>) => {
    if (!validRespLegacyIds.has(respLegacyId)) return;
    const key = `${alunoLegacyId}:${respLegacyId}`;
    const existing = vinculoMap.get(key) ?? {
      id: deterministicUuid('vinculo', key),
      responsavelId: deterministicUuid('responsavel', respLegacyId),
      alunoId: deterministicUuid('aluno', alunoLegacyId),
      grauParentesco: 'Responsável',
      responsavelFinanceiro: false,
      responsavelPedagogico: false,
      autorizadoRetirada: false,
    };
    if (patch.grauParentesco) existing.grauParentesco = sanitizeText(patch.grauParentesco, { maxLength: 50 });
    if (patch.fin) existing.responsavelFinanceiro = true;
    if (patch.ped) existing.responsavelPedagogico = true;
    if (patch.ret) existing.autorizadoRetirada = true;
    vinculoMap.set(key, existing);
  };

  for (const ar of arEB2026) {
    ensureVinculo(String(ar.AlunoID), String(ar.ResponsavelID), {
      grauParentesco: tipoRespMap.get(String(ar.TipoResponsavelID)) || 'Responsável',
      ret: String(ar.PodeRetirarAluno) === '1',
    });
  }
  for (const al of alunosMapped) {
    if (al.respFinanceiroLegacyId) ensureVinculo(al.legacyId, al.respFinanceiroLegacyId, { fin: true });
    if (al.respDidaticoLegacyId) ensureVinculo(al.legacyId, al.respDidaticoLegacyId, { ped: true });
  }
  const vinculosMapped = Array.from(vinculoMap.values());

  // 11. Matrículas únicas
  const usedMatriculas = new Set<string>();
  const matriculasMapped = taEB2026.map(ta => {
    const alunoLegacyId = String(ta.AlunoID);
    const ae = alunoEmpresaMap.get(alunoLegacyId);
    const ct = ctByLegacyId.get(String(ta.ContratoTurmaID));
    let status: 'ativo' | 'trancado' | 'cancelado' | 'concluido' | 'transferido' = 'ativo';
    if (String(ta.Removido) === '1') status = 'cancelado';
    else if (String(ta.Transferido) === '1') status = 'transferido';

    let numMat = sanitizeOptionalText(String(ae?.NumeroMatricula || ''), { maxLength: 40 }) || `SP-${alunoLegacyId}`;
    if (usedMatriculas.has(numMat)) {
      numMat = `${numMat}-${ta.TurmaAlunoID}`.slice(0, 50);
    }
    usedMatriculas.add(numMat);

    return {
      id: deterministicUuid('matricula', ta.TurmaAlunoID),
      alunoId: deterministicUuid('aluno', alunoLegacyId),
      turmaId: deterministicUuid('turma', ta.TurmaID),
      anoLetivoId: deterministicUuid('ano_letivo', ANO_LETIVO),
      numeroMatricula: numMat,
      dataMatricula: parseSponteDate(ta.DataMatricula) || parseSponteDate(ct?.DataMatricula) || new Date(Date.UTC(ANO_LETIVO, 0, 15)),
      status,
    };
  });

  // 12. Alocações Docentes (TurmaDocente) e Habilitações
  const validDiscLegacyIds = new Set(disciplinasMapped.map(d => d.legacyId));
  const turmaDocenteMap = new Map<string, { id: string; turmaId: string; disciplinaId: string; funcionarioId: string }>();
  for (const h of habilitacoes2026) {
    const funcLeg = String(h.FuncionarioId || h.FuncionarioID || '');
    const discLeg = String(h.DisciplinaID || '');
    const turmaLeg = String(h.TurmaID || '');
    if (!funcIdsAtivos.has(funcLeg) || !validDiscLegacyIds.has(discLeg) || !turmaEBIds.has(turmaLeg)) continue;
    const key = `${turmaLeg}:${discLeg}:${funcLeg}`;
    if (!turmaDocenteMap.has(key)) {
      turmaDocenteMap.set(key, {
        id: deterministicUuid('turma_docente', key),
        turmaId: deterministicUuid('turma', turmaLeg),
        disciplinaId: deterministicUuid('disciplina', discLeg),
        funcionarioId: deterministicUuid('funcionario', funcLeg),
      });
    }
  }
  // Complementar turma_docente com qualquer professor presente no Quadro de Horários (ex.: polivalente no Fund I + específica no Fund II)
  for (const q of quadro2026) {
    const funcLeg = String(q.FuncionarioID || '');
    const discLeg = String(q.DisciplinaID || '');
    const turmaLeg = String(q.TurmaID || '');
    if (!funcIdsAtivos.has(funcLeg) || !validDiscLegacyIds.has(discLeg) || !turmaEBIds.has(turmaLeg)) continue;
    const key = `${turmaLeg}:${discLeg}:${funcLeg}`;
    if (!turmaDocenteMap.has(key)) {
      turmaDocenteMap.set(key, {
        id: deterministicUuid('turma_docente', key),
        turmaId: deterministicUuid('turma', turmaLeg),
        disciplinaId: deterministicUuid('disciplina', discLeg),
        funcionarioId: deterministicUuid('funcionario', funcLeg),
      });
    }
  }
  const turmaDocenteMapped = Array.from(turmaDocenteMap.values());

  // 13. Quadro de Horários (tempo a tempo com disciplina, professor, início/fim e detecção automática de intervalos — sem sala)
  type RawQhSlot = {
    legacyId: string;
    turmaLeg: string;
    dia: string;
    turmaId: string;
    disciplinaId: string;
    funcionarioId: string | null;
    horarioInicio: string | null;
    horarioFim: string | null;
    ordemOriginal: number;
  };
  const qhByTurmaDia = new Map<string, RawQhSlot[]>();
  for (const q of quadro2026) {
    const dia = mapDiaSemana(q.Dia);
    const discLeg = String(q.DisciplinaID || '');
    const turmaLeg = String(q.TurmaID || '');
    if (!dia || !validDiscLegacyIds.has(discLeg) || !turmaEBIds.has(turmaLeg)) continue;
    const funcLeg = String(q.FuncionarioID || '');
    const funcionarioId = funcIdsAtivos.has(funcLeg) ? deterministicUuid('funcionario', funcLeg) : null;
    const groupKey = `${turmaLeg}:${dia}`;
    const list = qhByTurmaDia.get(groupKey) ?? [];
    list.push({
      legacyId: String(q.QuadroHorariosID),
      turmaLeg,
      dia,
      turmaId: deterministicUuid('turma', turmaLeg),
      disciplinaId: deterministicUuid('disciplina', discLeg),
      funcionarioId,
      horarioInicio: parseSponteTime(q.HorarioInicial),
      horarioFim: parseSponteTime(q.HorarioFinal),
      ordemOriginal: Number(q.Aula) || 0,
    });
    qhByTurmaDia.set(groupKey, list);
  }

  type MappedQhRow = {
    id: string;
    turmaId: string;
    disciplinaId: string | null;
    funcionarioId: string | null;
    diaSemana: string;
    ordemAula: number;
    horarioInicio: string | null;
    horarioFim: string | null;
    ehIntervalo: boolean;
    rotuloIntervalo: string | null;
    quantidadeAulas: number;
  };
  const quadroHorarioMapped: MappedQhRow[] = [];
  for (const [groupKey, rawSlots] of qhByTurmaDia.entries()) {
    const [turmaLeg, dia] = groupKey.split(':');
    const turmaId = deterministicUuid('turma', turmaLeg);
    const slotsWithIntervals = detectIntervalSlots(rawSlots);
    for (const slot of slotsWithIntervals) {
      if (slot.ehIntervalo) {
        quadroHorarioMapped.push({
          id: deterministicUuid('quadro_horario_intervalo', `${turmaLeg}:${dia}:${slot.horarioInicio}:${slot.horarioFim}`),
          turmaId,
          disciplinaId: null,
          funcionarioId: null,
          diaSemana: dia,
          ordemAula: slot.ordemAula,
          horarioInicio: slot.horarioInicio,
          horarioFim: slot.horarioFim,
          ehIntervalo: true,
          rotuloIntervalo: slot.rotuloIntervalo,
          quantidadeAulas: 0,
        });
      } else {
        quadroHorarioMapped.push({
          id: deterministicUuid('quadro_horario', slot.legacyId),
          turmaId: slot.turmaId,
          disciplinaId: slot.disciplinaId,
          funcionarioId: slot.funcionarioId,
          diaSemana: slot.dia,
          ordemAula: slot.ordemAula,
          horarioInicio: slot.horarioInicio,
          horarioFim: slot.horarioFim,
          ehIntervalo: false,
          rotuloIntervalo: null,
          quantidadeAulas: 1,
        });
      }
    }
  }
  const qhAulasCount = quadroHorarioMapped.filter(q => !q.ehIntervalo).length;
  const qhIntervalosCount = quadroHorarioMapped.filter(q => q.ehIntervalo).length;

  // 14. Calendário Pedagógico 2026
  const calendario2026 = calendarioDetalhesRaw
    .filter(ev => {
      const dtIni = parseSponteDate(ev.DataInicio);
      return String(ev.Ano) === String(ANO_LETIVO) || dtIni?.getUTCFullYear() === ANO_LETIVO;
    })
    .map(ev => {
      const dtIni = parseSponteDate(ev.DataInicio) || new Date(Date.UTC(ANO_LETIVO, 0, 1));
      const dtFim = parseSponteDate(ev.DataTermino) || dtIni;
      const titulo = sanitizeText(String(ev.Descricao || 'Evento Escolar'), { maxLength: 200 });
      const ehFeriado = String(ev.DiaNaoUtil) === '1' || /feriado|recesso/i.test(titulo);
      return {
        id: deterministicUuid('calendario_evento', ev.CalendarioDetalheID),
        anoLetivoId: deterministicUuid('ano_letivo', ANO_LETIVO),
        titulo,
        dataInicio: dtIni,
        dataFim: dtFim,
        tipoEvento: ehFeriado ? ('feriado' as const) : ('evento_escolar' as const),
        corHex: /^#[0-9a-f]{6}$/i.test(String(ev.Cor || '')) ? String(ev.Cor) : '#4A90E2',
      };
    });

  // --- RELATÓRIO DE CONCILIAÇÃO ---
  console.log('📊 Resumo do Recorte — Educação Básica 2026');
  console.log('-----------------------------------------');
  console.log(`Unidade de Negócio     : CSM - Educação Básica (${UNIDADE_ID})`);
  console.log(`Fim Contratos EB       : 30/12/${ANO_LETIVO}`);
  console.log(`Períodos Avaliativos   : ${PERIODOS_2026.length} bimestres (${PERIODOS_2026.map(p => p.nome).join(', ')})`);
  console.log(`Níveis de Ensino       : ${niveisMap.size} (${Array.from(niveisMap.values()).map(n => n.nome).join(', ')})`);
  console.log(`Séries                 : ${seriesMap.size}`);
  console.log(`Salas                  : ${salasMapped.length}`);
  console.log(`Disciplinas (EB 2026)  : ${disciplinasMapped.length}`);
  console.log(`Turmas EB 2026         : ${turmasMapped.length} (Excluídas não-EB em 2026: ${turmasExcluidas2026.length})`);
  console.log(`Grade Curricular       : ${gradeCurricularMapped.length} (versionada p/ ano_letivo=${ANO_LETIVO})`);
  console.log(`Funcionários ativos    : ${funcionariosMapped.length} (entram INATIVOS em usuario_unidade p/ liberação do Admin!)`);
  console.log(`Alunos EB 2026         : ${alunosMapped.length}`);
  console.log(`Responsáveis EB 2026   : ${responsaveisMapped.length}`);
  console.log(`Vínculos Resp-Aluno    : ${vinculosMapped.length}`);
  console.log(`Matrículas EB 2026     : ${matriculasMapped.length}`);
  console.log(`Turma Docente          : ${turmaDocenteMapped.length}`);
  console.log(`Quadro de Horários     : ${qhAulasCount} aulas + ${qhIntervalosCount} intervalos (${quadroHorarioMapped.length} registros em ${turmasMapped.length} turmas)`);
  console.log(`Eventos Calendário     : ${calendario2026.length}`);
  console.log(`AEE (novo módulo)      : 0 (intocado)`);
  console.log(`Financeiro legado      : 0 (alunos antigos — excluído da Onda 1)`);
  console.log(`Técnico/Livres         : 0 (excluídos da Onda 1)`);

  const byKind = new Map<string, number>();
  anomalies.forEach(a => byKind.set(a.kind, (byKind.get(a.kind) ?? 0) + 1));
  console.log('\n⚠️  Anomalias / Higienizações:');
  if (anomalies.length === 0) {
    console.log('  Nenhuma anomalia encontrada.');
  } else {
    for (const [kind, count] of byKind.entries()) {
      console.log(`  - ${kind}: ${count}`);
    }
  }

  if (isDryRun) {
    console.log('\n✅ Dry-run concluído sem alterar o banco de dados.');
    console.log('   Para aplicar após revisão e testes de RLS: npx tsx scripts/etl_onda1_educacao_basica.ts --apply --confirm-onda1');
    return;
  }

  // --- EXECUÇÃO IDEMPOTENTE NO BANCO (--apply --confirm-onda1) ---
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DATABASE_URL não configurada.');
  }

  const sql = postgres(dbUrl, { prepare: false, ssl: 'require' });
  try {
    await sql.begin(async tx => {
      const anoId = deterministicUuid('ano_letivo', ANO_LETIVO);
      const dataEncerramento = defaultDataEncerramentoContratos(ANO_LETIVO);

      await tx`
        INSERT INTO public.unidade_negocio (id, nome, slug, tipo, ativa, created_at, updated_at)
        VALUES (${UNIDADE_ID}, 'CSM - Educação Básica', 'educacao-basica', 'educacao_basica', true, NOW(), NOW())
        ON CONFLICT (id) DO NOTHING
      `;

      await tx`
        INSERT INTO public.ano_letivo (id, unidade_id, ano, data_inicio, data_fim, data_encerramento_contratos, ativo, created_at, updated_at)
        VALUES (${anoId}, ${UNIDADE_ID}, ${ANO_LETIVO}, ${new Date(Date.UTC(ANO_LETIVO, 1, 1))}, ${new Date(Date.UTC(ANO_LETIVO, 11, 18))}, ${dataEncerramento}, true, NOW(), NOW())
        ON CONFLICT (id) DO UPDATE SET data_encerramento_contratos = EXCLUDED.data_encerramento_contratos, ativo = true, updated_at = NOW()
      `;

      for (const p of PERIODOS_2026) {
        await tx`
          INSERT INTO public.periodo_avaliativo (id, unidade_id, ano_letivo_id, nome, numero, data_inicio, data_fim, tipo, created_at, updated_at)
          VALUES (${deterministicUuid('periodo', `${ANO_LETIVO}:${p.numero}`)}, ${UNIDADE_ID}, ${anoId}, ${p.nome}, ${p.numero}, ${p.dataInicio}, ${p.dataFim}, ${p.tipo}, NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, data_inicio = EXCLUDED.data_inicio, data_fim = EXCLUDED.data_fim, updated_at = NOW()
        `;
      }

      for (const n of niveisMap.values()) {
        await tx`
          INSERT INTO public.nivel_ensino (id, unidade_id, nome, eh_infantil, ordem_exibicao, created_at, updated_at)
          VALUES (${n.id}, ${UNIDADE_ID}, ${n.nome}, ${n.ehInfantil}, ${n.ordem}, NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, eh_infantil = EXCLUDED.eh_infantil, updated_at = NOW()
        `;
      }

      for (const s of seriesMap.values()) {
        await tx`
          INSERT INTO public.serie (id, unidade_id, nivel_ensino_id, nome, ordem_exibicao, created_at, updated_at)
          VALUES (${s.id}, ${UNIDADE_ID}, ${s.nivelId}, ${s.nome}, ${s.ordem}, NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, nivel_ensino_id = EXCLUDED.nivel_ensino_id, updated_at = NOW()
        `;
      }

      for (const sl of salasMapped) {
        await tx`
          INSERT INTO public.sala (id, unidade_id, nome, capacidade, ativo, created_at, updated_at)
          VALUES (${sl.id}, ${UNIDADE_ID}, ${sl.nome}, ${sl.capacidade}, ${sl.ativo}, NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, capacidade = EXCLUDED.capacidade, ativo = EXCLUDED.ativo, updated_at = NOW()
        `;
      }

      for (const d of disciplinasMapped) {
        await tx`
          INSERT INTO public.disciplina (id, unidade_id, nome, sigla, tipo_base, forma_avaliacao, ativo, created_at, updated_at)
          VALUES (${d.id}, ${UNIDADE_ID}, ${d.nome}, ${d.sigla}, ${d.tipoBase}, ${d.formaAvaliacao}, ${d.ativo}, NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, sigla = EXCLUDED.sigla, tipo_base = EXCLUDED.tipo_base, ativo = EXCLUDED.ativo, updated_at = NOW()
        `;
      }

      const validSalaIds = new Set(salasMapped.map(s => s.id));
      for (const t of turmasMapped) {
        const salaIdSafe = t.salaId && validSalaIds.has(t.salaId) ? t.salaId : null;
        await tx`
          INSERT INTO public.turma (id, unidade_id, nome, ano_letivo_id, serie_id, turno, capacidade_maxima, situacao, sala_id, created_at, updated_at)
          VALUES (${t.id}, ${UNIDADE_ID}, ${t.nome}, ${t.anoLetivoId}, ${t.serieId}, ${t.turno}, ${t.capacidadeMaxima}, ${t.situacao}, ${salaIdSafe}, NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, serie_id = EXCLUDED.serie_id, turno = EXCLUDED.turno, sala_id = EXCLUDED.sala_id, updated_at = NOW()
        `;
      }

      for (const gc of gradeCurricularMapped) {
        await tx`
          INSERT INTO public.grade_curricular (id, unidade_id, ano_letivo_id, serie_id, disciplina_id, carga_horaria_semanal, aulas_por_semana, obrigatoria, compoe_media, created_at, updated_at)
          VALUES (${gc.id}, ${UNIDADE_ID}, ${anoId}, ${gc.serieId}, ${gc.disciplinaId}, ${gc.cargaHorariaSemanal}, ${gc.aulasPorSemana}, ${gc.obrigatoria}, ${gc.compoeMedia}, NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET ano_letivo_id = EXCLUDED.ano_letivo_id, carga_horaria_semanal = EXCLUDED.carga_horaria_semanal, obrigatoria = EXCLUDED.obrigatoria, compoe_media = EXCLUDED.compoe_media, updated_at = NOW()
        `;
      }

      for (const f of funcionariosMapped) {
        await tx`
          INSERT INTO public.pessoa (id, nome_completo, cpf, rg, data_nascimento, genero, estado_civil, situacao, created_at, updated_at)
          VALUES (${f.id}, ${f.nomeCompleto}, ${f.cpf}, ${f.rg}, ${f.dataNascimento}, ${f.genero}, ${f.estadoCivil}, 'inativo', NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET nome_completo = EXCLUDED.nome_completo, updated_at = NOW()
        `;
        await tx`
          INSERT INTO public.usuario_unidade (pessoa_id, unidade_id, perfil_acesso, situacao, cargo, departamento, created_at, updated_at)
          VALUES (${f.id}, ${UNIDADE_ID}, ${f.perfilAcesso}, 'inativo', ${f.cargo}, ${f.departamento}, NOW(), NOW())
          ON CONFLICT (pessoa_id, unidade_id) DO UPDATE SET perfil_acesso = EXCLUDED.perfil_acesso, cargo = EXCLUDED.cargo, updated_at = NOW()
        `;
        await tx`
          INSERT INTO public.pessoa_classificacao (id, pessoa_id, tipo, created_at, updated_at)
          VALUES (${deterministicUuid('classif_func', f.legacyId)}, ${f.id}, 'funcionario', NOW(), NOW())
          ON CONFLICT (id) DO NOTHING
        `;
        await tx`
          INSERT INTO public.dados_funcionario (id, pessoa_id, perfil_acesso, cargo, departamento, data_admissao, data_demissao, salario, created_at, updated_at)
          VALUES (${deterministicUuid('dados_func', f.legacyId)}, ${f.id}, ${f.perfilAcesso}, ${f.cargo}, ${f.departamento}, ${f.dataAdmissao}, ${f.dataDemissao}, ${f.salarioCentavos}, NOW(), NOW())
          ON CONFLICT (pessoa_id) DO UPDATE SET perfil_acesso = EXCLUDED.perfil_acesso, cargo = EXCLUDED.cargo, updated_at = NOW()
        `;
        if (f.endereco) {
          await tx`
            INSERT INTO public.endereco (id, pessoa_id, cep, logradouro, numero, complemento, bairro, cidade, uf, principal, created_at, updated_at)
            VALUES (${deterministicUuid('end_func', f.legacyId)}, ${f.id}, ${f.endereco.cep}, ${f.endereco.logradouro}, ${f.endereco.numero}, ${f.endereco.complemento}, ${f.endereco.bairro}, ${f.endereco.cidade}, ${f.endereco.uf}, true, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
          `;
        }
        for (let i = 0; i < f.emails.length; i++) {
          await tx`
            INSERT INTO public.contato (id, pessoa_id, tipo, valor, principal, created_at, updated_at)
            VALUES (${deterministicUuid('email_func', `${f.legacyId}:${i}`)}, ${f.id}, 'email', ${f.emails[i]}, ${i === 0}, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
          `;
        }
        for (let i = 0; i < f.telefones.length; i++) {
          await tx`
            INSERT INTO public.contato (id, pessoa_id, tipo, valor, principal, created_at, updated_at)
            VALUES (${deterministicUuid('tel_func', `${f.legacyId}:${i}`)}, ${f.id}, 'celular', ${f.telefones[i]}, ${i === 0}, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }

      for (const a of alunosMapped) {
        await tx`
          INSERT INTO public.pessoa (id, nome_completo, cpf, rg, orgao_expedidor_rg, data_expedicao_rg, data_nascimento, genero, estado_civil, situacao, estrangeiro, created_at, updated_at)
          VALUES (${a.id}, ${a.nomeCompleto}, ${a.cpf}, ${a.rg}, ${a.orgaoExpedidorRg}, ${a.dataExpedicaoRg}, ${a.dataNascimento}, ${a.genero}, ${a.estadoCivil}, ${a.situacao}, ${a.estrangeiro}, NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET nome_completo = EXCLUDED.nome_completo, situacao = EXCLUDED.situacao, updated_at = NOW()
        `;
        await tx`
          INSERT INTO public.usuario_unidade (pessoa_id, unidade_id, situacao, created_at, updated_at)
          VALUES (${a.id}, ${UNIDADE_ID}, ${a.situacao}, NOW(), NOW())
          ON CONFLICT (pessoa_id, unidade_id) DO UPDATE SET situacao = EXCLUDED.situacao, updated_at = NOW()
        `;
        await tx`
          INSERT INTO public.pessoa_classificacao (id, pessoa_id, tipo, created_at, updated_at)
          VALUES (${deterministicUuid('classif_aluno', a.legacyId)}, ${a.id}, 'aluno', NOW(), NOW())
          ON CONFLICT (id) DO NOTHING
        `;
        await tx`
          INSERT INTO public.dados_aluno (id, pessoa_id, numero_matricula, ra, codigo_barras, login_portal, permitir_biblioteca, created_at, updated_at)
          VALUES (${deterministicUuid('dados_aluno', a.legacyId)}, ${a.id}, ${a.numeroMatricula}, ${a.ra}, ${a.codigoBarras}, ${a.loginPortal}, ${a.permitirBiblioteca}, NOW(), NOW())
          ON CONFLICT (pessoa_id) DO UPDATE SET numero_matricula = EXCLUDED.numero_matricula, ra = EXCLUDED.ra, updated_at = NOW()
        `;
        if (a.endereco) {
          await tx`
            INSERT INTO public.endereco (id, pessoa_id, cep, logradouro, numero, complemento, bairro, cidade, uf, principal, created_at, updated_at)
            VALUES (${deterministicUuid('end_aluno', a.legacyId)}, ${a.id}, ${a.endereco.cep}, ${a.endereco.logradouro}, ${a.endereco.numero}, ${a.endereco.complemento}, ${a.endereco.bairro}, ${a.endereco.cidade}, ${a.endereco.uf}, true, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
          `;
        }
        for (let i = 0; i < a.emails.length; i++) {
          await tx`
            INSERT INTO public.contato (id, pessoa_id, tipo, valor, principal, created_at, updated_at)
            VALUES (${deterministicUuid('email_aluno', `${a.legacyId}:${i}`)}, ${a.id}, 'email', ${a.emails[i]}, ${i === 0}, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
          `;
        }
        for (let i = 0; i < a.telefones.length; i++) {
          await tx`
            INSERT INTO public.contato (id, pessoa_id, tipo, valor, principal, created_at, updated_at)
            VALUES (${deterministicUuid('tel_aluno', `${a.legacyId}:${i}`)}, ${a.id}, 'celular', ${a.telefones[i]}, ${i === 0}, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }

      for (const r of responsaveisMapped) {
        await tx`
          INSERT INTO public.pessoa (id, nome_completo, cpf, rg, orgao_expedidor_rg, data_expedicao_rg, data_nascimento, genero, estado_civil, situacao, created_at, updated_at)
          VALUES (${r.id}, ${r.nomeCompleto}, ${r.cpf}, ${r.rg}, ${r.orgaoExpedidorRg}, ${r.dataExpedicaoRg}, ${r.dataNascimento}, ${r.genero}, ${r.estadoCivil}, 'ativo', NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET nome_completo = EXCLUDED.nome_completo, updated_at = NOW()
        `;
        await tx`
          INSERT INTO public.usuario_unidade (pessoa_id, unidade_id, situacao, created_at, updated_at)
          VALUES (${r.id}, ${UNIDADE_ID}, 'ativo', NOW(), NOW())
          ON CONFLICT (pessoa_id, unidade_id) DO NOTHING
        `;
        await tx`
          INSERT INTO public.pessoa_classificacao (id, pessoa_id, tipo, created_at, updated_at)
          VALUES (${deterministicUuid('classif_resp', r.legacyId)}, ${r.id}, 'responsavel', NOW(), NOW())
          ON CONFLICT (id) DO NOTHING
        `;
        if (r.endereco) {
          await tx`
            INSERT INTO public.endereco (id, pessoa_id, cep, logradouro, numero, complemento, bairro, cidade, uf, principal, created_at, updated_at)
            VALUES (${deterministicUuid('end_resp', r.legacyId)}, ${r.id}, ${r.endereco.cep}, ${r.endereco.logradouro}, ${r.endereco.numero}, ${r.endereco.complemento}, ${r.endereco.bairro}, ${r.endereco.cidade}, ${r.endereco.uf}, true, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
          `;
        }
        for (let i = 0; i < r.emails.length; i++) {
          await tx`
            INSERT INTO public.contato (id, pessoa_id, tipo, valor, principal, created_at, updated_at)
            VALUES (${deterministicUuid('email_resp', `${r.legacyId}:${i}`)}, ${r.id}, 'email', ${r.emails[i]}, ${i === 0}, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
          `;
        }
        for (let i = 0; i < r.telefones.length; i++) {
          await tx`
            INSERT INTO public.contato (id, pessoa_id, tipo, valor, principal, created_at, updated_at)
            VALUES (${deterministicUuid('tel_resp', `${r.legacyId}:${i}`)}, ${r.id}, 'celular', ${r.telefones[i]}, ${i === 0}, NOW(), NOW())
            ON CONFLICT (id) DO NOTHING
          `;
        }
      }

      for (const v of vinculosMapped) {
        await tx`
          INSERT INTO public.vinculo_responsavel_aluno (id, unidade_id, responsavel_id, aluno_id, grau_parentesco, responsavel_financeiro, responsavel_pedagogico, autorizado_retirada, created_at, updated_at)
          VALUES (${v.id}, ${UNIDADE_ID}, ${v.responsavelId}, ${v.alunoId}, ${v.grauParentesco}, ${v.responsavelFinanceiro}, ${v.responsavelPedagogico}, ${v.autorizadoRetirada}, NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET responsavel_financeiro = EXCLUDED.responsavel_financeiro, responsavel_pedagogico = EXCLUDED.responsavel_pedagogico, autorizado_retirada = EXCLUDED.autorizado_retirada, updated_at = NOW()
        `;
      }

      for (const m of matriculasMapped) {
        await tx`
          INSERT INTO public.matricula (id, unidade_id, aluno_id, turma_id, ano_letivo_id, numero_matricula, data_matricula, status, created_at, updated_at)
          VALUES (${m.id}, ${UNIDADE_ID}, ${m.alunoId}, ${m.turmaId}, ${m.anoLetivoId}, ${m.numeroMatricula}, ${m.dataMatricula}, ${m.status}, NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, turma_id = EXCLUDED.turma_id, updated_at = NOW()
        `;
        if (m.status === 'ativo') {
          await tx`
            UPDATE public.dados_aluno
            SET turma_atual_id = ${m.turmaId}, updated_at = NOW()
            WHERE pessoa_id = ${m.alunoId}
          `;
        }
      }

      for (const td of turmaDocenteMapped) {
        await tx`
          INSERT INTO public.turma_docente (id, unidade_id, turma_id, disciplina_id, funcionario_id, titular, created_at, updated_at)
          VALUES (${td.id}, ${UNIDADE_ID}, ${td.turmaId}, ${td.disciplinaId}, ${td.funcionarioId}, true, NOW(), NOW())
          ON CONFLICT (id) DO NOTHING
        `;
      }

      for (const qh of quadroHorarioMapped) {
        await tx`
          INSERT INTO public.quadro_horario (
            id, unidade_id, turma_id, disciplina_id, funcionario_id,
            dia_semana, ordem_aula, horario_inicio, horario_fim,
            eh_intervalo, rotulo_intervalo, quantidade_aulas, created_at
          )
          VALUES (
            ${qh.id}, ${UNIDADE_ID}, ${qh.turmaId}, ${qh.disciplinaId}, ${qh.funcionarioId},
            ${qh.diaSemana}, ${qh.ordemAula}, ${qh.horarioInicio}, ${qh.horarioFim},
            ${qh.ehIntervalo}, ${qh.rotuloIntervalo}, ${qh.quantidadeAulas}, NOW()
          )
          ON CONFLICT (id) DO UPDATE SET
            disciplina_id = EXCLUDED.disciplina_id,
            funcionario_id = EXCLUDED.funcionario_id,
            dia_semana = EXCLUDED.dia_semana,
            ordem_aula = EXCLUDED.ordem_aula,
            horario_inicio = EXCLUDED.horario_inicio,
            horario_fim = EXCLUDED.horario_fim,
            eh_intervalo = EXCLUDED.eh_intervalo,
            rotulo_intervalo = EXCLUDED.rotulo_intervalo,
            quantidade_aulas = EXCLUDED.quantidade_aulas
        `;
      }

      for (const ev of calendario2026) {
        await tx`
          INSERT INTO public.calendario_pedagogico (id, unidade_id, ano_letivo_id, titulo, data_inicio, data_fim, tipo_evento, cor_hex, created_at, updated_at)
          VALUES (${ev.id}, ${UNIDADE_ID}, ${ev.anoLetivoId}, ${ev.titulo}, ${ev.dataInicio}, ${ev.dataFim}, ${ev.tipoEvento}, ${ev.corHex}, NOW(), NOW())
          ON CONFLICT (id) DO UPDATE SET titulo = EXCLUDED.titulo, data_inicio = EXCLUDED.data_inicio, data_fim = EXCLUDED.data_fim, updated_at = NOW()
        `;
      }
    });

    console.log('\n✅ Carga idempotente da Onda 1 (Educação Básica) aplicada com sucesso!');
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error('❌ Erro no ETL Onda 1:', err);
  process.exit(1);
});
