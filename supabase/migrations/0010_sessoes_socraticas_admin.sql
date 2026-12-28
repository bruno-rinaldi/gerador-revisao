-- P19 — Sessões do Preceptor Socrático nativo via API do Gemini (exclusivo Admin)
-- Alimenta automaticamente P13 (reincidência / +48h-+72h) e P14 (ROI Antes x Depois)
-- Schema exclusivo: gerador_revisao

CREATE TABLE IF NOT EXISTS gerador_revisao.sessoes_socraticas_usuario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subtema_id uuid REFERENCES gerador_revisao.subtemas_catalogo(id) ON DELETE SET NULL,
  subtema_slug text NOT NULL,
  subtema_nome text NOT NULL,
  grande_area text NOT NULL,
  tema_central text,
  caminhos_erros text[] NOT NULL DEFAULT '{}'::text[],
  motivo_dominante text,
  teve_travamento boolean NOT NULL DEFAULT false,
  turnos_realizados integer NOT NULL DEFAULT 0 CHECK (turnos_realizados >= 0 AND turnos_realizados <= 20),
  resumo_pontos_cegos text,
  regra_de_bolso text,
  divergencias_brasil_intl text,
  fontes_verificadas jsonb NOT NULL DEFAULT '[]'::jsonb,
  mensagens jsonb NOT NULL DEFAULT '[]'::jsonb,
  salvou_em_regras boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessoes_socraticas_user_data
  ON gerador_revisao.sessoes_socraticas_usuario (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sessoes_socraticas_user_subtema
  ON gerador_revisao.sessoes_socraticas_usuario (user_id, subtema_slug);

ALTER TABLE gerador_revisao.sessoes_socraticas_usuario ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sessoes_socraticas_admin_own_all
  ON gerador_revisao.sessoes_socraticas_usuario;

CREATE POLICY sessoes_socraticas_admin_own_all
  ON gerador_revisao.sessoes_socraticas_usuario
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id AND gerador_revisao.is_admin())
  WITH CHECK (auth.uid() = user_id AND gerador_revisao.is_admin());

REVOKE ALL ON TABLE gerador_revisao.sessoes_socraticas_usuario FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE gerador_revisao.sessoes_socraticas_usuario TO authenticated;
GRANT ALL ON TABLE gerador_revisao.sessoes_socraticas_usuario TO service_role;
