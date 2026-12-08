CREATE TYPE "public"."modalidade_contrato" AS ENUM('A', 'B');--> statement-breakpoint
CREATE TYPE "public"."status_contrato" AS ENUM('rascunho', 'gerado', 'enviado', 'assinado', 'cancelado');--> statement-breakpoint
CREATE SEQUENCE "public"."contratos_numero_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "config_contrato" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"contratada" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"parametros" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"atualizado_por_id" uuid,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "config_contrato_linha_unica" CHECK ("config_contrato"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "contratantes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cpf" text NOT NULL,
	"dados" jsonb NOT NULL,
	"nome" text NOT NULL,
	"criado_por_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contratantes_cpf_formato" CHECK ("contratantes"."cpf" ~ '^[0-9]{11}$')
);
--> statement-breakpoint
CREATE TABLE "contratos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"numero" text,
	"status" "status_contrato" DEFAULT 'rascunho' NOT NULL,
	"contratante_id" uuid,
	"rascunho_contratante" jsonb NOT NULL,
	"modalidade" "modalidade_contrato" NOT NULL,
	"valor_total" integer,
	"primeira_parcela" integer,
	"mensalidade" integer,
	"data_primeiro_pagamento" date,
	"modelo_versao" text,
	"dados" jsonb,
	"arquivo_pdf" text,
	"hash_pdf" text,
	"gerado_em" timestamp with time zone,
	"gerado_por_id" uuid,
	"enviado_em" timestamp with time zone,
	"arquivo_assinado" text,
	"nome_arquivo_assinado" text,
	"hash_assinado" text,
	"assinado_em" timestamp with time zone,
	"cancelado_em" timestamp with time zone,
	"motivo_cancelamento" text,
	"substitui_id" uuid,
	"criado_por_id" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contratos_gerado_completo" CHECK (("contratos"."status" = 'rascunho' AND "contratos"."numero" IS NULL) OR ("contratos"."status" = 'cancelado' AND "contratos"."numero" IS NULL) OR ("contratos"."numero" IS NOT NULL AND "contratos"."dados" IS NOT NULL AND "contratos"."hash_pdf" IS NOT NULL AND "contratos"."gerado_em" IS NOT NULL AND "contratos"."contratante_id" IS NOT NULL AND "contratos"."modelo_versao" IS NOT NULL)),
	CONSTRAINT "contratos_assinado_tem_arquivo" CHECK ("contratos"."status" <> 'assinado' OR "contratos"."arquivo_assinado" IS NOT NULL),
	CONSTRAINT "contratos_cancelado_tem_motivo" CHECK ("contratos"."status" <> 'cancelado' OR length(btrim(coalesce("contratos"."motivo_cancelamento", ''))) > 0),
	CONSTRAINT "contratos_valores" CHECK (coalesce("contratos"."valor_total", 1) > 0 AND coalesce("contratos"."primeira_parcela", 1) > 0 AND coalesce("contratos"."mensalidade", 1) > 0)
);
--> statement-breakpoint
CREATE TABLE "eventos_contrato" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"contrato_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"detalhe" text DEFAULT '' NOT NULL,
	"autor_id" uuid,
	"ip" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "links_preenchimento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contrato_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"usado_em" timestamp with time zone,
	"revogado_em" timestamp with time zone,
	"criado_por_id" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "config_contrato" ADD CONSTRAINT "config_contrato_atualizado_por_id_usuarios_id_fk" FOREIGN KEY ("atualizado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratantes" ADD CONSTRAINT "contratantes_criado_por_id_usuarios_id_fk" FOREIGN KEY ("criado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratos" ADD CONSTRAINT "contratos_contratante_id_contratantes_id_fk" FOREIGN KEY ("contratante_id") REFERENCES "public"."contratantes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratos" ADD CONSTRAINT "contratos_gerado_por_id_usuarios_id_fk" FOREIGN KEY ("gerado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contratos" ADD CONSTRAINT "contratos_criado_por_id_usuarios_id_fk" FOREIGN KEY ("criado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventos_contrato" ADD CONSTRAINT "eventos_contrato_contrato_id_contratos_id_fk" FOREIGN KEY ("contrato_id") REFERENCES "public"."contratos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventos_contrato" ADD CONSTRAINT "eventos_contrato_autor_id_usuarios_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "links_preenchimento" ADD CONSTRAINT "links_preenchimento_contrato_id_contratos_id_fk" FOREIGN KEY ("contrato_id") REFERENCES "public"."contratos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "links_preenchimento" ADD CONSTRAINT "links_preenchimento_criado_por_id_usuarios_id_fk" FOREIGN KEY ("criado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contratantes_cpf_unico" ON "contratantes" USING btree ("cpf");--> statement-breakpoint
CREATE UNIQUE INDEX "contratos_numero_unico" ON "contratos" USING btree ("numero");--> statement-breakpoint
CREATE INDEX "contratos_por_contratante" ON "contratos" USING btree ("contratante_id","criado_em");--> statement-breakpoint
CREATE INDEX "contratos_por_status" ON "contratos" USING btree ("status","criado_em");--> statement-breakpoint
CREATE INDEX "eventos_contrato_por_contrato" ON "eventos_contrato" USING btree ("contrato_id","criado_em");--> statement-breakpoint
CREATE UNIQUE INDEX "links_preenchimento_token_unico" ON "links_preenchimento" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "links_preenchimento_por_contrato" ON "links_preenchimento" USING btree ("contrato_id");--> statement-breakpoint
-- Proteções escritas à mão (o schema do Drizzle não expressa).
-- 1. Histórico do contrato só recebe INSERT (mesma função dos outros históricos).
CREATE TRIGGER eventos_contrato_imutavel
  BEFORE UPDATE OR DELETE ON eventos_contrato
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao_historico();
--> statement-breakpoint
-- 2. Contrato gerado não muda: o texto congelado, o PDF e os valores ficam como foram
--    emitidos, e o status não volta para rascunho. Corrigir = nova versão do contrato.
CREATE OR REPLACE FUNCTION proteger_contrato_gerado() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'rascunho' THEN
      RAISE EXCEPTION 'Contrato gerado não pode ser apagado' USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.status <> 'rascunho' AND (
       NEW.status = 'rascunho'
    OR NEW.numero IS DISTINCT FROM OLD.numero
    OR NEW.dados IS DISTINCT FROM OLD.dados
    OR NEW.modelo_versao IS DISTINCT FROM OLD.modelo_versao
    OR NEW.arquivo_pdf IS DISTINCT FROM OLD.arquivo_pdf
    OR NEW.hash_pdf IS DISTINCT FROM OLD.hash_pdf
    OR NEW.modalidade IS DISTINCT FROM OLD.modalidade
    OR NEW.valor_total IS DISTINCT FROM OLD.valor_total
    OR NEW.primeira_parcela IS DISTINCT FROM OLD.primeira_parcela
    OR NEW.mensalidade IS DISTINCT FROM OLD.mensalidade
    OR NEW.contratante_id IS DISTINCT FROM OLD.contratante_id
    OR NEW.rascunho_contratante IS DISTINCT FROM OLD.rascunho_contratante
    OR NEW.gerado_em IS DISTINCT FROM OLD.gerado_em
  ) THEN
    RAISE EXCEPTION 'Contrato gerado não pode ser alterado; crie uma nova versão'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF OLD.status = 'cancelado' AND NEW.status <> 'cancelado' THEN
    RAISE EXCEPTION 'Contrato cancelado não volta a valer' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER contratos_proteger_gerado
  BEFORE UPDATE OR DELETE ON contratos
  FOR EACH ROW EXECUTE FUNCTION proteger_contrato_gerado();
--> statement-breakpoint
-- 3. Configuração vazia (linha única). Os dados da contratada são preenchidos pela tela.
INSERT INTO config_contrato (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
