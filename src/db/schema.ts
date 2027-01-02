import { pgTable, uuid, varchar, text, timestamp, pgEnum, boolean, integer, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";
import { DEFAULT_UNIDADE_EB_ID } from "@/lib/auth/unidade-constants";

// --- ENUMS ---
export const situacaoPessoaEnum = pgEnum('situacao_pessoa', ['ativo', 'inativo', 'suspenso', 'transferido', 'formado', 'desistente']);
export const generoEnum = pgEnum('genero', ['masculino', 'feminino', 'outro', 'nao_informado']);
export const estadoCivilEnum = pgEnum('estado_civil', ['solteiro', 'casado', 'divorciado', 'viuvo', 'uniao_estavel', 'separado']);
export const tipoClassificacaoEnum = pgEnum('tipo_classificacao', ['aluno', 'funcionario', 'responsavel', 'interessado', 'fornecedor']);
export const tipoContatoEnum = pgEnum('tipo_contato', ['celular', 'telefone_fixo', 'email', 'whatsapp']);
export const tipoContaBancariaEnum = pgEnum('tipo_conta_bancaria', ['corrente', 'poupanca', 'salario']);
export const tipoChavePixEnum = pgEnum('tipo_chave_pix', ['cpf', 'cnpj', 'email', 'celular', 'aleatoria']);
export const turnoEnum = pgEnum('turno', ['manha', 'tarde', 'noite', 'integral']);
export const statusMatriculaEnum = pgEnum('status_matricula', ['ativo', 'trancado', 'cancelado', 'concluido', 'transferido']);
export const motivoSaidaEnum = pgEnum('motivo_saida', ['desistencia', 'inadimplencia', 'transferencia', 'conclusao', 'expulsao', 'outro']);
export const tipoPeriodoEnum = pgEnum('tipo_periodo', ['bimestre', 'trimestre', 'semestre', 'modulo']);
export const tipoAvaliacaoEnum = pgEnum('tipo_avaliacao', ['prova', 'trabalho', 'seminario', 'recuperacao', 'participacao', 'outro']);
export const situacaoPeriodoEnum = pgEnum('situacao_periodo', ['aprovado', 'reprovado', 'recuperacao', 'em_andamento']);
export const statusContratoEnum = pgEnum('status_contrato', ['rascunho', 'ativo', 'encerrado', 'cancelado', 'renovado']);
export const tipoDocumentoGeradoEnum = pgEnum('tipo_documento_gerado', ['declaracao_matricula', 'boletim', 'historico_escolar', 'declaracao_transferencia', 'declaracao_conclusao']);
export const acaoAuditEnum = pgEnum('acao_audit', ['insert', 'update', 'delete']);
export const situacaoTurmaEnum = pgEnum('situacao_turma', ['aberta', 'em_andamento', 'encerrada', 'cancelada']);

// --- ENUMS BNCC e HORÁRIOS ---
export const tipoBaseEnum = pgEnum('tipo_base', ['basica', 'complementar', 'tecnica', 'livre']);
export const formaAvaliacaoEnum = pgEnum('forma_avaliacao', ['numerica', 'conceitual', 'mista', 'sem_avaliacao']);
export const diaSemanaEnum = pgEnum('dia_semana', ['segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo']);
export const tipoEventoCalendarioEnum = pgEnum('tipo_evento_calendario', ['feriado', 'reuniao_pais', 'conselho_classe', 'prova', 'evento_escolar', 'outro']);

// --- ENUMS FINANCEIRO & RH ---
export const tipoPlanoContaEnum = pgEnum('tipo_plano_conta', ['receita', 'despesa']);
export const statusTituloEnum = pgEnum('status_titulo', ['pendente', 'pago', 'recebido', 'atrasado', 'cancelado']);
export const tipoOcorrenciaRhEnum = pgEnum('tipo_ocorrencia_rh', ['advertencia_verbal', 'advertencia_escrita', 'suspensao', 'promocao', 'gratificacao', 'elogio']);
export const statusFeriasEnum = pgEnum('status_ferias', ['programada', 'em_gozo', 'concluida', 'cancelada']);
export const perfilAcessoEnum = pgEnum('perfil_acesso', ['admin', 'secretaria', 'coordenacao', 'professor', 'aee', 'financeiro', 'rh']);
export const tipoUnidadeNegocioEnum = pgEnum('tipo_unidade_negocio', ['educacao_basica', 'tecnico', 'geral']);

// --- MULTI-UNIDADE (UNIDADES DE NEGÓCIO & VÍNCULOS) ---
export const unidadeNegocio = pgTable('unidade_negocio', {
  id: uuid('id').defaultRandom().primaryKey(),
  nome: varchar('nome', { length: 150 }).notNull(),
  slug: varchar('slug', { length: 80 }).notNull().unique(),
  cnpj: varchar('cnpj', { length: 18 }),
  tipo: tipoUnidadeNegocioEnum('tipo').default('educacao_basica').notNull(),
  ativa: boolean('ativa').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const usuarioUnidade = pgTable('usuario_unidade', {
  id: uuid('id').defaultRandom().primaryKey(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'cascade' }).notNull(),
  perfilAcesso: perfilAcessoEnum('perfil_acesso'),
  situacao: situacaoPessoaEnum('situacao').default('inativo').notNull(),
  cargo: varchar('cargo', { length: 100 }),
  departamento: varchar('departamento', { length: 100 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('uq_usuario_unidade_pessoa_unidade').on(t.pessoaId, t.unidadeId),
  index('idx_usuario_unidade_unidade_situacao').on(t.unidadeId, t.situacao),
]);

// --- CORE TABLES ---
export const pessoa = pgTable('pessoa', {
  id: uuid('id').defaultRandom().primaryKey(),
  nomeCompleto: varchar('nome_completo', { length: 255 }).notNull(),
  cpf: varchar('cpf', { length: 14 }).unique(),
  rg: varchar('rg', { length: 20 }),
  orgaoExpedidorRg: varchar('orgao_expedidor_rg', { length: 20 }),
  dataExpedicaoRg: timestamp('data_expedicao_rg', { mode: 'date' }),
  dataNascimento: timestamp('data_nascimento', { mode: 'date' }),
  cidadeNatal: varchar('cidade_natal', { length: 100 }),
  nacionalidade: varchar('nacionalidade', { length: 100 }).default('Brasileira'),
  estrangeiro: boolean('estrangeiro').default(false),
  genero: generoEnum('genero').default('nao_informado'),
  estadoCivil: estadoCivilEnum('estado_civil').default('solteiro'),
  situacao: situacaoPessoaEnum('situacao').default('ativo').notNull(),
  necessidadeEspecial: boolean('necessidade_especial').default(false),
  
  // Auditoria
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_pessoa_nome').on(t.nomeCompleto),
  index('idx_pessoa_situacao').on(t.situacao),
]);

export const pessoaClassificacao = pgTable('pessoa_classificacao', {
  id: uuid('id').defaultRandom().primaryKey(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  tipo: tipoClassificacaoEnum('tipo').notNull(),
  
  // Auditoria
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_pessoa_classificacao_pessoa').on(t.pessoaId),
  index('idx_pessoa_classificacao_tipo').on(t.tipo),
]);

export const anexo = pgTable('anexo', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'cascade' }),
  entidadeRefId: uuid('entidade_ref_id'), // ID genérico para usar com outras tabelas
  entidadeRefTipo: varchar('entidade_ref_tipo', { length: 50 }),
  titulo: varchar('titulo', { length: 150 }).notNull(),
  descricao: text('descricao'),
  urlArquivo: varchar('url_arquivo', { length: 500 }).notNull(),
  tipoArquivo: varchar('tipo_arquivo', { length: 50 }),
  tamanhoBytes: integer('tamanho_bytes'),
  
  // Auditoria
  createdAt: timestamp('created_at').defaultNow().notNull(),
  createdBy: uuid('created_by'), // referenciaria auth.users se estivéssemos usando RLS completo com auth
}, (t) => [
  index('idx_anexo_unidade_pessoa').on(t.unidadeId, t.pessoaId),
]);

export const contato = pgTable('contato', {
  id: uuid('id').defaultRandom().primaryKey(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  tipo: tipoContatoEnum('tipo').notNull(),
  valor: varchar('valor', { length: 150 }).notNull(),
  principal: boolean('principal').default(false),
  observacao: text('observacao'),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_contato_pessoa').on(t.pessoaId),
]);

export const endereco = pgTable('endereco', {
  id: uuid('id').defaultRandom().primaryKey(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  cep: varchar('cep', { length: 9 }).notNull(),
  logradouro: varchar('logradouro', { length: 255 }).notNull(),
  numero: varchar('numero', { length: 20 }).notNull(),
  complemento: varchar('complemento', { length: 100 }),
  bairro: varchar('bairro', { length: 100 }).notNull(),
  cidade: varchar('cidade', { length: 100 }).notNull(),
  uf: varchar('uf', { length: 2 }).notNull(),
  principal: boolean('principal').default(true),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_endereco_pessoa').on(t.pessoaId),
]);

// --- DADOS COMPLEMENTARES ---
export const dadosAluno = pgTable('dados_aluno', {
  id: uuid('id').defaultRandom().primaryKey(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull().unique(),
  numeroMatricula: varchar('numero_matricula', { length: 50 }),
  ra: varchar('ra', { length: 50 }),
  codigoBarras: varchar('codigo_barras', { length: 100 }),
  loginPortal: varchar('login_portal', { length: 100 }),
  senhaPortalHash: varchar('senha_portal_hash', { length: 255 }),
  cartaoCatraca: varchar('cartao_catraca', { length: 100 }),
  permitirBiblioteca: boolean('permitir_biblioteca').default(true).notNull(),
  turmaAtualId: uuid('turma_atual_id').references(() => turma.id, { onDelete: 'set null' }),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const dadosFuncionario = pgTable('dados_funcionario', {
  id: uuid('id').defaultRandom().primaryKey(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull().unique(),
  perfilAcesso: perfilAcessoEnum('perfil_acesso'),
  cargo: varchar('cargo', { length: 100 }),
  departamento: varchar('departamento', { length: 100 }),
  dataAdmissao: timestamp('data_admissao', { mode: 'date' }),
  dataDemissao: timestamp('data_demissao', { mode: 'date' }),
  salario: integer('salario'), // em centavos (ex: 350000 para R$ 3.500,00)
  cargaHoraria: integer('carga_horaria'), // em horas semanais/mensais
  registroProfissional: varchar('registro_profissional', { length: 100 }),
  
  // Novos Campos Contratuais, Bancários, Férias e Observações
  observacoes: text('observacoes'),
  banco: varchar('banco', { length: 100 }),
  agencia: varchar('agencia', { length: 20 }),
  conta: varchar('conta', { length: 50 }),
  tipoConta: tipoContaBancariaEnum('tipo_conta'),
  chavePix: varchar('chave_pix', { length: 150 }),
  tipoChavePix: tipoChavePixEnum('tipo_chave_pix'),
  feriasProximasInicio: timestamp('ferias_proximas_inicio', { mode: 'date' }),
  feriasProximasFim: timestamp('ferias_proximas_fim', { mode: 'date' }),
  feriasUltimoPeriodo: varchar('ferias_ultimo_periodo', { length: 50 }),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});


// --- PEDAGÓGICO ---
export const nivelEnsino = pgTable('nivel_ensino', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  nome: varchar('nome', { length: 100 }).notNull(),
  descricao: text('descricao'),
  ehInfantil: boolean('eh_infantil').default(false),
  icone: varchar('icone', { length: 50 }),
  ordemExibicao: integer('ordem_exibicao').default(0),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_nivel_ensino_unidade').on(t.unidadeId),
]);

export const serie = pgTable('serie', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  nivelEnsinoId: uuid('nivel_ensino_id').references(() => nivelEnsino.id, { onDelete: 'cascade' }).notNull(),
  nome: varchar('nome', { length: 100 }).notNull(),
  ordemExibicao: integer('ordem_exibicao').default(0),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_serie_unidade_nivel').on(t.unidadeId, t.nivelEnsinoId),
]);

export const disciplina = pgTable('disciplina', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  nome: varchar('nome', { length: 100 }).notNull(),
  sigla: varchar('sigla', { length: 20 }),
  descricao: text('descricao'),
  tipoBase: tipoBaseEnum('tipo_base').default('basica').notNull(),
  formaAvaliacao: formaAvaliacaoEnum('forma_avaliacao').default('numerica').notNull(),
  ativo: boolean('ativo').default(true).notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_disciplina_unidade_ativo').on(t.unidadeId, t.ativo),
]);

export const gradeCurricular = pgTable('grade_curricular', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  anoLetivoId: uuid('ano_letivo_id').references(() => anoLetivo.id, { onDelete: 'restrict' }),
  serieId: uuid('serie_id').references(() => serie.id, { onDelete: 'cascade' }).notNull(),
  disciplinaId: uuid('disciplina_id').references(() => disciplina.id, { onDelete: 'cascade' }).notNull(),
  cargaHorariaSemanal: integer('carga_horaria_semanal').default(1).notNull(),
  aulasPorSemana: integer('aulas_por_semana').default(1).notNull(),
  obrigatoria: boolean('obrigatoria').default(true).notNull(),
  compoeMedia: boolean('compoe_media').default(true).notNull(),
  formaAvaliacao: formaAvaliacaoEnum('forma_avaliacao'),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_grade_curricular_unidade_ano_serie').on(t.unidadeId, t.anoLetivoId, t.serieId),
]);

export const funcionarioHabilitacao = pgTable('funcionario_habilitacao', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  funcionarioId: uuid('funcionario_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  disciplinaId: uuid('disciplina_id').references(() => disciplina.id, { onDelete: 'cascade' }).notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_func_hab_unidade_func').on(t.unidadeId, t.funcionarioId),
]);

export const anoLetivo = pgTable('ano_letivo', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  ano: integer('ano').notNull(),
  dataInicio: timestamp('data_inicio', { mode: 'date' }).notNull(),
  dataFim: timestamp('data_fim', { mode: 'date' }).notNull(),
  dataEncerramentoContratos: timestamp('data_encerramento_contratos', { mode: 'date' }),
  ativo: boolean('ativo').default(true),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_ano_letivo_unidade_ano').on(t.unidadeId, t.ano),
]);

export const sala = pgTable('sala', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  nome: varchar('nome', { length: 100 }).notNull(),
  capacidade: integer('capacidade').notNull(),
  localizacao: varchar('localizacao', { length: 255 }),
  observacoes: text('observacoes'),
  ativo: boolean('ativo').default(true).notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_sala_unidade_ativo').on(t.unidadeId, t.ativo),
]);

export const turma = pgTable('turma', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  nome: varchar('nome', { length: 100 }).notNull(),
  anoLetivoId: uuid('ano_letivo_id').references(() => anoLetivo.id, { onDelete: 'restrict' }).notNull(),
  serieId: uuid('serie_id').references(() => serie.id, { onDelete: 'restrict' }),
  turno: turnoEnum('turno').notNull(),
  capacidadeMaxima: integer('capacidade_maxima').default(30),
  situacao: situacaoTurmaEnum('situacao').default('aberta').notNull(),
  salaId: uuid('sala_id').references(() => sala.id, { onDelete: 'set null' }),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_turma_unidade_ano_situacao').on(t.unidadeId, t.anoLetivoId, t.situacao),
  index('idx_turma_ano_letivo').on(t.anoLetivoId),
  index('idx_turma_serie').on(t.serieId),
]);

export const quadroHorario = pgTable('quadro_horario', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  turmaId: uuid('turma_id').references(() => turma.id, { onDelete: 'cascade' }).notNull(),
  disciplinaId: uuid('disciplina_id').references(() => disciplina.id, { onDelete: 'cascade' }),
  funcionarioId: uuid('funcionario_id').references(() => pessoa.id, { onDelete: 'set null' }),
  diaSemana: diaSemanaEnum('dia_semana').notNull(),
  ordemAula: integer('ordem_aula'),
  horarioInicio: varchar('horario_inicio', { length: 5 }),
  horarioFim: varchar('horario_fim', { length: 5 }),
  ehIntervalo: boolean('eh_intervalo').default(false).notNull(),
  rotuloIntervalo: varchar('rotulo_intervalo', { length: 60 }),
  quantidadeAulas: integer('quantidade_aulas').default(1).notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_quadro_horario_unidade_turma').on(t.unidadeId, t.turmaId),
  index('idx_quadro_horario_unidade_func').on(t.unidadeId, t.funcionarioId),
]);

export const turmaDocente = pgTable('turma_docente', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  turmaId: uuid('turma_id').references(() => turma.id, { onDelete: 'cascade' }).notNull(),
  disciplinaId: uuid('disciplina_id').references(() => disciplina.id, { onDelete: 'restrict' }).notNull(),
  funcionarioId: uuid('funcionario_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  titular: boolean('titular').default(true),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_turma_docente_unidade_turma').on(t.unidadeId, t.turmaId),
  index('idx_turma_docente_unidade_func').on(t.unidadeId, t.funcionarioId),
]);

// --- SECRETARIA ---

export const matricula = pgTable('matricula', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  alunoId: uuid('aluno_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  turmaId: uuid('turma_id').references(() => turma.id, { onDelete: 'restrict' }).notNull(),
  anoLetivoId: uuid('ano_letivo_id').references(() => anoLetivo.id, { onDelete: 'restrict' }).notNull(),
  numeroMatricula: varchar('numero_matricula', { length: 50 }).notNull(),
  dataMatricula: timestamp('data_matricula', { mode: 'date' }).defaultNow().notNull(),
  status: statusMatriculaEnum('status').default('ativo').notNull(),
  dataSaida: timestamp('data_saida', { mode: 'date' }),
  motivoSaida: motivoSaidaEnum('motivo_saida'),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('uq_matricula_unidade_ano_numero').on(t.unidadeId, t.anoLetivoId, t.numeroMatricula),
  index('idx_matricula_unidade_status').on(t.unidadeId, t.status),
  index('idx_matricula_aluno').on(t.alunoId),
  index('idx_matricula_turma').on(t.turmaId),
  index('idx_matricula_ano_letivo').on(t.anoLetivoId),
  index('idx_matricula_status').on(t.status),
]);

export const ocorrenciaAluno = pgTable('ocorrencia_aluno', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  alunoId: uuid('aluno_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  data: timestamp('data', { mode: 'date' }).defaultNow().notNull(),
  titulo: varchar('titulo', { length: 150 }).notNull(),
  descricao: text('descricao').notNull(),
  providencia: text('providencia'),
  cadastradoPorId: uuid('cadastrado_por_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  ativo: boolean('ativo').default(true).notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_ocorrencia_unidade_aluno').on(t.unidadeId, t.alunoId),
]);

export const historicoEscolar = pgTable('historico_escolar', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  alunoId: uuid('aluno_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  anoLetivoId: uuid('ano_letivo_id').references(() => anoLetivo.id, { onDelete: 'restrict' }).notNull(),
  serieId: uuid('serie_id').references(() => serie.id, { onDelete: 'restrict' }).notNull(),
  mediaFinal: integer('media_final').notNull(),
  frequenciaFinal: integer('frequencia_final').notNull(),
  resultado: varchar('resultado', { length: 50 }).notNull(),
  disciplinasNotas: jsonb('disciplinas_notas').notNull(),
  observacoes: text('observacoes'),
  ativo: boolean('ativo').default(true).notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_historico_unidade_aluno_ano').on(t.unidadeId, t.alunoId, t.anoLetivoId),
]);

// --- AVALIAÇÃO E NOTAS ---
export const periodoAvaliativo = pgTable('periodo_avaliativo', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  anoLetivoId: uuid('ano_letivo_id').references(() => anoLetivo.id, { onDelete: 'restrict' }).notNull(),
  nome: varchar('nome', { length: 100 }).notNull(),
  numero: integer('numero').notNull(),
  dataInicio: timestamp('data_inicio', { mode: 'date' }).notNull(),
  dataFim: timestamp('data_fim', { mode: 'date' }).notNull(),
  tipo: tipoPeriodoEnum('tipo').notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_periodo_unidade_ano').on(t.unidadeId, t.anoLetivoId),
  index('idx_periodo_avaliativo_ano').on(t.anoLetivoId),
]);

export const avaliacao = pgTable('avaliacao', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  turmaId: uuid('turma_id').references(() => turma.id, { onDelete: 'restrict' }).notNull(),
  disciplinaId: uuid('disciplina_id').references(() => disciplina.id, { onDelete: 'restrict' }).notNull(),
  periodoAvaliativoId: uuid('periodo_avaliativo_id').references(() => periodoAvaliativo.id, { onDelete: 'restrict' }).notNull(),
  descricao: varchar('descricao', { length: 255 }).notNull(),
  peso: integer('peso').default(1).notNull(),
  valorMaximo: integer('valor_maximo').notNull(),
  dataAplicacao: timestamp('data_aplicacao', { mode: 'date' }).notNull(),
  tipo: tipoAvaliacaoEnum('tipo').notNull(),
  ehRecuperacao: boolean('eh_recuperacao').default(false),
  ehRecuperacaoFinal: boolean('eh_recuperacao_final').default(false),
  ativo: boolean('ativo').default(true).notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_avaliacao_unidade_turma').on(t.unidadeId, t.turmaId),
  index('idx_avaliacao_turma').on(t.turmaId),
  index('idx_avaliacao_disciplina').on(t.disciplinaId),
  index('idx_avaliacao_periodo').on(t.periodoAvaliativoId),
]);

export const nota = pgTable('nota', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  avaliacaoId: uuid('avaliacao_id').references(() => avaliacao.id, { onDelete: 'cascade' }).notNull(),
  matriculaId: uuid('matricula_id').references(() => matricula.id, { onDelete: 'cascade' }).notNull(),
  valor: integer('valor'), // Valor real * 100. Opcional para Educação Infantil (Avaliação Conceitual)
  observacao: text('observacao'),
  lancadaEm: timestamp('lancada_em').defaultNow().notNull(),
  lancadaPorId: uuid('lancada_por_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('uq_nota_avaliacao_matricula').on(t.avaliacaoId, t.matriculaId),
  index('idx_nota_unidade_matricula').on(t.unidadeId, t.matriculaId),
  index('idx_nota_avaliacao').on(t.avaliacaoId),
  index('idx_nota_matricula').on(t.matriculaId),
]);

// --- DIÁRIO E FREQUÊNCIA ---
export const diarioClasse = pgTable('diario_classe', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  turmaId: uuid('turma_id').references(() => turma.id, { onDelete: 'restrict' }).notNull(),
  disciplinaId: uuid('disciplina_id').references(() => disciplina.id, { onDelete: 'restrict' }).notNull(),
  docenteId: uuid('docente_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  data: timestamp('data', { mode: 'date' }).notNull(),
  conteudoMinistrado: text('conteudo_ministrado').notNull(),
  observacoes: text('observacoes'),
  aulasDadas: integer('aulas_dadas').default(1).notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('uq_diario_unidade_turma_disc_data').on(t.unidadeId, t.turmaId, t.disciplinaId, t.data),
  index('idx_diario_unidade_turma_data').on(t.unidadeId, t.turmaId, t.data),
  index('idx_diario_turma').on(t.turmaId),
  index('idx_diario_disciplina').on(t.disciplinaId),
  index('idx_diario_data').on(t.data),
]);

export const frequenciaAluno = pgTable('frequencia_aluno', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  diarioClasseId: uuid('diario_classe_id').references(() => diarioClasse.id, { onDelete: 'cascade' }).notNull(),
  matriculaId: uuid('matricula_id').references(() => matricula.id, { onDelete: 'cascade' }).notNull(),
  presente: boolean('presente').default(true).notNull(),
  justificativa: text('justificativa'),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('uq_frequencia_diario_matricula').on(t.diarioClasseId, t.matriculaId),
  index('idx_freq_unidade_matricula').on(t.unidadeId, t.matriculaId),
  index('idx_frequencia_diario').on(t.diarioClasseId),
  index('idx_frequencia_matricula').on(t.matriculaId),
]);

// --- NOVAS TABELAS (CONTRATOS, DOCUMENTOS, AUDITORIA) ---
export const contratoEscolar = pgTable('contrato_escolar', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  alunoId: uuid('aluno_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  responsavelFinanceiroId: uuid('responsavel_financeiro_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  anoLetivoId: uuid('ano_letivo_id').references(() => anoLetivo.id, { onDelete: 'restrict' }).notNull(),
  dataAssinatura: timestamp('data_assinatura', { mode: 'date' }),
  dataVigenciaInicio: timestamp('data_vigencia_inicio', { mode: 'date' }).notNull(),
  dataVigenciaFim: timestamp('data_vigencia_fim', { mode: 'date' }).notNull(),
  status: statusContratoEnum('status').default('rascunho').notNull(),
  valorMensalidade: integer('valor_mensalidade').notNull(), // em centavos (ex: 75000 para R$ 750,00)
  percentualDesconto: integer('percentual_desconto').default(0).notNull(), // valor de 0 a 100
  observacoes: text('observacoes'),
  urlDocumentoAssinado: varchar('url_documento_assinado', { length: 500 }),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_contrato_unidade_status_fim').on(t.unidadeId, t.status, t.dataVigenciaFim),
  index('idx_contrato_unidade_aluno_ano').on(t.unidadeId, t.alunoId, t.anoLetivoId),
]);

export const documentoGerado = pgTable('documento_gerado', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  tipo: tipoDocumentoGeradoEnum('tipo').notNull(),
  titulo: varchar('titulo', { length: 255 }).notNull(),
  urlArquivo: varchar('url_arquivo', { length: 500 }).notNull(),
  hashVerificacao: varchar('hash_verificacao', { length: 64 }).notNull(), // hash SHA256/HMAC único
  payloadSnapshot: jsonb('payload_snapshot'),
  signatureVersion: integer('signature_version').default(1).notNull(),
  nonce: varchar('nonce', { length: 64 }),
  ativo: boolean('ativo').default(true).notNull(),
  revogadoEm: timestamp('revogado_em'),
  revogadoPorId: uuid('revogado_por_id').references(() => pessoa.id, { onDelete: 'restrict' }),
  motivoRevogacao: text('motivo_revogacao'),
  geradoEm: timestamp('gerado_em').defaultNow().notNull(),
  geradoPorId: uuid('gerado_por_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
}, (t) => [
  uniqueIndex('uq_doc_gerado_hash').on(t.hashVerificacao),
  index('idx_doc_gerado_unidade_hash').on(t.unidadeId, t.hashVerificacao),
]);

export const auditLog = pgTable('audit_log', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  usuarioId: uuid('usuario_id').references(() => pessoa.id, { onDelete: 'restrict' }), // null se for sistema/anonimo
  acao: acaoAuditEnum('acao').notNull(),
  categoria: varchar('categoria', { length: 50 }).default('operacao').notNull(),
  tabela: varchar('tabela', { length: 100 }).notNull(),
  registroId: uuid('registro_id').notNull(),
  dadosAntigos: jsonb('dados_antigos'),
  dadosNovos: jsonb('dados_novos'),
  motivo: text('motivo'),
  ipHash: varchar('ip_hash', { length: 64 }),
  userAgent: varchar('user_agent', { length: 300 }),
  hashAnterior: varchar('hash_anterior', { length: 64 }),
  hashAtual: varchar('hash_atual', { length: 64 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_audit_unidade_created_at').on(t.unidadeId, t.createdAt),
  index('idx_audit_unidade_categoria_created').on(t.unidadeId, t.categoria, t.createdAt),
  index('idx_audit_tabela_registro').on(t.tabela, t.registroId),
  index('idx_audit_created_at').on(t.createdAt),
]);

// --- MÓDULO AEE (Atendimento Educacional Especializado) ---
export const aeeProntuario = pgTable('aee_prontuario', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  alunoId: uuid('aluno_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  diagnostico: text('diagnostico'),
  medicacoesEmUso: text('medicacoes_em_uso'),
  aspectosPositivos: text('aspectos_positivos'),
  dificuldades: text('dificuldades'),
  adaptacoesAtividades: text('adaptacoes_atividades'),
  relatoriosTexto: text('relatorios_texto'), // Campo longo solicitado
  horarioAtendimento: varchar('horario_atendimento', { length: 255 }).default('Segunda a Sexta, das 7:30h às 12:00h'), // Default solicitado
  feedbackReunioes: text('feedback_reunioes'),
  
  // Auditoria
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  uniqueIndex('uq_aee_prontuario_unidade_aluno').on(t.unidadeId, t.alunoId),
]);

// Enums para AEE
export const papelEvolucaoAeeEnum = pgEnum('papel_evolucao_aee', ['Professor', 'Equipe AEE', 'Família', 'Profissional de Saúde', 'Coordenação', 'Outros']);
export const statusMetaPeiEnum = pgEnum('status_meta_pei', ['nao_iniciado', 'em_progresso', 'alcancada', 'nao_alcancada']);
export const areaMetaPeiEnum = pgEnum('area_meta_pei', ['pedagogica', 'social', 'motora', 'tecnica', 'autonomia']);

export const aeeProntuarioEvolucao = pgTable('aee_prontuario_evolucao', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  prontuarioId: uuid('prontuario_id').references(() => aeeProntuario.id, { onDelete: 'cascade' }).notNull(),
  autorId: uuid('autor_id').references(() => pessoa.id, { onDelete: 'set null' }), // set null pq a conta pode ser deletada, mas o prontuario não perde histórico
  papel: papelEvolucaoAeeEnum('papel').notNull(),
  descricao: text('descricao').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_aee_evolucao_unidade_prontuario').on(t.unidadeId, t.prontuarioId),
]);

export const aeePei = pgTable('aee_pei', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  alunoId: uuid('aluno_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  anoLetivoId: uuid('ano_letivo_id').references(() => anoLetivo.id, { onDelete: 'restrict' }).notNull(),
  objetivosGerais: text('objetivos_gerais'),
  recursosNecessarios: text('recursos_necessarios'),
  adaptacoesLaboratorio: text('adaptacoes_laboratorio'), // Especifico para Ensino Tecnico
  dataInicio: timestamp('data_inicio').notNull(),
  dataFim: timestamp('data_fim').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_aee_pei_unidade_aluno_ano').on(t.unidadeId, t.alunoId, t.anoLetivoId),
]);

export const aeePeiMeta = pgTable('aee_pei_meta', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  peiId: uuid('pei_id').references(() => aeePei.id, { onDelete: 'cascade' }).notNull(),
  area: areaMetaPeiEnum('area').notNull(),
  descricaoMeta: text('descricao_meta').notNull(),
  estrategiasPedagogicas: text('estrategias_pedagogicas'),
  status: statusMetaPeiEnum('status').default('nao_iniciado').notNull(),
  parecerFinal: text('parecer_final'),
}, (t) => [
  index('idx_aee_pei_meta_unidade_pei').on(t.unidadeId, t.peiId),
]);

export const aeeAtendimento = pgTable('aee_atendimento', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  alunoId: uuid('aluno_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  profissionalId: uuid('profissional_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  dataAtendimento: timestamp('data_atendimento').defaultNow().notNull(),
  duracaoMinutos: integer('duracao_minutos').default(50).notNull(),
  registroSessao: text('registro_sessao').notNull(),
  recursosUtilizados: text('recursos_utilizados'),
}, (t) => [
  index('idx_aee_atend_unidade_aluno').on(t.unidadeId, t.alunoId),
]);

export const aeeDocumento = pgTable('aee_documento', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  alunoId: uuid('aluno_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  tipoDocumento: varchar('tipo_documento', { length: 100 }).notNull(),
  profissionalEmissor: varchar('profissional_emissor', { length: 255 }).notNull(),
  registroProfissional: varchar('registro_profissional', { length: 50 }),
  urlArquivo: varchar('url_arquivo', { length: 500 }).notNull(),
  dataEmissao: timestamp('data_emissao'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => [
  index('idx_aee_doc_unidade_aluno').on(t.unidadeId, t.alunoId),
]);

// --- PORTAL DO RESPONSÁVEL E MURAL DE AVISOS ---
export const vinculoResponsavelAluno = pgTable('vinculo_responsavel_aluno', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  responsavelId: uuid('responsavel_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  alunoId: uuid('aluno_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  grauParentesco: varchar('grau_parentesco', { length: 50 }).notNull(),
  responsavelFinanceiro: boolean('responsavel_financeiro').default(false).notNull(),
  responsavelPedagogico: boolean('responsavel_pedagogico').default(false).notNull(),
  autorizadoRetirada: boolean('autorizado_retirada').default(false).notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_vinculo_unidade_aluno').on(t.unidadeId, t.alunoId),
  index('idx_vinculo_responsavel').on(t.responsavelId),
  index('idx_vinculo_aluno').on(t.alunoId),
]);

export const muralAviso = pgTable('mural_aviso', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  titulo: varchar('titulo', { length: 255 }).notNull(),
  conteudo: text('conteudo').notNull(),
  dataPublicacao: timestamp('data_publicacao').defaultNow().notNull(),
  destinatarioTipo: varchar('destinatario_tipo', { length: 50 }).notNull(), // 'geral', 'turma', 'serie', 'individual'
  turmaId: uuid('turma_id').references(() => turma.id, { onDelete: 'cascade' }),
  serieId: uuid('serie_id').references(() => serie.id, { onDelete: 'cascade' }),
  alunoId: uuid('aluno_id').references(() => pessoa.id, { onDelete: 'cascade' }),
  criadoPorId: uuid('criado_por_id').references(() => pessoa.id, { onDelete: 'restrict' }).notNull(),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_mural_unidade_data').on(t.unidadeId, t.dataPublicacao),
]);

export const avisoCiente = pgTable('aviso_ciente', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  avisoId: uuid('aviso_id').references(() => muralAviso.id, { onDelete: 'cascade' }).notNull(),
  responsavelId: uuid('responsavel_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  alunoId: uuid('aluno_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  cienteEm: timestamp('ciente_em').defaultNow().notNull(),
}, (t) => [
  index('idx_aviso_ciente_unidade_aviso').on(t.unidadeId, t.avisoId),
]);

export const calendarioPedagogico = pgTable('calendario_pedagogico', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  anoLetivoId: uuid('ano_letivo_id').references(() => anoLetivo.id, { onDelete: 'cascade' }).notNull(),
  titulo: text('titulo').notNull(),
  descricao: text('descricao'),
  dataInicio: timestamp('data_inicio').notNull(),
  dataFim: timestamp('data_fim').notNull(),
  tipoEvento: tipoEventoCalendarioEnum('tipo_evento').default('feriado').notNull(),
  corHex: varchar('cor_hex', { length: 7 }).default('#4A90E2'),
  
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_calendario_unidade_ano').on(t.unidadeId, t.anoLetivoId),
]);

// --- FINANCEIRO & RH TABLES ---
export const planoContas = pgTable('plano_contas', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  codigo: varchar('codigo', { length: 20 }).notNull(),
  descricao: varchar('descricao', { length: 255 }).notNull(),
  tipo: tipoPlanoContaEnum('tipo').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_plano_contas_unidade').on(t.unidadeId),
]);

export const centroCusto = pgTable('centro_custo', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  nome: varchar('nome', { length: 100 }).notNull(),
  descricao: text('descricao'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_centro_custo_unidade').on(t.unidadeId),
]);

export const tituloFinanceiro = pgTable('titulo_financeiro', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  tipo: tipoPlanoContaEnum('tipo').notNull(),
  descricao: varchar('descricao', { length: 255 }).notNull(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'set null' }),
  planoContaId: uuid('plano_conta_id').references(() => planoContas.id, { onDelete: 'restrict' }),
  centroCustoId: uuid('centro_custo_id').references(() => centroCusto.id, { onDelete: 'restrict' }),
  valorOriginal: integer('valor_original').notNull(), // em centavos
  valorPago: integer('valor_pago').default(0).notNull(), // em centavos
  dataVencimento: timestamp('data_vencimento', { mode: 'date' }).notNull(),
  dataPagamento: timestamp('data_pagamento', { mode: 'date' }),
  status: statusTituloEnum('status').default('pendente').notNull(),
  formaPagamento: varchar('forma_pagamento', { length: 50 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_titulo_unidade_vencimento_status').on(t.unidadeId, t.dataVencimento, t.status),
  index('idx_titulo_vencimento_status').on(t.dataVencimento, t.status),
  index('idx_titulo_centro_custo').on(t.centroCustoId),
]);

export const rhDocumentoColaborador = pgTable('rh_documento_colaborador', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  tipoDocumento: varchar('tipo_documento', { length: 50 }).notNull(),
  urlStorage: text('url_storage').notNull(),
  dataValidade: timestamp('data_validade', { mode: 'date' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_rh_doc_unidade_pessoa').on(t.unidadeId, t.pessoaId),
]);

export const rhFerias = pgTable('rh_ferias', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  periodoAquisitivoInicio: timestamp('periodo_aquisitivo_inicio', { mode: 'date' }).notNull(),
  periodoAquisitivoFim: timestamp('periodo_aquisitivo_fim', { mode: 'date' }).notNull(),
  dataInicioGozo: timestamp('data_inicio_gozo', { mode: 'date' }).notNull(),
  dataFimGozo: timestamp('data_fim_gozo', { mode: 'date' }).notNull(),
  status: statusFeriasEnum('status').default('programada').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_rh_ferias_unidade_pessoa').on(t.unidadeId, t.pessoaId),
]);

export const rhOcorrenciaFuncional = pgTable('rh_ocorrencia_funcional', {
  id: uuid('id').defaultRandom().primaryKey(),
  unidadeId: uuid('unidade_id').references(() => unidadeNegocio.id, { onDelete: 'restrict' }).default(DEFAULT_UNIDADE_EB_ID).notNull(),
  pessoaId: uuid('pessoa_id').references(() => pessoa.id, { onDelete: 'cascade' }).notNull(),
  tipo: tipoOcorrenciaRhEnum('tipo').notNull(),
  descricao: text('descricao').notNull(),
  valorImpacto: integer('valor_impacto'), // em centavos se houver gratificação ou alteração salarial
  registradoPorId: uuid('registrado_por_id').references(() => pessoa.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_rh_ocorr_unidade_pessoa').on(t.unidadeId, t.pessoaId),
]);

// --- SEGURANÇA E IDEMPOTÊNCIA (VERCEL SERVERLESS-SAFE) ---
export const idempotencyKey = pgTable('idempotency_key', {
  key: varchar('key', { length: 128 }).primaryKey(),
  unidadeId: uuid('unidade_id'),
  userId: uuid('user_id'),
  action: varchar('action', { length: 100 }).notNull(),
  requestHash: varchar('request_hash', { length: 64 }).notNull(),
  status: varchar('status', { length: 20 }).notNull(), // 'processing' | 'completed' | 'failed'
  response: jsonb('response'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
}, (t) => [
  index('idx_idempotency_expires_at').on(t.expiresAt),
  index('idx_idempotency_user_action').on(t.userId, t.action),
]);

export const rateLimitBucket = pgTable('rate_limit_bucket', {
  key: varchar('key', { length: 160 }).primaryKey(),
  count: integer('count').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => [
  index('idx_rate_limit_expires_at').on(t.expiresAt),
]);

