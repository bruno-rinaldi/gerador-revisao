# Pendências e Backlog Oficial de Melhorias — Gerador de Revisão

> **Última atualização:** 2026-12-27  
> **Documento oficial de governança:** toda nova melhoria ou pendência do projeto deve obrigatoriamente seguir o protocolo abaixo.

---

## Protocolo Oficial de Tratamento de Novas Melhorias (Pós-`v1.0.0`)

1. **Entrada na lista (`PXX`):** toda nova demanda ou ideia de melhoria é registrada primeiro aqui em `docs/PENDENCIAS.md` com ID sequencial (`P11`, `P12`...), prioridade (`Alta`, `Média` ou `Baixa`) e objetivo claro.
2. **Alinhamento antes do código (Spec-First):** antes de codar qualquer item da lista, apresentar um plano breve (escopo, arquivos/tabelas afetadas e comportamento esperado) e aguardar aprovação explícita.
3. **Branch dedicada (nunca direto na `main`):** criar branch a partir da `main` estável seguindo o padrão `feat/pXX-nome-curto`, `fix/descricao-curta` ou `docs/descricao-curta`.
4. **Execução com TDD e QA obrigatório:** escrever/atualizar testes (`Vitest` / `unittest`) e validar `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` e a regra `ADR-0004` (Supabase 100% server-only, sem `NEXT_PUBLIC_SUPABASE_*`).
5. **Pull Request, fechamento e sincronização:** marcar o item como `[x]` neste arquivo com data, refletir em `docs/STATUS.md`, `docs/CHANGELOG.md` e `README.md`, abrir **Pull Request (PR)** para `main` (validado no *Preview Deployment* da Vercel) e realizar o merge após aprovação.

---

## 1. Prioridade Alta — Impacto Direto no Estudo e Segurança Operacional

- [ ] **P01 — Backup da base de dados pelo Admin**
  - **Objetivo:** permitir que o Admin gere um backup completo e restaurável do schema `gerador_revisao` (tabelas compartilhadas `subtemas_catalogo`, `provas_questoes`, além dos dados administrativos/individuais conforme necessidade de recuperação de desastre), salvo localmente no padrão `AAAA-MM-DD_backup_gerador_revisao.json` (em pasta ignorada pelo `.gitignore`, nunca versionado no Git).
  - **Forma recomendada (a confirmar na spec):** comando local exclusivo de console (`npm run admin:backup`, análogo a `npm run admin:senha`, usando `SUPABASE_SERVICE_ROLE_KEY` de `.env.local`) e/ou botão de download para o Admin no painel.

- [ ] **P02 — Sincronizar preferências no perfil (PC ↔ celular)**
  - **Objetivo:** persistir em `gerador_revisao.config_estudo_usuario` a **especialidade prestada** (ex.: `Psiquiatria`) e o **tema claro/escuro**, mantendo a mesma experiência entre computador e celular (hoje salvos apenas em `localStorage`).

- [ ] **P03 — Registro de Simulados e Provas na Íntegra (Domingos)**
  - **Objetivo:** tela/modal leve para lançar resultados de simulados/provas feitos em papel (banca, ano, acertos por Grande Área, nota total e tempo gasto), integrando esses resultados à curva de **Evolução** e ao indicador *"Na própria banca"* em `/estatisticas`.

- [ ] **P04 — Meta diária de questões ao vivo em Hoje (`/`)**
  - **Objetivo:** exibir no KPI principal de **Hoje** quantas questões já foram consolidadas **hoje** frente à meta diária configurada (ex.: `34 / 50 q hoje`), com barra de progresso independente da meta de blocos.

- [ ] **P05 — Notas de corte editáveis por banca**
  - **Objetivo:** permitir ajustar manualmente o **Corte alvo (%)** (1ª fase e nota final) de cada banca em `/agenda` ou `/estatisticas` para refletir novos editais ou hospitais específicos do PSU-MG / ENARE.

---

## 2. Prioridade Média — Qualidade de Vida e Produtividade

- [ ] **P06 — Histórico de sessões do Pomodoro (`45–50/18`)**
  - **Objetivo:** registrar no banco os ciclos de foco concluídos por dia (minutos líquidos focados, modo *Questões* vs *Teoria*) para acompanhar consistência semanal de horas líquidas.

- [ ] **P07 — Atalho rápido `+ Regra` em Hoje (`/`) e 6 Grandes Áreas (`/areas`)**
  - **Objetivo:** adicionar botão rápido ao lado de cada subtema para abrir `/regras` já pré-preenchido com a Grande Área e o subtema atual.

- [ ] **P08 — Comparativo de Evolução por Grande Área em `/estatisticas`**
  - **Objetivo:** permitir filtrar o gráfico de **Histórico de Evolução** para visualizar separadamente a evolução de cada uma das 6 Grandes Áreas ao longo do tempo.

- [ ] **P09 — Exportação de backup pessoal do usuário (`.json` / `.csv`)**
  - **Objetivo:** botão em `/importar` para qualquer usuário baixar uma cópia completa das próprias respostas consolidadas e regras de bolso (`AAAA-MM-DD_meu_backup.json`).

- [ ] **P11 — Inclusão de Favicon e Thumbnail (Open Graph) do projeto**
  - **Objetivo:** criar e configurar `favicon` (ícone da aba do navegador + `apple-icon` para atalho no celular) e imagem de `thumbnail` (*Open Graph* / Twitter Card em `src/app/` e `metadata` de `src/app/layout.tsx`) com a identidade visual do **Gerador de Revisão**.

- [ ] **P12 — Retirar botão de opções da Vercel da tela do usuário**
  - **Objetivo:** remover o botão/barra flutuante da plataforma da tela do usuário final:
    - **Produção / Preview (Vercel Toolbar):** desativar no painel da Vercel (*Project Settings → General → Vercel Toolbar → Off* em *Production* e *Pre-Production* + redeploy), pois a Vercel não permite desabilitar a Toolbar via `vercel.json` ou CLI.
    - **Ambiente local (`npm run dev`, opcional):** caso o botão visto localmente seja o indicador `N` do Next.js no canto inferior esquerdo, adicionar `devIndicators: false` em `next.config.ts`.

- [ ] **P13 — Sincronização das sessões socráticas com `/regras` + Alerta de Reincidência no cronograma (exclusivo Admin)**
  - **Objetivo:** fechar o ciclo entre as conversas socráticas salvas e o app:
    - **Importar Regras de Bolso em lote:** ler as seções `## 4. Regra de Bolso` dos arquivos `.md` de `sessoes-socraticas/conversas/` e subir direto para `/regras` sem copiar manualmente.
    - **Sinal de "Ponto Cego Crônico" na Agenda/FSRS:** se o mesmo subtema gerar 2 ou mais sessões socráticas (ou tiver travamento / 2 erros seguidos), agendar automaticamente uma bateria curta de confirmação em **+48h/+72h** e sinalizar em **Hoje (`/`)** *"Base teórica reincidente — revisar diretriz antes de insistir em novas questões"*.

- [ ] **P14 — Medição de "Antes × Depois" (ROI das sessões socráticas) em `/estatisticas` (exclusivo Admin)**
  - **Objetivo:** cruzar a data de cada sessão socrática registrada com a taxa de acerto nas questões do mesmo subtema **antes vs. depois** da sessão, evidenciando objetivamente quais pontos cegos foram sanados e quais voltaram a cair.

---

## 3. Prioridade Baixa — Infraestrutura Opcional

- [ ] **P10 — E-mails personalizados de convite e redefinição (SMTP próprio no Supabase)**
  - **Objetivo:** opcionalmente configurar provedor SMTP próprio no Supabase para customizar o visual dos e-mails de convite e recuperação de senha usando os templates já preparados em `supabase/templates/`.

---

## 4. Concluídas Recentemente (Referência)

- [x] **Base de 12 bancas (9.816 questões)** 100% classificadas no Contrato 3 (`SPEC-009`), unificadas e paginadas acima de 1.000 linhas (`005708f`).
- [x] **Regra do 1º dia de estudo + fila automática** com `after()` do Next.js 15 e Vercel Cron diário (`d96c8d2`).
- [x] **Reprojeção dinâmica da Agenda + Filtro de IDs de Erros por Dia e Tópico** (`e705039`).
- [x] **Notas de corte históricas (2024–2026) + seletor de especialidade (Psiquiatria + 12 Acesso Direto)** (`571a990`).
- [x] **Pomodoro Inteligente (`45–50/18`), botão seguro de Reset de Histórico e Tema Claro/Escuro** (`934adf4`).
- [x] **Prompt Socrático exclusivo do Admin + caminho completo dos temas até o último nível + rigor acadêmico Brasil × Internacional + `.gitignore` de `sessoes-socraticas/`** (PR #1 · `b2f6b52` · 2026-12-27).
- [x] **Exportação automática do Prompt Socrático em `sessoes-socraticas/prompts/` ao concluir bloco com erro teórico em Hoje (`/`) (exclusivo Admin)** (PR #2 · `2d595b9` · 2026-12-27).
