ALTER TABLE "quadro_horario" ALTER COLUMN "disciplina_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "quadro_horario" ADD COLUMN "funcionario_id" uuid;--> statement-breakpoint
ALTER TABLE "quadro_horario" ADD COLUMN "ordem_aula" integer;--> statement-breakpoint
ALTER TABLE "quadro_horario" ADD COLUMN "horario_inicio" varchar(5);--> statement-breakpoint
ALTER TABLE "quadro_horario" ADD COLUMN "horario_fim" varchar(5);--> statement-breakpoint
ALTER TABLE "quadro_horario" ADD COLUMN "eh_intervalo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "quadro_horario" ADD COLUMN "rotulo_intervalo" varchar(60);--> statement-breakpoint
ALTER TABLE "quadro_horario" ADD CONSTRAINT "quadro_horario_funcionario_id_pessoa_id_fk" FOREIGN KEY ("funcionario_id") REFERENCES "public"."pessoa"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_quadro_horario_unidade_func" ON "quadro_horario" USING btree ("unidade_id","funcionario_id");