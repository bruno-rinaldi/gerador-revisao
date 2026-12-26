# 02 — Requisitos Não Funcionais (RNF)

> **Status:** Aprovado (`ADR-0002` e `ADR-0003`)

---

## RNF01 — Minimalismo e Manutenibilidade Humana (Zero Over-Engineering)

- Estrutura padrão do **Next.js (App Router)**: `src/app/`, `src/components/`, `src/lib/`.
- Evitar abstrações prematuras, camadas artificiais e dependências desnecessárias.
- Código pequeno, legível e direto, priorizando manutenção simples por um humano.

---

## RNF02 — Isolamento de Schema, Privacidade e Supabase Oculto (`ADR-0004`)

- **Supabase 100% server-only (oculto dos usuários):** nenhum usuário (exceto o Admin/dono da conta) conhece ou acessa o Supabase diretamente. Proibido `NEXT_PUBLIC_SUPABASE_*` no frontend; sessão trafega apenas por cookies `HttpOnly` no domínio da Vercel; links de e-mail apontam para `/auth/confirm` no próprio app.
- **Schema dedicado:** todos os objetos SQL pertencem exclusivamente ao schema **`gerador_revisao`**; **nunca** criar tabelas, views ou funções em `public`.
- **RLS obrigatório e multi-usuário simples:**
  - Tabelas individuais (respostas, revisões, agenda, cronograma, regras de bolso, evolução): `auth.uid() = user_id` (inclusive o Admin enxerga apenas os próprios dados).
  - Base compartilhada de provas antigas (CSV): leitura para `authenticated`, escrita restrita ao Admin (`gerador_revisao.is_admin()`).
  - Sem acesso para `anon`; sem controles corporativos desnecessários (uso simples/amador).
- **Segredos:** `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` exclusivamente em `.env.local` (ignorado no Git) e Environment Variables da Vercel.

---

## RNF03 — Qualidade Orientada a TDD

- Regras de negócio, parsers (`.csv`, `.pdf`, `.json`, `.md`), algoritmo de revisão e contrato do coletor desenvolvidos com **TDD (Vitest)**.
- Fluxos críticos de interface cobertos por testes E2E enxutos (**Playwright**).
- Validação com massas de teste independentes em `tests/fixtures/` — **nunca** acessar o projeto original.

---

## RNF04 — Compatibilidade Vercel Free Tier e Ambiente Windows

- Deploy direto via integração **GitHub → Vercel** sem infra adicional.
- Comandos e scripts compatíveis com **Windows PowerShell**.
- Cuidado com sincronização em nuvem de `Central_Principal`: `node_modules/` e `.next/` devem ficar excluídos da sincronização.
