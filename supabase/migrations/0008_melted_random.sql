ALTER TABLE "audit_log" ADD COLUMN "categoria" varchar(50) DEFAULT 'operacao' NOT NULL;--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "dados_novos" jsonb;--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "ip_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "user_agent" varchar(300);--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "hash_anterior" varchar(64);--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "hash_atual" varchar(64);--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD COLUMN "payload_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD COLUMN "signature_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD COLUMN "nonce" varchar(64);--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD COLUMN "revogado_em" timestamp;--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD COLUMN "revogado_por_id" uuid;--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD COLUMN "motivo_revogacao" text;--> statement-breakpoint
ALTER TABLE "documento_gerado" ADD CONSTRAINT "documento_gerado_revogado_por_id_pessoa_id_fk" FOREIGN KEY ("revogado_por_id") REFERENCES "public"."pessoa"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_audit_unidade_categoria_created" ON "audit_log" USING btree ("unidade_id","categoria","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_doc_gerado_hash" ON "documento_gerado" USING btree ("hash_verificacao");--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only: UPDATE and DELETE are forbidden'
    USING ERRCODE = '42501';
END;
$$;--> statement-breakpoint
DROP TRIGGER IF EXISTS trg_audit_log_append_only ON public.audit_log;--> statement-breakpoint
CREATE TRIGGER trg_audit_log_append_only
  BEFORE UPDATE OR DELETE ON public.audit_log
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();