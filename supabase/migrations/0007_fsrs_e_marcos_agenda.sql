-- =============================================================================
-- Migration 0007: Motor FSRS (S, D) e Marcos/Parâmetros de Rotina (Etapa B)
-- Referência: SPEC-007 Seção 8 (2026-12-27)
-- Regra inviolável: ZERO objetos criados no schema `public`.
-- =============================================================================

ALTER TABLE gerador_revisao.progresso_subtema_usuario
  ADD COLUMN IF NOT EXISTS estabilidade_dias numeric(6, 2) NOT NULL DEFAULT 1.0
    CHECK (estabilidade_dias >= 0.5),
  ADD COLUMN IF NOT EXISTS dificuldade_fsrs numeric(4, 2) NOT NULL DEFAULT 5.0
    CHECK (dificuldade_fsrs BETWEEN 1.0 AND 10.0);

ALTER TABLE gerador_revisao.config_estudo_usuario
  ADD COLUMN IF NOT EXISTS minutos_por_bloco smallint NOT NULL DEFAULT 45
    CHECK (minutos_por_bloco IN (30, 45, 50)),
  ADD COLUMN IF NOT EXISTS meta_questoes_dia smallint NOT NULL DEFAULT 50
    CHECK (meta_questoes_dia BETWEEN 10 AND 300),
  ADD COLUMN IF NOT EXISTS data_inicio_preparacao date,
  ADD COLUMN IF NOT EXISTS data_limite_materia_nova date,
  ADD COLUMN IF NOT EXISTS descanso_progressivo boolean NOT NULL DEFAULT true;
