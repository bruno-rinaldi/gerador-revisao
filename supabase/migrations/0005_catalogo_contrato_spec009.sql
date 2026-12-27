-- =============================================================================
-- Migration 0005: Suporte ao Contrato 3 (SPEC-009 — Catálogo Canônico / Trilha)
-- Adiciona `subtema_secundario`, `aliases`, `ativo` e `updated_at` em
-- `gerador_revisao.subtemas_catalogo`, preservando 100% do histórico existente.
-- Regra inviolável: ZERO objetos criados no schema `public`.
-- =============================================================================

ALTER TABLE gerador_revisao.subtemas_catalogo
  ADD COLUMN IF NOT EXISTS subtema_secundario text,
  ADD COLUMN IF NOT EXISTS aliases text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS ativo boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_subtemas_ativo_ordem
  ON gerador_revisao.subtemas_catalogo (ativo, ordem_pedagogica);

DROP TRIGGER IF EXISTS trg_subtemas_catalogo_updated_at
  ON gerador_revisao.subtemas_catalogo;
CREATE TRIGGER trg_subtemas_catalogo_updated_at
  BEFORE UPDATE ON gerador_revisao.subtemas_catalogo
  FOR EACH ROW EXECUTE FUNCTION gerador_revisao.set_updated_at();
