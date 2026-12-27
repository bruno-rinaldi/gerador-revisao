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
6. Execute [migrations/0005_catalogo_contrato_spec009.sql](./migrations/0005_catalogo_contrato_spec009.sql) (adiciona `subtema_secundario`, `aliases`, `ativo` e `updated_at` em `gerador_revisao.subtemas_catalogo` conforme `SPEC-009`).
7. Execute [migrations/0006_historico_evolucao_usuario.sql](./migrations/0006_historico_evolucao_usuario.sql) (cria `gerador_revisao.historico_evolucao_usuario` com RLS individual para snapshots de evolução).
8. Execute [migrations/0007_fsrs_e_marcos_agenda.sql](./migrations/0007_fsrs_e_marcos_agenda.sql) (adiciona `estabilidade_dias` e `dificuldade_fsrs` em `progresso_subtema_usuario`, além de `minutos_por_bloco`, `meta_questoes_dia`, `data_inicio_preparacao`, `data_limite_materia_nova` e `descanso_progressivo` em `config_estudo_usuario`).
9. Execute [migrations/0008_simulados_usuario.sql](./migrations/0008_simulados_usuario.sql) (cria `gerador_revisao.simulados_usuario` com RLS individual para registro de simulados e provas na íntegra — `P03`).
9. Em **Project Settings → API → Exposed schemas**, adicione **`gerador_revisao`**.
10. Em **Authentication → Providers → Email**, desative **Enable Sign Ups** públicos (somente convites do Admin).
11. Em **Authentication → Email Templates** (*Invite user* e *Reset password*), aponte o link para:
    `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite` (e `type=recovery`).
12. Com `.env.local` preenchido (`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`), execute no PowerShell para criar ou recriar a senha do Admin (`bru.rin@gmail.com`) diretamente no banco de dados e promover `role = 'admin'` em `gerador_revisao.perfis` (somente via console, sem nenhuma senha no repositório):
   ```powershell
   npm run admin:senha
   ```
