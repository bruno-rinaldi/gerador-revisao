-- =============================================================================
-- Migration 0004: Fila de Ingestão Isolada por Usuário (`fila_ingestao_usuario`)
-- Referência: ADR-0005 / SPEC-005 / SPEC-008
-- Regra inviolável: ZERO objetos criados no schema `public`.
-- =============================================================================

CREATE TABLE IF NOT EXISTS gerador_revisao.fila_ingestao_usuario (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  origem        text NOT NULL DEFAULT 'coletor_api' CHECK (origem IN ('coletor_api', 'upload_json')),
  payload       jsonb NOT NULL,
  total_itens   integer NOT NULL DEFAULT 0 CHECK (total_itens >= 0),
  status        text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'processado', 'erro')),
  resumo        jsonb,
  erro_mensagem text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  processed_at  timestamptz
);

CREATE INDEX IF NOT EXISTS idx_fila_ingestao_user_status
  ON gerador_revisao.fila_ingestao_usuario (user_id, status, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_fila_ingestao_pendente_cron
  ON gerador_revisao.fila_ingestao_usuario (status, created_at ASC)
  WHERE status = 'pendente';

GRANT SELECT, INSERT, UPDATE, DELETE ON gerador_revisao.fila_ingestao_usuario TO authenticated, service_role;

ALTER TABLE gerador_revisao.fila_ingestao_usuario ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS fila_ingestao_own ON gerador_revisao.fila_ingestao_usuario;
CREATE POLICY fila_ingestao_own ON gerador_revisao.fila_ingestao_usuario
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
