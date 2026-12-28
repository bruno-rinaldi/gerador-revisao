-- P05 — Notas de corte editáveis por banca e especialidade (individual por usuário)
-- Schema exclusivo: gerador_revisao (RLS já ativo em config_estudo_usuario: auth.uid() = user_id)

ALTER TABLE gerador_revisao.config_estudo_usuario
  ADD COLUMN IF NOT EXISTS notas_corte_custom jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN gerador_revisao.config_estudo_usuario.notas_corte_custom IS
  'Overrides individuais de nota de corte no formato {"Especialidade::BANCA": {"primeiraFasePct": 78.5, "notaFinalPct": 84.0, "observacao": "HC-UFMG"}}.';
