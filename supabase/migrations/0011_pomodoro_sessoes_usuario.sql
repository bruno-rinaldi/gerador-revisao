-- P06 — Histórico de sessões do Pomodoro (45–50/18)
-- Registra ciclos de foco concluídos por dia (minutos líquidos focados, modo Questões vs Teoria)
-- Schema exclusivo: gerador_revisao (RLS individual auth.uid() = user_id)

CREATE TABLE IF NOT EXISTS gerador_revisao.pomodoro_sessoes_usuario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data_referencia date NOT NULL,
  modo text NOT NULL CHECK (modo IN ('questoes', 'teoria')),
  minutos_foco integer NOT NULL CHECK (minutos_foco >= 1 AND minutos_foco <= 180),
  gatilho_fim text NOT NULL DEFAULT 'confirmacao_manual'
    CHECK (gatilho_fim IN ('questao', 'confirmacao_manual')),
  iniciada_em timestamptz NOT NULL,
  finalizada_em timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, iniciada_em)
);

CREATE INDEX IF NOT EXISTS idx_pomodoro_sessoes_user_data
  ON gerador_revisao.pomodoro_sessoes_usuario (user_id, data_referencia DESC, finalizada_em DESC);

ALTER TABLE gerador_revisao.pomodoro_sessoes_usuario ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pomodoro_sessoes_own_all
  ON gerador_revisao.pomodoro_sessoes_usuario;

CREATE POLICY pomodoro_sessoes_own_all
  ON gerador_revisao.pomodoro_sessoes_usuario
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

REVOKE ALL ON TABLE gerador_revisao.pomodoro_sessoes_usuario FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE gerador_revisao.pomodoro_sessoes_usuario TO authenticated;
GRANT ALL ON TABLE gerador_revisao.pomodoro_sessoes_usuario TO service_role;
