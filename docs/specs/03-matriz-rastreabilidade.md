# 03 — Matriz de Rastreabilidade

| ID | Requisito | Estágio | Destino Previsto | Status Spec | Status TDD / Código |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **RF01** | Ingestão dual (JSON individual `SPEC-005` + CSV compartilhado `SPEC-006` + `collector/` + `pdf-extractor/`) | 1 / 3 / 4 | `src/lib/parsers/`, `collector/`, `pdf-extractor/` | Aprovada | Parsers + Coletor v3 + Extrator v2 + TDD (`Estágio 4`) |
| **RF02** | Multi-usuário simples por convite do Admin (login, definir/redefinir senha, excluir) + Supabase server-only oculto | 1 / 2 | `supabase/migrations/`, `src/lib/supabase/`, `src/app/(workspace)/admin/` | Aprovada (`ADR-0004`) | Implementado + TDD (`Estágio 2`) |
| **RF03** | Agrupamento exato das 6 Grandes Áreas (dinâmico via `tema_path` + 202 subtemas da Trilha ENARE) | 1.2 / 3 | `src/lib/areas.ts`, `src/lib/catalogo-subtemas.ts` | Aprovada (`SPEC-007`) | Núcleo + Seed SQL + TDD (`Estágio 3`) |
| **RF04** | Novo algoritmo de revisão (45% incid. / 35% fraqueza / 20% atraso + trava "Em dia") + Fila + Regras | 1.2 / 3 / 5 | `src/lib/algoritmo.ts`, `src/app/` | Aprovada (`SPEC-007`) | Motor puro + TDD (`Estágio 3`) |
| **RF05** | Agenda Base (complexidade + incidência) + Divisão sugerida + 28 dias sem bola de neve | 1.2 / 3 / 5 | `src/lib/algoritmo.ts`, `src/app/` | Aprovada (`SPEC-007`) | Motor puro + TDD (`Estágio 3`) |
| **RF06** | Análise & Predição (Quadrantes 65%/500q, Evolução, Provas dinâmicas CSV) | 1 / 3 / 5 | `src/lib/predicao.ts`, `src/app/` | Aprovada (`SPEC-006`/`008`) | Não iniciado |
| **RF07** | Agenda fixa (slots/presets) + `.ICS` / Google Calendar | 1 / 5 | `src/lib/calendario.ts`, `src/app/` | Aprovada (`SPEC-007`/`008`) | Não iniciado |
| **RNF01** | Next.js padrão + Minimalismo / Manutenibilidade humana | 0 / Todos | `src/app/`, `src/components/`, `src/lib/` | Aprovada (`ADR-0003`) | Estrutura pronta |
| **RNF02** | Schema `gerador_revisao` (8 tabelas + RLS) + Supabase server-only oculto | 1.3 / 2 | `supabase/migrations/0001_schema_gerador_revisao.sql` | Aprovada (`SPEC-008`) | Migration pronta |
| **RNF03** | TDD (Vitest + Playwright) + Isolamento do projeto original | 2 / Todos | `tests/unit/`, `tests/e2e/`, `tests/fixtures/` | Aprovado (`ADR-0002`) | Estrutura pronta |
| **RNF04** | Vercel Free Tier + GitHub + Windows PowerShell | 2 | Config Next.js / Vercel | Aprovado (`ADR-0002`) | Pendente Estágio 2 |
