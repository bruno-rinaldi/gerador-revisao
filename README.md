# Gerador de Revisão

[![Versão](https://img.shields.io/badge/Release-v1.0.0%20Est%C3%A1vel-1e8e3e)](#testes-tdd-e-deploy)
[![Next.js](https://img.shields.io/badge/Next.js-App%20Router-000000?logo=nextdotjs&logoColor=white)](#stack-e-arquitetura)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)](#stack-e-arquitetura)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-Google%20Apps%20UI-06B6D4?logo=tailwindcss&logoColor=white)](#stack-e-arquitetura)
[![Supabase](https://img.shields.io/badge/Supabase-Schema%20gerador__revisao-3ECF8E?logo=supabase&logoColor=white)](#segurança-privacidade-e-multi-usuário)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel&logoColor=white)](#testes-tdd-e-deploy)
[![TDD](https://img.shields.io/badge/TDD-Vitest%20%2B%20Playwright-6E9F18?logo=vitest&logoColor=white)](#testes-tdd-e-deploy)

Aplicação web minimalista — inspirada na experiência limpa do **Google Workspace** — para planejamento de estudos, revisão espaçada orientada a incidência e análise estatística voltada a provas de **Residência Médica**.

Desenvolvida de forma independente sob os princípios de **Spec-Driven Development**, **Contract-First**, **TDD** e **zero over-engineering**, priorizando clareza arquitetural e manutenção humana direta.

> **Versão Atual:** **`v1.0.0` — Primeira Versão Estável em Produção** (`https://gerador-revisao.vercel.app`) — Supabase `gerador_revisao` (7 migrations, 10 tabelas com RLS, 9.816 questões em 12 bancas unificadas + 199 subtemas `SPEC-009`) + Auth Server-Only + `npm run admin:senha` + Workspace Google Apps completo (**Hoje** com FSRS, regra do 1º dia, Copiar IDs e Prompt Socrático; **6 Grandes Áreas**; **Importar** com fila automática `after()` + Vercel Cron e Reset seguro; **Análise & Predição `/estatisticas`** com 4 blocos, filtro de IDs por dia/tópico e notas de corte históricas 2024–2026 começando em Psiquiatria; **Agenda + `.ICS`** com reprojeção dinâmica; **Regras de Bolso**; **Pomodoro Inteligente `45–50/18`**; **Tema Claro/Escuro**) + `collector/` v4.0.1 e `pdf-extractor/` v2.1. Novas melhorias seguem [`docs/PENDENCIAS.md`](./docs/PENDENCIAS.md) via **branches e Pull Requests**.

---

## Sumário

1. [Visão Geral e Proposta de Valor](#1-visão-geral-e-proposta-de-valor)
2. [Stack e Arquitetura](#2-stack-e-arquitetura)
3. [Segurança, Privacidade e Multi-usuário](#3-segurança-privacidade-e-multi-usuário)
4. [Motor de Revisão e Agenda Inteligente](#4-motor-de-revisão-e-agenda-inteligente)
5. [Pré-requisitos e Configuração do Ambiente](#5-pré-requisitos-e-configuração-do-ambiente)
6. [Guia do Usuário — Como Iniciar o Sistema](#6-guia-do-usuário--como-iniciar-o-sistema)
7. [Guia do Usuário — Como Usar o Sistema](#7-guia-do-usuário--como-usar-o-sistema)
8. [Guia do Usuário — Como Encerrar o Sistema com Segurança](#8-guia-do-usuário--como-encerrar-o-sistema-com-segurança)
9. [Testes (TDD) e Deploy](#9-testes-tdd-e-deploy)
10. [Estrutura do Repositório](#10-estrutura-do-repositório)
11. [Documentação Técnica e Governança](#11-documentação-técnica-e-governança)

---

## 1. Visão Geral e Proposta de Valor

O **Gerador de Revisão** integra em um fluxo simples duas fontes de conhecimento distintas — **seu histórico real de questões respondidas** e uma **base estatística compartilhada de provas antigas** — para responder diariamente a uma única pergunta:

> *"Considerando minhas provas-alvo, meu desempenho real e o tempo disponível hoje, quais subtemas devo revisar e estudar agora?"*

### Principais Capacidades
- **Ingestão desacoplada por contratos (`v1.0`):** o app web recebe apenas arquivos leves (`.json` de respostas individuais e `.csv` classificado de provas), mantendo a aplicação na Vercel rápida e abaixo dos limites da camada gratuita.
- **Algoritmo transparente e explicável:** combina incidência ponderada nas provas-alvo do usuário (`45%`), fraqueza ponderada por dificuldade e chutes (`35%`) e urgência temporal (`20%`), com trava anti-fura-fila (`Em dia`) e proteção contra bola de neve.
- **Árvore dinâmica das 6 Grandes Áreas:** raiz fixa (`Clínica Médica`, `Cirurgia`, `Ginecologia e Obstetrícia`, `Pediatria`, `Medicina Preventiva` e `Outros`) subdividindo-se dinamicamente conforme o `tema_path` real das questões.
- **Interface estilo Google Apps:** layout limpo com barra lateral recolhível, chips de filtro, *drawers* laterais e zero ruído visual.

---

## 2. Stack e Arquitetura

A solução organiza-se em **3 módulos independentes** no mesmo repositório, conectados exclusivamente pelos contratos [`SPEC-005`](./docs/specs/05-contrato-json-respostas.md) e [`SPEC-006`](./docs/specs/06-contrato-provas-pdf.md):

```mermaid
flowchart TB
    subgraph COL["1. Coletor Passivo (collector/ v4.0.1) — Cada Usuário (Multi-máquina)"]
        TM["Userscript Tampermonkey (GM_xmlhttpRequest exclusivo)"] -->|POST /api/coletor/respostas + Bearer Token| C1["Contrato SPEC-005 (202 Accepted → Fila)"]
    end

    subgraph EXT["2. Extrator Local (pdf-extractor/) — Admin"]
        PDF["PDFs de Provas (até 26+ MB)"] --> PY["Python + PyMuPDF (local)"]
        PY -->|Gera CSV leve ~200 KB| CLASS["Classificação Externa (Planilha / IA)"]
        CLASS --> C2["Contrato SPEC-006 (.csv)"]
    end

    subgraph APP["3. App Web (src/) — Next.js App Router (localhost / gerador-revisao.vercel.app)"]
        UI["Workspace UI (Tailwind — Google Apps + Botão 'Processar minha fila')"]
        SRV["Servidor Next.js (Server Actions / API / Cookies HttpOnly)"]
        LIB["Núcleo Puro em src/lib/ (Parsers, Fila, Algoritmo, 6 Áreas, Agenda)"]
    end

    subgraph DB["Supabase PostgreSQL Free Tier — Oculto do Browser (schema gerador_revisao)"]
        T0[("Fila de Ingestão (fila_ingestao_usuario — RLS por user_id)")]
        T1[("Tabelas Individuais Definitivas (RLS auth.uid() = user_id)")]
        T2[("Base Compartilhada (Catálogo 202 Subtemas + Provas CSV)")]
        AUTH["Supabase Auth (Convite e Senha via /auth/confirm)"]
    end

    C1 --> SRV
    C2 --> UI
    UI <-->|Domínio único Vercel| SRV
    SRV <--> LIB
    SRV <-->|Enfileira 202 / Processa manual ou Cron futuro| T0
    T0 -->|Processar minha fila| T1
    SRV <-->|Server-Only Env Vars| T1
    SRV <-->|Server-Only Env Vars| T2
    SRV <-->|Server-Only Env Vars| AUTH
```

### Componentes da Stack

| Camada | Tecnologia | Responsabilidade |
| :--- | :--- | :--- |
| **Aplicação Web** | Next.js (App Router), TypeScript, Tailwind CSS | UI estilo Google Apps, autenticação server-only, importação JSON/CSV e motor puro em `src/lib/` |
| **Banco & Auth** | Supabase PostgreSQL (Free Tier) | Persistência encapsulada no schema dedicado `gerador_revisao` (9 tabelas incluindo fila de ingestão + RLS) e Supabase Auth |
| **Hospedagem & CI** | Vercel + GitHub | Deploy contínuo a partir da branch `main` (`https://gerador-revisao.vercel.app`) |
| **Qualidade (TDD)** | Vitest + Playwright | Testes unitários/contrato de domínio e parsers + E2E dos fluxos críticos |
| **Coletor Isolado** | Userscript Tampermonkey (`collector/`) | Captura passiva no Chrome, classificação de erros (`1..5`) e exportação `.json` (`SPEC-005`) |
| **Extrator de PDFs** | Python + PyMuPDF (`pdf-extractor/`) | Conversão local de PDFs grandes (até 26+ MB com imagens) em `.csv` compacto (`SPEC-006`) |

---

## 3. Segurança, Privacidade e Multi-usuário

Definido em [`ADR-0004`](./docs/adr/0004-multiusuario-simples-supabase-oculto-e-convite.md) e [`SPEC-008`](./docs/specs/08-modelo-dados-supabase.md):

- **Supabase 100% invisível ao usuário (`server-only`):** nenhuma variável `NEXT_PUBLIC_SUPABASE_*` nem chamada do navegador para `*.supabase.co`. Toda comunicação ocorre exclusivamente no servidor Next.js, com sessão em cookies `HttpOnly` e links de e-mail apontando para `/auth/confirm` no próprio domínio da Vercel.
- **Schema dedicado (`gerador_revisao`):** projetado para conviver com outros projetos no mesmo banco gratuito do Supabase sem criar nenhum objeto em `public`. Acesso `anon` integralmente revogado.
- **Acesso simples por convite do Admin:** cadastro público desativado. A tela `/admin/usuarios` executa apenas **convidar por e-mail** e **excluir usuário existente** (com `ON DELETE CASCADE` nos dados individuais e bloqueio de auto-exclusão).
- **Privacidade absoluta:** cada usuário — **inclusive o Admin** — visualiza e gerencia apenas os próprios estudos (respostas JSON, revisões, agenda, cronograma e regras de bolso). O Admin não media nem visualiza dados individuais de terceiros.
- **Base estatística compartilhada:** o catálogo de subtemas e os CSVs de provas antigas são legíveis por todos os usuários autenticados e mantidos pelo Admin.

---

## 4. Motor de Revisão e Agenda Inteligente

Especificado integralmente em [`SPEC-007`](./docs/specs/07-algoritmo-revisao-e-agenda.md):

- **Unidade de agendamento:** **202 subtemas teóricos** extraídos da coluna `Tarefa` da *Trilha ENARE* (mais subtemas dinâmicos de `Oftalmologia` e `Otorrinolaringologia` em `Outros`), com 3 níveis de complexidade pedagógica — **sem** replicar a divisão fixa de semanas do cronograma original.
- **Agenda Base (Estudo Novo):** combina progressão de complexidade (`Nível 1 → 2 → 3`) com incidência ponderada pelas provas-alvo do usuário ($I_{\text{user}}$), nos modos `hibrido`, `incidencia` ou `trilha`.
- **Motor de Revisões (FSRS $S/D/R$ + 2 camadas):**
  1. **Desempenho Efetivo ($D_{\text{eff}}$) e Estabilidade FSRS ($S$, $D$, $R$):** janela das últimas 25 tentativas ponderando acerto, dificuldade (`facil` / `media` / `dificil`) e etiquetas cirúrgicas (`chute = 0.0` para impedir falso domínio; `interpretacao` e `atencao` contabilizados separadamente como **Erros de Execução** sem derrubar $S$, disparando alerta com $\ge 2$; `nao_sei` disparando alerta de base teórica com $\ge 3$). Teto normal de 45 dias + teto dinâmico de `~20%` dos dias restantes na reta final. Tópicos estudados pela 1ª vez hoje já têm sua 1ª revisão calculada pelas respostas de hoje, porém **nunca** agendada no mesmo dia do estudo novo (entra a partir do dia previsto na Agenda 28d).
  2. **Score de Prioridade (`0..100`):** `45% Incidência nas suas provas` + `35% Fraqueza` + `20% Atraso/Recuperabilidade (1 - R)`, protegido pela trava **`Em dia`** (subtema dominado $\ge 80\%$ com menos de `50%` do intervalo não fura a fila).
- **Agenda Inteligente e Divisão Revisão × Estudo Novo:** blocos configuráveis de `30/45/50 min` (padrão clínico `45 min`), meta diária de questões (`50 q/dia`), presets de **Semana Atípica** em 1 clique (*Padrão / Leve / Sprint Final*), data de início (*Simulado de Balizamento* no Dia 1), data-limite de matéria nova (`18/09` → modo automático **Reta Final** 100% revisão), domingos reservados para simulados/provas e **regime de descanso progressivo por terços** — sempre sem gerar bola de neve.

---

## 5. Pré-requisitos e Configuração do Ambiente

### Ferramentas Necessárias (Windows / PowerShell)
- [Git](https://git-scm.com/) e [GitHub CLI (`gh`)](https://cli.github.com/)
- [Node.js LTS](https://nodejs.org/) e NPM *(App Web e suíte TDD)*
- [Python 3.11+](https://www.python.org/) com `PyMuPDF` (`fitz`) *(apenas para o módulo `pdf-extractor/`)*
- Google Chrome + extensão [Tampermonkey](https://www.tampermonkey.net/) *(apenas para o módulo `collector/`)*

### Atenção para Pastas Sincronizadas em Nuvem
> **Importante:** antes de executar `npm install` pela primeira vez, configure a exclusão das pastas **`node_modules/`** e **`.next/`** no cliente de sincronização em nuvem para evitar travamentos, lentidão e corrupção de build no Windows.

### Configuração Inicial do Supabase (Somente Admin)
Siga o roteiro completo em [`supabase/README.md`](./supabase/README.md):
1. Execute [`0001_schema_gerador_revisao.sql`](./supabase/migrations/0001_schema_gerador_revisao.sql), [`0002_seed_subtemas_catalogo.sql`](./supabase/migrations/0002_seed_subtemas_catalogo.sql), [`0003_collector_token.sql`](./supabase/migrations/0003_collector_token.sql), [`0004_fila_ingestao_usuario.sql`](./supabase/migrations/0004_fila_ingestao_usuario.sql), [`0005_catalogo_contrato_spec009.sql`](./supabase/migrations/0005_catalogo_contrato_spec009.sql), [`0006_historico_evolucao_usuario.sql`](./supabase/migrations/0006_historico_evolucao_usuario.sql) e [`0007_fsrs_e_marcos_agenda.sql`](./supabase/migrations/0007_fsrs_e_marcos_agenda.sql) no **SQL Editor**.
2. Em **Project Settings → API → Exposed schemas**, adicione **`gerador_revisao`**.
3. Em **Authentication → Providers → Email**, desative **Enable Sign Ups** públicos.
4. Em **Authentication → Email Templates** (*Invite user* e *Reset password*), cole o HTML de [`supabase/templates/invite.html`](./supabase/templates/invite.html) e [`supabase/templates/recovery.html`](./supabase/templates/recovery.html) (já com o banner [`public/email-thumbnail.png`](./public/email-thumbnail.png) e links para `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite|recovery`).
5. Crie ou recrie a senha do Admin (`bru.rin@gmail.com`) **exclusivamente pelo console local** com `npm run admin:senha` (a senha nunca fica no repositório — é gravada direto no banco junto às demais contas e promove `role = 'admin'` em `gerador_revisao.perfis`).

### Variáveis de Ambiente (Server-Only)
Copie `.env.example` para `.env.local` *(nunca versionar)* e preencha **somente variáveis de servidor** (sem prefixo `NEXT_PUBLIC_`):

```env
SUPABASE_URL=https://<seu-projeto>.supabase.co
SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
APP_URL=http://localhost:3000
CRON_SECRET=<segredo-aleatorio-32-chars-para-vercel-cron>
```

Na **Vercel**, cadastre as mesmas variáveis com `APP_URL=https://gerador-revisao.vercel.app` e `CRON_SECRET` (usado automaticamente pelo Vercel Cron em `vercel.json`).

---

## 6. Guia do Usuário — Como Iniciar o Sistema

> *Nota de ciclo de vida: todos os módulos do App Web (**Hoje**, **6 Grandes Áreas**, **Importar**, **Estatísticas & Provas**, **Agenda & Cronograma + `.ICS`**, **Regras de Bolso**, `/admin/usuarios`, APIs e `npm run admin:senha`), o coletor [`collector/medtracker-collector.user.js`](./collector/medtracker-collector.user.js) e o extrator [`pdf-extractor/extrair_provas.py`](./pdf-extractor/extrair_provas.py) estão **operacionais em produção** (`https://gerador-revisao.vercel.app`).*

### 6.1 Primeiro Acesso na Web (Usuário Convidado)
1. Aguarde o convite enviado pelo Admin para o seu e-mail.
2. Clique no link do e-mail (ele redireciona diretamente para o aplicativo na Vercel).
3. Na tela **`/definir-senha`**, cadastre sua senha pessoal e acesse o painel.
4. Nos acessos seguintes, basta entrar com e-mail e senha em **`/login`** (PC ou celular).

### 6.2 Iniciar o App Web Localmente (Admin / Desenvolvimento)
Abra o **PowerShell** na raiz do repositório e execute:

```powershell
# Instalar dependências (na primeira vez ou após atualizar package.json)
npm install

# Iniciar o servidor Next.js em modo desenvolvimento
npm run dev
```

Acesse **`http://localhost:3000`** no navegador.

### 6.3 Ativar e Conectar o Coletor Tampermonkey (`collector/` v4.0.1)
1. No Google Chrome, abra o painel **Tampermonkey** → **Criar novo script**.
2. Cole [`collector/medtracker-collector.user.js`](./collector/medtracker-collector.user.js) e salve.
3. No App Web, abra **Importar**, clique em **Gerar Token Pessoal** e copie o **Token (`gr_...`)** e a **URL do Endpoint** (`http://localhost:3000/api/coletor/respostas` em desenvolvimento ou `https://gerador-revisao.vercel.app/api/coletor/respostas` em produção).
4. Na plataforma de questões, clique no botão **MT** → **⚙ Config**, escolha o preset **Produção (Vercel)** ou **Local (localhost)**, cole seu Token e salve. *(Pode repetir com o mesmo token em múltiplos dispositivos; seus dados nunca se misturam com os de outros usuários.)*

### 6.4 Executar o Extrator e Pré-Classificador de Provas (`pdf-extractor/` — Admin)
No **PowerShell**, dentro da pasta `pdf-extractor/`:

```powershell
cd pdf-extractor
python -m pip install -r requirements.txt

# 1. Coloque os PDFs em pdf-extractor\entrada\ e gere CSVs leves (SPEC-006):
python extrair_provas.py

# 2. (Opcional) Pré-classifique em lote com o catálogo oficial SPEC-009 exportado em /importar:
python classificar_provas.py --catalogo <caminho-do-catalogo.csv> --entrada saida --saida classificados --pdfs entrada
```

Cada PDF (inclusive arquivos de 26+ MB com imagens) gera um `.csv` leve em `pdf-extractor\saida\AAAA-MM-DD_<banca>.csv` e o pré-classificador grava `pdf-extractor\classificados\AAAA-MM-DD_<banca>_classificado.csv` já no cabeçalho oficial da [`SPEC-006`](./docs/specs/06-contrato-provas-pdf.md) alinhado aos subtemas ativos da [`SPEC-009`](./docs/specs/09-contrato-catalogo-trilha.md).

---

## 7. Guia do Usuário — Como Usar o Sistema

### 7.1 Gestão de Usuários e Backup da Base (Somente Admin — `/admin/usuarios`)
1. **Convidar usuário:** informe o e-mail e clique em **Convidar** — o sistema envia o link de definição de senha.
2. **Excluir usuário:** selecione a conta na lista, clique em **Excluir** e confirme (remove o acesso e todos os dados individuais daquela conta; o Admin não pode excluir a si mesmo).
3. **Backup local da base (`P01`):**
   - **Pelo painel web:** clique em **Baixar backup completo (`.json.gz`)** ou **Somente base compartilhada** no card de backup em `/admin/usuarios` (gera snapshot paginado do schema `gerador_revisao` compactado em Gzip com checksum `SHA-256` e sem `collector_token_hash`, respeitando os limites da Vercel e do Supabase).
   - **Pelo console local (sem limite de payload/timeout da Vercel):** execute no PowerShell com `.env.local` configurado (salva em `backups/`, já ignorada no `.gitignore`):

```powershell
npm run admin:backup
# Opcional: compactado (.json.gz) ou somente base compartilhada (catálogo + provas)
npm run admin:backup -- --gzip
npm run admin:backup -- --scope=compartilhado --gzip
```

### 7.2 Redefinição de Senha (Usuários e Admin)
- **Qualquer usuário (via Web):** na tela `/login`, clique em **Esqueci minha senha**, informe seu e-mail e acesse o link recebido para cadastrar uma nova senha em `/definir-senha` (também disponível no menu do perfil enquanto autenticado).
- **Admin (`bru.rin@gmail.com` — somente via console local):** execute no PowerShell, na raiz do projeto, com `.env.local` configurado:

```powershell
npm run admin:senha
```

O comando pergunta a nova senha e a confirmação de forma oculta (`*`) no terminal (recusa argumentos de linha de comando e não existe rota web), grava a senha com hash diretamente no banco de dados (Supabase Auth, junto aos demais usuários) e garante o papel `admin` em `gerador_revisao.perfis`. Nenhuma senha é salva no repositório.

### 7.3 Rotina Diária — Coleta e Processamento Automático da Fila (`SPEC-005` / `ADR-0005`)
1. Resolva questões normalmente no Chrome com o userscript `collector/` v4.0.1 conectado. Cada resposta é enviada automaticamente em segundo plano via `GM_xmlhttpRequest` (sem impactar o site original e sem acumular histórico local), gravada com `202 Accepted` em `gerador_revisao.fila_ingestao_usuario` e **processada automaticamente em segundo plano (`after()` do Next.js 15)** em ~1–2 segundos — já consolidando na tabela definitiva `respostas_usuario`.
2. Ao errar (ou acertar no chute), classifique pelo botão flutuante **MT** ou pelas teclas `[1]` Não sei · `[2]` Confundi · `[3]` Interpretação · `[4]` Atenção · `[5]` Chute — a atualização também é enfileirada e consolidada automaticamente na hora (idempotente, sem duplicar).
3. **Rede de segurança automática + fallback manual:** um **Vercel Cron diário** (`GET /api/cron/processar-fila` via `vercel.json`, autenticado por `CRON_SECRET`) varre qualquer lote que tenha ficado pendente por oscilação momentânea. Você também pode clicar em **Verificar fila agora / Processar pendências** em `/` ou `/importar` quando quiser.
4. Caso a internet oscile, o botão **MT** guarda apenas os pendentes de envio e sincroniza automaticamente na próxima questão (ou clicando em **Reenviar**). Você também pode importar um `.json` manualmente em **Importar** como backup.

### 7.4 Gerenciar Catálogo Oficial (`SPEC-009`) e Base de Provas (`SPEC-006` — Admin)
1. **Catálogo da Trilha (`SPEC-009`):** em **Importar**, o Admin atualiza o arquivo único universal (`.csv` ou `.json`, originado de `cronograma.pdf`) com prévia antes de gravar — termos separados por `+` em `subtema_principal` viram tarefas distintas, numerais finais em `tema_central` são removidos automaticamente e itens ausentes viram `ativo = false` preservando todo o histórico. Qualquer usuário pode clicar em **Exportar Catálogo (`.CSV` / `.JSON`)** para usar como vocabulário controlado na classificação das provas.
2. **Base de Provas (`SPEC-006`):** execute `extrair_provas.py` localmente sobre os PDFs desejados, rode `classificar_provas.py` usando o catálogo exportado (`SPEC-009`) para pré-classificar em lote (revisando eventuais pendentes na planilha) e envie o `.csv` final em **Importar** (seção de Base de Provas visível ao Admin). A base fica imediatamente disponível em leitura para todos os usuários.

### 7.5 Estudar no Painel (Módulos Estilo Google Apps)
- **Hoje:** espelha exatamente os blocos do dia atual na **Projeção Adaptativa** da Agenda (padrão `45 min`: revisões marcadas para hoje, estudos novos do dia ou Simulado de Domingo/Dia 1) — com **meta diária de questões ao vivo (`X / Y q hoje` + barra independente — `P04`)**, **lista híbrida enxuta com campo digitável (`70%` IDs prontos da base entre suas Provas-Alvo e outras bancas + `30%` Cota Livre, dosagem inteligente de `R+` em revisões `≥ 70%` e **Pré-teste Diagnóstico 5–8q** com atalho `Preceptor pós-pré-teste →` exclusivo Admin — `P17`/`P24`)**, justificativa do score FSRS, alertas de *Execução* / *Base teórica*, botão rápido **Copiar IDs**, **Preceptor IA nativo via API do Gemini + NIH/PubMed** *(exclusivo Admin — `P19`, 3 modos **`Vinheta` | `Feynman` | `Roteiro 2PL2R`**, busca gratuita no Europe PMC/PubMed com PMIDs clicáveis, gravação automática `.md` em `sessoes-socraticas/conversas/` e `referencias/`, salvando Regra de Bolso em `/regras` + resumo enxuto no Supabase)*, **Lembrete discreto Pós-Teoria** ao concluir blocos *(fora do Pomodoro — `P25`, abrindo `Feynman no Preceptor →` ou `Revisão ativa em /regras →`)* e **Prompt Socrático** *(exclusivo Admin — fallback manual; ao clicar em **Concluir bloco** com erro teórico, salva automaticamente o `.md` em `sessoes-socraticas/prompts/`)* — e marque concluídos.
- **Pomodoro Inteligente e Tema Claro/Escuro (barra superior):** inicie no app blocos de **45 a 50 min de foco** com **18 min de descanso** (gatilho automático na 1ª questão após 45 min via Tampermonkey ou notificação interativa em Teoria; cada ciclo concluído é gravado silenciosamente no banco — `P06` — alimentando o painel de **Consistência & Horas Líquidas** em `/estatisticas`) e alterne a qualquer momento entre **tema claro e escuro** (Google Workspace Dark Mode, salvo no navegador sem piscar ao recarregar).
- **Meu Backup Pessoal & Resetar Meu Histórico (`/importar`):** qualquer usuário pode baixar a qualquer momento uma cópia completa dos próprios dados em **`.JSON`** (respostas, regras de bolso, simulados, Pomodoro e agenda com checksum SHA-256) ou em **`.CSV`** UTF-8 compatível com Excel (`P09`), além de poder zerar exclusivamente o próprio histórico de treinos/testes (exigindo digitar `RESETAR`), preservando a base de provas compartilhada, catálogo oficial, agenda, regras de bolso e token do coletor.
- **6 Grandes Áreas:** navegue pela árvore dinâmica (`Clínica Médica`, `Cirurgia`, `Ginecologia e Obstetrícia`, `Pediatria`, `Medicina Preventiva`, `Outros`) e clique em qualquer tópico para abrir detalhes, **Copiar IDs de Erros**, **`+ Regra`** *(atalho pré-preenchido para `/regras` — `P07`)*, **Preceptor IA** *(exclusivo Admin — `P19`)* e **Copiar Prompt Socrático** *(exclusivo Admin)* no painel lateral.
- **Estatísticas & Provas:** cruze a base compartilhada de CSVs com seu desempenho individual (Relatório expansível, Matriz de Quadrantes `65% / 500 questões`, **Histórico de Evolução Geral e por Grande Área com alerta "Maior Retorno por Hora" — `P08`** + **Registro de Simulados e Provas na Íntegra — `P03`** com detalhamento opcional por Grande Área, **Gerador de Simulados Balizamento & Bimestral — `P16`** com IDs prontos para copiar, Erros de Execução, **Copiar IDs de Erros com filtro por Dia e Tópico**, **Consistência & Horas Líquidas do Pomodoro (`7d`/`14d`, Questões × Teoria e streak — `P06`)** e **Predição Bayesiana restrita às suas Provas-Alvo de Acesso Direto com cards enxutos + Drawer lateral de detalhes, Top 10 gargalos e Notas de Corte editáveis por banca/especialidade — `P05`/`P23`/`P24`**, seletor de **especialidade prestada** — iniciando por **Psiquiatria** e 12 principais de Acesso Direto — exibindo corte médio de **1ª fase**, **nota final** e *"Na própria banca"* integrada aos simulados registrados).
- **Agenda & Cronograma:** use o **Assistente de Rotina Personalizada (`Montar minha rotina` — `P18`)** em 5 passos rápidos para gerar automaticamente sua grade semanal, tamanho de bloco, meta diária de questões, modo da trilha e corte de matéria nova; ou ajuste manualmente provas-alvo, presets de **Semana Atípica** (*Padrão / Leve / Sprint Final*) com **reprojeção instantânea** dos 28 dias, tamanho do bloco (`30/45/50 min`), meta diária de questões, marcos reais (início com *Simulado de Balizamento* e corte de matéria nova), regime de descanso progressivo por terços e exportação `.ICS` / Google Calendar.
- **Regras de Bolso:** registre e pesquise anotações rápidas vinculadas aos seus subtemas e motivos de erro (com atalho direto **`+ Regra`** em `/` e `/areas` pré-preenchendo área, subtema e motivo + botão **`⚡ Molde contrastivo`** estilo *Illness Script* — `P07`), e conte com o **Modo Revisão Ativa reversível (`P25`)**: marque termos-chave com `{{...}}` (ou botão **`{{ Marcar lacuna }}`**) e ligue o toggle **Revisão ativa** para testar a memória antes de revelar (funciona também para regras antigas sem marcação). Veja o passo a passo integrado em [`docs/GUIA_PRECEPTOR_E_REVISAO_ATIVA.md`](./docs/GUIA_PRECEPTOR_E_REVISAO_ATIVA.md).

---

## 8. Guia do Usuário — Como Encerrar o Sistema com Segurança

### 8.1 Encerrar no Uso Web (Produção — Vercel)
1. Se houver lotes aguardando na sua fila de coleta, clique em **Processar minha fila** (ou deixe-os seguros na fila do Supabase para processar depois) e aguarde a confirmação visual.
2. Clique em **Sair** no canto superior direito para revogar a sessão e limpar o cookie `HttpOnly`.
3. Feche a aba do navegador normalmente — todos os dados permanecem persistidos no Supabase.

### 8.2 Encerrar o Servidor Local de Desenvolvimento (PowerShell)
1. No terminal **PowerShell** onde `npm run dev` está em execução, pressione **`Ctrl + C`**.
2. Quando solicitado `Deseja finalizar o arquivo em lotes (S/N)?`, digite **`S`** e pressione **`Enter`**.
3. Caso o `pdf-extractor/` esteja rodando, aguarde o término da gravação do CSV (ou interrompa com `Ctrl + C` sem risco aos PDFs originais, abertos apenas em leitura).

### 8.3 Pausar ou Encerrar o Coletor Tampermonkey (`collector/`)
1. Se houver itens pendentes por queda de internet, clique em **Reenviar** (ou **JSON** para backup de emergência) antes de fechar o navegador.
2. Para pausar a captura, desative o userscript no menu **Tampermonkey** no Chrome (ou clique em **Ignorar lista** para cadernos específicos). Para desconectar um dispositivo permanentemente, clique em **Revogar token** na tela **Importar** do App Web.

---

## 9. Testes (TDD) e Deploy

Comandos padronizados em **Windows PowerShell** (já operacionais):

```powershell
# Suíte unitária e de contrato (Vitest)
npm test

# Verificação de tipos TypeScript e lint
npm run typecheck
npm run lint

# Build de produção Next.js
npm run build

# Testes ponta a ponta críticos (Playwright)
npm run test:e2e
```

### Fluxo de Deploy e Governança Pós-`v1.0.0` (Branches + Pull Requests → Vercel)
- A branch **`main`** representa a versão estável em produção (**`v1.0.0+`**).
- Todas as novas melhorias registradas em [`docs/PENDENCIAS.md`](./docs/PENDENCIAS.md) devem ser desenvolvidas em **branches dedicadas** (`feat/pXX-...`, `fix/...`, `docs/...`), gerando *Preview Deployments* isolados na Vercel e sendo integradas à `main` exclusivamente via **Pull Request (PR)** após QA completo (`npm test`, `typecheck`, `lint`, `build`).
- Todo merge validado na **`main`** aciona automaticamente o deploy de produção na **Vercel**.

---

## 10. Estrutura do Repositório

```text
Gerador_de_Revisão/
├── README.md                                  # Documentação principal (atualizada a cada entrega)
├── GEMINI.md                                  # Diretrizes de engenharia (minimalismo, TDD, PowerShell, segurança)
├── .gitignore                                 # Protege .env*, node_modules/, .next/, resources/ e sessoes-socraticas/
├── .agents/                                   # Skills sob demanda e hook secret-guard do Antigravity
├── docs/
│   ├── STATUS.md                              # Estágio atual, entregues e próximos passos
│   ├── PENDENCIAS.md                          # Lista oficial priorizada de pendências e melhorias (P01..P23)
│   ├── CHANGELOG.md                           # Histórico de mudanças
│   ├── GUIA_PRECEPTOR_E_REVISAO_ATIVA.md      # Guia prático de uso integrado (P24 + P19 + P25)
│   ├── GUIA_FOLHA_DE_DISTRACOES.md            # Guia prático da Folha de Distrações no papel (45–50/18)
│   ├── adr/                                   # Architecture Decision Records (ADR-0001..0005)
│   └── specs/                                 # Especificações vivas e contratos (SPEC-004..008)
├── src/                                       # App Web Next.js (App Router — proxy server-only para Supabase)
│   ├── app/                                   # Páginas, layouts, auth (/login, /auth/confirm, /admin) e /api
│   ├── components/                            # Componentes React (Tailwind — Google Apps)
│   └── lib/                                   # Funções puras (parsers, fila, algoritmo, áreas) e cliente Supabase
├── scripts/                                   # Comandos locais exclusivos de console (npm run admin:senha, npm run admin:backup)
├── supabase/
│   ├── README.md                              # Guia de configuração e aplicação SQL no Supabase
│   └── migrations/
│       ├── 0001_schema_gerador_revisao.sql    # 8 tabelas base + índices + RLS + is_admin() (exclusivo gerador_revisao)
│       ├── 0002_seed_subtemas_catalogo.sql    # Seed idempotente dos 202 subtemas da Trilha ENARE
│       ├── 0003_collector_token.sql           # Hash SHA-256 do Token Pessoal do coletor em perfis
│       ├── 0004_fila_ingestao_usuario.sql     # Fila individual de ingestão (processamento manual / futuro Cron)
│       ├── 0005_catalogo_contrato_spec009.sql # Colunas subtema_secundario, aliases, ativo e updated_at (SPEC-009)
│       ├── 0006_historico_evolucao_usuario.sql # Snapshots individuais de evolução (Acerto Geral × Nota Média Q1)
│       ├── 0007_fsrs_e_marcos_agenda.sql      # Estabilidade/Dificuldade FSRS e marcos da agenda (45 min, 18/09, terços)
│       ├── 0008_simulados_usuario.sql         # Registro individual de simulados/provas na íntegra (P03 — RLS)
│       ├── 0009_notas_corte_custom.sql        # Notas de corte editáveis por banca/especialidade (P05 — RLS)
│       ├── 0010_sessoes_socraticas_admin.sql  # Histórico de sessões do Preceptor IA via Gemini (P19 — RLS Admin)
│       └── 0011_pomodoro_sessoes_usuario.sql  # Histórico de sessões concluídas do Pomodoro 45–50/18 (P06 — RLS)
├── collector/                                 # Userscript Tampermonkey isolado (exporta JSON — SPEC-005)
├── pdf-extractor/                             # Utilitário Python isolado (extrair_provas.py + classificar_provas.py — SPEC-006/009)
├── tests/                                     # Suíte TDD (unit/, e2e/ e fixtures/ anonimizadas)
└── resources/                                 # Referências de entrada (arquivos pessoais ignorados no Git)
```

---

## 11. Documentação Técnica e Governança

| Documento | Descrição |
| :--- | :--- |
| [`docs/STATUS.md`](./docs/STATUS.md) | Painel vivo de estágios, entregas e próximos passos |
| [`docs/PENDENCIAS.md`](./docs/PENDENCIAS.md) | Lista oficial de pendências e melhorias priorizadas (`P01`..`P23`) |
| [`docs/CHANGELOG.md`](./docs/CHANGELOG.md) | Registro cronológico de alterações |
| [`docs/GUIA_PRECEPTOR_E_REVISAO_ATIVA.md`](./docs/GUIA_PRECEPTOR_E_REVISAO_ATIVA.md) | Guia prático passo a passo de uso integrado (`P24` + `P19` + `P25`) |
| [`docs/GUIA_FOLHA_DE_DISTRACOES.md`](./docs/GUIA_FOLHA_DE_DISTRACOES.md) | Guia prático da Folha de Distrações no papel integrada ao Pomodoro `45–50/18` |
| [`docs/specs/00-visao-geral.md`](./docs/specs/00-visao-geral.md) | Índice mestre das especificações |
| [`docs/specs/01-requisitos-funcionais.md`](./docs/specs/01-requisitos-funcionais.md) | Requisitos funcionais (`RF01`..`RF07`) |
| [`docs/specs/02-requisitos-nao-funcionais.md`](./docs/specs/02-requisitos-nao-funcionais.md) | Requisitos não funcionais (`RNF01`..`RNF04`) |
| [`docs/specs/03-matriz-rastreabilidade.md`](./docs/specs/03-matriz-rastreabilidade.md) | Rastreabilidade entre requisitos, módulos e status |
| [`docs/specs/04-system-design-e-design-system.md`](./docs/specs/04-system-design-e-design-system.md) | **SPEC-004:** System Design modular e Design System Google Apps |
| [`docs/specs/05-contrato-json-respostas.md`](./docs/specs/05-contrato-json-respostas.md) | **SPEC-005:** Contrato 1 — JSON de respostas (`collector/` → App) |
| [`docs/specs/06-contrato-provas-pdf.md`](./docs/specs/06-contrato-provas-pdf.md) | **SPEC-006:** Contrato 2 — Provas antigas (`pdf-extractor/` → CSV → App) |
| [`docs/specs/07-algoritmo-revisao-e-agenda.md`](./docs/specs/07-algoritmo-revisao-e-agenda.md) | **SPEC-007:** Algoritmo por 202 subtemas, pesos `45/35/20` e divisão sugerida |
| [`docs/specs/08-modelo-dados-supabase.md`](./docs/specs/08-modelo-dados-supabase.md) | **SPEC-008:** Modelo de dados das 9 tabelas (incluindo fila) e políticas RLS (`gerador_revisao`) |
| [`docs/specs/09-contrato-catalogo-trilha.md`](./docs/specs/09-contrato-catalogo-trilha.md) | **SPEC-009:** Contrato 3 — Catálogo Canônico Universal da Trilha (`cronograma.pdf`) |
| [`docs/adr/0001..0005`](./docs/adr/0005-envio-direto-coletor-vercel-token-pessoal.md) | Decisões arquiteturais registradas |
| [`supabase/README.md`](./supabase/README.md) | Roteiro de setup SQL, Auth e promoção de Admin no Supabase |
| [`GEMINI.md`](./GEMINI.md) | Regras operacionais do repositório |
