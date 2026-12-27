# Status do Projeto — Gerador de Revisão

> **Última atualização:** 2026-12-26
> **Estágio atual:** **Estágio 4 Concluído** — Módulos isolados `collector/` (Tampermonkey `v4.0.1`), `pdf-extractor/` (Python `v2.0`), API `POST /api/coletor/respostas` (`202 Accepted`) e **fila individual de ingestão (`fila_ingestao_usuario`) com processamento manual por botão** implementados e validados. Próximo: **Estágio 5 (Interface Web completa Google Apps + E2E + Produção Vercel em `https://gerador-revisao.vercel.app`)**.

## 1. Concluído
- [x] **Estágio 0:** Infraestrutura de controle Antigravity (`.agents/`), `GEMINI.md`, `.gitignore`, GitHub (`bruno-rinaldi/gerador-revisao`), ADRs (`0001`..`0005`) e estrutura minimalista de pastas.
- [x] **Estágio 1:** `SPEC-004..008` aprovadas e migration `0001_schema_gerador_revisao.sql` pronta (8 tabelas base + RLS).
- [x] **Estágio 2:** Bootstrap Next.js + Tailwind v4 + Vitest + Playwright + Auth Server-Only (`/login`, `/auth/confirm`, `/definir-senha`, `/admin/usuarios`) + Shell Google Apps.
- [x] **Estágio 3:** Núcleo puro em TDD (`src/lib/`): parsers JSON/CSV, catálogo dos 202 subtemas + migration seed `0002`, árvore dinâmica das 6 Grandes Áreas e motor do algoritmo (`SPEC-007`).
- [x] **Estágio 4:** Módulos auxiliares, API de coleta em fila e extrator Python validados (`ADR-0005`):
  - Migrations `0003_collector_token.sql` (`collector_token_hash` SHA-256 `UNIQUE` em `perfis`) e `0004_fila_ingestao_usuario.sql` (`fila_ingestao_usuario` com RLS `auth.uid() = user_id` e índice para futuro Cron).
  - `src/lib/collector-token.ts`, `src/lib/importar-respostas-service.ts`, `src/lib/fila-ingestao-service.ts`, endpoint `POST /api/coletor/respostas` (`202 Accepted` na fila com isolamento estrito multi-usuário/multi-máquina) e `QueueProcessCard` (botão **Processar minha fila** em `/` e `/importar`).
  - Domínios oficiais configurados em `src/lib/env.ts` e `collector/medtracker-collector.user.js` (`v4.0.1`, `@connect localhost` e `@connect gerador-revisao.vercel.app`, presets `Produção (Vercel)` e `Local (localhost)`, `GM_xmlhttpRequest` exclusivo sem fallback `fetch`).
  - `pdf-extractor/extrair_provas.py` (`v2.0`, 5 bugs corrigidos, 800/800 validado em `ipsemg.pdf`, cabeçalho `SPEC-006 v1.0`) + `pdf-extractor/test_extrair_provas.py`.
  - Comando local exclusivo de console `npm run admin:senha` (`scripts/definir-senha-admin.mjs` + `scripts/lib/admin-password-core.mjs`) para criar/recriar a senha do Admin (`bru.rin@gmail.com`) direto no banco (Supabase Auth + `role = 'admin'` em `gerador_revisao.perfis`), sem armazenar senhas no repositório.

## 2. Roadmap de Estágios (Com Controle e Aprovação por Etapa)
- **Estágio 1:** ~~Especificações, Contratos, Algoritmo e Modelo de Dados~~ *(Concluído)*
- **Estágio 2:** ~~Bootstrap técnico + Auth Server-Only + Tela Admin + Shell Google Apps~~ *(Concluído)*
- **Estágio 3:** ~~Núcleo puro em TDD (`src/lib/`) + Seed SQL dos 202 subtemas~~ *(Concluído)*
- **Estágio 4:** ~~Módulos isolados `collector/` (Tampermonkey) e `pdf-extractor/` (Python)~~ *(Concluído)*
- **Estágio 5 (Próximo):** Interface Web completa (Google Apps Workspace: Importar JSON/CSV com prévia e gravação no Supabase, Hoje, 6 Grandes Áreas, Estatísticas & Provas, Agenda & Cronograma e Regras de Bolso) + E2E Playwright + Produção Vercel.

## 3. Lembretes Operacionais
- **Antes do `npm install` (Estágio 2):** confirmar exclusão de `node_modules/` e `.next/` na sincronização em nuvem de `Central_Principal`.
- **Privacidade / Git:** `resources/*.pdf`, `resources/*.csv` e `resources/*.json` permanecem ignorados no `.gitignore`.
- **Schema Supabase:** `gerador_revisao` — zero objetos em `public`, acesso 100% server-only.
