---
name: qa-verification
description: >-
  Checklist de verificação e qualidade para o Gerador de Revisão (Next.js, TypeScript,
  Vitest, Playwright, Supabase e Coletor Tampermonkey). Use ao concluir implementações
  ou ajustes antes de finalizar uma entrega.
---

# Verificação e Qualidade (QA)

Execute os checks aplicáveis usando **PowerShell (Windows)** antes de encerrar qualquer etapa de código.

## 1. Qualidade Estática e Build (Next.js + TS)

```powershell
npm run lint
npm run typecheck
npm run build
```

## 2. Suíte de Testes (TDD)

```powershell
npm test
```

Para fluxos críticos ponta a ponta (quando aplicável):

```powershell
npm run test:e2e
```

## 3. Coletor Isolado (`collector/`)

Quando houver alterações no userscript Tampermonkey:
- Rodar os testes próprios em `collector/` e validar o JSON gerado contra o contrato de importação do app.

## 4. Segurança, Schema Supabase, README e Git

- Confirmar que **não existe** `NEXT_PUBLIC_SUPABASE_*` nem chamadas diretas ao Supabase em componentes client-side (`'use client'`).
- Confirmar que todas as migrations SQL em `supabase/migrations/` operam **exclusivamente** no schema `gerador_revisao`, ativam RLS em todas as tabelas e isolam dados individuais por `user_id` (inclusive para o Admin).
- Confirmar que o [README.md](../../../README.md) na raiz reflete fielmente todas as alterações realizadas (arquitetura, módulos, comandos e seções de usuário: iniciar, usar e encerrar o sistema).
- Confirmar via `git status` que nenhum arquivo sensível (`.env.local`, credenciais, dumps reais) está rastreado.
- Relatórios ou arquivos gerados manualmente seguem `AAAA-MM-DD_nome_do_arquivo.ext`.
