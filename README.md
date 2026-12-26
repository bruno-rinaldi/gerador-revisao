# Gerador de Revisão

Aplicação web minimalista (estilo **Google Apps**) e **multi-usuário simples** para organização, revisão espaçada e análise estatística de estudos para **Residência Médica**, construída de forma independente com **Spec-Driven Development**, **Contract-First** e **TDD**.

> **Status Atual:** **Estágio 1 Concluído** (`ADR-0001..0004`, `SPEC-004..008` e migration [0001_schema_gerador_revisao.sql](./supabase/migrations/0001_schema_gerador_revisao.sql) **aprovadas**; pronto para o Estágio 2 — Bootstrap Next.js + Supabase + TDD). Acompanhe em [docs/STATUS.md](./docs/STATUS.md).

---

## 1. Visão Geral da Solução

O sistema é composto por **3 módulos desacoplados** dentro deste mesmo repositório, conectados exclusivamente por **contratos versionados (`v1.0`)**:

```text
[Cada Usuário]  ──▶ collector/ (Tampermonkey) ──▶ JSON individual (SPEC-005) ──┐
                                                                               ▼
[Admin] PDFs (até 26+ MB) ──▶ pdf-extractor/ (Python) ──▶ CSV compartilhado (SPEC-006) ──▶ App Next.js (Vercel)
                                                                                                 │ (Server-Only / Oculto)
                                                                                                 ▼
                                                                              Supabase PostgreSQL (schema gerador_revisao + RLS)
```

1. **App Web (`src/`) — Next.js (App Router) + TypeScript + Tailwind CSS (Vercel):**
   - Interface limpa estilo Google Workspace (`Hoje`, `6 Grandes Áreas`, `Importar`, `Estatísticas & Provas`, `Agenda & Cronograma`, `Regras de Bolso` e `Usuários` para o Admin).
   - **Supabase 100% oculto dos usuários:** o navegador fala apenas com o app na Vercel usando cookies `HttpOnly`. Nenhum usuário (exceto o Admin/dono da infra) conhece ou acessa o Supabase.
2. **Modelo Multi-usuário Simples e Privado (`ADR-0004`):**
   - **Sem auto-cadastro público:** somente o Admin convida novos usuários (por e-mail) e pode excluir contas existentes.
   - **Privacidade total:** cada usuário (incluindo o Admin) importa os **próprios JSONs** e enxerga **exclusivamente os próprios estudos, controles e transformações**. O Admin não vê nem media dados de terceiros.
   - **Base Estatística Compartilhada:** os CSVs de provas antigas servem em leitura para **todos os usuários** (importados pelo Admin).
3. **Coletor Isolado (`collector/`) — Userscript Tampermonkey (Chrome):**
   - Módulo independente usado por cada estudante para capturar respostas e exportar `.json` (`SPEC-005`).
4. **Extrator Local de PDFs (`pdf-extractor/`) — Python + PyMuPDF:**
   - Módulo local usado para converter PDFs grandes de provas antigas (até 26+ MB com imagens) em `.csv` compacto (~200 KB) pronto para classificação externa (`SPEC-006`).
5. **Banco de Dados & Auth (`supabase/`) — Supabase Free Tier:**
   - PostgreSQL encapsulado exclusivamente no **schema dedicado `gerador_revisao`** *(nunca usa `public`)*, com RLS em todas as tabelas.

---

## 2. Pré-requisitos e Preparação do Ambiente (Windows / PowerShell)

- **Sistema:** Windows com PowerShell.
- **Ferramentas:**
  - [Git](https://git-scm.com/)
  - [Node.js LTS](https://nodejs.org/) e NPM (App Web + suíte TDD)
  - [Python 3.11+](https://www.python.org/) com `PyMuPDF` (`fitz`) — apenas para `pdf-extractor/`
  - Google Chrome + extensão [Tampermonkey](https://www.tampermonkey.net/) — apenas para `collector/`
- **Contas Web (Somente Admin — Camada Gratuita):**
  - Conta no **Supabase** (schema `gerador_revisao` exposto na API, *Enable Sign Ups* públicos desativado, e templates de e-mail apontando para `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=...`)
  - Conta na **Vercel** conectada ao repositório **GitHub**
- **Atenção à sincronização em nuvem (`Central_Principal`):**
  - Antes de rodar `npm install`, exclua `node_modules/` e `.next/` do sincronizador de nuvem.
- **Variáveis de ambiente — Server-Only (Estágio 2+):**
  - Copie `.env.example` para `.env.local` (nunca versionar) e configure **apenas variáveis de servidor** (sem prefixo `NEXT_PUBLIC_`):
    - `SUPABASE_URL`
    - `SUPABASE_ANON_KEY`
    - `SUPABASE_SERVICE_ROLE_KEY` *(usada somente no servidor nas ações de Admin: convidar e excluir usuário)*
    - `APP_URL` *(URL pública na Vercel ou `http://localhost:3000` em dev)*

---

## 3. Guia do Usuário — Como Iniciar o Sistema

> *Nota: os comandos do App Web (`npm run dev`), `collector/` e `pdf-extractor/` ficarão operacionais a partir dos **Estágios 2 e 4** (veja [docs/STATUS.md](./docs/STATUS.md)).*

### 3.1 Primeiro Acesso (Usuário Convidado)
1. Aguarde o Admin enviar o convite para o seu e-mail.
2. Abra o e-mail recebido e clique no link (ele leva diretamente ao domínio do app, sem expor infraestrutura interna).
3. Na tela **Definir Senha**, escolha sua senha pessoal e entre no sistema.
4. Nos acessos seguintes, basta abrir a URL do app na Vercel e entrar com seu e-mail e senha em `/login`.

### 3.2 Iniciar o App Web Localmente (Admin / Desenvolvimento)
No **PowerShell**, na raiz do projeto:

```powershell
# 1. Instalar dependências (somente na primeira vez ou após mudanças em package.json)
npm install

# 2. Iniciar o servidor de desenvolvimento Next.js
npm run dev
```

Acesse `http://localhost:3000` no navegador.

### 3.3 Iniciar / Ativar o Coletor Tampermonkey (`collector/`)
1. No Google Chrome, abra o painel da extensão **Tampermonkey**.
2. Instale ou atualize o userscript gerado em `collector/`.
3. Confirme que o script está **Ativado** e acesse a plataforma de questões: o botão flutuante **MT** aparecerá na tela.

### 3.4 Iniciar o Extrator de Provas PDF (`pdf-extractor/` — Admin)
No **PowerShell**, dentro da pasta `pdf-extractor/`:

```powershell
cd pdf-extractor
py extrair_provas.py
```

Os arquivos `.csv` compactos serão gerados no padrão `AAAA-MM-DD_<banca>.csv`, já com o cabeçalho oficial da `SPEC-006`.

---

## 4. Guia do Usuário — Como Usar o Sistema

### Fluxo A — Gestão de Usuários (Somente Admin)
1. Acesse **Usuários (Admin)** na barra lateral (`/admin/usuarios`).
2. **Convidar novo usuário:** digite o e-mail desejado e clique em **Convidar**. O sistema envia o link de definição de senha para o e-mail informado.
3. **Excluir usuário existente:** na lista de e-mails cadastrados, clique em **Excluir** e confirme (remove o acesso e os dados individuais daquele usuário; o Admin não pode excluir a própria conta).
4. *Privacidade:* você não visualiza nem interfere nos estudos de nenhum outro usuário.

### Fluxo B — Redefinir Senha (Qualquer Usuário)
- Na tela de login (`/login`), clique em **Esqueci minha senha**, informe seu e-mail e acesse o link recebido para definir uma nova senha em `/definir-senha` (também acessível pelo menu do perfil enquanto logado).

### Fluxo C — Importar suas Questões Respondidas (Cada Usuário, incluindo Admin)
1. Resolva questões com o userscript `collector/` ativo no Chrome e classifique erros/chutes pelo botão **MT** ou atalhos `[1]` a `[5]`.
2. Clique em **Baixar JSON** para gerar `AAAA-MM-DD_respostas.json` (`SPEC-005`).
3. No App Web, abra **Importar** (`+ Importar`), envie o `.json`, revise a prévia (`Novos`, `Atualizações`, `Ignorados`, `Inválidos`) e clique em **Confirmar Importação**.
   - *Isolamento:* o JSON vai exclusivamente para a sua conta e nunca mistura com outros usuários.

### Fluxo D — Atualizar a Base Estatística de Provas Antigas (Admin)
1. Rode `pdf-extractor/` localmente nos PDFs grandes (até 26+ MB).
2. Classifique externamente as colunas finais (`grande_area`, `especialidade`, `tema_central`, `subtema`) no `.csv`.
3. Em **Importar** (aba de Base de Provas visível ao Admin), envie o `.csv` (`SPEC-006`), revise a prévia e confirme. Os dados ficam imediatamente disponíveis em leitura para todos os usuários.

### Fluxo E — Estudar e Acompanhar Evolução (Individual por Usuário)
- **Hoje:** fila prioritária de revisão gerada pelo algoritmo para o seu perfil.
- **6 Grandes Áreas:** árvore expansível (`Clínica Médica`, `Cirurgia`, `Ginecologia e Obstetrícia`, `Pediatria`, `Medicina Preventiva` e `Outros`) com painel lateral de detalhes.
- **Estatísticas & Provas:** cruza a base compartilhada de provas (CSV) com seu desempenho individual (Matriz de Quadrantes 65%/500q, evolução e 12 provas).
- **Agenda & Cronograma:** Agenda Fixa → Cronograma 50 Semanas → Agenda Adaptativa 28 dias + exportação `.ICS` / Google Calendar.
- **Regras de Bolso:** notas pessoais ligadas aos seus erros e temas.

---

## 5. Guia do Usuário — Como Encerrar o Sistema com Segurança

### 5.1 Encerrar no Uso Web (Vercel)
1. Aguarde a conclusão de qualquer importação (confirmação via toast).
2. Clique no seu avatar no canto superior direito e selecione **Sair (Logout)** para limpar o cookie de sessão.
3. Feche a aba do navegador normalmente — seus dados já estão salvos com segurança.

### 5.2 Encerrar o Servidor Local de Desenvolvimento (Admin)
1. No terminal **PowerShell** onde `npm run dev` está rodando, pressione **`Ctrl + C`**.
2. Quando perguntado `Deseja finalizar o arquivo em lotes (S/N)?`, digite `S` e pressione `Enter`.
3. No `pdf-extractor/`, aguarde a mensagem de conclusão antes de fechar o terminal (interromper com `Ctrl + C` não altera os PDFs originais).

### 5.3 Encerrar / Pausar o Coletor Tampermonkey (`collector/`)
1. Antes de limpar dados do navegador, clique em **Baixar JSON** no botão **MT** para fazer backup do `localStorage`.
2. Para pausar a captura, desative o script no menu da extensão **Tampermonkey** no Chrome (ou clique em **Ignorar esta lista** em cadernos específicos).

---

## 6. Testes (TDD), Qualidade e Deploy

Comandos padrão em **PowerShell** (a partir do Estágio 2):

```powershell
# Testes unitários e de contrato (Vitest)
npm test

# Checagem de tipos e lint
npm run typecheck
npm run lint

# Build de produção Next.js
npm run build

# Testes E2E críticos (Playwright)
npm run test:e2e
```

- **Deploy:** push na branch principal no **GitHub** aciona build e deploy automáticos na **Vercel**.

---

## 7. Estrutura do Repositório

```text
Gerador_de_Revisão/
├── README.md                 # Este documento (fonte viva atualizada a cada mudança)
├── GEMINI.md                 # Diretrizes do projeto (minimalismo, TDD, PowerShell, segurança)
├── .agents/                  # Skills e hook secret-guard do Antigravity
├── docs/
│   ├── STATUS.md             # Estágio atual, concluídos e próximos passos
│   ├── CHANGELOG.md          # Histórico de mudanças
│   ├── adr/                  # Decisões arquiteturais (ADR-0001..0004)
│   └── specs/                # Especificações e contratos (SPEC-004, SPEC-005, SPEC-006...)
├── src/                      # App Web Next.js (App Router — proxy único para Supabase)
│   ├── app/                  # Páginas, layouts, auth e Route Handlers (/api)
│   ├── components/           # Componentes React (Tailwind — Google Apps)
│   └── lib/                  # Funções puras e cliente Supabase server-only
├── supabase/
│   └── migrations/           # Migrations SQL exclusivas do schema gerador_revisao
├── collector/                # Userscript Tampermonkey isolado (exporta JSON — SPEC-005)
├── pdf-extractor/            # Utilitário Python isolado (PDF -> CSV — SPEC-006)
├── tests/                    # Suíte TDD (unit/, e2e/, fixtures/)
└── resources/                # Referências iniciais (somente leitura; *.pdf, *.csv e *.json ignorados no Git por privacidade)
```

---

## 8. Documentação Viva e Referências

- [Painel de Status e Roadmap](./docs/STATUS.md)
- [Visão Geral das Specs](./docs/specs/00-visao-geral.md)
- [Requisitos Funcionais](./docs/specs/01-requisitos-funcionais.md) · [Requisitos Não Funcionais](./docs/specs/02-requisitos-nao-funcionais.md) · [Matriz de Rastreabilidade](./docs/specs/03-matriz-rastreabilidade.md)
- [SPEC-004 — System Design & Design System (Google Apps)](./docs/specs/04-system-design-e-design-system.md)
- [SPEC-005 — Contrato 1: JSON de Respostas (`collector/` → App)](./docs/specs/05-contrato-json-respostas.md)
- [SPEC-006 — Contrato 2: Provas Antigas (`pdf-extractor/` → CSV → App)](./docs/specs/06-contrato-provas-pdf.md)
- [SPEC-007 — Algoritmo de Revisão, Agenda Base e Subtemas](./docs/specs/07-algoritmo-revisao-e-agenda.md)
- [SPEC-008 — Modelo de Dados e Segurança RLS (`schema gerador_revisao`)](./docs/specs/08-modelo-dados-supabase.md)
- [Guia de Aplicação SQL no Supabase](./supabase/README.md) · [Migration 0001](./supabase/migrations/0001_schema_gerador_revisao.sql)
- [ADR-0004 — Multi-usuário Simples, Supabase Oculto e Convite](./docs/adr/0004-multiusuario-simples-supabase-oculto-e-convite.md) · [Changelog](./docs/CHANGELOG.md)
