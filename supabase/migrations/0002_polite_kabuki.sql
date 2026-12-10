ALTER TABLE "notas_boletim" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rh_dossie_colaborador" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "notas_boletim" CASCADE;--> statement-breakpoint
DROP TABLE "rh_dossie_colaborador" CASCADE;--> statement-breakpoint
ALTER TABLE "avaliacao" ADD COLUMN "ativo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "disciplina" ADD COLUMN "ativo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD COLUMN "ativo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "historico_escolar" ADD COLUMN "ativo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "ocorrencia_aluno" ADD COLUMN "ativo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "sala" ADD COLUMN "ativo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_audit_tabela_registro" ON "audit_log" USING btree ("tabela","registro_id");--> statement-breakpoint
CREATE INDEX "idx_audit_created_at" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_avaliacao_turma" ON "avaliacao" USING btree ("turma_id");--> statement-breakpoint
CREATE INDEX "idx_avaliacao_disciplina" ON "avaliacao" USING btree ("disciplina_id");--> statement-breakpoint
CREATE INDEX "idx_avaliacao_periodo" ON "avaliacao" USING btree ("periodo_avaliativo_id");--> statement-breakpoint
CREATE INDEX "idx_contato_pessoa" ON "contato" USING btree ("pessoa_id");--> statement-breakpoint
CREATE INDEX "idx_diario_turma" ON "diario_classe" USING btree ("turma_id");--> statement-breakpoint
CREATE INDEX "idx_diario_disciplina" ON "diario_classe" USING btree ("disciplina_id");--> statement-breakpoint
CREATE INDEX "idx_diario_data" ON "diario_classe" USING btree ("data");--> statement-breakpoint
CREATE INDEX "idx_endereco_pessoa" ON "endereco" USING btree ("pessoa_id");--> statement-breakpoint
CREATE INDEX "idx_frequencia_diario" ON "frequencia_aluno" USING btree ("diario_classe_id");--> statement-breakpoint
CREATE INDEX "idx_frequencia_matricula" ON "frequencia_aluno" USING btree ("matricula_id");--> statement-breakpoint
CREATE INDEX "idx_matricula_aluno" ON "matricula" USING btree ("aluno_id");--> statement-breakpoint
CREATE INDEX "idx_matricula_turma" ON "matricula" USING btree ("turma_id");--> statement-breakpoint
CREATE INDEX "idx_matricula_ano_letivo" ON "matricula" USING btree ("ano_letivo_id");--> statement-breakpoint
CREATE INDEX "idx_matricula_status" ON "matricula" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_nota_avaliacao" ON "nota" USING btree ("avaliacao_id");--> statement-breakpoint
CREATE INDEX "idx_nota_matricula" ON "nota" USING btree ("matricula_id");--> statement-breakpoint
CREATE INDEX "idx_periodo_avaliativo_ano" ON "periodo_avaliativo" USING btree ("ano_letivo_id");--> statement-breakpoint
CREATE INDEX "idx_pessoa_nome" ON "pessoa" USING btree ("nome_completo");--> statement-breakpoint
CREATE INDEX "idx_pessoa_situacao" ON "pessoa" USING btree ("situacao");--> statement-breakpoint
CREATE INDEX "idx_pessoa_classificacao_pessoa" ON "pessoa_classificacao" USING btree ("pessoa_id");--> statement-breakpoint
CREATE INDEX "idx_pessoa_classificacao_tipo" ON "pessoa_classificacao" USING btree ("tipo");--> statement-breakpoint
CREATE INDEX "idx_titulo_vencimento_status" ON "titulo_financeiro" USING btree ("data_vencimento","status");--> statement-breakpoint
CREATE INDEX "idx_titulo_centro_custo" ON "titulo_financeiro" USING btree ("centro_custo_id");--> statement-breakpoint
CREATE INDEX "idx_turma_ano_letivo" ON "turma" USING btree ("ano_letivo_id");--> statement-breakpoint
CREATE INDEX "idx_turma_serie" ON "turma" USING btree ("serie_id");--> statement-breakpoint
CREATE INDEX "idx_vinculo_responsavel" ON "vinculo_responsavel_aluno" USING btree ("responsavel_id");--> statement-breakpoint
CREATE INDEX "idx_vinculo_aluno" ON "vinculo_responsavel_aluno" USING btree ("aluno_id");