# SPEC-008 — Modelo de Dados e Segurança RLS (`schema gerador_revisao`)

- **ID:** `SPEC-008`
- **Data:** `2026-12-26`
- **Status:** `Aprovada`
- **Relacionado a:** `RF01..RF07`, `RNF02`, `ADR-0003`, `ADR-0004`, `SPEC-005`, `SPEC-006`, `SPEC-007`
- **Migration correspondente:** [0001_schema_gerador_revisao.sql](../../supabase/migrations/0001_schema_gerador_revisao.sql)

---

## 1. Regras Invioláveis de Banco de Dados

1. **Isolamento total de schema:** todos os objetos (tabelas, índices, funções, triggers e policies) existem **exclusivamente** no schema `gerador_revisao`. **Zero** objetos em `public`.
2. **Acesso 100% Server-Only:** nenhuma tabela é acessível por `anon`; o cliente Supabase roda apenas no servidor Next.js (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
3. **RLS obrigatório em todas as 8 tabelas:**
   - Tabelas individuais: `auth.uid() = user_id` para `SELECT/INSERT/UPDATE/DELETE` (inclusive o Admin só visualiza os próprios dados de estudo).
   - Tabelas compartilhadas (`subtemas_catalogo`, `provas_questoes`): `SELECT` para `authenticated`; escrita apenas quando `gerador_revisao.is_admin()` for verdadeiro.
   - Tabela `perfis`: `SELECT` apenas da própria linha (`auth.uid() = user_id`); criação/exclusão feita exclusivamente pelo servidor Next.js via `service_role` (impede auto-promoção para `admin`).
4. **Exclusão limpa de usuário:** todas as FKs para `auth.users(id)` possuem `ON DELETE CASCADE` — quando o Admin exclui um usuário na tela `/admin/usuarios`, todos os dados individuais dele são removidos automaticamente.

---

## 2. Resumo das 8 Tabelas (`gerador_revisao.*`)

### A. Acesso e Base Compartilhada (3 tabelas)

1. **`gerador_revisao.perfis`**
   - `user_id uuid PK` (`REFERENCES auth.users(id) ON DELETE CASCADE`)
   - `email text NOT NULL UNIQUE`
   - `role text NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user'))`
   - `collector_token_hash text UNIQUE` *(hash SHA-256 do token pessoal do coletor — `ADR-0005`, migration `0003`)*
   - `collector_token_updated_at timestamptz`
   - `created_at timestamptz NOT NULL DEFAULT now()`
2. **`gerador_revisao.subtemas_catalogo`** *(202 subtemas da coluna `Tarefa` da Trilha ENARE + dinâmicos Oftalmo/Otorrino)*
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `slug text NOT NULL UNIQUE`
   - `grande_area text NOT NULL` *(uma das 6 Grandes Áreas)*
   - `especialidade text NOT NULL`
   - `bloco_tema text NOT NULL` *(agrupamento dos 53 blocos da Trilha)*
   - `subtema text NOT NULL` *(unidade do algoritmo — `SPEC-007`)*
   - `nivel_complexidade smallint NOT NULL CHECK (nivel_complexidade BETWEEN 1 AND 3)`
   - `ordem_pedagogica integer NOT NULL`
   - `dinamico boolean NOT NULL DEFAULT false`
   - `created_at timestamptz NOT NULL DEFAULT now()`
3. **`gerador_revisao.provas_questoes`** *(Base Estatística Compartilhada — `SPEC-006`)*
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `chave_unica text NOT NULL UNIQUE` *(`id_questao` ou hash determinístico)*
   - `id_questao text` *(índice para cruzamento 1:1 com `respostas_usuario`)*
   - `questao_num integer NOT NULL`, `ano integer NOT NULL`, `uf text`, `instituicao text NOT NULL`
   - `modalidade text`, `esfera text`, `nivel text`
   - `gabarito text`, `anulada boolean NOT NULL DEFAULT false`
   - `tags_estrategia text`, `trecho_enunciado text`
   - `grande_area text`, `especialidade text`, `tema_central text`, `subtema text`
   - `subtema_id uuid REFERENCES gerador_revisao.subtemas_catalogo(id) ON DELETE SET NULL`
   - `created_at`, `updated_at`

### B. Dados Individuais por Usuário (5 tabelas — RLS `auth.uid() = user_id`)

4. **`gerador_revisao.respostas_usuario`** *(Respostas JSON — `SPEC-005`)*
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
   - `source text NOT NULL DEFAULT 'estrategia-med'`
   - `id_questao text NOT NULL`, `data_resposta date NOT NULL`, `acertou boolean NOT NULL`
   - `motivo text NOT NULL CHECK (motivo IN ('acerto_consciente','nao_classificado','nao_sei','confundi','interpretacao','atencao','chute'))`
   - `grande_area text NOT NULL DEFAULT 'pendente'`, `especialidade text NOT NULL DEFAULT 'pendente'`, `tema_central text NOT NULL DEFAULT 'pendente'`, `tema text NOT NULL DEFAULT 'pendente'`
   - `tema_path text`, `topicos jsonb NOT NULL DEFAULT '[]'::jsonb`
   - `caderno_id text`, `caderno_nome text`, `ano_prova integer`
   - `dificuldade text NOT NULL DEFAULT 'desconhecida' CHECK (dificuldade IN ('facil','media','dificil','desconhecida'))`
   - `dificuldade_raw text`, `origem text NOT NULL DEFAULT 'QUESTOES'`, `data_origem text NOT NULL DEFAULT 'api'`
   - `subtema_id uuid REFERENCES gerador_revisao.subtemas_catalogo(id) ON DELETE SET NULL`
   - `created_at`, `updated_at`
   - **Idempotência:** `UNIQUE (user_id, source, id_questao, data_resposta)`
5. **`gerador_revisao.config_estudo_usuario`** *(1 linha por usuário)*
   - `user_id uuid PK REFERENCES auth.users(id) ON DELETE CASCADE`
   - `provas_alvo jsonb NOT NULL DEFAULT '[]'::jsonb` *(ex.: `[{"instituicao":"IPSEMG","peso":50,"data_prova":"2027-11-15"}]`)*
   - `modo_trilha text NOT NULL DEFAULT 'hibrido' CHECK (modo_trilha IN ('hibrido','incidencia','trilha'))`
   - `pct_revisao smallint CHECK (pct_revisao IS NULL OR (pct_revisao BETWEEN 20 AND 85))` *(`NULL` = usa sugestão automática)*
   - `agenda_fixa jsonb NOT NULL DEFAULT '{}'::jsonb` *(minutos por dia `seg..dom` + preset)*
   - `cadernos_ignorados text[] NOT NULL DEFAULT ARRAY['mel']::text[]`
   - `updated_at timestamptz NOT NULL DEFAULT now()`
6. **`gerador_revisao.progresso_subtema_usuario`** *(Memória do Algoritmo)*
   - `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
   - `subtema_id uuid NOT NULL REFERENCES gerador_revisao.subtemas_catalogo(id) ON DELETE CASCADE`
   - `status text NOT NULL DEFAULT 'nao_iniciado' CHECK (status IN ('nao_iniciado','em_andamento','concluido'))`
   - `ciclos_revisao_bons integer NOT NULL DEFAULT 0`
   - `ultima_revisao_em date`, `proxima_revisao_em date`
   - `updated_at timestamptz NOT NULL DEFAULT now()`
   - `PRIMARY KEY (user_id, subtema_id)`
7. **`gerador_revisao.agenda_itens_usuario`** *(Janela de 28 dias / Tela Hoje)*
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
   - `subtema_id uuid REFERENCES gerador_revisao.subtemas_catalogo(id) ON DELETE SET NULL`
   - `data_agendada date NOT NULL`
   - `tipo text NOT NULL CHECK (tipo IN ('revisao','estudo_novo','simulado'))`
   - `minutos_estimados integer NOT NULL DEFAULT 30 CHECK (minutos_estimados > 0)`
   - `concluido boolean NOT NULL DEFAULT false`, `concluido_em timestamptz`
   - `created_at timestamptz NOT NULL DEFAULT now()`
8. **`gerador_revisao.regras_bolso_usuario`** *(Notas rápidas — Google Keep)*
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
   - `subtema_id uuid REFERENCES gerador_revisao.subtemas_catalogo(id) ON DELETE SET NULL`
   - `id_questao text`, `grande_area text`
   - `titulo text NOT NULL`, `conteudo text NOT NULL`, `motivo_erro text`
   - `created_at`, `updated_at`
9. **`gerador_revisao.fila_ingestao_usuario`** *(Fila de lotes recebidos do coletor — `ADR-0005`, migration `0004`)*
   - `id uuid PK DEFAULT gen_random_uuid()`
   - `user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`
   - `origem text NOT NULL DEFAULT 'coletor_api' CHECK (origem IN ('coletor_api','upload_json'))`
   - `payload jsonb NOT NULL`, `total_itens integer NOT NULL DEFAULT 0`
   - `status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','processado','erro'))`
   - `resumo jsonb`, `erro_mensagem text`, `created_at`, `processed_at`
   - **RLS:** `auth.uid() = user_id` (cada usuário vê e processa apenas a própria fila; pronto para Cron futuro).

---

## 3. Critérios de Aceite

- [ ] Migration executa limpa no SQL Editor do Supabase sem criar nenhum objeto em `public`.
- [ ] `anon` não possui permissão de leitura nem escrita em nenhuma tabela de `gerador_revisao`.
- [ ] Usuário A não consegue ler/alterar registros de Usuário B em nenhuma das 5 tabelas individuais (mesmo sendo Admin).
- [ ] Usuário comum lê `subtemas_catalogo` e `provas_questoes`, mas recebe erro de permissão ao tentar inserir/alterar.
- [ ] Excluir um usuário em `auth.users` remove em cascata `perfis` e todas as suas linhas nas 5 tabelas individuais.
