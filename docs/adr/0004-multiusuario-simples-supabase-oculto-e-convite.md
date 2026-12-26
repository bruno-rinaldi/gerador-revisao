# ADR-0004 — Modelo Multi-usuário Simples, Supabase Oculto no Servidor e Convite pelo Admin

- **Data:** `2026-12-26`
- **Status:** `Aceita`
- **Contexto / Specs:** Atualiza `ADR-0002` e `ADR-0003` (que previam uso single-user) para o modelo multi-usuário simples de uso amador.

## 1. Contexto
O projeto atenderá múltiplos usuários (o Admin + convidados) de forma simples e amadora — sem necessidade de controles corporativos ou superdimensionamento de tecnologia — porém com **duas garantias claras**:
1. Nenhum usuário (exceto o Admin/dono do projeto) deve conhecer ou acessar diretamente o Supabase.
2. Os dados de estudo e controles são estritamente individuais por usuário (inclusive o Admin só enxerga os próprios estudos), enquanto os CSVs de provas antigas formam uma base estatística compartilhada para todos.

## 2. Decisão
1. **Supabase 100% Oculto (Server-Only):**
   - Toda comunicação com o Supabase ocorre exclusivamente no servidor Next.js (Server Components, Server Actions e Route Handlers `/api/*`).
   - **Proibido** usar `NEXT_PUBLIC_SUPABASE_URL` ou `NEXT_PUBLIC_SUPABASE_ANON_KEY` no cliente. As variáveis ficam apenas no servidor (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
   - A sessão do usuário usa apenas cookies `HttpOnly` emitidos pelo app na Vercel.
   - Os templates de e-mail de convite e recuperação no Supabase Auth apontam diretamente para `/auth/confirm` no domínio da Vercel (usando `token_hash`), evitando expor o domínio `*.supabase.co` até nos links de e-mail.
2. **Acesso por Convite do Admin (Simples e Nativo):**
   - Cadastro público desativado no Supabase Auth.
   - O Admin possui uma tela simples (`/admin/usuarios`) com apenas **duas ações**:
     1. **Convidar novo usuário** (informa o e-mail → Supabase envia link para `/definir-senha`).
     2. **Excluir usuário existente** (remove conta + dados individuais em cascata; bloqueia auto-exclusão do Admin).
   - Qualquer usuário convidado pode fazer login (`/login`), definir sua senha no convite e redefinir a senha depois (*Esqueci minha senha* → `/definir-senha`).
3. **Privacidade e Separação de Dados no Schema `gerador_revisao`:**
   - **Dados individuais (`user_id` + RLS):** respostas JSON (`SPEC-005`), classificações de erro, revisões, agenda fixa, agenda 28 dias, cronograma 50 semanas, regras de bolso e evolução. O Admin enxerga **apenas os próprios dados** (não media nem visualiza estudos de terceiros).
   - **Base estatística compartilhada (`SPEC-006`):** provas antigas importadas de CSV servem em leitura para todos os usuários autenticados (escrita restrita ao Admin).
4. **Simplicidade (Zero Over-Engineering):**
   - Sem auditoria corporativa, sem múltiplos perfis/RBAC complexo (apenas `role: 'admin' | 'user'`), sem bibliotecas extras de autenticação ou envio de e-mail.

## 3. Consequências
- **Positivas:** nenhum usuário vê ou acessa o Supabase; isolamento total de estudos por usuário; fluxo de convite/senha 100% nativo e com poucas linhas de código.
- **Trade-offs:** exige manter a variável `SUPABASE_SERVICE_ROLE_KEY` protegida apenas no servidor (`.env.local` / Vercel Env Vars) para as rotas `/api/admin/usuarios` e verificar `is_admin()` no servidor antes de cada ação administrativa.
