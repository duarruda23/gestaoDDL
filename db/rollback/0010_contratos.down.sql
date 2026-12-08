-- Reverte o gerador de contrato: apaga contratos, contratantes, histórico, links e configuração.
-- ATENÇÃO: os contratos gerados e os PDFs ficam no volume de anexos (pasta contratos/) e não
-- são apagados por este script. Faça backup do banco antes se já houver contrato emitido.
BEGIN;
DROP TABLE IF EXISTS "links_preenchimento";
DROP TABLE IF EXISTS "eventos_contrato";
DROP TABLE IF EXISTS "contratos";
DROP TABLE IF EXISTS "contratantes";
DROP TABLE IF EXISTS "config_contrato";
DROP FUNCTION IF EXISTS proteger_contrato_gerado();
DROP SEQUENCE IF EXISTS "contratos_numero_seq";
DROP TYPE IF EXISTS "status_contrato";
DROP TYPE IF EXISTS "modalidade_contrato";
COMMIT;
