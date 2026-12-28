# Status do Projeto — Gerador de Revisão

> **Última atualização:** 2026-12-28  
> **Versão atual:** **`v1.0.0` (Primeira Versão Estável em Produção — `https://gerador-revisao.vercel.app`)**  
> **Governança pós-`v1.0.0`:** a branch `main` permanece estável; todas as novas melhorias de [`docs/PENDENCIAS.md`](./PENDENCIAS.md) (`P01`..`P23`) devem ser desenvolvidas em **branches dedicadas** e integradas via **Pull Request (PR)**.

## 1. Concluído
- [x] **Estágio 0:** Infraestrutura de controle Antigravity (`.agents/`), `GEMINI.md`, `.gitignore`, GitHub (`bruno-rinaldi/gerador-revisao`), ADRs (`0001`..`0005`) e estrutura minimalista de pastas.
- [x] **Estágio 1:** `SPEC-004..008` aprovadas e migration `0001_schema_gerador_revisao.sql` pronta (8 tabelas base + RLS).
- [x] **Estágio 2:** Bootstrap Next.js + Tailwind v4 + Vitest + Playwright + Auth Server-Only (`/login`, `/auth/confirm`, `/definir-senha`, `/admin/usuarios`) + Shell Google Apps.
- [x] **Estágio 3:** Núcleo puro em TDD (`src/lib/`): parsers JSON/CSV, catálogo dos 202 subtemas + migration seed `0002`, árvore dinâmica das 6 Grandes Áreas e motor do algoritmo (`SPEC-007`).
- [x] **Estágio 4:** Módulos auxiliares, API de coleta em fila e extrator Python validados (`ADR-0005`):
  - Migrations `0003_collector_token.sql` (`collector_token_hash` SHA-256 `UNIQUE` em `perfis`) e `0004_fila_ingestao_usuario.sql` (`fila_ingestao_usuario` com RLS `auth.uid() = user_id` e índice para futuro Cron).
  - `src/lib/collector-token.ts`, `src/lib/importar-respostas-service.ts`, `src/lib/fila-ingestao-service.ts`, endpoint `POST /api/coletor/respostas` (`202 Accepted` na fila com isolamento estrito multi-usuário/multi-máquina) e `QueueProcessCard` (botão **Processar minha fila** em `/` e `/importar`).
  - Domínios oficiais configurados em `src/lib/env.ts` e `collector/medtracker-collector.user.js` (`v4.0.1`, `@connect localhost` e `@connect gerador-revisao.vercel.app`, presets `Produção (Vercel)` e `Local (localhost)`, `GM_xmlhttpRequest` exclusivo sem fallback `fetch`).
  - `pdf-extractor/extrair_provas.py` (`v2.0`, 5 bugs corrigidos, 800/800 validado em `ipsemg.pdf`, cabeçalho `SPEC-006 v1.0`) + `pdf-extractor/test_extrair_provas.py`.
  - Comando local exclusivo de console `npm run admin:senha` (`scripts/definir-senha-admin.mjs` + `scripts/lib/admin-password-core.mjs`) para criar/recriar a senha do Admin (`bru.rin@gmail.com`) direto no banco (Supabase Auth + `role = 'admin'` em `gerador_revisao.perfis`), sem armazenar senhas no repositório.
- [x] **Estágio 5A (Rotina Diária Google Apps):**
  - `/importar`: upload manual com prévia para `.json` individual (`SPEC-005`) e `.csv` compartilhado de provas (`SPEC-006`, somente Admin) via `src/lib/importar-provas-service.ts` + `src/components/manual-import-cards.tsx`.
  - `/` (**Hoje**): fila real priorizada por `src/lib/algoritmo.ts` (`src/lib/hoje-service.ts` + `src/components/hoje-queue-board.tsx`) com botão **Concluir bloco**, atualização de `progresso_subtema_usuario` e transparência da trava **Em dia**.
  - `/areas` (**6 Grandes Áreas**): árvore expansível real por `tema_path` + chips de filtro/zona + **Drawer lateral** (`src/lib/areas-view-service.ts` + `src/components/areas-tree-explorer.tsx`).
- [x] **Contrato 3 (`SPEC-009` — Catálogo Canônico Universal `cronograma.pdf`):**
  - Migration `supabase/migrations/0005_catalogo_contrato_spec009.sql` aplicada no Supabase remoto (`199` tarefas ativas de `resources/cronograma.pdf`, `116` antigas preservadas com `ativo = false`).
  - `src/lib/parsers/catalogo-trilha.ts` + `src/lib/catalogo-service.ts` + `GET /api/catalogo/export` + `src/components/catalogo-trilha-card.tsx` + `tests/unit/catalogo-trilha.test.ts` (6 testes TDD).
  - Página **Hoje (`/`)**: título = `subtema_principal` (desdobrado por `+`), subtítulo = `tema_central` sem numeral final, Grande Área em CAIXA ALTA com 6 cores exclusivas e aviso `"Tarefas iniciais. Resolva questões para atualizar."` quando `totalRespostas === 0`.
- [x] **Estágio 5B (Estatísticas, Agenda 28d/`.ICS`, Regras de Bolso e E2E):**
  - `/estatisticas`: Matriz de Quadrantes (`65% / 500 questões`), radiografia de erros `[1]..[5]`, evolução semanal, top fraquezas e incidência nas provas compartilhadas (`src/lib/estatisticas-service.ts` + `src/components/estatisticas-dashboard.tsx`).
  - `/agenda`: configuração individual de provas-alvo + pesos, Agenda Fixa semanal, modo da trilha, divisão Revisão × Estudo Novo com sugestão automática, cadernos ignorados, projeção de 28 dias e download `.ICS` em `GET /api/agenda/ics` (`src/lib/agenda-service.ts` + `src/components/agenda-workspace.tsx`).
  - `/regras`: CRUD completo estilo Google Keep em `regras_bolso_usuario` com busca e filtro por Grande Área (`src/lib/regras-service.ts` + `src/components/regras-bolso-board.tsx`).
  - Testes TDD (`tests/unit/bloco-5b.test.ts`) + E2E Playwright ampliado (`tests/e2e/auth.spec.ts`).
- [x] **Etapa A (Nova `/estatisticas` — 4 Blocos do Protótipo + Snapshots + Zero Dados Fictícios):**
  - Migration `supabase/migrations/0006_historico_evolucao_usuario.sql` aplicada no Supabase remoto (RLS `auth.uid() = user_id`).
  - `src/lib/estatisticas-service.ts` (`calcularAnaliseDesempenho`, `registrarSnapshotEvolucaoUsuario`) + `src/app/(workspace)/estatisticas/actions.ts` + nova `src/components/estatisticas-dashboard.tsx` (Relatório expansível, Matriz SVG `65% × 500q`, Evolução SVG + Snapshot automático/manual, Predição real por banca CSV, Erros de Execução e Copiar IDs de Erros) + `tests/unit/estatisticas-predicao.test.ts`.
- [x] **Etapa B (Motor FSRS, Agenda Evoluída, Refino Bayesiano e Ações Rápidas):**
  - Migration `supabase/migrations/0007_fsrs_e_marcos_agenda.sql` aplicada no Supabase remoto (`estabilidade_dias`, `dificuldade_fsrs`, `minutos_por_bloco`, `meta_questoes_dia`, `data_inicio_preparacao`, `data_limite_materia_nova`, `descanso_progressivo`).
  - `src/lib/algoritmo.ts`: `chute = 0.0`, `calcularEstadoFsrs` ($S, D, R$, `interpretacao`/`atencao` sem derrubar $S$, teto 45d + teto dinâmico `~20%` na reta final), `calcularRegimeDescansoTerco` e `avaliarPrioridadeSubtema` integrado ao FSRS.
  - `src/lib/agenda-service.ts` + `src/components/agenda-workspace.tsx`: presets de Semana Atípica (*Padrão / Leve / Sprint Final*), blocos `30/45/50 min` (padrão `45`), meta diária `50 q/dia`, Dia 1 = *Simulado de Balizamento*, corte `18/09` (Reta Final automática), domingos = Simulado/Prova e descanso progressivo por terços.
  - `src/lib/estatisticas-service.ts` + `src/components/estatisticas-dashboard.tsx`: suavização Bayesiana (`m = 5`), perfis calibrados das bancas e fallback por `caderno_nome` para *"Na própria banca"* (mantendo estritamente zero dados fictícios).
  - `src/lib/prompt-socratico.ts`, `src/lib/hoje-service.ts`, `src/components/hoje-queue-board.tsx`, `src/lib/areas-view-service.ts` e `src/components/areas-tree-explorer.tsx`: persistência FSRS ao concluir blocos, alertas `⚠ Execução` / `⚠ Base teórica`, e ações **Copiar IDs de Erros** + **Prompt Socrático** (6 turnos blindados, zero dependência de API externa) + `tests/unit/etapa-b-fsrs.test.ts`.

- [x] **Pré-Classificador em Lote (`pdf-extractor/classificar_provas.py`):**
  - Utilitário Python stdlib (zero dependências extras) guiado pelo catálogo oficial `SPEC-009` (`.csv` ou `.json`) que converte CSVs extraídos (`SPEC-006`) ou legados para o contrato `SPEC-006 v1.0`, preservando linhas já classificadas manualmente e validado por `pdf-extractor/test_classificar_provas.py` (6 testes TDD).

- [x] **Automação da Fila + Regra do 1º Dia de Estudo + Paginação Supabase:**
  - `src/lib/supabase/pagination.ts` (`fetchAllSupabaseRows`): contorna o limite `max_rows = 1000` do PostgREST em `provas_questoes` (9.816 questões / 12 bancas unificadas) e `respostas_usuario`.
  - Regra do 1º dia (`src/lib/algoritmo.ts`, `src/lib/hoje-service.ts`, `src/lib/agenda-service.ts`): respostas do 1º dia de estudo já calculam a 1ª revisão no FSRS, mas nunca geram tarefa de revisão no mesmo dia (agendada automaticamente em dia posterior na Agenda 28d).
  - Processamento automático da fila via `after()` do Next.js 15 em `POST /api/coletor/respostas` + rede de segurança via Vercel Cron diário (`GET /api/cron/processar-fila` + `vercel.json` protegido por `CRON_SECRET`).

- [x] **Agenda Dinâmica + Filtro de IDs de Erros + Notas de Corte Históricas (2024–2026):**
  - `src/lib/agenda-projection.ts`: reprojeção instantânea dos 28 dias em `/agenda` ao alternar tipo de semana (*Padrão / Leve / Sprint*) ou minutos diários.
  - `src/lib/erros-filter.ts`: filtro por **Dia**, **Tópico** e busca rápida ao copiar IDs de erros em `/estatisticas`.
  - `src/lib/notas-corte-bancas.ts` + seletor de especialidade em `/estatisticas`: média histórica de corte (1ª fase objetiva + nota final quando houver currículo/prática) nas 12 bancas para **Psiquiatria** e 12 demais principais especialidades de Acesso Direto, com comparativo direto contra a Nota Estimada.

- [x] **Pomodoro Inteligente (`45–50 min foco` + `18 min descanso`) e Reset Seguro de Histórico:**
  - `src/lib/pomodoro.ts`, `src/app/api/pomodoro/ultima-questao/route.ts` e `src/components/pomodoro-timer.tsx` acoplado ao `AppShell`: gatilho automático na 1ª questão concluída após os 45 min + notificação interativa em modo Teoria (ou teto 50 min) aguardando resposta para iniciar os 18 min de descanso + `tests/unit/pomodoro.test.ts`.
  - `resetMyHistoryAction` (`src/app/(workspace)/importar/actions.ts`) + `src/components/reset-history-card.tsx` em `/importar` (confirmação `RESETAR`, RLS individual, preservando provas compartilhadas, catálogo, agenda e token).

- [x] **P01 — Backup Local da Base de Dados pelo Admin (`gerador_revisao`):**
  - `src/lib/admin-backup.ts`, `src/lib/admin-backup-service.ts`, `GET /api/admin/backup` (compactação `.json.gz` nível 6 + paginação sequencial por tabela + SHA-256 + omissão de `collector_token_hash`), `src/components/admin-backup-card.tsx` em `/admin/usuarios`, comando local `npm run admin:backup` (`scripts/backup-admin.mjs` + `scripts/lib/admin-backup-core.mjs` gravando em `backups/`) e `tests/unit/admin-backup.test.ts` (6 testes TDD).

- [x] **P15 — Fila Prioritária de Hoje 100% alinhada à Projeção Adaptativa de Agenda:**
  - `src/lib/hoje-service.ts`, `src/lib/agenda-projection.ts`, `src/lib/agenda-service.ts`, `src/app/(workspace)/actions.ts` e `src/components/hoje-queue-board.tsx`: fonte única de verdade (Dia 0 de `montarProjecao28DiasDeBase`), suporte à conclusão de blocos `simulado` e suíte TDD em `tests/unit/p15-hoje-agenda-paridade.test.ts` (3 testes).

- [x] **P03 — Registro de Simulados e Provas na Íntegra (Domingos):**
  - Migration `supabase/migrations/0008_simulados_usuario.sql` (`gerador_revisao.simulados_usuario` com RLS `auth.uid() = user_id`), incluída no backup `P01` (11 tabelas), `src/lib/simulados-service.ts`, Server Actions (`criarSimuladoAction`, `excluirSimuladoAction`), `src/components/simulados-modal-section.tsx` integrado ao Bloco 3 (Evolução) e Bloco 4 (*"Na própria banca"*) de `/estatisticas`, atalho no card de Simulado em **Hoje (`/`)** e suíte TDD em `tests/unit/simulados-p03.test.ts`.

- [x] **P04 — Meta Diária de Questões ao Vivo em Hoje (`/`):**
  - `src/lib/hoje-service.ts` (`questoesHoje`, `acertosHoje`, `taxaAcertoHoje`, `pctMetaQuestoesHoje`), `src/components/hoje-queue-board.tsx` (KPI `X / Y q hoje` com barra de progresso própria independente dos blocos) e suíte TDD `tests/unit/p04-meta-questoes-hoje.test.ts` (3 testes).

- [x] **P16 — Geração de Simulados (Balizamento & Bimestral) + Badge `SIMULADO`:**
  - `src/lib/simulado-generator.ts`, `POST /api/simulados/gerar`, `src/components/simulado-generator-card.tsx` em `/estatisticas`, badge `SIMULADO` + marco bimestral (~2 meses) em `src/lib/agenda-projection.ts`, `src/components/hoje-queue-board.tsx` e `src/components/agenda-workspace.tsx`, coberto por TDD em `tests/unit/p16-geracao-simulados.test.ts`.

- [x] **P17 — Sugestão de Questões por Subdivisão da Lista do Bloco (Opção B — Híbrida):**
  - `src/lib/lista-bloco-sugestao.ts`, `src/lib/hoje-service.ts` e `src/components/hoje-queue-board.tsx`: painel expansível `Lista (Nq)` em cada card de Hoje (`8/12/15/20/25q`) com distribuição por subdivisões (fraqueza em Revisões / incidência de `tags_estrategia` em Novos), distribuição por Banca-Alvo e split **Pré-teste × Fixação**, coberto por TDD em `tests/unit/p17-sugestao-lista-bloco.test.ts` (5 testes).

- [x] **P23 — Redesenho Enxuto da Predição de Provas em `/estatisticas` (Card Limpo + Drawer Lateral + Top 10 Gargalos):**
  - `src/lib/estatisticas-service.ts` (gargalos ampliados de 3 para até 10 temas por banca) e `src/components/estatisticas-dashboard.tsx` (cards minimalistas só com `%` + Corte Médio, abrindo Drawer lateral direito com troca rápida de banca, Margem/Cobertura/Confiança, *"Na própria banca"* e Top 10 gargalos com barras), validado em `tests/unit/estatisticas-predicao.test.ts`.

- [x] **P18 — Assistente de Rotina Personalizada em `/agenda` (Questionário Guiado em 5 Passos):**
  - `src/lib/rotina-personalizada.ts`, `src/components/rotina-wizard-modal.tsx` e `src/components/agenda-workspace.tsx`: questionário guiado (Perfil & Base → Semana Real por turnos/±30 min → Ritmo & Blocos → Provas-Alvo & Marcos → Prévia gráfica semanal com diagnósticos de viabilidade) integrado diretamente à `config_estudo_usuario` (sem migration SQL) com opções *Aplicar na Agenda (revisar)* e *Aplicar e Salvar Agora*, coberto por TDD em `tests/unit/p18-rotina-personalizada.test.ts` (5 testes).

- [x] **P24 — Lista Híbrida de IDs (`70% IDs + 30% Livre`), Pré-teste Diagnóstico (Admin), Blindagem/Dosagem R+ e Predição Silenciosa de Provas-Alvo:**
  - `src/lib/lista-bloco-sugestao.ts`, `src/lib/hoje-service.ts`, `src/components/hoje-queue-board.tsx`, `src/lib/estatisticas-service.ts`, `src/lib/agenda-service.ts` e `src/app/api/simulados/gerar/route.ts`: painel enxuto `Lista (Nq)` com campo digitável (`5–50`), `70%` IDs prontos + `30%` Cota Livre, Pré-teste (5–8q) exclusivo Admin, blindagem de Acesso Direto contra `R+` (com dosagem de até `~20%` em revisões `≥ 70%`) e Predição em `/estatisticas` restrita silenciosamente às Provas-Alvo do usuário. Coberto por TDD em `tests/unit/p24-lista-hibrida-preteste.test.ts` e `tests/unit/estatisticas-predicao.test.ts`.

- [x] **P05 — Notas de Corte Editáveis por Banca e Especialidade (`/estatisticas`):**
  - Migration `supabase/migrations/0009_notas_corte_custom.sql` aplicada no Supabase remoto (`notas_corte_custom jsonb` em `config_estudo_usuario`), `src/lib/notas-corte-bancas.ts`, `src/lib/estatisticas-service.ts`, `src/app/(workspace)/estatisticas/actions.ts` (`salvarNotaCorteCustomAction`) e edição inline no Drawer lateral de `src/components/estatisticas-dashboard.tsx` (com `Restaurar padrão`, suporte a bancas novas e recálculo imediato do Delta), validado em `tests/unit/notas-corte-bancas.test.ts`.

- [x] **P19 — Preceptor Socrático Nativo via API do Gemini + NIH/PubMed + Pasta Local + 3 Modos (Exclusivo Admin):**
  - Migration `supabase/migrations/0010_sessoes_socraticas_admin.sql` aplicada no Supabase remoto (`gerador_revisao.sessoes_socraticas_usuario`, incluída no backup `P01` — 12 tabelas), `src/lib/gemini-socratico.ts` (`GEMINI_API_KEY` server-only, `gemini-3.5-flash`, streaming SSE e 3 modos `Vinheta / Feynman / Roteiro 2PL2R`), `src/lib/pubmed-referencias.ts` (busca gratuita Europe PMC / NIH PubMed com PMIDs reais clicáveis), `src/lib/socratico-markdown.ts` + `src/lib/local-folder-export.ts` (gravação automática `.md` em `sessoes-socraticas/conversas/` e `referencias/` mantendo o Supabase enxuto), rotas `/api/admin/socratico/{chat,referencias,resumo,salvar}` e `src/components/preceptor-socratico-drawer.tsx` integrado em `/` (inclusive botão `Preceptor pós-pré-teste →` na faixa do Pré-teste `P24`) e `/areas`. Validado em `tests/unit/p19-preceptor-gemini.test.ts` e `tests/unit/p19-pubmed-e-modos.test.ts`.

- [x] **P25 — Revisão Ativa em `/regras` (`{{...}}` Cloze reversível) + Lembrete Pós-Teoria (Fora do Pomodoro):**
  - Parser puro `src/lib/regras-cloze.ts` (zero migration SQL, 100% reversível), toggle **`Revisão ativa`** + barra de sessão + botão **`{{ Marcar lacuna }}`** em `src/components/regras-bolso-board.tsx` e `src/app/(workspace)/regras/page.tsx` (`?ativo=1&area=...`), faixa discreta pós-conclusão de bloco em `src/components/hoje-queue-board.tsx` com atalhos **`Feynman no Preceptor →`** (Admin) e **`Revisão ativa em /regras →`** mantendo `pomodoro-timer.tsx` 100% intocado, e guia prático em `docs/GUIA_PRECEPTOR_E_REVISAO_ATIVA.md`. Validado em `tests/unit/p25-regras-cloze.test.ts` (7 testes TDD).

- [x] **P06 — Histórico de Sessões do Pomodoro (`45–50/18`) em `/estatisticas`:**
  - Migration `supabase/migrations/0011_pomodoro_sessoes_usuario.sql` aplicada no Supabase remoto (`gerador_revisao.pomodoro_sessoes_usuario`, RLS individual, incluída no backup `P01` — 13 tabelas), núcleo `src/lib/pomodoro-historico.ts`, serviço `src/lib/pomodoro-historico-service.ts`, rota `POST /api/pomodoro/sessoes`, gravação silenciosa em `src/components/pomodoro-timer.tsx` (zero alteração visual) e `src/components/pomodoro-historico-card.tsx` em `/estatisticas` (4 KPIs, barras empilhadas Questões × Teoria 7d/14d, streak e acordeão de sessões com exclusão). Validado em `tests/unit/p06-pomodoro-historico.test.ts` (5 testes TDD).

- [x] **P07 — Atalho rápido `+ Regra` em `/` e `/areas` + Formato Contrastivo (*Illness Script*):**
  - Helpers `montarUrlNovaRegra`, `parsearPrefillNovaRegra` e `MOLDE_REGRA_CONTRASTIVA` em `src/lib/regras-cloze.ts`, botões `+ Regra` em `src/components/hoje-queue-board.tsx` e no Drawer de `src/components/areas-tree-explorer.tsx`, e pré-preenchimento automático (Grande Área, subtema, motivo e `subtema_id`) + botão **`⚡ Molde contrastivo`** em `src/components/regras-bolso-board.tsx` e `src/app/(workspace)/regras/page.tsx`. Validado em `tests/unit/p25-regras-cloze.test.ts` (9 testes TDD).

- [x] **P08 — Comparativo de Evolução por Grande Área + Alerta "Maior Retorno por Hora" em `/estatisticas`:**
  - Motor puro `src/lib/evolucao-areas.ts` (zero migration SQL), `evolucaoPorArea` em `src/lib/estatisticas-service.ts` e Bloco 3 aprimorado em `src/components/estatisticas-dashboard.tsx` (alerta `⚡ Maior retorno por hora` entre as 5 Grandes Áreas, 5 mini-cards clicáveis por ROI, filtro `Geral | 6 Grandes Áreas` e gráfico `EvolucaoAreaSvg` com curva semanal + simulados da área + linha de corte médio da 1ª fase). Validado em `tests/unit/p08-evolucao-areas.test.ts` (4 testes TDD).

- [x] **P09 — Exportação de Backup Pessoal do Usuário (`.json` / `.csv`) em `/importar`:**
  - Núcleo puro `src/lib/user-backup.ts` (JSON completo pessoal com SHA-256 + CSVs UTF-8 BOM de respostas e regras de bolso), rota `GET /api/meu-backup` (RLS individual + paginação `fetchAllSupabaseRows`) e card `src/components/user-backup-card.tsx` em `/importar`. Validado em `tests/unit/p09-user-backup.test.ts` (4 testes TDD).

- [x] **P11 + P12 — Identidade Visual (Favicon, Apple Icon, Thumbnails OG + E-mail) e Remoção da Barra Vercel / Next.js:**
  - `src/app/icon.svg`, `src/app/apple-icon.tsx`, `src/app/opengraph-image.tsx`, `src/app/twitter-image.tsx`, `src/app/layout.tsx` (`metadataBase`/`openGraph`/`twitter`), `src/middleware.ts` (liberação de ícones/previews), `public/email-thumbnail.png` + templates `supabase/templates/{invite,recovery}.html`, `devIndicators: false` em `next.config.ts` e Vercel Toolbar desativada via API (`enablePreviewFeedback: false`, `enableProductionFeedback: false`). Validado em `tests/unit/p11-p12-metadata.test.ts` (4 testes TDD).

## 2. Roadmap de Estágios (Com Controle e Aprovação por Etapa)
- **Estágio 1:** ~~Especificações, Contratos, Algoritmo e Modelo de Dados~~ *(Concluído)*
- **Estágio 2:** ~~Bootstrap técnico + Auth Server-Only + Tela Admin + Shell Google Apps~~ *(Concluído)*
- **Estágio 3:** ~~Núcleo puro em TDD (`src/lib/`) + Seed SQL~~ *(Concluído)*
- **Estágio 4:** ~~Módulos isolados `collector/` (Tampermonkey) e `pdf-extractor/` (Python) + API de Fila~~ *(Concluído)*
- **Estágio 5A + SPEC-009:** ~~`/importar`, `/` Hoje, `/areas` + Contrato 3 (`cronograma.pdf`) + Infra Produção~~ *(Concluído)*
- **Estágio 5B:** ~~`/estatisticas`, `/agenda` + `.ICS`, `/regras` + E2E Playwright~~ *(Concluído)*
- **Próximas melhorias (lista oficial a seguir):** acompanhe e priorize em [`docs/PENDENCIAS.md`](./PENDENCIAS.md) (`P13`, `P14`, `P20`..`P22`, `P26`..`P32`; concluídos: toda a Prioridade Alta + `P06`..`P09`, `P11`, `P12` e `P25`).

## 3. Lembretes Operacionais
- **Antes do `npm install` (Estágio 2):** confirmar exclusão de `node_modules/` e `.next/` na sincronização em nuvem de `Central_Principal`.
- **Privacidade / Git:** `resources/*.pdf`, `resources/*.csv` e `resources/*.json` permanecem ignorados no `.gitignore`.
- **Schema Supabase:** `gerador_revisao` — zero objetos em `public`, acesso 100% server-only.
