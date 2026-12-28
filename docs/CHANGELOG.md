# Changelog

Todas as mudanças relevantes deste projeto serão documentadas aqui.

## [Unreleased]

- **P19 — Preceptor Socrático nativo no App via API do Gemini (exclusivo Admin):**
  - Migration `supabase/migrations/0010_sessoes_socraticas_admin.sql` (`gerador_revisao.sessoes_socraticas_usuario` com RLS exclusivo Admin, incluída no backup `P01` — 12 tabelas).
  - `src/lib/gemini-socratico.ts` (`GEMINI_API_KEY` server-only, `gemini-3.5-flash`, streaming SSE e fallback automático de `google_search`), rotas `/api/admin/socratico/{chat,resumo,salvar}` (bloqueio `403` não-Admin) e `src/components/preceptor-socratico-drawer.tsx` integrado em **Hoje (`/`)** e **6 Grandes Áreas (`/areas`)** salvando **Regra de Bolso** direto em `/regras` + arquivamento pronto para `P13`/`P14`. Coberto por TDD em `tests/unit/p19-preceptor-gemini.test.ts`.
- **P05 — Notas de corte editáveis por banca e especialidade em `/estatisticas`:**
  - Migration `supabase/migrations/0009_notas_corte_custom.sql` (`notas_corte_custom jsonb` em `gerador_revisao.config_estudo_usuario`).
  - `src/lib/notas-corte-bancas.ts`, `src/lib/estatisticas-service.ts`, `src/app/(workspace)/estatisticas/actions.ts` e `src/components/estatisticas-dashboard.tsx`: edição inline de **1ª fase (%)**, **Nota final (%)** e **Hospital/observação** no Drawer lateral de cada banca (incluindo bancas novas), badge **`Editado`** nos cards, recálculo imediato do Delta e botão **`Restaurar padrão`**. Coberto por TDD em `tests/unit/notas-corte-bancas.test.ts`.
- **P24 — Lista Híbrida de IDs (`70% IDs + 30% Cota Livre`), Pré-teste Diagnóstico (Admin), Blindagem/Dosagem R+ e Predição Silenciosa de Provas-Alvo:**
  - `src/lib/lista-bloco-sugestao.ts`, `src/lib/hoje-service.ts` e `src/components/hoje-queue-board.tsx`: painel enxuto `Lista (Nq)` com campo digitável (`5–50`), entregando `70%` em IDs prontos (`~65%` Provas-Alvo + `~35%` Outras Bancas) e `30%` em Cota Livre (com fallback automático), além de **Pré-teste Diagnóstico (5–8q)** exclusivo do Admin e dosagem de até `~20%` de questões `R+` apenas na Fixação de revisões `≥ 70%`.
  - `src/lib/estatisticas-service.ts`, `src/lib/agenda-service.ts` e `src/app/api/simulados/gerar/route.ts`: blindagem estatística ignorando provas `R+` em Predição, Incidência e Simulados de Acesso Direto, e exibição silenciosa apenas das Provas-Alvo cadastradas no Bloco 4 de `/estatisticas`. Coberto por TDD em `tests/unit/p24-lista-hibrida-preteste.test.ts` e `tests/unit/estatisticas-predicao.test.ts`.
- **Fix — Fuso horário oficial de Brasília (`America/Sao_Paulo`) em todo o app:**
  - `src/lib/date-br.ts` (`APP_TIMEZONE = "America/Sao_Paulo"`, `getHojeIso`), reexportado em `src/lib/hoje-service.ts` e aplicado nas rotas/componentes de data (Hoje `/`, Meta diária `P04`, Agenda `/agenda`, `.ICS`, snapshots `/estatisticas`, backup, exportações, prompt socrático e simulados): corrige a virada antecipada do dia às 21h BRT em servidores UTC (Vercel). Coberto por TDD em `tests/unit/date-br.test.ts`.
- **P18 — Assistente de Rotina Personalizada (Questionário Guiado em 5 passos em `/agenda`):**
  - `src/lib/rotina-personalizada.ts`, `src/components/rotina-wizard-modal.tsx` e `src/components/agenda-workspace.tsx`: questionário de 5 etapas (Perfil & Base → Disponibilidade Semanal por turnos/±30 min → Ritmo, Blocos e Meta de Questões → Provas-Alvo e Corte Automático de Matéria Nova → Prévia gráfica semanal com diagnósticos de viabilidade) com opção de aplicar no rascunho ou salvar diretamente na conta do usuário. Coberto por TDD em `tests/unit/p18-rotina-personalizada.test.ts`.
- **P23 — Redesenho enxuto da Predição de Provas em `/estatisticas` (Card limpo + Drawer lateral):**
  - `src/lib/estatisticas-service.ts` e `src/components/estatisticas-dashboard.tsx`: cards da grade simplificados exibindo apenas Banca, Tier, Nota Estimada (%) e Corte Médio; clique abre Drawer lateral direito (com troca rápida de banca, `Esc` para fechar, Margem ±, Cobertura, Confiança, *"Na própria banca"*, detalhamento do corte e Top 10 gargalos). Coberto por TDD em `tests/unit/estatisticas-predicao.test.ts`.
- **P17 — Sugestão de questões por subdivisão da lista do bloco em Hoje (`/`) (Opção B — Híbrida):**
  - `src/lib/lista-bloco-sugestao.ts`, `src/lib/hoje-service.ts` e `src/components/hoje-queue-board.tsx`: botão expansível `Lista (Nq)` nos cards de Hoje com recálculo instantâneo (`8/12/15/20/25q`), distribuição proporcional por subdivisões (`tema_path` por fraqueza em Revisões; `tags_estrategia` por incidência nas Provas-Alvo em Novos), distribuição por Banca-Alvo e split **Pré-teste × Fixação**. Coberto por TDD em `tests/unit/p17-sugestao-lista-bloco.test.ts`.
- **P16 — Geração de Simulados (Balizamento & Bimestral) + Ajuste do badge `SIMULADO` (`P03`):**
  - `src/lib/simulado-generator.ts`, `POST /api/simulados/gerar` e `src/components/simulado-generator-card.tsx`: geração de listas de IDs de questões ponderadas pelos pesos das Provas-Alvo (ignorando anuladas e priorizando inéditas) nos modos **Balizamento (geral)** e **Bimestral (apenas subtemas já estudados)**, com cópia em 1 clique e exportação `.TXT`.
  - `src/lib/agenda-projection.ts`, `src/components/hoje-queue-board.tsx` e `src/components/agenda-workspace.tsx`: blocos de simulado passam a exibir **`SIMULADO`** no lugar de Grande Área e domingos a cada ~2 meses são marcados como **Simulado Bimestral (Conteúdo Estudado)**. Coberto por TDD em `tests/unit/p16-geracao-simulados.test.ts`.
- **P04 — Meta diária de questões ao vivo em Hoje (`/`):**
  - `src/lib/hoje-service.ts` e `src/components/hoje-queue-board.tsx`: contador de questões consolidadas hoje (`X / Y q hoje`), taxa de acerto de hoje e barra de progresso independente da meta de blocos (destaque verde `✓ Meta batida` ao atingir 100%), coberto por TDD em `tests/unit/p04-meta-questoes-hoje.test.ts`.
- **P03 — Registro de Simulados e Provas na Íntegra (Domingos):**
  - Migration `supabase/migrations/0008_simulados_usuario.sql` (`gerador_revisao.simulados_usuario` com RLS individual, incluída no backup `P01` — 11 tabelas).
  - `src/lib/simulados-service.ts`, `src/app/(workspace)/estatisticas/actions.ts`, `src/components/simulados-modal-section.tsx`, `src/lib/estatisticas-service.ts`, `src/components/estatisticas-dashboard.tsx` e `src/components/hoje-queue-board.tsx`: modal **`+ Registrar Simulado`** (banca, ano, nota total, tempo e acertos por Grande Área), integração na curva de **Evolução** (losangos roxos), soma automática no indicador **"Na própria banca"** e atalho **`Registrar Simulado →`** no card de Simulado em **Hoje**. Coberto por TDD em `tests/unit/simulados-p03.test.ts`.
- **P15 — Paridade 100% entre Fila Prioritária de Hoje (`/`) e Projeção Adaptativa em Agenda (`/agenda`):**
  - `src/lib/hoje-service.ts`, `src/lib/agenda-projection.ts`, `src/lib/agenda-service.ts`, `src/app/(workspace)/actions.ts` e `src/components/hoje-queue-board.tsx`: **Hoje** agora consome diretamente o Dia 0 de `montarProjecao28DiasDeBase` (mesmos estudos novos, revisões marcadas para o dia, folgas e Simulados de Domingo/Dia 1, com conclusão suportada em `agenda_itens_usuario`). Coberto por TDD em `tests/unit/p15-hoje-agenda-paridade.test.ts`.
- **P01 — Backup local da base de dados pelo Admin (botão no painel `.json.gz` + CLI `npm run admin:backup`):**
  - `src/lib/admin-backup.ts`, `src/lib/admin-backup-service.ts` e `GET /api/admin/backup`: exportação server-only das 10 tabelas do schema `gerador_revisao` (escopos `completo` e `compartilhado`), paginação sequencial por tabela (respeitando limites do Supabase Free Tier), compactação Gzip `.json.gz` (respeitando o limite de 4,5 MB da Vercel Free Tier), checksum `SHA-256` e omissão de `collector_token_hash` em `perfis`.
  - `src/components/admin-backup-card.tsx` integrado em `/admin/usuarios`.
  - `scripts/backup-admin.mjs` + `scripts/lib/admin-backup-core.mjs` (`npm run admin:backup`, com `--gzip`, `--scope=compartilhado`, `--out=backups`): gera backup local direto em `backups/` (ignorado no `.gitignore`) sem passar pela Vercel.
  - Suíte TDD em `tests/unit/admin-backup.test.ts` (6 testes).
- **Exportação automática do Prompt Socrático ao concluir bloco em Hoje (`/`) (exclusivo Admin):**
  - `src/lib/prompt-socratico.ts` (`gerarArquivoPromptSocratico`), `src/lib/local-folder-export.ts` (File System Access API + `IndexedDB` + resolução automática para `prompts/` + fallback download `.md`) e `src/components/hoje-queue-board.tsx` (botão `Vincular pasta prompts/` + salvamento automático de `AAAA-MM-DD_prompt_<slug>.md` ao concluir bloco com erro teórico), coberto por testes TDD em `tests/unit/etapa-b-fsrs.test.ts`.
- **Prompt Socrático exclusivo do Admin + `.gitignore` para `sessoes-socraticas/`:**
  - `src/lib/prompt-socratico.ts` (`podeUsarPromptSocratico`), `src/app/(workspace)/page.tsx`, `src/components/hoje-queue-board.tsx`, `src/app/(workspace)/areas/page.tsx` e `src/components/areas-tree-explorer.tsx`: restringe a exibição do botão **Prompt Socrático** exclusivamente para contas com `role = 'admin'`, coberto por teste TDD em `tests/unit/etapa-b-fsrs.test.ts`.
  - `.gitignore`: ignora a pasta local `sessoes-socraticas/` (prompts e conversas socráticas do Admin no Antigravity).
- Próximas melhorias seguem [`docs/PENDENCIAS.md`](./PENDENCIAS.md) em branches dedicadas via **Pull Request**.

## [1.0.0] — 2026-12-27 (Primeira Versão Estável)

### Adicionado
- **Pomodoro Inteligente (`45–50 min foco` + `18 min descanso`), Tema Claro/Escuro e Reset Seguro de Histórico:**
  - `src/lib/theme.ts`, `src/components/theme-toggle.tsx`, `src/app/layout.tsx` (script anti-FOUC) e `src/app/globals.css`: seletor de tema **Claro / Escuro** (Google Workspace Dark Mode preservando as 6 cores das Grandes Áreas e gráficos SVG) + `tests/unit/theme.test.ts`.
  - `src/lib/pomodoro.ts` + `GET /api/pomodoro/ultima-questao` + `src/components/pomodoro-timer.tsx` no `AppShell`: iniciado manualmente pelo usuário, inicia os 18 min de descanso automaticamente após a 1ª questão concluída depois dos 45 min (via Tampermonkey) ou emite notificação interativa aguardando confirmação quando o usuário está vendo teoria + `tests/unit/pomodoro.test.ts` (4 testes TDD).
  - `resetMyHistoryAction` + `src/components/reset-history-card.tsx` em `/importar`: limpeza individual do próprio histórico de treinos mediante confirmação `RESETAR`, preservando provas compartilhadas (9.816 questões), catálogo oficial, agenda, regras de bolso e token do coletor.
- **Notas de Corte Históricas por Banca e Especialidade + Melhorias de Agenda e Erros:**
  - `src/lib/notas-corte-bancas.ts` + seletor de especialidade em `/estatisticas`: média histórica (2024–2026) da **1ª fase (objetiva)** e **nota final** (quando há currículo/prática) nas 12 bancas para **Psiquiatria** (padrão) e mais 12 especialidades de Acesso Direto, exibindo o delta frente à Nota Estimada + `tests/unit/notas-corte-bancas.test.ts`.
  - `src/lib/agenda-projection.ts` + `src/components/agenda-workspace.tsx`: reprojeção instantânea dos 28 dias ao trocar o tipo de semana (*Padrão / Leve / Sprint*) ou os minutos disponíveis de cada dia.
  - `src/lib/erros-filter.ts` + `src/components/estatisticas-dashboard.tsx`: filtro por **Dia**, **Tópico** e busca rápida ao copiar IDs de erros.
- **Regra do 1º Dia de Estudo + Processamento Automático da Fila (Next.js `after()` + Vercel Cron):**
  - `src/lib/algoritmo.ts`, `src/lib/hoje-service.ts` e `src/lib/agenda-service.ts`: tópicos estudados pela 1ª vez hoje já têm a 1ª revisão calculada pelas respostas do dia, mas nunca entram como tarefa de revisão no mesmo dia (agendados automaticamente para dia posterior na Agenda 28d).
  - `src/app/api/coletor/respostas/route.ts`: processamento automático em segundo plano via `after()` logo após responder `202 Accepted` ao Tampermonkey.
  - `src/app/api/cron/processar-fila/route.ts` + `vercel.json`: Cron diário de segurança na Vercel (compatível com Free Tier), protegido por `Authorization: Bearer <CRON_SECRET>`.
  - `src/lib/supabase/pagination.ts`: paginação paralela para contornar `max_rows = 1000` do PostgREST em `provas_questoes` e `respostas_usuario`.
- **Pré-Classificador em Lote (`pdf-extractor/classificar_provas.py` — v2.1):**
  - Pré-classificação determinística em Python stdlib guiada pelo catálogo oficial `SPEC-009` (`.csv` ou `.json`), com pontuação IDF por raridade, expansão de siglas médicas, compatibilidade com CSVs legados e `SPEC-006`, preservação de revisões manuais (`--sobrescrever` opcional) e suíte TDD `pdf-extractor/test_classificar_provas.py` (6 testes).
- **Etapa B concluída (Motor FSRS $S/D/R$, Agenda Evoluída, Refino Bayesiano e Prompt Socrático):**
  - Migration `supabase/migrations/0007_fsrs_e_marcos_agenda.sql` aplicada no Supabase remoto (`estabilidade_dias`, `dificuldade_fsrs` em `progresso_subtema_usuario`; `minutos_por_bloco`, `meta_questoes_dia`, `data_inicio_preparacao`, `data_limite_materia_nova`, `descanso_progressivo` em `config_estudo_usuario`).
  - `src/lib/algoritmo.ts`: `chute = 0.0`, motor `calcularEstadoFsrs` (Estabilidade $S$, Dificuldade $D$, Recuperabilidade $R$, Erros de Execução `interpretacao`/`atencao` sem penalizar $S$, alertas de execução/teoria, teto 45d + teto dinâmico `~20%` na reta final) e `calcularRegimeDescansoTerco`.
  - `src/lib/agenda-service.ts` + `src/components/agenda-workspace.tsx`: presets de 1 clique (*Semana Padrão / Leve / Sprint Final*), blocos `30/45/50 min` (padrão `45`), meta diária `50 q/dia`, marco de início (*Simulado de Balizamento* Dia 1), corte `18/09` (Reta Final automática), domingos reservados a simulados/provas e regime de descanso progressivo por terços.
  - `src/lib/estatisticas-service.ts` + `src/components/estatisticas-dashboard.tsx`: suavização Bayesiana (`m = 5`), perfis calibrados de dificuldade das bancas e fallback por `caderno_nome` em *"Na própria banca"*, preservando zero dados fictícios.
  - `src/lib/prompt-socratico.ts`, `src/lib/hoje-service.ts`, `src/components/hoje-queue-board.tsx`, `src/lib/areas-view-service.ts` e `src/components/areas-tree-explorer.tsx`: persistência FSRS ao concluir blocos, badges `⚠ Execução` / `⚠ Base teórica`, e ações rápidas **Copiar IDs de Erros** e **Prompt Socrático** (6 turnos blindados, sem API externa) em `/` e `/areas` + `tests/unit/etapa-b-fsrs.test.ts`.
- **Etapa A concluída (Nova `/estatisticas` de 4 Blocos + Snapshots + Zero Dados Fictícios):**
  - Migration `supabase/migrations/0006_historico_evolucao_usuario.sql` (`gerador_revisao.historico_evolucao_usuario` com RLS individual) aplicada no Supabase remoto.
  - `SPEC-007` atualizada com os parâmetros aprovados de ciência cognitiva (FSRS, `chute = 0.0`, Erros de Execução, blocos 45 min, marcos `18/09`, descansos progressivos e snapshots).
  - Nova página `/estatisticas` (`src/lib/estatisticas-service.ts`, `src/app/(workspace)/estatisticas/actions.ts`, `src/components/estatisticas-dashboard.tsx`) seguindo exatamente o protótipo aprovado (Relatório expansível por Matéria e Subdivisões, Matriz SVG de Quadrantes `65% × 500q`, Evolução SVG com `Registrar Snapshot Hoje` e snapshot automático ao importar respostas, Predição por banca apenas para CSVs importados, Erros de Execução e botão `Copiar IDs de Erros`) + `tests/unit/estatisticas-predicao.test.ts`.
- **Estágio 5B concluído (v1 Completa — `/estatisticas`, `/agenda` + `.ICS`, `/regras` e E2E):**
  - `src/lib/estatisticas-service.ts` + `src/components/estatisticas-dashboard.tsx`: Matriz de Quadrantes (`65% / 500q`), radiografia de erros `[1]..[5]`, evolução semanal, top fraquezas e incidência das provas compartilhadas cruzada com o desempenho do usuário.
  - `src/lib/agenda-service.ts` + `src/components/agenda-workspace.tsx` + `src/app/(workspace)/agenda/actions.ts` + `GET /api/agenda/ics`: Agenda Fixa semanal, provas-alvo + pesos, modo da trilha, divisão Revisão × Estudo Novo com sugestão automática, projeção de 28 dias e exportação RFC-5545 `.ICS`.
  - `src/lib/regras-service.ts` + `src/components/regras-bolso-board.tsx` + `src/app/(workspace)/regras/actions.ts`: Regras de Bolso estilo Google Keep com CRUD completo, busca e filtros.
  - Suíte TDD `tests/unit/bloco-5b.test.ts` (4 testes) + `tests/e2e/auth.spec.ts` ampliado para todas as rotas e endpoints protegidos.
- **Contrato 3 (`SPEC-009` — Catálogo Canônico Universal da Trilha `cronograma.pdf`):**
  - Migration `supabase/migrations/0005_catalogo_contrato_spec009.sql` (`subtema_secundario`, `aliases`, `ativo`, `updated_at`) aplicada no Supabase remoto com 199 tarefas ativas de `resources/cronograma.pdf` (preservando 116 antigos como `ativo = false`).
  - `src/lib/parsers/catalogo-trilha.ts` (`limparNumeralTemaCentral`, desdobramento por `+`, parser/exportador CSV e JSON) + `src/lib/catalogo-service.ts` (`vincularSubtemaEstrito`, `previewCatalogoAdmin`, `sincronizarCatalogoAdmin`) + `tests/unit/catalogo-trilha.test.ts` (6 testes TDD).
  - Endpoint server-only `GET /api/catalogo/export?format=csv|json` e card `src/components/catalogo-trilha-card.tsx` em `/importar` (exportação universal + sincronização com prévia exclusiva do Admin).
  - Página **Hoje (`/`)** atualizada: título = `subtema_principal`, subtítulo = `tema_central` sem numeral final, badge da Grande Área em CAIXA ALTA com 6 cores exclusivas e aviso `"Tarefas iniciais. Resolva questões para atualizar."` quando `totalRespostas === 0`.
- **Estágio 5A concluído (Rotina Diária: `/importar`, `/` Hoje e `/areas`):**
  - `src/lib/importar-provas-service.ts` + `previewRespostasJsonParaUsuario` + `src/components/manual-import-cards.tsx`: upload manual com prévia (`novos/atualizáveis/duplicados/inválidos`) para JSON individual (`SPEC-005`) e CSV compartilhado de provas (`SPEC-006`, exclusivo Admin).
  - `src/lib/hoje-service.ts` + `src/app/(workspace)/actions.ts` + `src/components/hoje-queue-board.tsx`: fila executável de Hoje priorizada por `src/lib/algoritmo.ts`, marcação de bloco concluído com atualização de `progresso_subtema_usuario` e transparência da trava `em_dia`.
  - `src/lib/areas-view-service.ts` + `src/components/areas-tree-explorer.tsx`: árvore dinâmica das 6 Grandes Áreas com chips de filtro/zona, busca e Drawer lateral com desempenho efetivo ($D_{\text{eff}}$), distribuição de motivos (`1..5`) e últimas questões.
  - Suíte TDD `tests/unit/bloco-5a.test.ts` (5 testes).
- **CLI exclusiva de console para senha do Admin (`npm run admin:senha`):**
  - `scripts/definir-senha-admin.mjs` + `scripts/lib/admin-password-core.mjs` + `tests/unit/admin-password-cli.test.ts`: pergunta a senha e confirmação de forma oculta no console (bloqueia argumentos de CLI e execução não interativa), cria/atualiza a senha do Admin oficial (`bru.rin@gmail.com`) diretamente no banco de dados (Supabase Auth junto aos demais usuários) e garante `role = 'admin'` em `gerador_revisao.perfis`, mantendo zero senhas no repositório.
- **Fila de Ingestão por Usuário + Domínios Oficiais Dev/Prod (`ADR-0005` rev.):**
  - Migration `supabase/migrations/0004_fila_ingestao_usuario.sql` (tabela `gerador_revisao.fila_ingestao_usuario` com RLS `auth.uid() = user_id` e índice para automação futura via Cron).
  - `src/lib/fila-ingestao-service.ts` + `tests/unit/fila-ingestao.test.ts`: validação de payload, enfileiramento (`202 Accepted` em `POST /api/coletor/respostas`), contagem pendente e processamento em lote por usuário (`processMyQueueAction`).
  - Componente `src/components/queue-process-card.tsx` (botão **Processar minha fila**) integrado em `/` (Hoje) e `/importar`.
  - `src/lib/env.ts` e `collector/medtracker-collector.user.js` (`v4.0.1`) configurados com domínios oficiais `http://localhost:3000` (dev) e `https://gerador-revisao.vercel.app` (prod), `@connect` restrito (sem `@connect *`) e presets de 1 clique em `⚙ Config`.
- **Estágio 4 concluído (Coletor v4.0 Direto + API + Extrator Python v2.0):**
  - `ADR-0005` + migration `supabase/migrations/0003_collector_token.sql` (`collector_token_hash` SHA-256 `UNIQUE` em `gerador_revisao.perfis`).
  - `src/lib/collector-token.ts`, `src/lib/importar-respostas-service.ts` (serviço compartilhado de ingestão direta em `respostas_usuario`), endpoint `POST /api/coletor/respostas` (isolado por `Bearer <token>` multi-usuário/multi-máquina) e card **Conectar Coletor** na tela `/importar`.
  - `collector/medtracker-collector.user.js` (`v4.0.0`, `GM_xmlhttpRequest` exclusivo sem fallback `fetch`, `⚙ Config`, fila transitória por token) + `tests/unit/collector-contract.test.ts` + `tests/unit/collector-token.test.ts`.
  - `pdf-extractor/extrair_provas.py` (`v2.0`, 5 bugs corrigidos, validado 800/800 em `ipsemg.pdf`) + `pdf-extractor/requirements.txt` + `pdf-extractor/test_extrair_provas.py` + `pdf-extractor/README.md`.
- **Estágio 3 concluído (TDD em `src/lib/`):**
  - `src/lib/parsers/respostas-json.ts` + `tests/unit/respostas-json.test.ts` + `tests/fixtures/respostas-sample.json` (`SPEC-005`).
  - `src/lib/parsers/provas-csv.ts` + `tests/unit/provas-csv.test.ts` + `tests/fixtures/provas-sample.csv` (`SPEC-006`).
  - `src/lib/catalogo-subtemas.ts` (202 subtemas da Trilha ENARE) + `src/lib/areas.ts` (6 Grandes Áreas dinâmicas + vinculação automática) + `tests/unit/areas-catalogo.test.ts` + migration seed `supabase/migrations/0002_seed_subtemas_catalogo.sql`.
  - `src/lib/algoritmo.ts` + `tests/unit/algoritmo.test.ts` (`SPEC-007` — $D_{\text{eff}}$, incidência ponderada, intervalo alvo, trava `em_dia`, Score `45/35/20`, sugestão de divisão e fila anti-bola de neve).
- **Estágio 2 concluído:**
  - Bootstrap Next.js (App Router) + TypeScript + Tailwind CSS v4 + Zod + Vitest + Playwright + `.env.example` (somente variáveis server-only).
  - Cliente Supabase 100% server-only (`src/lib/supabase/server.ts`, `src/lib/supabase/admin.ts`) conectado ao schema `gerador_revisao` + `src/middleware.ts` com cookies `HttpOnly`.
  - Autenticação completa: `/login` (com "Esqueci minha senha"), `/auth/confirm` (`token_hash` no domínio do app), `/definir-senha` e logout.
  - Tela minimalista do Admin (`/admin/usuarios`) com convite por e-mail e exclusão de usuário (bloqueando auto-exclusão).
  - App Shell estilo Google Apps (`src/components/app-shell.tsx`) + rotas base (`/`, `/areas`, `/importar`, `/estatisticas`, `/agenda`, `/regras`).
  - Testes TDD iniciais (`tests/unit/env.test.ts` com guard contra `NEXT_PUBLIC_SUPABASE_*`, `tests/unit/auth-rules.test.ts` e `tests/e2e/auth.spec.ts`).
- **Estágio 1 concluído:** `SPEC-007` aprovada, `SPEC-008` (`docs/specs/08-modelo-dados-supabase.md`) criada e migration SQL inicial `supabase/migrations/0001_schema_gerador_revisao.sql` (8 tabelas no schema `gerador_revisao` + RLS + `is_admin()`).
- `SPEC-007` (`docs/specs/07-algoritmo-revisao-e-agenda.md`): algoritmo transparente por subtemas (202 subtemas da coluna `Tarefa` da `TRILHA ENARE`), pesos `45% Incidência / 35% Fraqueza / 20% Atraso`, trava `Em dia` e sugestão automática de divisão Revisão × Estudo Novo.
- `README.md` completo na raiz do projeto abrangendo arquitetura total, módulos (`src/`, `collector/`, `pdf-extractor/`, `supabase/`, `tests/`) e Guia do Usuário (iniciar, usar e encerrar o sistema).
- Pasta isolada `pdf-extractor/` para extração local em Python de PDFs grandes (até 26+ MB).
- Especificações `SPEC-004` (System Design & Design System Google Apps), `SPEC-005` (Contrato JSON de Respostas) e `SPEC-006` (Contrato CSV de Provas + correções do `pdf-extractor/`).
- Infraestrutura de controle Antigravity em `.agents/`:
  - `.agents/skills.json` e `.agents/hooks.json` (`secret-guard` ativo).
  - Skills: `spec-driven-dev`, `tdd-workflow`, `supabase-nextjs-vercel`, `medtracker-domain-rules`, `qa-verification`.
- Governança e especificações em `docs/`:
  - `docs/specs/` (Visão Geral, RFs, RNFs, Matriz de Rastreabilidade e Template).
  - `docs/adr/0001-governanca-e-controle.md`, `0002-arquitetura-cloud-supabase-vercel-tdd.md` e `0003-nextjs-minimalista-schema-e-ingestao.md`.
  - `docs/STATUS.md` e `docs/CHANGELOG.md`.
- Esqueleto minimalista de diretórios padrão Next.js (`src/app/`, `src/components/`, `src/lib/`), `supabase/migrations/`, `collector/` e `tests/`.
- Repositório Git local inicializado com `.gitignore` para Next.js/Vercel/Supabase/TDD.

### Alterado
- **Estágio 1.1 concluído:** `SPEC-004`, `SPEC-005` e `SPEC-006` marcadas como `Aprovadas` (junto com o plano de preparação de infra do Estágio 2); `STATUS.md`, `03-matriz-rastreabilidade.md` e `README.md` atualizados.
- `ADR-0004` e toda a documentação (`SPEC-004`, `SPEC-005`, `SPEC-006`, `01/02/03-specs`, `GEMINI.md`, `README.md`, skills e `STATUS.md`) atualizados para o modelo **multi-usuário simples por convite do Admin**:
  - **Supabase 100% oculto (server-only):** nenhuma variável `NEXT_PUBLIC_SUPABASE_*` nem acesso direto do navegador ao Supabase; links de convite/redefinição via `/auth/confirm` no domínio da Vercel.
  - **Privacidade total:** dados e controles de estudo individuais por usuário (inclusive o Admin enxerga apenas os próprios dados); base de provas CSV compartilhada em leitura para todos.
  - **Admin minimalista:** apenas convidar por e-mail e excluir usuário existente.
- `.gitignore` atualizado para ignorar `resources/*.pdf`, `resources/*.csv` e `resources/*.json` (proteção contra versionamento acidental de dados pessoais/marca d'água).

### Removido
- Skill obsoleta `.agents/skills/sqlite-concurrency-guard/` após mudança arquitetural aprovada para Supabase PostgreSQL.
