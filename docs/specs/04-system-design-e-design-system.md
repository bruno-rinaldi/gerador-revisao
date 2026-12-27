# SPEC-004 — System Design & Design System (Estilo Google Apps)

- **ID:** `SPEC-004`
- **Data:** `2026-12-26`
- **Status:** `Aprovada`
- **Relacionado a:** `ADR-0002`, `ADR-0003`, `ADR-0004`, `ADR-0005`, `SPEC-005`, `SPEC-006`

---

## 1. System Design — Arquitetura Modular Desacoplada por Contratos

O ecossistema é dividido em **3 peças independentes** conectadas exclusivamente pelos **Contratos `v1.0`**, com **Supabase 100% oculto no servidor Next.js** (nenhum usuário acessa nem conhece o Supabase diretamente):

```mermaid
flowchart TB
    subgraph COL["1. Coletor Passivo (collector/ v4.0.1) — Cada Usuário (Multi-máquina)"]
        TM["Userscript Tampermonkey (GM_xmlhttpRequest exclusivo)"] -->|POST /api/coletor/respostas + Bearer Token| C1["Contrato 1: SPEC-005 (202 Accepted → Fila)"]
    end

    subgraph EXT["2. Extrator Local Isolado (pdf-extractor/) — Admin"]
        PDF["PDFs de Provas (até 26+ MB com imagens)"] --> PY["Python + PyMuPDF (local)"]
        PY -->|Gera CSV leve ~200 KB| CLASS["Classificação Externa (Planilha / IA)"]
        CLASS --> C2["Contrato 2: SPEC-006 (.csv)"]
    end

    subgraph APP["3. App Web Minimalista (localhost:3000 / gerador-revisao.vercel.app)"]
        UI["Workspace UI (Estilo Google Apps + Botão 'Processar minha fila')"]
        SRV["Servidor Next.js (Server Actions / API / Auth HttpOnly)"]
        LIB["Núcleo Puro em src/lib/ (Parsers, Fila, Algoritmo, 6 Áreas, Cascata)"]
    end

    subgraph DB["Supabase Free Tier — Invisível ao Browser (schema gerador_revisao + RLS)"]
        T0[("Fila de Ingestão (fila_ingestao_usuario — RLS user_id)")]
        T1[("Dados Individuais Definitivos (Respostas, Erros, Progresso, Agenda, Regras)")]
        T2[("Base Estatística Compartilhada (Provas CSV — Leitura p/ Todos, Escrita Admin)")]
        AUTH["Supabase Auth (Convite + Senha via /auth/confirm)"]
    end

    C1 --> SRV
    C2 --> UI
    UI <-->|Cookies HttpOnly (mesmo domínio Vercel)| SRV
    SRV <--> LIB
    SRV <-->|202 Accepted / Processar manual ou Cron futuro| T0
    T0 -->|Processar minha fila| T1
    SRV <-->|Server-Only Env Vars| T1
    SRV <-->|Server-Only Env Vars| T2
    SRV <-->|Server-Only Env Vars| AUTH
```

### 1.1 Modelo Multi-usuário Simples, Privacidade e Controle de Acesso (`ADR-0004`)
- **Supabase oculto:** zero `NEXT_PUBLIC_SUPABASE_*` no frontend; zero chamadas do navegador para `*.supabase.co`. Os links dos e-mails de convite e recuperação apontam para `https://<app-vercel>/auth/confirm?token_hash=...`.
- **Login simples e funcional:**
  - `/login` — e-mail + senha + link *"Esqueci minha senha"*.
  - `/auth/confirm` — valida `token_hash` no servidor e grava cookie `HttpOnly`.
  - `/definir-senha` — usada tanto para o usuário convidado criar a primeira senha quanto para redefinir senha esquecida.
- **Tela simples do Admin (`/admin/usuarios`):**
  - Apenas **2 ações**: informar e-mail para **convidar novo usuário** e **excluir usuário existente** (impedindo auto-exclusão).
  - **Privacidade absoluta:** o Admin enxerga **somente os próprios dados de estudo** (não media, não inspeciona nem altera dados individuais de outros usuários).
- **Cada usuário (incluindo o Admin):** importa seus próprios JSONs (`SPEC-005`) e usa livremente todas as rotinas e controles de estudo individuais, consumindo em leitura a base estatística compartilhada de CSVs (`SPEC-006`, mantida pelo Admin).

### 1.2 Garantias de System Design (Minimalismo + Free Tier)
- **Zero arquivos pesados na Vercel:** o app web só recebe `.json` e `.csv` leves (muito abaixo do limite de 4,5 MB da Vercel Free Tier).
- **Zero over-engineering:** sem RBAC corporativo, sem auditoria complexa, sem bibliotecas extras de autenticação/e-mail ou PDF no Next.js.
- **Cascata unificada de tempo (individual por usuário):** `Agenda Fixa` → `Cronograma 50 Semanas` (usa incidência da Base Estatística compartilhada) → `Agenda Adaptativa 28 dias`.

---

## 2. Design System — Estilo Google Workspace / Material 3 Minimalista

Implementado diretamente com **Tailwind CSS** (tokens simples em um único arquivo de estilo, sem bibliotecas de UI pesadas).

### 2.1 Estrutura Visual (App Shell)
- **Topbar fixa (56px):** menu recolhível, título do módulo atual, busca rápida, botão primário `+ Importar` e menu do usuário (`Redefinir senha` / `Sair`).
- **Sidebar esquerda recolhível (240px → 64px):** navegação clara onde cada item tem um único propósito (inspiração Google Workspace):
  1. **Hoje** *(estilo Google Tasks — v1)*: fila prioritária de revisão, meta do dia e card com botão **Processar minha fila** (individual).
  2. **6 Grandes Áreas** *(árvore expansível dos 53 temas — v1, individual)*.
  3. **Importar** *(estilo Google Drive — v1)*: Token Pessoal do coletor + card **Processar minha fila** + upload manual de `.json` individual (`SPEC-005`) para todos os usuários + aba/seção de upload de `.csv` compartilhado (`SPEC-006`) visível apenas ao Admin.
  4. **Estatísticas & Provas** *(estilo Looker/Sheets — v1/v2)*: incidência global (CSVs compartilhados) cruzada com desempenho individual, Matriz de Quadrantes (65%/500q), evolução e 12 provas.
  5. **Agenda & Cronograma** *(estilo Google Calendar — v2, individual)*: Agenda Fixa → 50 Semanas → 28 dias + `.ICS`/Google Calendar.
  6. **Regras de Bolso** *(estilo Google Keep — v2, individual)*: notas rápidas e erros filtráveis por tema/motivo.
  7. **Usuários (Admin)** *(visível somente ao Admin — v1)*: tela simples com formulário de convite por e-mail e lista com botão **Excluir**.

### 2.2 Tokens Visuais (Google Apps Clean)
- **Superfícies:** fundo da página `#F8F9FA`, cards `#FFFFFF`, borda sutil `#DADCE0`, hover `#F1F3F4`.
- **Tipografia:** `Inter` ou `Roboto` via `next/font` com `tabular-nums` em percentuais, contagens e datas.
- **Cores semânticas:**
  - Primária (ação/destaque): Azul `#1A73E8` (hover `#1557B0`, fundo suave `#E8F0FE`).
  - Desempenho forte (`>= 75%`): Verde `#1E8E3E` (fundo `#E6F4EA`).
  - Zona de atenção (`65% – 74%`): Âmbar `#B06000` (fundo `#FEF7E0`).
  - Crítico (`< 65%`): Vermelho `#D93025` (fundo `#FCE8E6`).
- **Padrões de interação:**
  - **Chips de filtro** horizontais no topo de listas e gráficos.
  - **Drawer lateral direito** para detalhar um tema, erro ou questão sem perder a lista principal.
  - **Snackbars / Toasts** discretos no canto inferior para feedback de ações e importações.
  - **Responsividade:** usável no desktop e no celular (sidebar vira menu retrátil em telas pequenas).
