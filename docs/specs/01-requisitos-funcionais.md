# 01 — Requisitos Funcionais (RF)

> **Status:** Escopo macro aprovado — **todos os RFs abaixo passarão por discussão detalhada e aprovação individual** antes de virar código (Estágio 1).

---

## RF01 — Ingestão Dual de Dados `[EM REVISÃO — SPEC-005 / SPEC-006]`

1. **Importação de Respostas JSON (Individual por Usuário — `SPEC-005`):**
   - Cada usuário (incluindo o Admin) importa os seus próprios arquivos `.json` exportados pelo coletor Tampermonkey (`collector/`), com prévia, validação e idempotência.
2. **Importação de Provas Antigas CSV (Base Compartilhada Global — `SPEC-006`):**
   - Os arquivos `.csv` extraídos localmente pelo `pdf-extractor/` (Python) e classificados externamente formam a base estatística compartilhada para **todos os usuários** (leitura global; importação/atualização restrita ao Admin).
3. **Coletor Isolado (`collector/` — Tampermonkey / Chrome):**
   - Userscript independente com vida própria que exporta um `.json` aderente ao contrato `SPEC-005`, sem dependência de servidor local.

---

## RF02 — Acesso Multi-usuário por Convite do Admin (Supabase Oculto) `[EM REVISÃO — ADR-0004]`

- **Sem auto-cadastro público:** apenas usuários convidados pelo Admin têm conta.
- **Tela simples do Admin (`/admin/usuarios`):**
  - Informar e-mail para **convidar novo usuário** (envia e-mail com link no domínio do app para definir a própria senha).
  - Listar e-mails cadastrados e **excluir usuário existente** (sem permitir auto-exclusão do Admin).
- **Fluxo do Usuário:** login simples (`/login`), definição inicial de senha via link do convite (`/definir-senha`) e redefinição de senha (*Esqueci minha senha*).
- **Privacidade total:** cada usuário (inclusive o Admin) visualiza e opera **somente seus próprios dados, controles e transformações de estudo**. O Admin não vê nem media dados de terceiros.
- **Supabase invisível:** nenhum usuário conhece ou acessa o Supabase diretamente — toda chamada acontece exclusivamente no servidor Next.js.

---

## RF03 — Agrupamento das 6 Grandes Áreas `[A DISCUTIR — ESTÁGIO 1C]`

Visualização hierárquica (53 Temas Centrais) com exatamente **6 Grandes Áreas** na raiz:

1. **Clínica Médica** *(subgrupos por especialidade)*: Cardiologia, Endocrinologia, Infectologia, Pneumologia, Gastroenterologia, Hepatologia, Nefrologia, Hematologia, Neurologia, Reumatologia e **Dermatologia**.
2. **Cirurgia**: Trauma, Abdome Agudo, Temas Gerais em Cirurgia, Cirurgia do Trato Digestivo, Cirurgia Infantil e Especialidades Cirúrgicas (exceto itens de *Outros*).
3. **Ginecologia e Obstetrícia** *(unificadas na raiz; expande em **Ginecologia** e **Obstetrícia** e seus temas/subtemas)*.
4. **Pediatria**: todos os temas pediátricos.
5. **Medicina Preventiva**: SUS, Ética Médica, Medidas de Associação, Epidemiologia, Vigilância e Prevenção e Atenção Básica.
6. **Outros** *(exatamente 4 especialidades ao expandir)*: **Psiquiatria**, **Oftalmologia** *(dinâmica)*, **Otorrinolaringologia** *(dinâmica)* e **Ortopedia**.

---

## RF04 — Motor de Revisão Espaçada (Algoritmo Novo) & Painel `[A DISCUTIR — ESTÁGIO 1C]`

- Novo algoritmo de revisão espaçada definido em discussão própria e 100% coberto por TDD.
- KPIs principais, Fila de Revisão Prioritária, Diagnóstico de Erros (com cópia de IDs) e Caderno de Regras de Bolso.

---

## RF05 — Agenda Adaptativa (28 dias) e Cronograma (50 semanas) `[A DISCUTIR — ESTÁGIO 1C]`

- Agenda semanal adaptativa de 28 dias com marcação de conclusão.
- Cronograma de 50 semanas com barra de progresso, filtros por fase/status, persistência no Supabase e recálculo por data de início / modo (`hibrido`, `trilha`, `incidencia`).

---

## RF06 — Análise de Desempenho & Predição de Provas `[A DISCUTIR — ESTÁGIO 1C]`

- Desempenho por matéria e subdivisões (`% de acertos` vs `Total de questões`).
- Matriz de Quadrantes (corte em **65%** no eixo X e **500 questões** no eixo Y).
- Árvore das 6 Grandes Áreas (RF03).
- Histórico de Evolução (Acerto Geral x Nota Média Q1).
- Cards de Predição de Desempenho nas 12 Provas (Q1/Q2).

---

## RF07 — Agenda Fixa & Integração de Calendário `[A DISCUTIR — ESTÁGIO 1C]`

- CRUD de slots por dia da semana e minutos + presets (`padrao`, `leve`, `sprint`).
- Exportação `.ICS` e integração opcional com Google Calendar.
