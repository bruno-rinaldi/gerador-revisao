-- =============================================================================
-- Migration 0001: Schema dedicado `gerador_revisao` (8 tabelas + RLS)
-- Referência: SPEC-008 / ADR-0003 / ADR-0004
-- Regra inviolável: ZERO objetos criados no schema `public`.
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS gerador_revisao;

-- Bloqueia completamente acesso anônimo; libera uso do schema apenas a usuários autenticados e service_role
REVOKE ALL ON SCHEMA gerador_revisao FROM PUBLIC;
REVOKE ALL ON SCHEMA gerador_revisao FROM anon;
GRANT USAGE ON SCHEMA gerador_revisao TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Função utilitária de updated_at (no próprio schema gerador_revisao)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION gerador_revisao.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. perfis (controle mínimo de papel: 'admin' | 'user')
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gerador_revisao.perfis (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email      text NOT NULL UNIQUE,
  role       text NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Helper RLS para checar se o usuário autenticado é Admin
CREATE OR REPLACE FUNCTION gerador_revisao.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = gerador_revisao, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM gerador_revisao.perfis
    WHERE user_id = auth.uid()
      AND role = 'admin'
  );
$$;

-- -----------------------------------------------------------------------------
-- 2. subtemas_catalogo (compartilhado — 202 subtemas da Trilha ENARE + dinâmicos)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gerador_revisao.subtemas_catalogo (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug               text NOT NULL UNIQUE,
  grande_area        text NOT NULL,
  especialidade      text NOT NULL,
  bloco_tema         text NOT NULL,
  subtema            text NOT NULL,
  nivel_complexidade smallint NOT NULL CHECK (nivel_complexidade BETWEEN 1 AND 3),
  ordem_pedagogica   integer NOT NULL,
  dinamico           boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subtemas_grande_area
  ON gerador_revisao.subtemas_catalogo (grande_area, ordem_pedagogica);

-- -----------------------------------------------------------------------------
-- 3. provas_questoes (compartilhado — Base Estatística CSV / SPEC-006)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gerador_revisao.provas_questoes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave_unica      text NOT NULL UNIQUE,
  id_questao       text,
  questao_num      integer NOT NULL,
  ano              integer NOT NULL CHECK (ano BETWEEN 1990 AND 2035),
  uf               text,
  instituicao      text NOT NULL,
  modalidade       text,
  esfera           text,
  nivel            text,
  gabarito         text,
  anulada          boolean NOT NULL DEFAULT false,
  tags_estrategia  text,
  trecho_enunciado text,
  grande_area      text,
  especialidade    text,
  tema_central     text,
  subtema          text,
  subtema_id       uuid REFERENCES gerador_revisao.subtemas_catalogo(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_provas_questoes_id_questao
  ON gerador_revisao.provas_questoes (id_questao) WHERE id_questao IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_provas_questoes_instituicao_ano
  ON gerador_revisao.provas_questoes (instituicao, ano);
CREATE INDEX IF NOT EXISTS idx_provas_questoes_subtema_id
  ON gerador_revisao.provas_questoes (subtema_id) WHERE subtema_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_provas_questoes_updated_at ON gerador_revisao.provas_questoes;
CREATE TRIGGER trg_provas_questoes_updated_at
  BEFORE UPDATE ON gerador_revisao.provas_questoes
  FOR EACH ROW EXECUTE FUNCTION gerador_revisao.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. respostas_usuario (individual — JSON de respostas / SPEC-005)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gerador_revisao.respostas_usuario (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source          text NOT NULL DEFAULT 'estrategia-med',
  id_questao      text NOT NULL,
  data_resposta   date NOT NULL CHECK (data_resposta >= DATE '2020-01-01'),
  acertou         boolean NOT NULL,
  motivo          text NOT NULL CHECK (
                    motivo IN (
                      'acerto_consciente',
                      'nao_classificado',
                      'nao_sei',
                      'confundi',
                      'interpretacao',
                      'atencao',
                      'chute'
                    )
                  ),
  grande_area     text NOT NULL DEFAULT 'pendente',
  especialidade   text NOT NULL DEFAULT 'pendente',
  tema_central    text NOT NULL DEFAULT 'pendente',
  tema            text NOT NULL DEFAULT 'pendente',
  tema_path       text,
  topicos         jsonb NOT NULL DEFAULT '[]'::jsonb,
  caderno_id      text,
  caderno_nome    text,
  ano_prova       integer CHECK (ano_prova IS NULL OR (ano_prova BETWEEN 1990 AND 2035)),
  dificuldade     text NOT NULL DEFAULT 'desconhecida' CHECK (
                    dificuldade IN ('facil', 'media', 'dificil', 'desconhecida')
                  ),
  dificuldade_raw text,
  origem          text NOT NULL DEFAULT 'QUESTOES',
  data_origem     text NOT NULL DEFAULT 'api',
  subtema_id      uuid REFERENCES gerador_revisao.subtemas_catalogo(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_respostas_usuario_tentativa UNIQUE (user_id, source, id_questao, data_resposta)
);

CREATE INDEX IF NOT EXISTS idx_respostas_usuario_user_data
  ON gerador_revisao.respostas_usuario (user_id, data_resposta DESC);
CREATE INDEX IF NOT EXISTS idx_respostas_usuario_user_subtema
  ON gerador_revisao.respostas_usuario (user_id, subtema_id) WHERE subtema_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_respostas_usuario_id_questao
  ON gerador_revisao.respostas_usuario (user_id, id_questao);

DROP TRIGGER IF EXISTS trg_respostas_usuario_updated_at ON gerador_revisao.respostas_usuario;
CREATE TRIGGER trg_respostas_usuario_updated_at
  BEFORE UPDATE ON gerador_revisao.respostas_usuario
  FOR EACH ROW EXECUTE FUNCTION gerador_revisao.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. config_estudo_usuario (individual — provas-alvo, modo, % revisão, agenda fixa)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gerador_revisao.config_estudo_usuario (
  user_id            uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  provas_alvo        jsonb NOT NULL DEFAULT '[]'::jsonb,
  modo_trilha        text NOT NULL DEFAULT 'hibrido' CHECK (modo_trilha IN ('hibrido', 'incidencia', 'trilha')),
  pct_revisao        smallint CHECK (pct_revisao IS NULL OR (pct_revisao BETWEEN 20 AND 85)),
  agenda_fixa        jsonb NOT NULL DEFAULT '{}'::jsonb,
  cadernos_ignorados text[] NOT NULL DEFAULT ARRAY['mel']::text[],
  updated_at         timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_config_estudo_updated_at ON gerador_revisao.config_estudo_usuario;
CREATE TRIGGER trg_config_estudo_updated_at
  BEFORE UPDATE ON gerador_revisao.config_estudo_usuario
  FOR EACH ROW EXECUTE FUNCTION gerador_revisao.set_updated_at();

-- -----------------------------------------------------------------------------
-- 6. progresso_subtema_usuario (individual — memória do algoritmo por subtema)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gerador_revisao.progresso_subtema_usuario (
  user_id             uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subtema_id          uuid NOT NULL REFERENCES gerador_revisao.subtemas_catalogo(id) ON DELETE CASCADE,
  status              text NOT NULL DEFAULT 'nao_iniciado' CHECK (status IN ('nao_iniciado', 'em_andamento', 'concluido')),
  ciclos_revisao_bons integer NOT NULL DEFAULT 0 CHECK (ciclos_revisao_bons >= 0),
  ultima_revisao_em   date,
  proxima_revisao_em  date,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, subtema_id)
);

CREATE INDEX IF NOT EXISTS idx_progresso_subtema_proxima
  ON gerador_revisao.progresso_subtema_usuario (user_id, proxima_revisao_em);

DROP TRIGGER IF EXISTS trg_progresso_subtema_updated_at ON gerador_revisao.progresso_subtema_usuario;
CREATE TRIGGER trg_progresso_subtema_updated_at
  BEFORE UPDATE ON gerador_revisao.progresso_subtema_usuario
  FOR EACH ROW EXECUTE FUNCTION gerador_revisao.set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. agenda_itens_usuario (individual — janela de 28 dias e fila Hoje)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gerador_revisao.agenda_itens_usuario (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subtema_id        uuid REFERENCES gerador_revisao.subtemas_catalogo(id) ON DELETE SET NULL,
  data_agendada     date NOT NULL,
  tipo              text NOT NULL CHECK (tipo IN ('revisao', 'estudo_novo', 'simulado')),
  minutos_estimados integer NOT NULL DEFAULT 30 CHECK (minutos_estimados > 0),
  concluido         boolean NOT NULL DEFAULT false,
  concluido_em      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agenda_itens_user_data
  ON gerador_revisao.agenda_itens_usuario (user_id, data_agendada);

-- -----------------------------------------------------------------------------
-- 8. regras_bolso_usuario (individual — caderno de notas estilo Google Keep)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS gerador_revisao.regras_bolso_usuario (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subtema_id  uuid REFERENCES gerador_revisao.subtemas_catalogo(id) ON DELETE SET NULL,
  id_questao  text,
  grande_area text,
  titulo      text NOT NULL,
  conteudo    text NOT NULL,
  motivo_erro text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_regras_bolso_user
  ON gerador_revisao.regras_bolso_usuario (user_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_regras_bolso_updated_at ON gerador_revisao.regras_bolso_usuario;
CREATE TRIGGER trg_regras_bolso_updated_at
  BEFORE UPDATE ON gerador_revisao.regras_bolso_usuario
  FOR EACH ROW EXECUTE FUNCTION gerador_revisao.set_updated_at();

-- =============================================================================
-- Permissões e Row Level Security (RLS)
-- =============================================================================

-- Privilégios de tabela (RLS controla linha a linha; anon nunca tem acesso)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA gerador_revisao TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION gerador_revisao.is_admin() TO authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA gerador_revisao
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated, service_role;

-- Ativa RLS em todas as 8 tabelas
ALTER TABLE gerador_revisao.perfis                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE gerador_revisao.subtemas_catalogo         ENABLE ROW LEVEL SECURITY;
ALTER TABLE gerador_revisao.provas_questoes           ENABLE ROW LEVEL SECURITY;
ALTER TABLE gerador_revisao.respostas_usuario         ENABLE ROW LEVEL SECURITY;
ALTER TABLE gerador_revisao.config_estudo_usuario     ENABLE ROW LEVEL SECURITY;
ALTER TABLE gerador_revisao.progresso_subtema_usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE gerador_revisao.agenda_itens_usuario      ENABLE ROW LEVEL SECURITY;
ALTER TABLE gerador_revisao.regras_bolso_usuario      ENABLE ROW LEVEL SECURITY;

-- Policies: perfis (usuário lê só o próprio perfil; escrita exclusiva via service_role)
DROP POLICY IF EXISTS perfis_select_own ON gerador_revisao.perfis;
CREATE POLICY perfis_select_own ON gerador_revisao.perfis
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Policies: subtemas_catalogo (leitura global para autenticados; escrita só Admin)
DROP POLICY IF EXISTS subtemas_select_auth ON gerador_revisao.subtemas_catalogo;
CREATE POLICY subtemas_select_auth ON gerador_revisao.subtemas_catalogo
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS subtemas_write_admin ON gerador_revisao.subtemas_catalogo;
CREATE POLICY subtemas_write_admin ON gerador_revisao.subtemas_catalogo
  FOR ALL TO authenticated
  USING (gerador_revisao.is_admin())
  WITH CHECK (gerador_revisao.is_admin());

-- Policies: provas_questoes (leitura global para autenticados; escrita só Admin)
DROP POLICY IF EXISTS provas_select_auth ON gerador_revisao.provas_questoes;
CREATE POLICY provas_select_auth ON gerador_revisao.provas_questoes
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS provas_write_admin ON gerador_revisao.provas_questoes;
CREATE POLICY provas_write_admin ON gerador_revisao.provas_questoes
  FOR ALL TO authenticated
  USING (gerador_revisao.is_admin())
  WITH CHECK (gerador_revisao.is_admin());

-- Policies: 5 tabelas individuais (estritamente user_id = auth.uid(), inclusive para Admin)
DROP POLICY IF EXISTS respostas_own ON gerador_revisao.respostas_usuario;
CREATE POLICY respostas_own ON gerador_revisao.respostas_usuario
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS config_own ON gerador_revisao.config_estudo_usuario;
CREATE POLICY config_own ON gerador_revisao.config_estudo_usuario
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS progresso_own ON gerador_revisao.progresso_subtema_usuario;
CREATE POLICY progresso_own ON gerador_revisao.progresso_subtema_usuario
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS agenda_own ON gerador_revisao.agenda_itens_usuario;
CREATE POLICY agenda_own ON gerador_revisao.agenda_itens_usuario
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS regras_bolso_own ON gerador_revisao.regras_bolso_usuario;
CREATE POLICY regras_bolso_own ON gerador_revisao.regras_bolso_usuario
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
