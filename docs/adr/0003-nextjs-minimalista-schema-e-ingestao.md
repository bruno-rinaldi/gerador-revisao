# ADR-0003 — Stack Next.js Minimalista, Schema `gerador_revisao` e Ingestão Dual

- **Data:** `2026-12-26`
- **Status:** `Aceita`
- **Contexto / Specs:** Complementa `ADR-0002` definindo a estrutura de código, o isolamento de banco no Supabase Free Tier e o modelo de ingestão.

## 1. Contexto
Precisamos de uma arquitetura web moderna na Vercel + Supabase Free Tier que seja **minimalista, sem over-engineering e fácil de manter por um humano**, suportando ingestão de múltiplas fontes e isolamento completo de dados no banco único da conta gratuita do Supabase.

## 2. Decisão
1. **Estrutura padrão Next.js (App Router) + Minimalismo:**
   - Usar **Next.js (App Router) + TypeScript + Tailwind CSS** com layout padrão (`src/app/`, `src/components/`, `src/lib/`), sem camadas artificiais (`domain/application/infrastructure` ou frameworks de monorepo).
   - Lógica de negócio e parsers ficam em funções puras e diretas em `src/lib/`, testadas em **TDD** com **Vitest** (+ **Playwright** para fluxos E2E essenciais).
2. **Isolamento de Schema no Supabase (`gerador_revisao`) + Auth/RLS Single-User:**
   - Todos os objetos PostgreSQL (tabelas, views, enums, funções, policies) pertencem exclusivamente ao schema **`gerador_revisao`** — **nunca** tocar em `public`.
   - *(Nota técnica: o nome solicitado `gerador-revisao` foi normalizado para `gerador_revisao` em snake_case para evitar aspas duplas obrigatórias em todo SQL e atritos no PostgREST/CLI do Supabase.)*
   - Acesso single-user protegido por **Supabase Auth + RLS** (`auth.uid() = user_id`), sem acesso para `anon`.
3. **Ingestão Dual Desacoplada:**
   - **Frente 1 (App Web):** importação de arquivos `.csv`, `.pdf`, `.json` e `.md` exportados por outras interfaces.
   - **Frente 2 (Coletor Isolado em `collector/`):** userscript **Tampermonkey** (Chrome) com vida própria, que interage com a página de terceiro e exporta um `.json` padronizado para importação no app.
4. **Governança por Estágios:**
   - Cada bloco funcional e técnico (schema, ingestão, coletor, algoritmo de revisão, análise/predição e agenda) será especificado, discutido e aprovado antes da implementação.

## 3. Consequências
- **Positivas:** deploy direto na Vercel sem configuração complexa, banco isolado convivendo com outros projetos na mesma conta Supabase Free Tier, manutenção humana simples e alta confiabilidade via TDD.
- **Trade-offs / Cuidados:** `node_modules/` e `.next/` devem ser excluídos da sincronização em nuvem da pasta `Central_Principal` antes do `npm install`.
