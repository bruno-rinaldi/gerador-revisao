-- =============================================================================
-- Migration 0006: Histórico de Evolução Individual (Snapshots por Usuário)
-- Armazena 1 snapshot por dia/usuário (Acerto Geral % x Nota Média Q1 %)
-- salvo automaticamente ao importar/processar questões ou manualmente no painel.
-- Regra inviolável: ZERO objetos criados no schema `public`.
-- =============================================================================

CREATE TABLE IF NOT EXISTS gerador_revisao.historico_evolucao_usuario (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data_snapshot     date NOT NULL,
  total_respostas   integer NOT NULL DEFAULT 0 CHECK (total_respostas >= 0),
  acerto_geral_pct  numeric(5, 2) NOT NULL DEFAULT 0 CHECK (acerto_geral_pct BETWEEN 0 AND 100),
  nota_media_q1_pct numeric(5, 2) CHECK (nota_media_q1_pct IS NULL OR (nota_media_q1_pct BETWEEN 0 AND 100)),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_historico_evolucao_user_data UNIQUE (user_id, data_snapshot)
);

CREATE INDEX IF NOT EXISTS idx_historico_evolucao_user_data
  ON gerador_revisao.historico_evolucao_usuario (user_id, data_snapshot ASC);

DROP TRIGGER IF EXISTS trg_historico_evolucao_updated_at
  ON gerador_revisao.historico_evolucao_usuario;
CREATE TRIGGER trg_historico_evolucao_updated_at
  BEFORE UPDATE ON gerador_revisao.historico_evolucao_usuario
  FOR EACH ROW EXECUTE FUNCTION gerador_revisao.set_updated_at();

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE gerador_revisao.historico_evolucao_usuario
  TO authenticated, service_role;

ALTER TABLE gerador_revisao.historico_evolucao_usuario ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS historico_evolucao_own
  ON gerador_revisao.historico_evolucao_usuario;
CREATE POLICY historico_evolucao_own
  ON gerador_revisao.historico_evolucao_usuario
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
