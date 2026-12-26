CREATE TYPE "public"."tipo_unidade_negocio" AS ENUM('educacao_basica', 'tecnico', 'geral');--> statement-breakpoint
CREATE TABLE "unidade_negocio" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" varchar(150) NOT NULL,
	"slug" varchar(80) NOT NULL,
	"cnpj" varchar(18),
	"tipo" "tipo_unidade_negocio" DEFAULT 'educacao_basica' NOT NULL,
	"ativa" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "unidade_negocio_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
INSERT INTO "unidade_negocio" ("id", "nome", "slug", "tipo", "ativa")
VALUES ('00000000-0000-5000-8000-000000000001', 'CSM - Educação Básica', 'educacao-basica', 'educacao_basica', true)
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
CREATE TABLE "usuario_unidade" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pessoa_id" uuid NOT NULL,
	"unidade_id" uuid NOT NULL,
	"perfil_acesso" "perfil_acesso",
	"situacao" "situacao_pessoa" DEFAULT 'inativo' NOT NULL,
	"cargo" varchar(100),
	"departamento" varchar(100),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "aee_prontuario" DROP CONSTRAINT "aee_prontuario_aluno_id_unique";--> statement-breakpoint
ALTER TABLE "matricula" DROP CONSTRAINT "matricula_numero_matricula_unique";--> statement-breakpoint
ALTER TABLE "aee_atendimento" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "aee_documento" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "aee_pei" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "aee_pei_meta" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "aee_prontuario" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "aee_prontuario_evolucao" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "anexo" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "ano_letivo" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "ano_letivo" ADD COLUMN "data_encerramento_contratos" timestamp;--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "avaliacao" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "aviso_ciente" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "calendario_pedagogico" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "centro_custo" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "contrato_escolar" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "diario_classe" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "disciplina" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "frequencia_aluno" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "funcionario_habilitacao" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "grade_curricular" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "grade_curricular" ADD COLUMN "ano_letivo_id" uuid;--> statement-breakpoint
ALTER TABLE "grade_curricular" ADD COLUMN "obrigatoria" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "grade_curricular" ADD COLUMN "compoe_media" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "historico_escolar" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "idempotency_key" ADD COLUMN "unidade_id" uuid;--> statement-breakpoint
ALTER TABLE "matricula" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "mural_aviso" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "nivel_ensino" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "nota" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "ocorrencia_aluno" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "periodo_avaliativo" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "plano_contas" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "quadro_horario" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "rh_documento_colaborador" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "rh_ferias" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "rh_ocorrencia_funcional" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "sala" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "serie" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "titulo_financeiro" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "turma" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "turma_docente" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "vinculo_responsavel_aluno" ADD COLUMN "unidade_id" uuid DEFAULT '00000000-0000-5000-8000-000000000001' NOT NULL;--> statement-breakpoint
ALTER TABLE "usuario_unidade" ADD CONSTRAINT "usuario_unidade_pessoa_id_pessoa_id_fk" FOREIGN KEY ("pessoa_id") REFERENCES "public"."pessoa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usuario_unidade" ADD CONSTRAINT "usuario_unidade_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_usuario_unidade_pessoa_unidade" ON "usuario_unidade" USING btree ("pessoa_id","unidade_id");--> statement-breakpoint
CREATE INDEX "idx_usuario_unidade_unidade_situacao" ON "usuario_unidade" USING btree ("unidade_id","situacao");--> statement-breakpoint
ALTER TABLE "aee_atendimento" ADD CONSTRAINT "aee_atendimento_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_documento" ADD CONSTRAINT "aee_documento_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_pei" ADD CONSTRAINT "aee_pei_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_pei_meta" ADD CONSTRAINT "aee_pei_meta_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_prontuario" ADD CONSTRAINT "aee_prontuario_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aee_prontuario_evolucao" ADD CONSTRAINT "aee_prontuario_evolucao_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anexo" ADD CONSTRAINT "anexo_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ano_letivo" ADD CONSTRAINT "ano_letivo_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avaliacao" ADD CONSTRAINT "avaliacao_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aviso_ciente" ADD CONSTRAINT "aviso_ciente_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendario_pedagogico" ADD CONSTRAINT "calendario_pedagogico_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "centro_custo" ADD CONSTRAINT "centro_custo_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contrato_escolar" ADD CONSTRAINT "contrato_escolar_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diario_classe" ADD CONSTRAINT "diario_classe_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplina" ADD CONSTRAINT "disciplina_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD CONSTRAINT "documento_gerado_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "frequencia_aluno" ADD CONSTRAINT "frequencia_aluno_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "funcionario_habilitacao" ADD CONSTRAINT "funcionario_habilitacao_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_curricular" ADD CONSTRAINT "grade_curricular_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grade_curricular" ADD CONSTRAINT "grade_curricular_ano_letivo_id_ano_letivo_id_fk" FOREIGN KEY ("ano_letivo_id") REFERENCES "public"."ano_letivo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "historico_escolar" ADD CONSTRAINT "historico_escolar_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matricula" ADD CONSTRAINT "matricula_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mural_aviso" ADD CONSTRAINT "mural_aviso_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nivel_ensino" ADD CONSTRAINT "nivel_ensino_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nota" ADD CONSTRAINT "nota_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ocorrencia_aluno" ADD CONSTRAINT "ocorrencia_aluno_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "periodo_avaliativo" ADD CONSTRAINT "periodo_avaliativo_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plano_contas" ADD CONSTRAINT "plano_contas_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quadro_horario" ADD CONSTRAINT "quadro_horario_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rh_documento_colaborador" ADD CONSTRAINT "rh_documento_colaborador_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rh_ferias" ADD CONSTRAINT "rh_ferias_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rh_ocorrencia_funcional" ADD CONSTRAINT "rh_ocorrencia_funcional_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sala" ADD CONSTRAINT "sala_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "serie" ADD CONSTRAINT "serie_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "titulo_financeiro" ADD CONSTRAINT "titulo_financeiro_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turma" ADD CONSTRAINT "turma_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "turma_docente" ADD CONSTRAINT "turma_docente_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vinculo_responsavel_aluno" ADD CONSTRAINT "vinculo_responsavel_aluno_unidade_id_unidade_negocio_id_fk" FOREIGN KEY ("unidade_id") REFERENCES "public"."unidade_negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_aee_atend_unidade_aluno" ON "aee_atendimento" USING btree ("unidade_id","aluno_id");--> statement-breakpoint
CREATE INDEX "idx_aee_doc_unidade_aluno" ON "aee_documento" USING btree ("unidade_id","aluno_id");--> statement-breakpoint
CREATE INDEX "idx_aee_pei_unidade_aluno_ano" ON "aee_pei" USING btree ("unidade_id","aluno_id","ano_letivo_id");--> statement-breakpoint
CREATE INDEX "idx_aee_pei_meta_unidade_pei" ON "aee_pei_meta" USING btree ("unidade_id","pei_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_aee_prontuario_unidade_aluno" ON "aee_prontuario" USING btree ("unidade_id","aluno_id");--> statement-breakpoint
CREATE INDEX "idx_aee_evolucao_unidade_prontuario" ON "aee_prontuario_evolucao" USING btree ("unidade_id","prontuario_id");--> statement-breakpoint
CREATE INDEX "idx_anexo_unidade_pessoa" ON "anexo" USING btree ("unidade_id","pessoa_id");--> statement-breakpoint
CREATE INDEX "idx_ano_letivo_unidade_ano" ON "ano_letivo" USING btree ("unidade_id","ano");--> statement-breakpoint
CREATE INDEX "idx_audit_unidade_created_at" ON "audit_log" USING btree ("unidade_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_avaliacao_unidade_turma" ON "avaliacao" USING btree ("unidade_id","turma_id");--> statement-breakpoint
CREATE INDEX "idx_aviso_ciente_unidade_aviso" ON "aviso_ciente" USING btree ("unidade_id","aviso_id");--> statement-breakpoint
CREATE INDEX "idx_calendario_unidade_ano" ON "calendario_pedagogico" USING btree ("unidade_id","ano_letivo_id");--> statement-breakpoint
CREATE INDEX "idx_centro_custo_unidade" ON "centro_custo" USING btree ("unidade_id");--> statement-breakpoint
CREATE INDEX "idx_contrato_unidade_status_fim" ON "contrato_escolar" USING btree ("unidade_id","status","data_vigencia_fim");--> statement-breakpoint
CREATE INDEX "idx_contrato_unidade_aluno_ano" ON "contrato_escolar" USING btree ("unidade_id","aluno_id","ano_letivo_id");--> statement-breakpoint
CREATE INDEX "idx_diario_unidade_turma_data" ON "diario_classe" USING btree ("unidade_id","turma_id","data");--> statement-breakpoint
CREATE INDEX "idx_disciplina_unidade_ativo" ON "disciplina" USING btree ("unidade_id","ativo");--> statement-breakpoint
CREATE INDEX "idx_doc_gerado_unidade_hash" ON "documento_gerado" USING btree ("unidade_id","hash_verificacao");--> statement-breakpoint
CREATE INDEX "idx_freq_unidade_matricula" ON "frequencia_aluno" USING btree ("unidade_id","matricula_id");--> statement-breakpoint
CREATE INDEX "idx_func_hab_unidade_func" ON "funcionario_habilitacao" USING btree ("unidade_id","funcionario_id");--> statement-breakpoint
CREATE INDEX "idx_grade_curricular_unidade_ano_serie" ON "grade_curricular" USING btree ("unidade_id","ano_letivo_id","serie_id");--> statement-breakpoint
CREATE INDEX "idx_historico_unidade_aluno_ano" ON "historico_escolar" USING btree ("unidade_id","aluno_id","ano_letivo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_matricula_unidade_ano_numero" ON "matricula" USING btree ("unidade_id","ano_letivo_id","numero_matricula");--> statement-breakpoint
CREATE INDEX "idx_matricula_unidade_status" ON "matricula" USING btree ("unidade_id","status");--> statement-breakpoint
CREATE INDEX "idx_mural_unidade_data" ON "mural_aviso" USING btree ("unidade_id","data_publicacao");--> statement-breakpoint
CREATE INDEX "idx_nivel_ensino_unidade" ON "nivel_ensino" USING btree ("unidade_id");--> statement-breakpoint
CREATE INDEX "idx_nota_unidade_matricula" ON "nota" USING btree ("unidade_id","matricula_id");--> statement-breakpoint
CREATE INDEX "idx_ocorrencia_unidade_aluno" ON "ocorrencia_aluno" USING btree ("unidade_id","aluno_id");--> statement-breakpoint
CREATE INDEX "idx_periodo_unidade_ano" ON "periodo_avaliativo" USING btree ("unidade_id","ano_letivo_id");--> statement-breakpoint
CREATE INDEX "idx_plano_contas_unidade" ON "plano_contas" USING btree ("unidade_id");--> statement-breakpoint
CREATE INDEX "idx_quadro_horario_unidade_turma" ON "quadro_horario" USING btree ("unidade_id","turma_id");--> statement-breakpoint
CREATE INDEX "idx_rh_doc_unidade_pessoa" ON "rh_documento_colaborador" USING btree ("unidade_id","pessoa_id");--> statement-breakpoint
CREATE INDEX "idx_rh_ferias_unidade_pessoa" ON "rh_ferias" USING btree ("unidade_id","pessoa_id");--> statement-breakpoint
CREATE INDEX "idx_rh_ocorr_unidade_pessoa" ON "rh_ocorrencia_funcional" USING btree ("unidade_id","pessoa_id");--> statement-breakpoint
CREATE INDEX "idx_sala_unidade_ativo" ON "sala" USING btree ("unidade_id","ativo");--> statement-breakpoint
CREATE INDEX "idx_serie_unidade_nivel" ON "serie" USING btree ("unidade_id","nivel_ensino_id");--> statement-breakpoint
CREATE INDEX "idx_titulo_unidade_vencimento_status" ON "titulo_financeiro" USING btree ("unidade_id","data_vencimento","status");--> statement-breakpoint
CREATE INDEX "idx_turma_unidade_ano_situacao" ON "turma" USING btree ("unidade_id","ano_letivo_id","situacao");--> statement-breakpoint
CREATE INDEX "idx_turma_docente_unidade_turma" ON "turma_docente" USING btree ("unidade_id","turma_id");--> statement-breakpoint
CREATE INDEX "idx_turma_docente_unidade_func" ON "turma_docente" USING btree ("unidade_id","funcionario_id");--> statement-breakpoint
CREATE INDEX "idx_vinculo_unidade_aluno" ON "vinculo_responsavel_aluno" USING btree ("unidade_id","aluno_id");--> statement-breakpoint
INSERT INTO "usuario_unidade" ("pessoa_id", "unidade_id", "perfil_acesso", "situacao", "cargo", "departamento", "created_at", "updated_at")
SELECT
	p."id",
	'00000000-0000-5000-8000-000000000001',
	df."perfil_acesso",
	p."situacao",
	df."cargo",
	df."departamento",
	NOW(),
	NOW()
FROM "pessoa" p
LEFT JOIN "dados_funcionario" df ON df."pessoa_id" = p."id"
ON CONFLICT ("pessoa_id", "unidade_id") DO NOTHING;--> statement-breakpoint
UPDATE "ano_letivo"
SET "data_encerramento_contratos" = make_timestamp("ano", 12, 30, 23, 59, 59)
WHERE "data_encerramento_contratos" IS NULL;