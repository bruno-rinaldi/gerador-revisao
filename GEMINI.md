# Diretrizes do Projeto (GEMINI.md)

## 1. Idioma e Comunicação

- Responda sempre em **português do Brasil (pt-BR)**.
- Seja direto e objetivo. Antes de fazer alterações grandes ou criar múltiplos arquivos, apresente um plano breve em tópicos e aguarde aprovação.
- Ao explicar erros ou soluções, vá direto à causa e ao comando/ajuste necessário.

## 2. Ambiente de Execução

- **Sistema Operacional:** Windows.
- **Terminal:** PowerShell. Sempre forneça comandos compatíveis com PowerShell (não use sintaxe exclusiva de Bash/Linux como `rm -rf`, `export` ou `source` sem adaptar).
- **Ferramentas disponíveis:** Git, Node.js/NPM, Vercel CLI.
- **Cuidado com Nuvem / Sincronização:** Como esta pasta (`Central_Principal`) sincroniza em nuvem, **nunca** armazene bancos locais em escrita constante aqui e configure a exclusão de `node_modules/` e `.next/` no cliente de sincronização antes de instalar pacotes.

## 3. Segurança e Controle de Versão

- **Segredos:** Nunca escreva chaves de API, tokens, `SUPABASE_SERVICE_ROLE_KEY` ou senhas diretamente no código. Use sempre variáveis de ambiente (`.env.local` / Vercel Env Vars) e garanta que `.env*` esteja no `.gitignore`.
- **Ações destrutivas:** Nunca delete arquivos, sobrescreva dados importantes ou rode comandos destrutivos (`git reset --hard`, remoção de pastas) sem confirmação explícita.
- **Git:** Mantenha `.gitignore` atualizado ignorando `.env*`, `node_modules/`, `.next/`, `.vercel/`, `coverage/`, `playwright-report/`, logs e arquivos temporários.

## 4. Padrões de Código e Minimalismo (Zero Over-Engineering)

- **Minimalismo e Manutenibilidade Humana:** prefira sempre a solução mais simples, direta e legível que resolve o problema. Evite camadas artificiais, abstrações prematuras, padrões burocráticos e dependências desnecessárias.
- Siga estritamente a **estrutura padrão do Next.js (App Router)**: `src/app/`, `src/components/`, `src/lib/`.
- Escreva funções pequenas, puras (sempre que possível) e tipadas em TypeScript.
- Use comentários curtos apenas para explicar o *porquê* de decisões não óbvias.
- Para arquivos de saída, relatórios ou backups gerados por scripts, use o padrão de data invertida: `AAAA-MM-DD_nome_do_arquivo.ext`.
- Ao alterar código existente, faça mudanças pontuais sem refatorar partes não solicitadas.

## 5. Fluxo de Trabalho (Spec-Driven + TDD + Gestão de Melhorias + PRs)

1. Leia `docs/STATUS.md`, `docs/PENDENCIAS.md` e as especificações em `docs/specs/` antes de propor mudanças.
2. **Protocolo oficial de novas melhorias pós-`v1.0.0` (`docs/PENDENCIAS.md` + Branches & Pull Request):**
   - A branch **`main`** representa a versão estável em produção (**`v1.0.0+`**). **Não fazer commits diretos de novas melhorias na `main`.**
   - Toda nova melhoria ou pendência solicitada deve ser **registrada primeiro em `docs/PENDENCIAS.md`** com ID sequencial (`PXX`), prioridade e objetivo.
   - Siga a ordem priorizada da lista (salvo reordenação explícita do usuário).
   - Para cada pendência, crie uma **branch dedicada** a partir da `main` (ex.: `feat/p01-backup-admin`, `fix/...`, `docs/...`), implemente, valide e abra um **Pull Request (PR)** no GitHub para revisão e merge na `main`.
   - Ao concluir um item, marque `[x]` com data e hash do commit/PR em `docs/PENDENCIAS.md`.
3. Siga **Spec-Driven Development** (skill `spec-driven-dev`): toda funcionalidade precisa ser apresentada, discutida e aprovada na spec/plano breve antes de virar código.
4. **Protótipo obrigatório antes de alterações de design/UI:** sempre que uma tarefa envolver mudança visual, layout, novos cards, modais, drawers ou fluxos de interface, crie **antes** um **protótipo interativo em arquivo único `.html` (com CSS e JavaScript embutidos)** salvo em `prototipos/AAAA-MM-DD_<nome>.html` (pasta ignorada no `.gitignore`), entregando o link para o usuário abrir no navegador, verificar e aprovar antes de implementar no app.
5. Siga **TDD** (skill `tdd-workflow`): escreva o teste primeiro (Red → Green → Refactor) para regras de negócio, parsers e contratos.
6. Implemente em passos pequenos e verificáveis, validando com testes, `typecheck`, `lint`, `build` e guard `ADR-0004` ao final.
7. Registre decisões relevantes em `docs/adr/`, mantenha `docs/STATUS.md`, `docs/CHANGELOG.md` e **`docs/PENDENCIAS.md`** atualizados, e **reflita toda alteração no `README.md` na raiz do projeto** (abrangendo a totalidade do sistema e mantendo atualizadas as seções de usuário: como iniciar, usar e encerrar o sistema).

---

## 6. Contexto Específico deste Projeto

- **Projeto:** Gerador de Revisão (nova solução independente para estudos de Residência Médica).
- **Stack Oficial:**
  - **App Web:** Next.js (App Router) + TypeScript + Tailwind CSS, hospedado na **Vercel**.
  - **Banco & Auth:** **Supabase** (PostgreSQL Free Tier) com Supabase Auth + RLS (**multi-usuário simples por convite do Admin**, dados individuais por usuário + base CSV de provas compartilhada), encapsulado no **schema PostgreSQL dedicado `gerador_revisao`** *(nunca criar tabelas no schema `public`)*. **Acesso ao Supabase 100% server-only** (nenhum usuário conhece ou acessa o Supabase diretamente; nunca usar `NEXT_PUBLIC_SUPABASE_*`).
  - **Testes (TDD):** **Vitest** (unitário/integração/contrato) + **Playwright** (E2E).
  - **Módulos Auxiliares Isolados (vida própria, conectados por contrato):**
    - `collector/` — Userscript **Tampermonkey** (Chrome) que exporta `.json` de respostas (`SPEC-005`).
    - `pdf-extractor/` — Utilitário **Python** local que converte PDFs grandes (até 26+ MB) em `.csv` leve (`SPEC-006`) para classificação externa e importação no app.
  - **Versionamento / CI:** **GitHub**.
- **Diretórios de Controle:**
  - `resources/requisitos-iniciais.md` — Referência histórica das necessidades de negócio (somente leitura).
  - `docs/specs/` — Especificações vivas (Visão Geral, RFs, RNFs e Matriz de Rastreabilidade).
  - `docs/adr/` — Architecture Decision Records (`0001`, `0002`, `0003`...).
  - `docs/STATUS.md` — Estágio atual, decisões aprovadas e próximos passos.
  - `docs/PENDENCIAS.md` — Lista oficial viva de pendências e melhorias priorizadas (`P01`..`P10`) a ser seguida e atualizada a cada entrega.
  - `.agents/skills/` — Skills: `spec-driven-dev`, `tdd-workflow`, `supabase-nextjs-vercel`, `medtracker-domain-rules`, `qa-verification`.
  - `.agents/hooks.json` — Hook `secret-guard` ativo.
- **Restrições Invioláveis:**
  - **Independência do projeto original:** NUNCA copiar, importar ou reutilizar diretamente código/banco do projeto original; permitida **exclusivamente análise conceitual somente-leitura** de arquivos explicitamente colocados em `resources/versão original/` (autorizado pelo usuário em 2026-12-27). Massas de teste permanecem independentes em `tests/fixtures/`.
  - **Schema isolado no Supabase:** todos os objetos SQL pertencem exclusivamente ao schema `gerador_revisao`.
  - **Aprovação por estágio:** não implementar código de funcionalidade sem aprovar primeiro sua especificação detalhada; e **não alterar design/UI sem aprovar primeiro o protótipo em arquivo único `.html` (CSS + JS)**.
