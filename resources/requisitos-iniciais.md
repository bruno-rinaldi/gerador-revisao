# PROMPT DE INICIALIZAÇÃO PARA NOVA JANELA (LEIA ANTES DE EXECUTAR QUALQUER AÇÃO)

> **Instruções para o Modelo:**
> Você está assumindo o papel de engenheiro de software sênior e arquiteto de sistemas responsável por continuar e estabilizar o projeto **MedTracker v3.0** (sistema local de acompanhamento de estudos para Residência Médica integrado ao Estratégia MED).
>
> **Regra de ouro — Não gere código ainda:**
> 1. Leia todo o levantamento de requisitos abaixo com atenção.
> 2. **Avalie** a arquitetura atual, os pontos de atrito (especialmente a sincronização em tempo real e o erro `database is locked` no SQLite) e as regras de negócio de agrupamento médico.
> 3. **Discuta comigo** suas conclusões, possíveis riscos, dúvidas em aberto e o plano de ação proposto.
> 4. **Aguarde minha confirmação explícita** antes de editar ou gerar qualquer arquivo de código.

---

# 1. Visão Geral do Projeto

O **MedTracker v3.0** é uma aplicação local em Python + SQLite + Interface Web (HTML/CSS/JS em arquivo único embutido no servidor) combinada com um **Userscript Tampermonkey** que intercepta passivamente as respostas do usuário na plataforma **Estratégia MED**.

### Objetivo Principal
- Automatizar a captura de questões respondidas no Estratégia MED **em tempo real** (sem depender de exportação manual de arquivos `.json`).
- Alimentar um algoritmo de revisão espaçada (**FSRS**), gerar agenda semanal adaptativa de 28 dias, controlar um cronograma de **50 semanas** e calcular **predição de desempenho em 12 provas de residência**.
- Exibir painéis visuais interativos (árvore expansível por área/tema/subtema, matriz de quadrantes com corte em 65% / 500q, histórico de evolução e cards de predição por banca).

---

# 2. Arquitetura Atual e Stack

- **Servidor Web Local:** `painel_web.py` (usando `http.server.HTTPServer` em `http://127.0.0.1:8765`).
- **Banco de Dados:** SQLite local (`medtracker.db`).
- **Módulos Python auxiliares importados por `painel_web.py`:**
  - `init_db.py` (`inicializar_banco`)
  - `importar_json.py` (`importar_arquivo_json`, `garantir_colunas_subtema`)
  - `sync_gcal.py` (`status_integracao`, `sincronizar_agenda_gcal`, `gerar_ics`)
  - `analise_desempenho.py` (`obter_analise_completa`)
  - `recursos_v3.py` (tabelas v3, backup automático, watcher de pastas `importar/` e `Downloads`, snapshots de evolução, anotações/regras de bolso, presets de agenda)
  - `gerador_agenda.py` (`obter_fila_fsrs`, `obter_fila_teoria`, `gerar_cronograma_50_semanas`)
- **Coleta de Dados (Navegador):** Tampermonkey userscript **`MedTracker - Leitura Passiva (PC + Celular)`** (`v2.7-rt`), rodando em `https://*.estrategia.com/*`, interceptando `fetch` e `XMLHttpRequest` nas rotas `/bff/questions/`.
- **Ambiente do Usuário:** Windows (PowerShell), Python via `py painel_web.py`, Google Chrome.

---

# 3. Requisitos Funcionais (RF)

### RF01 — Captura Passiva e Sincronização em Tempo Real
- O userscript deve interceptar:
  - Respostas individuais: `PUT/POST /bff/questions/{id}/answer`
  - Listas/cadernos: `/bff/questions/notebooks/{uuid}/questions` e `/bff/questions/notebooks/{uuid}`
  - Pastas: `/bff/questions/folders/...` (com filtro para **ignorar a pasta/listas `"mel"`** e expurgar respostas vindas dela).
- Deve realizar parse de hierarquia de tópicos usando separador `[$$]` (ou `>`), preferindo `is_main` quando tiver `>= 3` níveis e usando o caminho mais profundo caso `is_main` seja raso (ex.: apenas `"Cirurgia"`).
- Deve corrigir datas inválidas vindas da API (ex.: `0-12-31` ou ano `< 2020`) usando a data local de hoje.
- Deve enviar automaticamente cada questão capturada/classificada para `POST http://127.0.0.1:8765/api/importar` (array JSON), usando `GM_xmlhttpRequest` com fallback para `fetch`.
- Deve manter botão flutuante **MT** arrastável com fila de classificação de erros (`nao_sei`, `confundi`, `interpretacao`, `atencao`, `chute`) e botão de backup `Baixar JSON`.

### RF02 — Servidor Web, CORS e Auto-Atualização da Tela
- `painel_web.py` deve responder a `OPTIONS` com cabeçalhos CORS liberados:
  - `Access-Control-Allow-Origin: *`
  - `Access-Control-Allow-Methods: GET, POST, OPTIONS`
  - `Access-Control-Allow-Headers: Content-Type`
  - `Access-Control-Allow-Private-Network: true`
- Endpoint `GET /api/versao_dados`: retorna `{ "total_respostas": int, "ultimo_id": int }`.
- O frontend deve consultar `/api/versao_dados` a cada **5 segundos** e recarregar dashboard, cronograma e análise automaticamente quando houver novidade, exibindo um toast `+X questão(ões) sincronizada(s) em tempo real!`.
- Manter watcher em background (`_watcher_auto_import`) a cada 30s para arquivos `respostas_*.json` em `importar/` ou `Downloads`.

### RF03 — Agrupamento Exato das 6 Grandes Áreas (Gráfico "Quantidade de Questões por Tema")
No gráfico expansível **Quantidade de Questões por Tema (53 Temas Centrais)** da aba **Análise & Predição de Provas**, a organização inicial **DEVE** seguir exatamente estas **6 Grandes Áreas**:

1. **Clínica Médica** *(com subgrupos por especialidade ao clicar em `+`)*:
   - Cardiologia, Endocrinologia, Infectologia, Pneumologia, Gastroenterologia, Hepatologia, Nefrologia, Hematologia, Neurologia, Reumatologia e **Dermatologia**.
2. **Cirurgia**:
   - Trauma, Abdome Agudo, Temas Gerais em Cirurgia, Cirurgia do Trato Digestivo, Cirurgia Infantil e **Especialidades Cirúrgicas** (exceto o que está destacado em Outros).
3. **Ginecologia e Obstetrícia** *(unificadas; ao clicar em `+`, abre os subgrupos **Ginecologia** e **Obstetrícia**, e dentro deles os respectivos temas e subtemas)*.
4. **Pediatria**:
   - Todos os temas pediátricos.
5. **Medicina Preventiva**:
   - SUS, Ética Médica, Medidas de Associação, Epidemiologia, Vigilância e Prevenção e Atenção Básica.
6. **Outros** *(DEVE conter exatamente estas 4 especialidades ao expandir `+`)*:
   - **Psiquiatria**
   - **Oftalmologia** *(puxada dinamicamente da árvore do Estratégia MED caso existam questões)*
   - **Otorrinolaringologia** *(puxada dinamicamente da árvore do Estratégia MED caso existam questões)*
   - **Ortopedia**

*(Nota: o primeiro gráfico superior, **Relatório de Desempenho por Matéria e Subdivisões**, continua refletindo o `tema_path` original exportado pelo Estratégia MED.)*

### RF04 — Demais Abas e Funcionalidades Existentes (Não Quebrar)
- **Aba 1 (Painel FSRS & Agenda Semanal):** KPIs, Fila de Revisão Prioritária (FSRS), Agenda de 28 dias com checkboxes de conclusão, Diagnóstico de Erros, botão de copiar IDs de erros e Caderno de Regras de Bolso.
- **Aba 2 (Cronograma 50 Semanas):** Barra de progresso, filtros por fase/status, alteração de status salva no SQLite e recálculo por data de início / modo (`hibrido`, `trilha`, `incidencia`).
- **Aba 3 (Análise & Predição de Provas):**
  - Gráfico de barras por matéria/subdivisões (toggle `% de acertos` vs `Total de questões`).
  - Matriz de Quadrantes (corte em **65%** no eixo X e **500 questões** no eixo Y).
  - Gráfico **Quantidade de Questões por Tema** (com as 6 Grandes Áreas do RF03).
  - Gráfico de Histórico de Evolução (Acerto Geral × Nota Média Q1).
  - Cards de Predição de Desempenho nas 12 Provas (Q1/Q2).
- **Aba 4 (Configurar Agenda Fixa):** CRUD de slots por dia da semana e minutos, presets (`padrao`, `leve`, `sprint`), exportação `.ICS` e sincronização opcional com Google Calendar.

---

# 4. Requisitos Não Funcionais (RNF)

- **RNF01 — Concorrência e Estabilidade do SQLite:**
  - Todas as conexões SQLite devem usar `timeout=30.0` e `PRAGMA busy_timeout = 30000;`.
  - O banco deve operar em modo **`WAL`** (`PRAGMA journal_mode = WAL;`, `PRAGMA synchronous = NORMAL;`).
  - Operações de escrita (`importar`, `auto_import`, `watcher`, `backup`, `snapshot`, `anotações`, `status`, `agenda`) devem ser serializadas via `threading.Lock()` (`IMPORT_LOCK`).
- **RNF02 — Arquivo Único no Frontend:**
  - Todo HTML, CSS e JS do painel permanecem embutidos na constante `HTML_PAGE` dentro de `painel_web.py`.
- **RNF03 — Diagnóstico Claro:**
  - Logs claros no console do navegador (`[MT sync GM]`, `[MT sync fetch]`) e no servidor Python para facilitar depuração.

---

# 5. Estado Atual e Problemas em Aberto (Ponto de Partida)

1. **Ponte Navegador → Servidor Validada:**
   - Foi confirmado via console do Chrome (contexto `Tampermonkey`) que `fetch("http://127.0.0.1:8765/api/versao_dados")` e `fetch("http://127.0.0.1:8765/api/importar", { method: "POST", ... })` **chegam ao servidor Python** (não há bloqueio de CORS nem PNA).
   - O `PUT https://api.estrategia.com/bff/questions/{id}/answer` está sendo interceptado normalmente pelo userscript.
   - Nota: digitar `GM_xmlhttpRequest` diretamente no console do Chrome gera `ReferenceError: GM_xmlhttpRequest is not defined` porque a API só existe dentro do escopo fechado do userscript (no fallback com `fetch`, o teste manual funciona).

2. **Bloqueio Ativo — `400 Bad Request: "Erro ao importar JSON: database is locked"`:**
   - Mesmo com apenas uma instância do `painel_web.py` aberta, o `POST /api/importar` retornou `400` com `database is locked`.
   - Foi proposto adicionar `conectar_db()` (`timeout=30.0`, `busy_timeout=30000`), `PRAGMA journal_mode=WAL` e `IMPORT_LOCK` em `painel_web.py`.
   - **Problema observado:** após aplicar o novo `painel_web.py`, os arquivos `medtracker.db-wal` e `medtracker.db-shm` **ainda não foram criados** na pasta do projeto.
   - **Hipóteses a investigar junto comigo antes de mexer no código:**
     - `importar_json.py`, `recursos_v3.py` ou outro módulo auxiliar está abrindo conexões SQLite sem `timeout=30.0`, sem `commit()`/`close()` ou segurando uma transação de leitura/escrita aberta.
     - O `painel_web.py` pode estar sendo executado de um diretório de trabalho diferente de onde está o `medtracker.db` esperado.
     - Pode haver algum bloqueio externo de arquivo no Windows ou necessidade de encerrar/inspecionar o arquivo diretamente.

---

# 6. O que Espero da Sua Primeira Resposta

Antes de escrever qualquer linha de código:
1. Confirme que você entendeu o objetivo, a arquitetura e as regras exatas das 6 Grandes Áreas (incluindo a unificação de **Ginecologia e Obstetrícia** e os 4 itens exatos de **Outros**).
2. Avalie a causa mais provável de `database is locked` e da não criação de `medtracker.db-wal` / `medtracker.db-shm`.
3. Diga quais arquivos ou saídas de comando você precisa ver de mim (ex.: `importar_json.py`, `recursos_v3.py`, saída do `Get-Location` / `PRAGMA journal_mode`) para fechar o diagnóstico com precisão.
4. Proponha um plano curto e ordenado para:
   - Resolver o `database is locked` de forma definitiva.
   - Validar o fluxo ponta a ponta (responder 1 questão no Estratégia MED → aparecer em até 5s no painel).