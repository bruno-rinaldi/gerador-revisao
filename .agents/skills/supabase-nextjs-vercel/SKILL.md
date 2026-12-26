---
name: supabase-nextjs-vercel
description: >-
  Padrões de arquitetura minimalista para Next.js (App Router) na Vercel e Supabase
  PostgreSQL em schema dedicado (gerador_revisao), acesso 100% server-only (Supabase
  oculto dos usuários), multi-usuário por convite do Admin e RLS. Use sempre que criar
  migrations SQL, configurar clientes Supabase, rotas Next.js ou variáveis de ambiente.
---

# Supabase (Server-Only) + Next.js (App Router) + Vercel

Diretrizes práticas para manter o projeto simples, seguro, de uso amador (sem over-engineering) e compatível com a camada gratuita do Supabase e da Vercel.

## 1. Supabase 100% Oculto dos Usuários (Server-Only)

- **Nunca** instanciar cliente Supabase no navegador (`'use client'`).
- **Nunca** usar variáveis `NEXT_PUBLIC_SUPABASE_URL` ou `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Todas as variáveis do Supabase ficam **exclusivamente no servidor**:
  - `SUPABASE_URL`
  - `SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` *(usada somente nas rotas de Admin protegidas para convidar/excluir usuários)*
- Toda leitura, escrita, login, convite e redefinição de senha passa por **Server Components, Server Actions ou Route Handlers (`/api/*`)** do Next.js usando cookies `HttpOnly`.
- Links de e-mail (convite e redefinição de senha) apontam para `/auth/confirm?token_hash=...` no domínio da Vercel, sem expor `*.supabase.co`.

## 2. Isolamento de Schema (`gerador_revisao`)

Como a conta gratuita do Supabase compartilha um único banco PostgreSQL entre projetos:

- **Nunca** crie tabelas, views, enums, funções ou policies no schema `public`.
- Todo SQL em `supabase/migrations/` deve qualificar explicitamente `gerador_revisao.<objeto>`.
- Expor `gerador_revisao` em *Settings → API → Exposed schemas*, conceder privilégios apenas a `authenticated` / `service_role` (**nunca** `anon`), e configurar `{ db: { schema: 'gerador_revisao' } }`.

## 3. Multi-usuário Simples, Privacidade e RLS

- **Dados individuais (`user_id`):** respostas JSON, erros, revisões, agenda fixa, agenda 28d, cronograma 50s, regras de bolso e evolução possuem RLS `auth.uid() = user_id`. **Inclusive o Admin só vê os próprios dados de estudo** (não media terceiros).
- **Base compartilhada (CSV de provas antigas):** leitura (`SELECT`) liberada para todos os usuários autenticados; escrita (`INSERT/UPDATE/DELETE`) restrita ao Admin (`gerador_revisao.is_admin()`).
- **Gestão de usuários (Admin):** cadastro público desativado; apenas duas ações na tela de Admin — **convidar por e-mail** (`inviteUserByEmail`) e **excluir usuário** (`deleteUser`, impedindo auto-exclusão).
- **Zero over-engineering:** sem RBAC complexo, sem auditoria corporativa, sem bibliotecas extras de auth ou e-mail.

## 4. Next.js Minimalista e Free Tier Vercel

- Estrutura padrão: `src/app/`, `src/components/`, `src/lib/`.
- Manter `.env.example` atualizado apenas com nomes de variáveis (sem valores reais).
