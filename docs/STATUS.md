# Status do Projeto — Gerador de Revisão

> **Última atualização:** 2026-12-26
> **Estágio atual:** **Estágio 1 Concluído** — Pronto para iniciar o **Estágio 2 (Bootstrap Next.js + Tailwind + Vitest + Playwright + Supabase)** assim que `node_modules/` e `.next/` estiverem excluídos da nuvem.

## 1. Concluído
- [x] **Estágio 0:** Infraestrutura de controle Antigravity (`.agents/`), `GEMINI.md`, `.gitignore`, GitHub (`bruno-rinaldi/gerador-revisao`), ADRs (`0001`..`0004`) e estrutura minimalista de pastas (`src/`, `supabase/`, `collector/`, `pdf-extractor/`, `tests/`).
- [x] **Estágio 1.1 Aprovado:** `SPEC-004` (System Design / Google Apps / Supabase oculto), `SPEC-005` (Contrato JSON) e `SPEC-006` (Contrato CSV + `pdf-extractor/`).
- [x] **Estágio 1.2 Aprovado:** `SPEC-007` (Algoritmo por 202 subtemas da coluna `Tarefa` da `TRILHA ENARE`, pesos `45% Incidência / 35% Fraqueza / 20% Atraso`, trava `Em dia` e sugestão automática de divisão Revisão × Estudo Novo).
- [x] **Estágio 1.3 Aprovado:** `SPEC-008` (8 tabelas no schema `gerador_revisao` + RLS) e migration SQL criada em `supabase/migrations/0001_schema_gerador_revisao.sql`.

## 2. Roadmap de Estágios (Com Controle e Aprovação por Etapa)
- **Estágio 1:** ~~Especificações, Contratos, Algoritmo e Modelo de Dados~~ *(100% Concluído)*
- **Estágio 2 (Próximo — após excluir `node_modules/` e `.next/` da nuvem):** Bootstrap técnico (Next.js App Router + Tailwind + Vitest + Playwright + `.env.example` + cliente Supabase server-only + Auth `/login`, `/auth/confirm`, `/definir-senha` e `/admin/usuarios`) + aplicar `0001_schema_gerador_revisao.sql` no Supabase + conectar Vercel.
- **Estágio 3:** Implementação em TDD dos parsers (`JSON` e `CSV`), catálogo dos 202 subtemas e núcleo do algoritmo em `src/lib/`.
- **Estágio 4:** Implementação isolada e validação de `collector/` (Tampermonkey) e `pdf-extractor/` (Python).
- **Estágio 5:** Interface Web (Google Apps Workspace) + E2E Playwright + Produção Vercel.

## 3. Lembretes Operacionais
- **Antes do `npm install` (Estágio 2):** confirmar exclusão de `node_modules/` e `.next/` na sincronização em nuvem de `Central_Principal`.
- **Privacidade / Git:** `resources/*.pdf`, `resources/*.csv` e `resources/*.json` permanecem ignorados no `.gitignore`.
- **Schema Supabase:** `gerador_revisao` — zero objetos em `public`, acesso 100% server-only.
