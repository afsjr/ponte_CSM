CREATE TYPE "public"."acao_audit" AS ENUM('insert', 'update', 'delete');--> statement-breakpoint
CREATE TYPE "public"."area_meta_pei" AS ENUM('pedagogica', 'social', 'motora', 'tecnica', 'autonomia');--> statement-breakpoint
CREATE TYPE "public"."dia_semana" AS ENUM('segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado', 'domingo');--> statement-breakpoint
CREATE TYPE "public"."estado_civil" AS ENUM('solteiro', 'casado', 'divorciado', 'viuvo', 'uniao_estavel', 'separado');--> statement-breakpoint
CREATE TYPE "public"."forma_avaliacao" AS ENUM('numerica', 'conceitual', 'mista', 'sem_avaliacao');--> statement-breakpoint
CREATE TYPE "public"."genero" AS ENUM('masculino', 'feminino', 'outro', 'nao_informado');--> statement-breakpoint
CREATE TYPE "public"."motivo_saida" AS ENUM('desistencia', 'inadimplencia', 'transferencia', 'conclusao', 'expulsao', 'outro');--> statement-breakpoint
CREATE TYPE "public"."papel_evolucao_aee" AS ENUM('Professor', 'Equipe AEE', 'Família', 'Profissional de Saúde', 'Coordenação', 'Outros');--> statement-breakpoint
CREATE TYPE "public"."situacao_periodo" AS ENUM('aprovado', 'reprovado', 'recuperacao', 'em_andamento');--> statement-breakpoint
CREATE TYPE "public"."situacao_pessoa" AS ENUM('ativo', 'inativo', 'suspenso', 'transferido', 'formado', 'desistente');--> statement-breakpoint
CREATE TYPE "public"."situacao_turma" AS ENUM('aberta', 'em_andamento', 'encerrada', 'cancelada');--> statement-breakpoint
CREATE TYPE "public"."status_contrato" AS ENUM('rascunho', 'ativo', 'encerrado', 'cancelado', 'renovado');--> statement-breakpoint
CREATE TYPE "public"."status_ferias" AS ENUM('programada', 'em_gozo', 'concluida', 'cancelada');--> statement-breakpoint
CREATE TYPE "public"."status_matricula" AS ENUM('ativo', 'trancado', 'cancelado', 'concluido', 'transferido');--> statement-breakpoint
CREATE TYPE "public"."status_meta_pei" AS ENUM('nao_iniciado', 'em_progresso', 'alcancada', 'nao_alcancada');--> statement-breakpoint
CREATE TYPE "public"."status_titulo" AS ENUM('pendente', 'pago', 'recebido', 'atrasado', 'cancelado');--> statement-breakpoint
CREATE TYPE "public"."tipo_avaliacao" AS ENUM('prova', 'trabalho', 'seminario', 'recuperacao', 'participacao', 'outro');--> statement-breakpoint
CREATE TYPE "public"."tipo_base" AS ENUM('basica', 'complementar', 'tecnica', 'livre');--> statement-breakpoint
CREATE TYPE "public"."tipo_chave_pix" AS ENUM('cpf', 'cnpj', 'email', 'celular', 'aleatoria');--> statement-breakpoint
CREATE TYPE "public"."tipo_classificacao" AS ENUM('aluno', 'funcionario', 'responsavel', 'interessado', 'fornecedor');--> statement-breakpoint
CREATE TYPE "public"."tipo_conta_bancaria" AS ENUM('corrente', 'poupanca', 'salario');--> statement-breakpoint
CREATE TYPE "public"."tipo_contato" AS ENUM('celular', 'telefone_fixo', 'email', 'whatsapp');--> statement-breakpoint
CREATE TYPE "public"."tipo_documento_gerado" AS ENUM('declaracao_matricula', 'boletim', 'historico_escolar', 'declaracao_transferencia', 'declaracao_conclusao');--> statement-breakpoint
CREATE TYPE "public"."tipo_evento_calendario" AS ENUM('feriado', 'reuniao_pais', 'conselho_classe', 'prova', 'evento_escolar', 'outro');--> statement-breakpoint
CREATE TYPE "public"."tipo_ocorrencia_rh" AS ENUM('advertencia_verbal', 'advertencia_escrita', 'suspensao', 'promocao', 'gratificacao', 'elogio');--> statement-breakpoint
CREATE TYPE "public"."tipo_periodo" AS ENUM('bimestre', 'trimestre', 'semestre', 'modulo');--> statement-breakpoint
CREATE TYPE "public"."tipo_plano_conta" AS ENUM('receita', 'despesa');--> statement-breakpoint
CREATE TYPE "public"."turno" AS ENUM('manha', 'tarde', 'noite', 'integral');--> statement-breakpoint
CREATE TABLE "aee_atendimento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aluno_id" uuid NOT NULL,
	"profissional_id" uuid NOT NULL,
	"data_atendimento" timestamp DEFAULT now() NOT NULL,
	"duracao_minutos" integer DEFAULT 50 NOT NULL,
	"registro_sessao" text NOT NULL,
	"recursos_utilizados" text
);
--> statement-breakpoint
CREATE TABLE "aee_documento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aluno_id" uuid NOT NULL,
	"tipo_documento" varchar(100) NOT NULL,
	"profissional_emissor" varchar(255) NOT NULL,
	"registro_profissional" varchar(50),
	"url_arquivo" varchar(500) NOT NULL,
	"data_emissao" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "aee_pei" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aluno_id" uuid NOT NULL,
	"ano_letivo_id" uuid NOT NULL,
	"objetivos_gerais" text,
	"recursos_necessarios" text,
	"adaptacoes_laboratorio" text,
	"data_inicio" timestamp NOT NULL,
	"data_fim" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "aee_pei_meta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pei_id" uuid NOT NULL,
	"area" "area_meta_pei" NOT NULL,
	"descricao_meta" text NOT NULL,
	"estrategias_pedagogicas" text,
	"status" "status_meta_pei" DEFAULT 'nao_iniciado' NOT NULL,
	"parecer_final" text
);
--> statement-breakpoint
CREATE TABLE "aee_prontuario" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aluno_id" uuid NOT NULL,
	"diagnostico" text,
	"medicacoes_em_uso" text,
	"aspectos_positivos" text,
	"dificuldades" text,
	"adaptacoes_atividades" text,
	"relatorios_texto" text,
	"horario_atendimento" varchar(255) DEFAULT 'Segunda a Sexta, das 7:30h às 12:00h',
	"feedback_reunioes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "aee_prontuario_aluno_id_unique" UNIQUE("aluno_id")
);
--> statement-breakpoint
CREATE TABLE "aee_prontuario_evolucao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prontuario_id" uuid NOT NULL,
	"autor_id" uuid,
	"papel" "papel_evolucao_aee" NOT NULL,
	"descricao" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "anexo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid,
	"entidade_ref_id" uuid,
	"entidade_ref_tipo" varchar(50),
	"titulo" varchar(150) NOT NULL,
	"descricao" text,
	"url_arquivo" varchar(500) NOT NULL,
	"tipo_arquivo" varchar(50),
	"tamanho_bytes" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"created_by" uuid
);
--> statement-breakpoint
CREATE TABLE "ano_letivo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ano" integer NOT NULL,
	"data_inicio" timestamp NOT NULL,
	"data_fim" timestamp NOT NULL,
	"ativo" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"usuario_id" uuid,
	"acao" "acao_audit" NOT NULL,
	"tabela" varchar(100) NOT NULL,
	"registro_id" uuid NOT NULL,
	"dados_antigos" jsonb,
	"motivo" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "avaliacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"turma_id" uuid NOT NULL,
	"disciplina_id" uuid NOT NULL,
	"periodo_avaliativo_id" uuid NOT NULL,
	"descricao" varchar(255) NOT NULL,
	"peso" integer DEFAULT 1 NOT NULL,
	"valor_maximo" integer NOT NULL,
	"data_aplicacao" timestamp NOT NULL,
	"tipo" "tipo_avaliacao" NOT NULL,
	"eh_recuperacao" boolean DEFAULT false,
	"eh_recuperacao_final" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "aviso_ciente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aviso_id" uuid NOT NULL,
	"responsavel_id" uuid NOT NULL,
	"aluno_id" uuid NOT NULL,
	"ciente_em" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendario_pedagogico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ano_letivo_id" uuid NOT NULL,
	"titulo" text NOT NULL,
	"descricao" text,
	"data_inicio" timestamp NOT NULL,
	"data_fim" timestamp NOT NULL,
	"tipo_evento" "tipo_evento_calendario" DEFAULT 'feriado' NOT NULL,
	"cor_hex" varchar(7) DEFAULT '#4A90E2',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "centro_custo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" varchar(100) NOT NULL,
	"descricao" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contato" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"tipo" "tipo_contato" NOT NULL,
	"valor" varchar(150) NOT NULL,
	"principal" boolean DEFAULT false,
	"observacao" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contrato_escolar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aluno_id" uuid NOT NULL,
	"responsavel_financeiro_id" uuid NOT NULL,
	"ano_letivo_id" uuid NOT NULL,
	"data_assinatura" timestamp,
	"data_vigencia_inicio" timestamp NOT NULL,
	"data_vigencia_fim" timestamp NOT NULL,
	"status" "status_contrato" DEFAULT 'rascunho' NOT NULL,
	"valor_mensalidade" integer NOT NULL,
	"percentual_desconto" integer DEFAULT 0 NOT NULL,
	"observacoes" text,
	"url_documento_assinado" varchar(500),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dados_aluno" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"numero_matricula" varchar(50),
	"ra" varchar(50),
	"codigo_barras" varchar(100),
	"login_portal" varchar(100),
	"senha_portal_hash" varchar(255),
	"cartao_catraca" varchar(100),
	"permitir_biblioteca" boolean DEFAULT true NOT NULL,
	"turma_atual_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "dados_aluno_pessoa_id_unique" UNIQUE("pessoa_id")
);
--> statement-breakpoint
CREATE TABLE "dados_funcionario" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"cargo" varchar(100),
	"departamento" varchar(100),
	"data_admissao" timestamp,
	"data_demissao" timestamp,
	"salario" integer,
	"carga_horaria" integer,
	"registro_profissional" varchar(100),
	"observacoes" text,
	"banco" varchar(100),
	"agencia" varchar(20),
	"conta" varchar(50),
	"tipo_conta" "tipo_conta_bancaria",
	"chave_pix" varchar(150),
	"tipo_chave_pix" "tipo_chave_pix",
	"ferias_proximas_inicio" timestamp,
	"ferias_proximas_fim" timestamp,
	"ferias_ultimo_periodo" varchar(50),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "dados_funcionario_pessoa_id_unique" UNIQUE("pessoa_id")
);
--> statement-breakpoint
CREATE TABLE "diario_classe" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"turma_id" uuid NOT NULL,
	"disciplina_id" uuid NOT NULL,
	"docente_id" uuid NOT NULL,
	"data" timestamp NOT NULL,
	"conteudo_ministrado" text NOT NULL,
	"observacoes" text,
	"aulas_dadas" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disciplina" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" varchar(100) NOT NULL,
	"sigla" varchar(20),
	"descricao" text,
	"tipo_base" "tipo_base" DEFAULT 'basica' NOT NULL,
	"forma_avaliacao" "forma_avaliacao" DEFAULT 'numerica' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documento_gerado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"tipo" "tipo_documento_gerado" NOT NULL,
	"titulo" varchar(255) NOT NULL,
	"url_arquivo" varchar(500) NOT NULL,
	"hash_verificacao" varchar(64) NOT NULL,
	"gerado_em" timestamp DEFAULT now() NOT NULL,
	"gerado_por_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "endereco" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"cep" varchar(9) NOT NULL,
	"logradouro" varchar(255) NOT NULL,
	"numero" varchar(20) NOT NULL,
	"complemento" varchar(100),
	"bairro" varchar(100) NOT NULL,
	"cidade" varchar(100) NOT NULL,
	"uf" varchar(2) NOT NULL,
	"principal" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "frequencia_aluno" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"diario_classe_id" uuid NOT NULL,
	"matricula_id" uuid NOT NULL,
	"presente" boolean DEFAULT true NOT NULL,
	"justificativa" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "funcionario_habilitacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"funcionario_id" uuid NOT NULL,
	"disciplina_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grade_curricular" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"serie_id" uuid NOT NULL,
	"disciplina_id" uuid NOT NULL,
	"carga_horaria_semanal" integer DEFAULT 1 NOT NULL,
	"aulas_por_semana" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "historico_escolar" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aluno_id" uuid NOT NULL,
	"ano_letivo_id" uuid NOT NULL,
	"serie_id" uuid NOT NULL,
	"media_final" integer NOT NULL,
	"frequencia_final" integer NOT NULL,
	"resultado" varchar(50) NOT NULL,
	"disciplinas_notas" jsonb NOT NULL,
	"observacoes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "matricula" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aluno_id" uuid NOT NULL,
	"turma_id" uuid NOT NULL,
	"ano_letivo_id" uuid NOT NULL,
	"numero_matricula" varchar(50) NOT NULL,
	"data_matricula" timestamp DEFAULT now() NOT NULL,
	"status" "status_matricula" DEFAULT 'ativo' NOT NULL,
	"data_saida" timestamp,
	"motivo_saida" "motivo_saida",
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "matricula_numero_matricula_unique" UNIQUE("numero_matricula")
);
--> statement-breakpoint
CREATE TABLE "mural_aviso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"titulo" varchar(255) NOT NULL,
	"conteudo" text NOT NULL,
	"data_publicacao" timestamp DEFAULT now() NOT NULL,
	"destinatario_tipo" varchar(50) NOT NULL,
	"turma_id" uuid,
	"serie_id" uuid,
	"aluno_id" uuid,
	"criado_por_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nivel_ensino" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" varchar(100) NOT NULL,
	"descricao" text,
	"eh_infantil" boolean DEFAULT false,
	"icone" varchar(50),
	"ordem_exibicao" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nota" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"avaliacao_id" uuid NOT NULL,
	"matricula_id" uuid NOT NULL,
	"valor" integer,
	"observacao" text,
	"lancada_em" timestamp DEFAULT now() NOT NULL,
	"lancada_por_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notas_boletim" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aluno_id" uuid NOT NULL,
	"ano_letivo_id" uuid NOT NULL,
	"disciplina_id" uuid NOT NULL,
	"trimestre1" integer,
	"trimestre2" integer,
	"trimestre3" integer,
	"media_final" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ocorrencia_aluno" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"aluno_id" uuid NOT NULL,
	"data" timestamp DEFAULT now() NOT NULL,
	"titulo" varchar(150) NOT NULL,
	"descricao" text NOT NULL,
	"providencia" text,
	"cadastrado_por_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "periodo_avaliativo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ano_letivo_id" uuid NOT NULL,
	"nome" varchar(100) NOT NULL,
	"numero" integer NOT NULL,
	"data_inicio" timestamp NOT NULL,
	"data_fim" timestamp NOT NULL,
	"tipo" "tipo_periodo" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pessoa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome_completo" varchar(255) NOT NULL,
	"cpf" varchar(14),
	"rg" varchar(20),
	"orgao_expedidor_rg" varchar(20),
	"data_expedicao_rg" timestamp,
	"data_nascimento" timestamp,
	"cidade_natal" varchar(100),
	"nacionalidade" varchar(100) DEFAULT 'Brasileira',
	"estrangeiro" boolean DEFAULT false,
	"genero" "genero" DEFAULT 'nao_informado',
	"estado_civil" "estado_civil" DEFAULT 'solteiro',
	"situacao" "situacao_pessoa" DEFAULT 'ativo' NOT NULL,
	"necessidade_especial" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "pessoa_cpf_unique" UNIQUE("cpf")
);
--> statement-breakpoint
CREATE TABLE "pessoa_classificacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"tipo" "tipo_classificacao" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plano_contas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" varchar(20) NOT NULL,
	"descricao" varchar(255) NOT NULL,
	"tipo" "tipo_plano_conta" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quadro_horario" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"turma_id" uuid NOT NULL,
	"disciplina_id" uuid NOT NULL,
	"dia_semana" "dia_semana" NOT NULL,
	"quantidade_aulas" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rh_documento_colaborador" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"tipo_documento" varchar(50) NOT NULL,
	"url_storage" text NOT NULL,
	"data_validade" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rh_dossie_colaborador" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"cargo" varchar(100) NOT NULL,
	"salario_base" integer NOT NULL,
	"jornada_semanal_horas" integer DEFAULT 40 NOT NULL,
	"dados_bancarios" jsonb,
	"data_admissao" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "rh_dossie_colaborador_pessoa_id_unique" UNIQUE("pessoa_id")
);
--> statement-breakpoint
CREATE TABLE "rh_ferias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"periodo_aquisitivo_inicio" timestamp NOT NULL,
	"periodo_aquisitivo_fim" timestamp NOT NULL,
	"data_inicio_gozo" timestamp NOT NULL,
	"data_fim_gozo" timestamp NOT NULL,
	"status" "status_ferias" DEFAULT 'programada' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rh_ocorrencia_funcional" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"tipo" "tipo_ocorrencia_rh" NOT NULL,
	"descricao" text NOT NULL,
	"valor_impacto" integer,
	"registrado_por_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sala" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" varchar(100) NOT NULL,
	"capacidade" integer NOT NULL,
	"localizacao" varchar(255),
	"observacoes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "serie" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nivel_ensino_id" uuid NOT NULL,
	"nome" varchar(100) NOT NULL,
	"ordem_exibicao" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "titulo_financeiro" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" "tipo_plano_conta" NOT NULL,
	"descricao" varchar(255) NOT NULL,
	"pessoa_id" uuid,
	"plano_conta_id" uuid,
	"centro_custo_id" uuid,
	"valor_original" integer NOT NULL,
	"valor_pago" integer DEFAULT 0 NOT NULL,
	"data_vencimento" timestamp NOT NULL,
	"data_pagamento" timestamp,
	"status" "status_titulo" DEFAULT 'pendente' NOT NULL,
	"forma_pagamento" varchar(50),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "turma" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" varchar(100) NOT NULL,
	"ano_letivo_id" uuid NOT NULL,
	"serie_id" uuid,
	"turno" "turno" NOT NULL,
	"capacidade_maxima" integer DEFAULT 30,
	"situacao" "situacao_turma" DEFAULT 'aberta' NOT NULL,
	"sala_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "turma_docente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"turma_id" uuid NOT NULL,
	"disciplina_id" uuid NOT NULL,
	"funcionario_id" uuid NOT NULL,
	"titular" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vinculo_responsavel_aluno" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"responsavel_id" uuid NOT NULL,
	"aluno_id" uuid NOT NULL,
	"grau_parentesco" varchar(50) NOT NULL,
	"responsavel_financeiro" boolean DEFAULT false NOT NULL,
	"responsavel_pedagogico" boolean DEFAULT false NOT NULL,
	"autorizado_retirada" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "aee_atendimento" ADD CONSTRAINT "aee_atendimento_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_atendimento" ADD CONSTRAINT "aee_atendimento_profissional_id_pessoa_id_fk" FOREIGN KEY ("profissional_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_documento" ADD CONSTRAINT "aee_documento_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_pei" ADD CONSTRAINT "aee_pei_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_pei" ADD CONSTRAINT "aee_pei_ano_letivo_id_ano_letivo_id_fk" FOREIGN KEY ("ano_letivo_id") REFERENCES "public"."ano_letivo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_pei_meta" ADD CONSTRAINT "aee_pei_meta_pei_id_aee_pei_id_fk" FOREIGN KEY ("pei_id") REFERENCES "public"."aee_pei"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_prontuario" ADD CONSTRAINT "aee_prontuario_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_prontuario_evolucao" ADD CONSTRAINT "aee_prontuario_evolucao_prontuario_id_aee_prontuario_id_fk" FOREIGN KEY ("prontuario_id") REFERENCES "public"."aee_prontuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_prontuario_evolucao" ADD CONSTRAINT "aee_prontuario_evolucao_autor_id_pessoa_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."pessoa"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anexo" ADD CONSTRAINT "anexo_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_usuario_id_pessoa_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avaliacao" ADD CONSTRAINT "avaliacao_turma_id_turma_id_fk" FOREIGN KEY ("turma_id") REFERENCES "public"."turma"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avaliacao" ADD CONSTRAINT "avaliacao_disciplina_id_disciplina_id_fk" FOREIGN KEY ("disciplina_id") REFERENCES "public"."disciplina"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avaliacao" ADD CONSTRAINT "avaliacao_periodo_avaliativo_id_periodo_avaliativo_id_fk" FOREIGN KEY ("periodo_avaliativo_id") REFERENCES "public"."periodo_avaliativo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aviso_ciente" ADD CONSTRAINT "aviso_ciente_aviso_id_mural_aviso_id_fk" FOREIGN KEY ("aviso_id") REFERENCES "public"."mural_aviso"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aviso_ciente" ADD CONSTRAINT "aviso_ciente_responsavel_id_pessoa_id_fk" FOREIGN KEY ("responsavel_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aviso_ciente" ADD CONSTRAINT "aviso_ciente_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendario_pedagogico" ADD CONSTRAINT "calendario_pedagogico_ano_letivo_id_ano_letivo_id_fk" FOREIGN KEY ("ano_letivo_id") REFERENCES "public"."ano_letivo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato" ADD CONSTRAINT "contato_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_escolar" ADD CONSTRAINT "contrato_escolar_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_escolar" ADD CONSTRAINT "contrato_escolar_responsavel_financeiro_id_pessoa_id_fk" FOREIGN KEY ("responsavel_financeiro_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_escolar" ADD CONSTRAINT "contrato_escolar_ano_letivo_id_ano_letivo_id_fk" FOREIGN KEY ("ano_letivo_id") REFERENCES "public"."ano_letivo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dados_aluno" ADD CONSTRAINT "dados_aluno_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dados_aluno" ADD CONSTRAINT "dados_aluno_turma_atual_id_turma_id_fk" FOREIGN KEY ("turma_atual_id") REFERENCES "public"."turma"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dados_funcionario" ADD CONSTRAINT "dados_funcionario_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diario_classe" ADD CONSTRAINT "diario_classe_turma_id_turma_id_fk" FOREIGN KEY ("turma_id") REFERENCES "public"."turma"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diario_classe" ADD CONSTRAINT "diario_classe_disciplina_id_disciplina_id_fk" FOREIGN KEY ("disciplina_id") REFERENCES "public"."disciplina"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diario_classe" ADD CONSTRAINT "diario_classe_docente_id_pessoa_id_fk" FOREIGN KEY ("docente_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD CONSTRAINT "documento_gerado_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD CONSTRAINT "documento_gerado_gerado_por_id_pessoa_id_fk" FOREIGN KEY ("gerado_por_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "endereco" ADD CONSTRAINT "endereco_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "frequencia_aluno" ADD CONSTRAINT "frequencia_aluno_diario_classe_id_diario_classe_id_fk" FOREIGN KEY ("diario_classe_id") REFERENCES "public"."diario_classe"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "frequencia_aluno" ADD CONSTRAINT "frequencia_aluno_matricula_id_matricula_id_fk" FOREIGN KEY ("matricula_id") REFERENCES "public"."matricula"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "funcionario_habilitacao" ADD CONSTRAINT "funcionario_habilitacao_funcionario_id_pessoa_id_fk" FOREIGN KEY ("funcionario_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "funcionario_habilitacao" ADD CONSTRAINT "funcionario_habilitacao_disciplina_id_disciplina_id_fk" FOREIGN KEY ("disciplina_id") REFERENCES "public"."disciplina"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_curricular" ADD CONSTRAINT "grade_curricular_serie_id_serie_id_fk" FOREIGN KEY ("serie_id") REFERENCES "public"."serie"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_curricular" ADD CONSTRAINT "grade_curricular_disciplina_id_disciplina_id_fk" FOREIGN KEY ("disciplina_id") REFERENCES "public"."disciplina"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "historico_escolar" ADD CONSTRAINT "historico_escolar_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "historico_escolar" ADD CONSTRAINT "historico_escolar_ano_letivo_id_ano_letivo_id_fk" FOREIGN KEY ("ano_letivo_id") REFERENCES "public"."ano_letivo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "historico_escolar" ADD CONSTRAINT "historico_escolar_serie_id_serie_id_fk" FOREIGN KEY ("serie_id") REFERENCES "public"."serie"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matricula" ADD CONSTRAINT "matricula_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matricula" ADD CONSTRAINT "matricula_turma_id_turma_id_fk" FOREIGN KEY ("turma_id") REFERENCES "public"."turma"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matricula" ADD CONSTRAINT "matricula_ano_letivo_id_ano_letivo_id_fk" FOREIGN KEY ("ano_letivo_id") REFERENCES "public"."ano_letivo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mural_aviso" ADD CONSTRAINT "mural_aviso_turma_id_turma_id_fk" FOREIGN KEY ("turma_id") REFERENCES "public"."turma"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mural_aviso" ADD CONSTRAINT "mural_aviso_serie_id_serie_id_fk" FOREIGN KEY ("serie_id") REFERENCES "public"."serie"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mural_aviso" ADD CONSTRAINT "mural_aviso_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mural_aviso" ADD CONSTRAINT "mural_aviso_criado_por_id_pessoa_id_fk" FOREIGN KEY ("criado_por_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nota" ADD CONSTRAINT "nota_avaliacao_id_avaliacao_id_fk" FOREIGN KEY ("avaliacao_id") REFERENCES "public"."avaliacao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nota" ADD CONSTRAINT "nota_matricula_id_matricula_id_fk" FOREIGN KEY ("matricula_id") REFERENCES "public"."matricula"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nota" ADD CONSTRAINT "nota_lancada_por_id_pessoa_id_fk" FOREIGN KEY ("lancada_por_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_boletim" ADD CONSTRAINT "notas_boletim_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_boletim" ADD CONSTRAINT "notas_boletim_ano_letivo_id_ano_letivo_id_fk" FOREIGN KEY ("ano_letivo_id") REFERENCES "public"."ano_letivo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notas_boletim" ADD CONSTRAINT "notas_boletim_disciplina_id_disciplina_id_fk" FOREIGN KEY ("disciplina_id") REFERENCES "public"."disciplina"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ocorrencia_aluno" ADD CONSTRAINT "ocorrencia_aluno_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ocorrencia_aluno" ADD CONSTRAINT "ocorrencia_aluno_cadastrado_por_id_pessoa_id_fk" FOREIGN KEY ("cadastrado_por_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "periodo_avaliativo" ADD CONSTRAINT "periodo_avaliativo_ano_letivo_id_ano_letivo_id_fk" FOREIGN KEY ("ano_letivo_id") REFERENCES "public"."ano_letivo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pessoa_classificacao" ADD CONSTRAINT "pessoa_classificacao_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quadro_horario" ADD CONSTRAINT "quadro_horario_turma_id_turma_id_fk" FOREIGN KEY ("turma_id") REFERENCES "public"."turma"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quadro_horario" ADD CONSTRAINT "quadro_horario_disciplina_id_disciplina_id_fk" FOREIGN KEY ("disciplina_id") REFERENCES "public"."disciplina"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rh_documento_colaborador" ADD CONSTRAINT "rh_documento_colaborador_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rh_dossie_colaborador" ADD CONSTRAINT "rh_dossie_colaborador_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rh_ferias" ADD CONSTRAINT "rh_ferias_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rh_ocorrencia_funcional" ADD CONSTRAINT "rh_ocorrencia_funcional_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rh_ocorrencia_funcional" ADD CONSTRAINT "rh_ocorrencia_funcional_registrado_por_id_pessoa_id_fk" FOREIGN KEY ("registrado_por_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "serie" ADD CONSTRAINT "serie_nivel_ensino_id_nivel_ensino_id_fk" FOREIGN KEY ("nivel_ensino_id") REFERENCES "public"."nivel_ensino"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "titulo_financeiro" ADD CONSTRAINT "titulo_financeiro_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "titulo_financeiro" ADD CONSTRAINT "titulo_financeiro_plano_conta_id_plano_contas_id_fk" FOREIGN KEY ("plano_conta_id") REFERENCES "public"."plano_contas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "titulo_financeiro" ADD CONSTRAINT "titulo_financeiro_centro_custo_id_centro_custo_id_fk" FOREIGN KEY ("centro_custo_id") REFERENCES "public"."centro_custo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turma" ADD CONSTRAINT "turma_ano_letivo_id_ano_letivo_id_fk" FOREIGN KEY ("ano_letivo_id") REFERENCES "public"."ano_letivo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turma" ADD CONSTRAINT "turma_serie_id_serie_id_fk" FOREIGN KEY ("serie_id") REFERENCES "public"."serie"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turma" ADD CONSTRAINT "turma_sala_id_sala_id_fk" FOREIGN KEY ("sala_id") REFERENCES "public"."sala"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turma_docente" ADD CONSTRAINT "turma_docente_turma_id_turma_id_fk" FOREIGN KEY ("turma_id") REFERENCES "public"."turma"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turma_docente" ADD CONSTRAINT "turma_docente_disciplina_id_disciplina_id_fk" FOREIGN KEY ("disciplina_id") REFERENCES "public"."disciplina"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turma_docente" ADD CONSTRAINT "turma_docente_funcionario_id_pessoa_id_fk" FOREIGN KEY ("funcionario_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vinculo_responsavel_aluno" ADD CONSTRAINT "vinculo_responsavel_aluno_responsavel_id_pessoa_id_fk" FOREIGN KEY ("responsavel_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vinculo_responsavel_aluno" ADD CONSTRAINT "vinculo_responsavel_aluno_aluno_id_pessoa_id_fk" FOREIGN KEY ("aluno_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;