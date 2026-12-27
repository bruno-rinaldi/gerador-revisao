-- =============================================================================
-- Migration 0008: Registro de Simulados e Provas na Íntegra (P03 — Domingos)
-- Armazena resultados individuais de simulados/provas em papel (banca, ano,
-- nota total, tempo gasto e acertos por Grande Área), integrados à curva de
-- Evolução e ao indicador "Na própria banca" em /estatisticas.
-- Regra inviolável: ZERO objetos criados no schema `public`.
-- =============================================================================

CREATE TABLE IF NOT EXISTS gerador_revisao.simulados_usuario (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data_realizacao  date NOT NULL CHECK (data_realizacao >= DATE '2020-01-01'),
  banca            text NOT NULL,
  ano              integer CHECK (ano IS NULL OR (ano BETWEEN 1990 AND 2035)),
  titulo           text,
  total_questoes   integer NOT NULL CHECK (total_questoes > 0 AND total_questoes <= 300),
  total_acertos    integer NOT NULL CHECK (total_acertos >= 0 AND total_acertos <= total_questoes),
  tempo_minutos    integer CHECK (tempo_minutos IS NULL OR (tempo_minutos > 0 AND tempo_minutos <= 900)),
  acertos_por_area jsonb NOT NULL DEFAULT '{}'::jsonb,
  observacoes      text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_simulados_usuario_user_data
  ON gerador_revisao.simulados_usuario (user_id, data_realizacao DESC);

DROP TRIGGER IF EXISTS trg_simulados_usuario_updated_at
  ON gerador_revisao.simulados_usuario;
CREATE TRIGGER trg_simulados_usuario_updated_at
  BEFORE UPDATE ON gerador_revisao.simulados_usuario
  FOR EACH ROW EXECUTE FUNCTION gerador_revisao.set_updated_at();

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE gerador_revisao.simulados_usuario
  TO authenticated, service_role;

ALTER TABLE gerador_revisao.simulados_usuario ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS simulados_usuario_own
  ON gerador_revisao.simulados_usuario;
CREATE POLICY simulados_usuario_own
  ON gerador_revisao.simulados_usuario
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
