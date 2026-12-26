---
name: tdd-workflow
description: >-
  Fluxo obrigatório de Test-Driven Development (TDD) com Vitest e Playwright para o
  Gerador de Revisão. Use ao implementar qualquer regra de negócio, parser de arquivo
  (CSV/PDF/JSON/MD), algoritmo de revisão, contrato de API ou coletor Tampermonkey.
---

# TDD Workflow (Vitest + Playwright)

Todo código de lógica de negócio, parsing e contrato deve nascer de testes simples, rápidos e determinísticos.

## Ciclo Red → Green → Refactor

1. **Red:** escreva primeiro um teste pequeno em `tests/unit/` (ou `collector/tests/`) descrevendo o comportamento esperado na spec. Rode `npm test` e confirme a falha pelo motivo certo.
2. **Green:** escreva o código mínimo e direto em `src/lib/` (sem over-engineering) para o teste passar.
3. **Refactor:** melhore clareza/nomes mantendo todos os testes verdes.

## Regras Práticas

- **Funções puras em `src/lib/`:** mantenha regras de negócio (6 Grandes Áreas, algoritmo de revisão, predição, parsers) sem dependência direta do Next.js ou Supabase, para testar sem mocks complexos.
- **Fixtures independentes:** coloque massas de teste reais ou sintéticas (sem dados sensíveis) em `tests/fixtures/` e valide todos os formatos (`.json`, `.csv`, `.pdf`, `.md`).
- **Contratos compartilhados:** valide o JSON exportado pelo `collector/` contra o mesmo schema de validação usado na importação do app.
- **E2E enxuto (Playwright):** cubra fluxos críticos de ponta a ponta (login, importação, visualização das abas) em `tests/e2e/` sem duplicar testes unitários.

## Validação

```powershell
npm test
npm run typecheck
```
