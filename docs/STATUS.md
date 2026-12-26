# Status do Projeto — Gerador de Revisão

> **Última atualização:** 2026-12-26
> **Estágio atual:** **Estágio 3 Concluído** — Núcleo puro em `src/lib/` (Parsers JSON/CSV, 202 subtemas da Trilha ENARE + seed SQL `0002`, árvore dinâmica das 6 Grandes Áreas e motor do algoritmo `SPEC-007`) 100% coberto por TDD. Próximo: **Estágio 4 (`collector/` Tampermonkey + `pdf-extractor/` Python)** ou **Estágio 5 (UI completa)**.

## 1. Concluído
- [x] **Estágio 0:** Infraestrutura de controle Antigravity (`.agents/`), `GEMINI.md`, `.gitignore`, GitHub (`bruno-rinaldi/gerador-revisao`), ADRs (`0001`..`0004`) e estrutura minimalista de pastas (`src/`, `supabase/`, `collector/`, `pdf-extractor/`, `tests/`).
- [x] **Estágio 1:** `SPEC-004..008` aprovadas e migration `supabase/migrations/0001_schema_gerador_revisao.sql` pronta (8 tabelas no schema `gerador_revisao` + RLS).
- [x] **Estágio 2:** Bootstrap Next.js (App Router) + TypeScript + Tailwind CSS v4 + Vitest + Playwright + `.env.example` (server-only), cliente Supabase 100% server-only (`src/lib/supabase/server.ts` e `admin.ts`), middleware de sessão `HttpOnly`, fluxo `/login`, `/auth/confirm`, `/definir-senha`, gestão de usuários `/admin/usuarios` (convidar + excluir) e App Shell estilo Google Apps.
- [x] **Estágio 3:** Núcleo puro em TDD (`28 testes Vitest` verdes):
  - `src/lib/parsers/respostas-json.ts` (`SPEC-005` — envelope `v1.0` + legado `v2.7-rt` + merge sem regressão + filtro `"mel"`)
  - `src/lib/parsers/provas-csv.ts` (`SPEC-006` — delimitador `;`/`,`, UTF-8 BOM, aspas escapadas, chave determinística e prévia)
  - `src/lib/catalogo-subtemas.ts` + `supabase/migrations/0002_seed_subtemas_catalogo.sql` (202 subtemas teóricos da Trilha ENARE em 3 níveis)
  - `src/lib/areas.ts` (6 Grandes Áreas fixas na raiz, GO unificado, Outros com 4 itens, árvore dinâmica pelo `tema_path` e vinculação automática ao catálogo)
  - `src/lib/algoritmo.ts` (`SPEC-007` — $D_{\text{eff}}$ ponderado por dificuldade/chute, incidência ponderada pelas provas-alvo, trava `em_dia`, Score `45/35/20`, sugestão de divisão e fila anti-bola de neve)

## 2. Roadmap de Estágios (Com Controle e Aprovação por Etapa)
- **Estágio 1:** ~~Especificações, Contratos, Algoritmo e Modelo de Dados~~ *(Concluído)*
- **Estágio 2:** ~~Bootstrap técnico + Auth Server-Only + Tela Admin + Shell Google Apps~~ *(Concluído)*
- **Estágio 3:** ~~Núcleo puro em TDD (`src/lib/`) + Seed SQL dos 202 subtemas~~ *(Concluído)*
- **Estágio 4 (Próximo):** Implementação isolada e validação de `collector/` (Tampermonkey) e `pdf-extractor/` (Python corrigido dos 5 bugs).
- **Estágio 5:** Interface Web completa (Google Apps Workspace: Importar, Hoje, 6 Grandes Áreas, Estatísticas, Agenda & Regras de Bolso) + E2E Playwright + Produção Vercel.

## 3. Lembretes Operacionais
- **Antes do `npm install` (Estágio 2):** confirmar exclusão de `node_modules/` e `.next/` na sincronização em nuvem de `Central_Principal`.
- **Privacidade / Git:** `resources/*.pdf`, `resources/*.csv` e `resources/*.json` permanecem ignorados no `.gitignore`.
- **Schema Supabase:** `gerador_revisao` — zero objetos em `public`, acesso 100% server-only.
