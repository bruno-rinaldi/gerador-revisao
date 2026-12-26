# Supabase — Migrations (`gerador_revisao`)

- Todos os objetos SQL deste projeto (8 tabelas, índices, funções, triggers e policies RLS) **pertencem exclusivamente ao schema `gerador_revisao`**.
- **Nunca** criar ou alterar objetos no schema `public`.
- **Especificação:** [SPEC-008 — Modelo de Dados e Segurança RLS](../docs/specs/08-modelo-dados-supabase.md).

## Como aplicar a migration inicial no Supabase

1. Abra o **SQL Editor** do seu projeto Supabase.
2. Execute o conteúdo de [migrations/0001_schema_gerador_revisao.sql](./migrations/0001_schema_gerador_revisao.sql).
3. Em **Project Settings → API → Exposed schemas**, adicione **`gerador_revisao`**.
4. Em **Authentication → Providers → Email**, desative **Enable Sign Ups** públicos (somente convites do Admin).
5. Em **Authentication → Email Templates** (*Invite user* e *Reset password*), aponte o link para:
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite` (e `type=recovery`).
6. Após criar sua conta pessoal no Supabase Auth, promova seu usuário a Admin com:
   ```sql
   INSERT INTO gerador_revisao.perfis (user_id, email, role)
   SELECT id, email, 'admin'
   FROM auth.users
   WHERE email = 'SEU_EMAIL_ADMIN_AQUI'
   ON CONFLICT (user_id) DO UPDATE SET role = 'admin';
   ```
