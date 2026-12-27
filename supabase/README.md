# Supabase — Migrations (`gerador_revisao`)

- Todos os objetos SQL deste projeto (8 tabelas, índices, funções, triggers e policies RLS) **pertencem exclusivamente ao schema `gerador_revisao`**.
- **Nunca** criar ou alterar objetos no schema `public`.
- **Especificação:** [SPEC-008 — Modelo de Dados e Segurança RLS](../docs/specs/08-modelo-dados-supabase.md).

## Como aplicar as migrations iniciais no Supabase

1. Abra o **SQL Editor** do seu projeto Supabase.
2. Execute [migrations/0001_schema_gerador_revisao.sql](./migrations/0001_schema_gerador_revisao.sql) (cria o schema `gerador_revisao`, 8 tabelas, índices e RLS).
3. Execute [migrations/0002_seed_subtemas_catalogo.sql](./migrations/0002_seed_subtemas_catalogo.sql) (popula de forma idempotente os 202 subtemas teóricos da Trilha ENARE).
4. Execute [migrations/0003_collector_token.sql](./migrations/0003_collector_token.sql) (adiciona coluna `collector_token_hash` em `gerador_revisao.perfis` para envio direto do coletor).
5. Execute [migrations/0004_fila_ingestao_usuario.sql](./migrations/0004_fila_ingestao_usuario.sql) (cria a tabela `gerador_revisao.fila_ingestao_usuario` com RLS individual por usuário para processamento manual e futuro Cron).
4. Em **Project Settings → API → Exposed schemas**, adicione **`gerador_revisao`**.
5. Em **Authentication → Providers → Email**, desative **Enable Sign Ups** públicos (somente convites do Admin).
6. Em **Authentication → Email Templates** (*Invite user* e *Reset password*), aponte o link para:
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite` (e `type=recovery`).
7. Após criar sua conta pessoal no Supabase Auth, promova seu usuário a Admin com:
   ```sql
   INSERT INTO gerador_revisao.perfis (user_id, email, role)
   SELECT id, email, 'admin'
   FROM auth.users
   WHERE email = 'SEU_EMAIL_ADMIN_AQUI'
   ON CONFLICT (user_id) DO UPDATE SET role = 'admin';
   ```
