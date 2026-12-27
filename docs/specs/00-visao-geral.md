# 00 — Visão Geral da Especificação (Gerador de Revisão)

> **Referência histórica:** [requisitos-iniciais.md](../../resources/requisitos-iniciais.md) *(somente consulta de necessidades — projeto 100% independente)*
> **Status:** **Estágio 1 Concluído** (`ADR-0001..0004`, `SPEC-004..008` e migration `0001_schema_gerador_revisao.sql` **Aprovadas**) — pronto para o Estágio 2 (Bootstrap Next.js + TDD + Supabase).

## 1. Propósito do Sistema

O **Gerador de Revisão** é uma aplicação web minimalista (estilo Google Apps) voltada ao planejamento, revisão espaçada e análise de desempenho para provas de **Residência Médica**, construída do zero com **Spec-Driven Development**, **Contract-First** e **TDD**.

## 2. Estrutura do Repositório

| Pasta | Papel |
| :--- | :--- |
| `src/app/` | Páginas, layouts e Route Handlers (`/api`) do Next.js (App Router) |
| `src/components/` | Componentes React reutilizáveis (Tailwind CSS — estilo Google Apps) |
| `src/lib/` | Funções puras e utilitários diretos (Supabase, algoritmo, parsers JSON/CSV, 6 áreas, agenda) |
| `supabase/migrations/` | Migrations SQL versionadas exclusivamente no schema `gerador_revisao` |
| `collector/` | Pacote isolado do Userscript Tampermonkey (Chrome) — exporta JSON (`SPEC-005`) |
| `pdf-extractor/` | Pacote isolado em Python — converte PDFs grandes (até 26+ MB) em CSV leve (`SPEC-006`) |
| `tests/` | Suíte TDD (`unit/`, `e2e/` e `fixtures/` independentes) |
| `docs/` | Especificações vivas, ADRs, `STATUS.md` e `CHANGELOG.md` |

## 3. Índice de Especificações

- [01 — Requisitos Funcionais](./01-requisitos-funcionais.md)
- [02 — Requisitos Não Funcionais](./02-requisitos-nao-funcionais.md)
- [03 — Matriz de Rastreabilidade](./03-matriz-rastreabilidade.md)
- [04 — System Design & Design System (Google Apps)](./04-system-design-e-design-system.md)
- [05 — Contrato 1: JSON de Respostas do Estudante (`collector/` → App)](./05-contrato-json-respostas.md)
- [06 — Contrato 2: Provas Antigas (`pdf-extractor/` → CSV Classificado → App)](./06-contrato-provas-pdf.md)
- [07 — Algoritmo de Revisão, Agenda Base e Catálogo de Subtemas](./07-algoritmo-revisao-e-agenda.md)
- [08 — Modelo de Dados e Segurança RLS (`schema gerador_revisao`)](./08-modelo-dados-supabase.md)
- [09 — Contrato 3: Catálogo Canônico de Subtemas / Trilha (`SPEC-009`)](./09-contrato-catalogo-trilha.md)
- [Template para Novas Specs](./TEMPLATE-SPEC.md)
