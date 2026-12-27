-- =============================================================================
-- Migration 0003: Token Pessoal do Coletor (hash SHA-256) em perfis
-- Referência: ADR-0005 / SPEC-005 / SPEC-008
-- Regra inviolável: ZERO objetos criados no schema `public`.
-- =============================================================================

ALTER TABLE gerador_revisao.perfis
  ADD COLUMN IF NOT EXISTS collector_token_hash text UNIQUE,
  ADD COLUMN IF NOT EXISTS collector_token_updated_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_perfis_collector_token_hash
  ON gerador_revisao.perfis (collector_token_hash)
  WHERE collector_token_hash IS NOT NULL;
