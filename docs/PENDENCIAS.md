# Pendências e Backlog Oficial de Melhorias — Gerador de Revisão

> **Última atualização:** 2026-12-28  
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

- [x] **P01 — Backup da base de dados pelo Admin** *(Concluído em 2026-12-27 · branch `feat/p01-backup-admin`)*
  - **Entregue:** botão no painel Admin (`/admin/usuarios` → `GET /api/admin/backup` compactado em `.json.gz` com SHA-256 para respeitar os limites de 4,5 MB da Vercel e paginação sequencial no Supabase Free Tier) **+** comando local de console `npm run admin:backup` (`scripts/backup-admin.mjs`, salvando direto em `backups/AAAA-MM-DD_backup_gerador_revisao.json[.gz]` sem passar pela Vercel, pasta ignorada no `.gitignore`), omitindo `collector_token_hash` por segurança.

- [x] **P03 — Registro de Simulados e Provas na Íntegra (Domingos)** *(Concluído em 2026-12-27 · branch `feat/p03-registro-simulados`)*
  - **Entregue:** migration `0008_simulados_usuario.sql` (`gerador_revisao.simulados_usuario` com RLS individual, também incluída no backup `P01`), serviço/validação `src/lib/simulados-service.ts`, modal leve **`+ Registrar Simulado`** e histórico em `/estatisticas` (com detalhamento opcional por 6 Grandes Áreas), plotagem integrada na curva de **Evolução** (marcadores roxos), soma automática no indicador **"Na própria banca"** e atalho direto **`Registrar Simulado →`** no card de Simulado em **Hoje (`/`)**. Na agenda e em fila prioritária em hoje (após P15) os simulados e prova antiga devem constar como "SIMULADO" no lugar de "GRANDE AREA"

- [x] **P04 — Meta diária de questões ao vivo em Hoje (`/`)** *(Concluído em 2026-12-27 · branch `feat/p04-meta-diaria-questoes`)*
  - **Entregue:** cálculo em tempo real em `src/lib/hoje-service.ts` (`questoesHoje`, `acertosHoje`, `taxaAcertoHoje`, `pctMetaQuestoesHoje`) e KPI dedicado **`Meta diária de questões`** em `src/components/hoje-queue-board.tsx` (`X / Y q hoje`, barra de progresso independente azul→verde ao atingir 100%, preservando acerto de hoje + total acumulado), coberto por TDD em `tests/unit/p04-meta-questoes-hoje.test.ts`.

- [x] **P16 — Geração de simulados (Balizamento & Bimestral)** *(Concluído em 2026-12-27 · branch `feat/p16-geracao-simulados`)*
  - **Entregue:** motor puro `src/lib/simulado-generator.ts`, API server-only `POST /api/simulados/gerar` e card **`Gerador de Simulados (IDs Prontos)`** em `/estatisticas` (com atalho direto no card de Simulado em **Hoje**): gera listas de `50/75/100/120` questões ponderadas pela ordem de preferência/pesos das Provas-Alvo, ignorando anuladas e equilibrando áreas — tanto no modo **Balizamento (geral)** quanto no modo **Bimestral (apenas subtemas já estudados pelo usuário, priorizando inéditas)** com botão **`Copiar IDs`** e download `.TXT`. Também concluído o ajuste do badge **`SIMULADO`** no lugar de `GRANDE ÁREA` em **Hoje** e **Agenda** + marcação automática dos domingos bimestrais na Projeção Adaptativa.

- [x] **P17 — Sugestão de questões por lista (Opção B — Híbrida)** *(Concluído em 2026-12-27 · branch `feat/p17-sugestao-questoes-bloco`)*
  - **Entregue:** motor puro `src/lib/lista-bloco-sugestao.ts` integrado em `hoje-service.ts` e nos cards de **Hoje (`/`)** (`Lista (Nq)` expansível com seletor instantâneo `8/12/15/20/25q`): sugere a quantidade exata por subdivisão (ponderada por fraqueza em Revisões via `tema_path` e por incidência nas Provas-Alvo em Estudo Novo via `tags_estrategia`), mostra quebra por Banca-Alvo e o split **Pré-teste × Fixação**.

- [x] **P18 — Rotina personalizada (Questionário Guiado em 5 passos)** *(Concluído em 2026-12-27 · branch `feat/p18-rotina-personalizada`)*
  - **Entregue:** motor puro `src/lib/rotina-personalizada.ts` + modal interativo em 5 passos (`src/components/rotina-wizard-modal.tsx`, validado em protótipo HTML antes da implementação) integrado em `/agenda` (`src/components/agenda-workspace.tsx`): coleta perfil (Internato, Plantonista, Dedicação Exclusiva ou Rotina Apertada), nível de base teórica, disponibilidade semanal por turno/±30 min, duração de bloco (`30/45/50 min`), ritmo de questões (calculando `meta_questoes_dia` em múltiplos de 5), provas-alvo com pesos e corte automático de matéria nova (~45d antes da 1ª prova), entregando prévia gráfica semanal, alertas de viabilidade e opção de **Aplicar (revisar)** ou **Aplicar e Salvar Agora**. Coberto por TDD em `tests/unit/p18-rotina-personalizada.test.ts`.

- [x] **P24 — Lista Híbrida de IDs (`70% IDs + 30% Livre`), Pré-teste Diagnóstico (Admin), Blindagem/Dosagem R+ e Predição Silenciosa de Provas-Alvo** *(Concluído em 2026-12-28 · branch `feat/p24-lista-hibrida-preteste-rplus`)*
  - **Entregue:** motor `selecionarQuestoesListaBloco` + `isProvaRPlus` em `src/lib/lista-bloco-sugestao.ts`, injeção de candidatas inéditas em `src/lib/hoje-service.ts`, painel enxuto `Lista (Nq)` em `src/components/hoje-queue-board.tsx` com campo digitável (`5–50`), `70%` IDs prontos (`~65%` Provas-Alvo + `~35%` Outras Bancas) + `30%` Cota Livre (fallback automático em estoque baixo), bloco dedicado **Pré-teste (5–8q)** exclusivo do Admin (inéditas recentes, 1 por subdivisão distinta, `0% R+`), blindagem automática contra `R+` em Predição/Incidência/Simulados com dosagem de até `~20%` de `R+` na Fixação de revisões `≥ 70%`, e restrição silenciosa do Bloco 4 de `/estatisticas` às Provas-Alvo do usuário. Coberto por TDD em `tests/unit/p24-lista-hibrida-preteste.test.ts` e `tests/unit/estatisticas-predicao.test.ts`.

- [x] **P05 — Notas de corte editáveis por banca** *(Concluído em 2026-12-28 · branch `feat/p05-notas-corte-editaveis`)*
  - **Entregue:** migration `supabase/migrations/0009_notas_corte_custom.sql` (`notas_corte_custom jsonb` em `gerador_revisao.config_estudo_usuario`, aplicada no Supabase remoto com RLS individual e incluída no backup `P01`), helpers puros em `src/lib/notas-corte-bancas.ts`, Server Action `salvarNotaCorteCustomAction` em `src/app/(workspace)/estatisticas/actions.ts` e edição inline no Drawer lateral de `/estatisticas` (`1ª fase %`, `Nota final %`, `Hospital / observação`, **`Salvar corte`**, **`Restaurar padrão`** e badge **`Editado`** nos cards com recálculo instantâneo do Delta, suportando inclusive bancas novas). Coberto por TDD em `tests/unit/notas-corte-bancas.test.ts`.

- [x] **P19 — Preceptor Socrático nativo no App via API do Gemini (exclusivo Admin)** *(Concluído em 2026-12-28 · branch `feat/p19-preceptor-socratico-gemini`)*
  - **Entregue:** migration `supabase/migrations/0010_sessoes_socraticas_admin.sql` (`gerador_revisao.sessoes_socraticas_usuario` com RLS exclusivo Admin, aplicada no Supabase remoto e incluída no backup `P01` — 12 tabelas), motor server-only `src/lib/gemini-socratico.ts` (`GEMINI_API_KEY` + `GEMINI_MODEL=gemini-3.5-flash`, streaming SSE + suporte opcional a `google_search` com fallback automático transparente), rotas exclusivas Admin (`/api/admin/socratico/chat`, `/resumo` e `/salvar` com bloqueio `403`) e Drawer interativo `src/components/preceptor-socratico-drawer.tsx` integrado em **Hoje (`/`)** e **6 Grandes Áreas (`/areas`)** com salvamento de **Regra de Bolso** em `/regras` + arquivamento pronto para `P13` e `P14`. Coberto por TDD em `tests/unit/p19-preceptor-gemini.test.ts`.

---

## 2. Prioridade Média — Qualidade de Vida e Produtividade

- [x] **P06 — Histórico de sessões do Pomodoro (`45–50/18`)** *(Concluído em 2026-12-28 · branch `feat/p06-historico-pomodoro`)*
  - **Entregue:** migration `supabase/migrations/0011_pomodoro_sessoes_usuario.sql` (`gerador_revisao.pomodoro_sessoes_usuario` com RLS individual e dedupe `UNIQUE (user_id, iniciada_em)`, aplicada no Supabase remoto e incluída no backup `P01` — 13 tabelas), núcleo puro `src/lib/pomodoro-historico.ts`, serviço server-only `src/lib/pomodoro-historico-service.ts`, rota `POST /api/pomodoro/sessoes`, gravação silenciosa em `src/components/pomodoro-timer.tsx` (sem alterar o visual minimalista do cronômetro), card `src/components/pomodoro-historico-card.tsx` em `/estatisticas` (4 KPIs, barras empilhadas Questões × Teoria em 7d/14d, sequência de dias e acordeão de sessões recentes com exclusão) e suíte TDD `tests/unit/p06-pomodoro-historico.test.ts` (5 testes).

- [x] **P25 — Revisão Ativa em `/regras` (Lacunas `{{...}}` Cloze) + Lembrete de Recuperação Pós-Teoria** *(Concluído em 2026-12-28 · branch `feat/p25-revisao-ativa-regras`)*
  - **Entregue:** parser puro e reversível `src/lib/regras-cloze.ts` (zero migration SQL), toggle **`Revisão ativa`** em `/regras` (`src/components/regras-bolso-board.tsx` + query params `?ativo=1&area=...` em `src/app/(workspace)/regras/page.tsx`) ocultando lacunas `{{...}}` em pílulas clicáveis `[ ••• ]` e ocultando o corpo de regras antigas sem marcação com **`Revelar regra`**, botão **`{{ Marcar lacuna }}`** na criação e edição, faixa discreta de recuperação pós-teoria em **Hoje (`/`)** ao concluir blocos (fora do Pomodoro, mantendo-o 100% intocado, com atalhos **`Feynman no Preceptor →`** e **`Revisão ativa em /regras →`**) e guia completo em [`docs/GUIA_PRECEPTOR_E_REVISAO_ATIVA.md`](./GUIA_PRECEPTOR_E_REVISAO_ATIVA.md). Coberto por TDD em `tests/unit/p25-regras-cloze.test.ts`.

- [x] **P07 — Atalho rápido `+ Regra` em Hoje (`/`) e 6 Grandes Áreas (`/areas`) + Formato Contrastivo (*Illness Script*)** *(Concluído em 2026-12-28 · branch `feat/p07-atalho-regra-contrastiva`)*
  - **Entregue:** helpers puros `montarUrlNovaRegra`, `parsearPrefillNovaRegra` e `MOLDE_REGRA_CONTRASTIVA` em `src/lib/regras-cloze.ts` (zero migration SQL), botão `+ Regra` nos cards de **Hoje (`/`)** (`src/components/hoje-queue-board.tsx`) e no Drawer de **6 Grandes Áreas (`/areas`)** (`src/components/areas-tree-explorer.tsx`), pré-preenchimento automático (Título, Grande Área, Motivo e vínculo `subtema_id`) + botão **`⚡ Molde contrastivo`** pronto para `{{lacunas}}` na criação e edição em `/regras` (`src/app/(workspace)/regras/page.tsx`, `src/components/regras-bolso-board.tsx`). Coberto por TDD em `tests/unit/p25-regras-cloze.test.ts` (9 testes).

- [x] **P08 — Comparativo de Evolução por Grande Área + Alerta "Maior Retorno por Hora" em `/estatisticas`** *(Concluído em 2026-12-28 · branch `feat/p08-evolucao-grande-area-roi`)*
  - **Entregue:** motor puro `src/lib/evolucao-areas.ts` (`calcularEvolucaoPorGrandeArea`, `calcularRetornoPorHoraAreas` e `extrairSimuladosPorArea`, zero migration SQL), integração em `src/lib/estatisticas-service.ts` e no Bloco 3 de `src/components/estatisticas-dashboard.tsx` com faixa **`⚡ Maior retorno por hora`** entre as 5 Grandes Áreas de peso igual (20% cada — `PMID 41689547`), 5 mini-cards clicáveis ordenados por ROI, chips de filtro `Geral | 6 Grandes Áreas` e gráfico SVG dedicado (`EvolucaoAreaSvg`) mostrando curva acumulada + curva semanal + simulados da área + linha de corte médio da 1ª fase. Coberto por TDD em `tests/unit/p08-evolucao-areas.test.ts` (4 testes).

- [x] **P09 — Exportação de backup pessoal do usuário (`.json` / `.csv`)** *(Concluído em 2026-12-28 · branch `feat/p09-backup-pessoal-usuario`)*
  - **Entregue:** núcleo puro `src/lib/user-backup.ts` (`AAAA-MM-DD_meu_backup.json` com checksum SHA-256 e sanitização de tokens, `AAAA-MM-DD_minhas_respostas.csv` e `AAAA-MM-DD_minhas_regras_bolso.csv` em UTF-8 BOM com mitigação contra formula injection), rota server-only `GET /api/meu-backup` (RLS individual `auth.uid() = user_id` + paginação `fetchAllSupabaseRows`), card `src/components/user-backup-card.tsx` em `/importar` (logo acima de Resetar Meu Histórico) e suíte TDD `tests/unit/p09-user-backup.test.ts` (4 testes).

- [x] **P11 — Inclusão de Favicon e Thumbnail (Open Graph) do projeto, thumbnail generico para todas as paginas e um thumbnail especifico para o envio de email** *(Concluído em 2026-12-28 · branch `feat/p11-p12-favicon-thumbnails-vercel`)*
  - **Entregue:** `src/app/icon.svg` (favicon vetorial), `src/app/apple-icon.tsx` (180×180 PNG), `src/app/opengraph-image.tsx` e `src/app/twitter-image.tsx` (1200×630 PNG genérico para todas as páginas com `metadataBase`/`openGraph`/`twitter` em `src/app/layout.tsx` e liberação no `src/middleware.ts`), `public/email-thumbnail.png` (1200×360 Retina específico de e-mail) e templates HTML responsivos em `supabase/templates/invite.html` e `recovery.html`. Coberto por TDD em `tests/unit/p11-p12-metadata.test.ts`.

- [x] **P12 — Retirar botão de opções da Vercel da tela do usuário** *(Concluído em 2026-12-28 · branch `feat/p11-p12-favicon-thumbnails-vercel`)*
  - **Entregue:** `devIndicators: false` em `next.config.ts` (remove o indicador `N` em ambiente local) e **Vercel Toolbar desativada via API da Vercel** no projeto `acme-f552/gerador-revisao` (`enablePreviewFeedback: false`, `enableProductionFeedback: false`, `live: false`). Coberto por `tests/unit/p11-p12-metadata.test.ts`.

- [ ] **P13 — Sincronização das sessões socráticas com `/regras` + Alerta de Reincidência + Dupla Confirmação com Transferência (exclusivo Admin)**
  - **Objetivo:** fechar o ciclo entre as conversas socráticas salvas e o app:
    - **Importar Regras de Bolso em lote:** ler as seções `## 4. Regra de Bolso` dos arquivos `.md` de `sessoes-socraticas/conversas/` e subir direto para `/regras` sem copiar manualmente.
    - **Sinal de "Ponto Cego Crônico" + Dupla Confirmação com Transferência na Agenda/FSRS (`PMID 39250798`, `PMID 39434098`):** se o mesmo subtema gerar 2 ou mais sessões socráticas (ou tiver travamento / 2 erros seguidos), agendar automaticamente **2 confirmações espaçadas (+48h/+72h e reforço seguinte) priorizando questões inéditas da mesma subdivisão (`tema_path`)** em vez de apenas repetir os mesmos IDs, provando transferência real, e sinalizar em **Hoje (`/`)** *"Base teórica reincidente — revisar diretriz antes de insistir em novas questões"*.

- [ ] **P14 — Medição de "Antes × Depois" (ROI das sessões socráticas) em `/estatisticas` (exclusivo Admin)**
  - **Objetivo:** cruzar a data de cada sessão socrática registrada com a taxa de acerto nas questões do mesmo subtema **antes vs. depois** da sessão, evidenciando objetivamente quais pontos cegos foram sanados e quais voltaram a cair.

- [x] **P15 — Ajustar Fila Prioritária em Hoje** *(Concluído em 2026-12-27 · branch `feat/p15-hoje-projecao-agenda`)*
  - **Entregue:** `montarResumoHoje` (`src/lib/hoje-service.ts`) passou a derivar `filaHoje` diretamente do Dia 0 de `montarProjecao28DiasDeBase` (`src/lib/agenda-projection.ts`), garantindo paridade 100% entre **Hoje (`/`)** e a **Projeção Adaptativa em Agenda (`/agenda`)** (revisões marcadas para o dia, estudos novos, dias de folga e Simulados de Domingo/Dia 1 com conclusão suportada).

- [ ] **P20 — Classificação assistida por Gemini Flash para novas provas PDF/CSV (`pdf-extractor/`)**
  - **Objetivo:** adicionar etapa opcional no `pdf-extractor/classificar_provas.py` usando Gemini Flash (*Structured Output JSON*, `GEMINI_API_KEY` local) apenas como fallback para questões de baixa confiança heurística frente aos 199 subtemas do catálogo `SPEC-009`, elevando a precisão na importação de provas novas (2026/2027).

- [ ] **P21 — Diagnóstico Semanal Inteligente ("Tutor de Domingo") em `/estatisticas` via Gemini (exclusivo Admin / cota controlada)**
  - **Objetivo:** botão sob demanda após o simulado de domingo que envia apenas métricas agregadas da semana (top temas errados, proporção `[1]..[5]`, simulados e gargalos das bancas-alvo) à API do Gemini (server-only) para gerar um plano tático de 1 página com os 3 ajustes de maior ganho de pontos.

- [ ] **P22 — Entrada em linguagem natural no Assistente de Rotina (`P18`) via Gemini Flash**
  - **Objetivo:** permitir que o usuário descreva sua rotina em texto livre (internato, plantões, trabalho, bancas-alvo) e o Gemini Flash converta em JSON estruturado da `Agenda Fixa`, blocos e metas para revisão e salvamento com 1 clique em `/agenda` (server-only, com controle de cota).

- [x] **P23 — Redesenho enxuto da Predição de Provas em `/estatisticas` (Opção 2: Card limpo + Drawer lateral)** *(Concluído em 2026-12-27 · branch `feat/p23-predicao-provas-drawer`)*
  - **Entregue:** cards da grade simplificados exibindo apenas **Banca + Tier + Nota Estimada (%) + Card compacto de Corte Médio**; ao clicar, abre **Drawer lateral direito** com troca rápida de banca em 1 clique, **Margem ±**, **Cobertura %**, **Confiança**, **"Na própria banca"**, observações do edital e lista ampliada de **Top 10 principais gargalos** ordenados por impacto na nota (`estatisticas-service.ts` + `estatisticas-dashboard.tsx`).

- [ ] **P26 — Treino Intercalado de Confundíveis (`[2] Confundi` · *Interleaving* & Hipercorreção) + Refutação no Preceptor IA**
  - **Objetivo:** gerar uma bateria opcional de **12–20 IDs embaralhados** combinando os 2–4 subtemas onde o usuário mais erra por `[2] Confundi` (discriminação diagnóstica diferencial e priorização por hipercorreção em erros de alta convicção — `PMID 31556629`, `PMID 35950522`, `PMID 27648988`), priorizando questões inéditas de transferência (`PMID 39250798`) e ajustando o prompt do **Preceptor IA** para ativar automaticamente o protocolo de **Refutação & Discriminação** (`PMID 32758215`) quando `motivoDominante === "confundi"`.

- [ ] **P27 — "Revisão da Noite" (5–10 min · Consolidação do Sono) em `/regras`**
  - **Objetivo:** adicionar filtro/atalho de 1 clique **`Revisão da noite`** que abre `/regras` já em **Modo Revisão Ativa (`P25`)** filtrando apenas as regras criadas/atualizadas hoje ou ligadas aos subtemas estudados/errados no dia (teto enxuto de ~5–8 cards para revisão rápida antes de dormir — `PMID 35749391`).

- [ ] **P28 — Prévia do Dia Seguinte (`Ver amanhã ▾`) + Destaque do "Sapo do Dia" em Hoje (`/`)**
  - **Objetivo:** exibir um acordeão discreto no rodapé de **Hoje (`/`)** com o Dia 1 da `montarProjecao28DiasDeBase` (ritual noturno de planejamento para eliminar fadiga decisória ao acordar) e destacar/ordenar no topo o bloco de maior carga cognitiva para execução no horário de pico.

- [ ] **P29 — Indicador de Calibração / Falso Domínio em `/estatisticas`**
  - **Objetivo:** adicionar na radiografia de erros já existente em `/estatisticas` um alerta objetivo de **Falso Domínio** destacando temas com acerto bruto alto (`≥ 75%`), porém alta taxa de `[5] Chute` ou `[2] Confundi`, combatendo ilusão de competência (`PMID 38406231`, `PMID 32758215`).

- [ ] **P30 — Ritmo de Prova (*Pacing* `min/questão`) nos Simulados e Diagnóstico de Estratégia de Prova**
  - **Objetivo:** calcular automaticamente `min/questão` no histórico de Simulados (`P03`) em `/estatisticas` comparado ao ritmo exigido pelas Provas-Alvo (`~2,5–3,0 min/q`), cruzando com erros de execução (`[3] Interpretação` + `[4] Atenção`) para diagnosticar pressa excessiva vs. risco de estourar o tempo (`PMID 42106816`).

- [ ] **P31 — *Mirror Step* (Espelho Cognitivo), Hipótese Independente 1º e Regra Contrastiva no Preceptor IA (exclusivo Admin)**
  - **Objetivo:** evoluir o protocolo do Preceptor IA (`P19` em `src/lib/gemini-socratico.ts` e `preceptor-socratico-drawer.tsx`) contra viés de automação (`PMID 43236066`, `PMID 42984493`): (1) exigir 1ª hipótese independente antes de liberar referências/síntese no modo Vinheta; (2) registrar em 1 linha no resumo `.md` o **`Viés/Gatilho do Erro`** (*Mirror Step*); e (3) gerar a **Regra de Bolso** automaticamente no formato contrastivo pronto para `{{lacunas}}` (`Se X → Y, e NÃO Z porque...`, `PMID 39434098`).

---

## 3. Prioridade Baixa — Infraestrutura Opcional

- [ ] **P10 — E-mails personalizados de convite e redefinição (SMTP próprio no Supabase)**
  - **Objetivo:** opcionalmente configurar provedor SMTP próprio no Supabase para customizar o visual dos e-mails de convite e recuperação de senha usando os templates já preparados em `supabase/templates/`.

- [ ] **P24 - Ligar regra de bolso a preceptor**
  - **Objetivo** ver se é possivel facilitar o registro das regras de bolso enquanto resolve se as qustoes e conectar as regras ao preceptor para gerar prompts melhor guiados às minhas dificuldades

- [ ] **P32 — Retry + Fallback automático de modelo no Preceptor IA para `HTTP 503`/`429` do Gemini (exclusivo Admin)**
  - **Objetivo:** em `src/lib/gemini-socratico.ts` (`abrirStreamGeminiSocratico` e `gerarResumoFechamentoGemini`), ao receber `HTTP 503` (pico temporário de demanda) ou `429`, executar 1 retry curto (~700 ms) e, se persistir, cair automaticamente para os modelos reserva validados na chave (`gemini-3-flash-preview` → `gemini-3.5-flash-lite`), exibindo mensagem clara em pt-BR caso todos estejam indisponíveis.

---

## 4. Concluídas Recentemente (Referência)

- [x] **Base de 12 bancas (9.816 questões)** 100% classificadas no Contrato 3 (`SPEC-009`), unificadas e paginadas acima de 1.000 linhas (`005708f`).
- [x] **Regra do 1º dia de estudo + fila automática** com `after()` do Next.js 15 e Vercel Cron diário (`d96c8d2`).
- [x] **Reprojeção dinâmica da Agenda + Filtro de IDs de Erros por Dia e Tópico** (`e705039`).
- [x] **Notas de corte históricas (2024–2026) + seletor de especialidade (Psiquiatria + 12 Acesso Direto)** (`571a990`).
- [x] **Pomodoro Inteligente (`45–50/18`), botão seguro de Reset de Histórico e Tema Claro/Escuro** (`934adf4`).
- [x] **Prompt Socrático exclusivo do Admin + caminho completo dos temas até o último nível + rigor acadêmico Brasil × Internacional + `.gitignore` de `sessoes-socraticas/`** (PR #1 · `b2f6b52` · 2026-12-27).
- [x] **Exportação automática do Prompt Socrático em `sessoes-socraticas/prompts/` ao concluir bloco com erro teórico em Hoje (`/`) (exclusivo Admin)** (PR #2 · `2d595b9` · 2026-12-27).
