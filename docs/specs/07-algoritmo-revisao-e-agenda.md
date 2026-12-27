# SPEC-007 — Algoritmo de Revisão, Agenda Base e Catálogo de Subtemas

- **ID:** `SPEC-007`
- **Data:** `2026-12-26`
- **Status:** `Aprovada` *(calibrado com `resources/TRILHA ENARE_251019_222049 (2).pdf`)*
- **Relacionado a:** `RF03`, `RF04`, `RF05`, `RF06`, `RF07`, `SPEC-005`, `SPEC-006`

---

## 1. Unidade de Programação e Hierarquia de Tópicos

O algoritmo e a agenda operam no nível de **Subtema de Estudo** — correspondente aos **202 subtemas teóricos** listados na coluna **`Tarefa`** das Semanas 1 a 25 de `TRILHA ENARE` *(mais itens dinâmicos de `Oftalmologia` e `Otorrinolaringologia` em `Outros` quando existirem questões)*:

```text
6 Grandes Áreas (fixas na raiz)
  └── Especialidade / Bloco (53 grupos da Trilha)
        └── Subtema de Estudo (coluna "Tarefa" — UNIDADE DO ALGORITMO)
              └── Caminho fino dinâmico do tema_path (exploração na UI a partir do JSON)
```

- **Regra explícita:** a `TRILHA ENARE` é usada **exclusivamente** para obter o catálogo de **subtemas**, seu agrupamento e a **progressão pedagógica de complexidade** (`Nível 1 = Base`, `Nível 2 = Intermediário`, `Nível 3 = Avançado`). A divisão de dias/semanas do PDF **não** é replicada — toda programação temporal é gerada dinamicamente pelo algoritmo abaixo.
- **Visualização das 6 Grandes Áreas:** raiz fixa (`Clínica Médica`, `Cirurgia`, `Ginecologia e Obstetrícia`, `Pediatria`, `Medicina Preventiva`, `Outros`) subdividindo-se dinamicamente seguindo o `tema_path` real das questões importadas no JSON (`SPEC-005`).

---

## 2. Incidência Ponderada pelas Provas-Alvo do Usuário ($I_{\text{user}} \in [0, 1]$)

Cada usuário escolhe e ordena suas provas-alvo dentre as bancas disponíveis na **Base Estatística Compartilhada (CSV — `SPEC-006`)**, atribuindo pesos simples (ex.: `IPSEMG 50%`, `PSU-MG 30%`, `ENARE 20%`):

$$I_{\text{bruta}}(s) = \sum_{p \in \text{provas\_alvo}} w_p \cdot \text{freq}(s, p)$$

- $\text{freq}(s, p)$ é a proporção de questões do subtema $s$ na prova $p$ (base CSV).
- $I_{\text{user}}(s) \in [0, 1]$ é a normalização de $I_{\text{bruta}}(s)$ pelo maior valor (ou P95 para suavizar extremos).
- **Fallback:** se não houver CSV importado ou provas-alvo selecionadas, assume valor neutro `0.5`.

---

## 3. Frente A — Agenda Base (Entrada de Subtemas Novos)

Ordena subtemas ainda não iniciados (ou com `< 5` questões) combinando **progressão de complexidade** e **incidência ponderada ($I_{\text{user}}$)**:

- **`hibrido` (padrão):** respeita os níveis de complexidade (`1 → 2 → 3`) e, dentro de cada nível, ordena por $I_{\text{user}}$ decrescente.
- **`incidencia`:** ordena puramente por $I_{\text{user}}$ decrescente (foco em reta final / sprint).
- **`trilha`:** segue estritamente a ordem pedagógica de complexidade (`ordem_pedagogica`).

---

## 4. Frente B — Motor de Revisões (Modelo Transparente de 2 Camadas)

### 4.1 Desempenho Efetivo ($D_{\text{eff}} \in [0, 1]$)

Calculado sobre a janela das **últimas 25 tentativas** do usuário no subtema $s$ (`SPEC-005`), ponderando **taxa de acerto**, **dificuldade da questão** e **motivo**:

- **Peso da dificuldade (`dificuldade`):**
  - `facil`: peso `0.80` no acerto · penalidade `1.20` no erro *(errar questão fácil pesa mais)*
  - `media` / `desconhecida`: peso `1.00` no acerto · penalidade `1.00` no erro
  - `dificil`: peso `1.25` no acerto · penalidade `0.75` no erro *(acertar difícil prova domínio real)*
- **Pontuação da tentativa (`acertou` + `motivo`):**
  - `acertou = true` + `acerto_consciente` → `1.00`
  - `acertou = true` + `chute` → `0.35` *(detecta falso domínio)*
  - `acertou = false` + `atencao` → `0.20`
  - `acertou = false` + `interpretacao` → `0.15`
  - `acertou = false` + `confundi` / `nao_classificado` → `0.05`
  - `acertou = false` + `nao_sei` → `0.00`
- **Suavização para amostras pequenas (`n < 5`):** média bayesiana leve puxando para `0.65` (`prior = 3`), evitando extremos artificiais com 1–2 questões.

### 4.2 Camada 1 — Intervalo Alvo de Revisão (dias)

| Faixa de $D_{\text{eff}}$ | Intervalo Base |
| :--- | :---: |
| `< 55%` | 3 dias |
| `55% – 64%` | 7 dias |
| `65% – 74%` | 14 dias |
| `75% – 84%` | 21 dias |
| `>= 85%` *(com `>= 12` questões)* | 35 dias *(teto absoluto: 45 dias)* |

- **Modulador pela incidência nas provas-alvo:** $\text{Intervalo} = \text{Base} \times (1.15 - 0.30 \cdot I_{\text{user}})$ *(encurta até 15% nos subtemas de altíssima incidência; alonga até 15% nos raros)*.
- **Progressão de memória:** cada ciclo consecutivo de revisão com $D_{\text{eff}} \ge 75\%$ multiplica o intervalo por `1.30x` (limitado ao teto de `45 dias`).

### 4.3 Camada 2 — Score de Prioridade (`0 a 100`) e Trava "Em dia"

- **Trava "Em dia":** subtema com $D_{\text{eff}} \ge 80\%$ e menos de `50%` do intervalo decorrido fica marcado como **`em_dia`** (não compete na fila de *Hoje* para evitar que temas já dominados de alta incidência furem a fila).
- **Score para subtemas elegíveis** *(ordem de prioridade: **1º Incidência → 2º Fraqueza → 3º Atraso**)*:

$$\text{Score} = \underbrace{45 \cdot I_{\text{user}}}_{\text{1º Incidência}} + \underbrace{35 \cdot (1 - D_{\text{eff}})}_{\text{2º Fraqueza}} + \underbrace{20 \cdot U_{\text{atraso}}}_{\text{3º Atraso}}$$

Onde $U_{\text{atraso}} = \min(\text{dias\_sem\_ver} / \text{intervalo\_alvo},\ 1.5) / 1.5$.

---

## 5. Divisão Inteligente Revisão × Estudo Novo (Agenda Fixa)

O usuário **configura livremente** o percentual de revisão (`20%` a `85%`), mas o app calcula e oferece uma **sugestão explicada** combinando 3 fatores:

1. **Momento da preparação** *(tempo até a 1ª prova-alvo configurada)*:
   - `> 6 meses` (Base) → `30%` revisão
   - `3 a 6 meses` (Intermediário) → `50%` revisão
   - `< 3 meses` (Reta Final) → `75%` revisão
2. **Desempenho efetivo geral ($D_{\text{eff}}$ médio):**
   - `< 65%` → `+10%` · `65% – 79%` → `0%` · `>= 80%` → `-10%`
3. **Disponibilidade semanal na Agenda Fixa:**
   - `< 10h/sem` → `+5%` · `10h – 19h/sem` → `0%` · `>= 20h/sem` → `-5%`

*(Limitado entre `20%` e `85%`.)*

**Regra anti-bola de neve:** a fila de **Hoje** preenche apenas os minutos disponíveis na Agenda Fixa do dia (ex.: blocos de 25–30 min para os subtemas de maior Score). Os demais permanecem ordenados na fila sem acúmulo vermelho.

---

## 6. Resumo do Catálogo Base de Subtemas (Extraído de `TRILHA ENARE`)

Total de **202 subtemas teóricos** distribuídos em 3 níveis de progressão de complexidade *(catálogo completo em JSON/seed no Estágio 2)*:

- **Nível 1 — Base (Semanas 1–8 · 77 subtemas):** Atenção Básica (3), Abdome Agudo (11), Imunizações (1), Ética Médica (2), Ginecologia Geral (7), Vigilância e Prevenção (3), Pré-Natal (4), Trauma (4), Cardiologia 01 (7), Puericultura (6), Temas Gerais em Cirurgia (5), Medidas de Associação (2), Infecções Ginecológicas (4), Doenças Relacionadas à Gestação (3), Cardiopediatria (2), Psiquiatria (6), Colo/Endométrio/Ovários (4), Infectologia 01 (3).
- **Nível 2 — Intermediário (Semanas 9–17 · 78 subtemas):** Pneumopediatria (7), Cirurgia do Trato Digestivo (5), Parto (4), Neonatologia (5), Epidemiologia (3), Gastroenterologia (4), Sangramentos da Gestação (3), Cardiologia 02 (6), Neurologia 01 (3), Mastologia (2), Cirurgia Infantil (3), Gastropediatria (3), Infectologia 02 (3), Doenças Exantemáticas (3), Endocrinologia 01 (4), Infecções na Gestação (3), Hematologia 01 (4), Ginecologia Pós-Menopausa (2), Dermatologia (3), Planejamento Familiar (2), SUS (3), Endocrinologia 02 (3).
- **Nível 3 — Avançado (Semanas 18–25 · 47 subtemas):** Pneumologia (4), Parto Prematuro (4), Neurologia 02 (3), Hepatologia (4), Infectologia 03 (4), Nefrologia 01 (2), Reumatologia 01 (3), Emergências Pediátricas (3), Reumatologia 02 (3), Ortopedia (5), Hematologia 02 (5), Nefrologia 02 (3), Especialidades Cirúrgicas (4).
- **Dinâmicos em `Outros`:** subtemas de `Oftalmologia` e `Otorrinolaringologia` incluídos dinamicamente quando presentes nos JSONs/CSVs.

---

## 7. Critérios de Aceite (TDD — Funções Puras em `src/lib/algoritmo.ts`)

- [ ] Subtema com erros em questões `facil` recebe $D_{\text{eff}}$ menor que subtema com mesmo `%` bruto errando apenas `dificil`.
- [ ] Acertos marcados como `motivo: "chute"` reduzem $D_{\text{eff}}$ e antecipam o intervalo de revisão.
- [ ] Score respeita a hierarquia `45% Incidência > 35% Fraqueza > 20% Atraso`.
- [ ] Trava `"em_dia"` impede que subtema dominado (`>= 80%`) com `< 50%` do intervalo fure a fila de subtemas vencidos.
- [ ] Sugestão de divisão Revisão × Estudo Novo combina corretamente os 3 fatores e respeita limites `[20%, 85%]`.
- [ ] Fila de Hoje nunca excede o tempo configurado na Agenda Fixa do dia (anti-bola de neve).
- [ ] Fallback neutro (`I_user = 0.5`) funciona sem erro quando ainda não há CSVs importados.

---

## 8. Evolução Aprovada (Parâmetros Cognitivos, FSRS e Análise/Predição — 2026-12-27)

Com base na revisão de evidências em `resources/novos parametros.txt` e aprovação explícita:

1. **Catálogo oficial:** fonte de verdade definida pelo **Contrato 3 (`SPEC-009`)** a partir de `resources/cronograma.pdf` (199 tarefas ativas, `subtema_principal` como título, `tema_central` sem numeral final como subtítulo, 6 Grandes Áreas em CAIXA ALTA com cores exclusivas).
2. **Motor FSRS ($S$, $D$, $R$) — Etapa B:**
   - **Estabilidade ($S$)** em dias (retenção-alvo `85%–90%`), **Dificuldade ($D \in [1, 10]$)** e **Recuperabilidade ($R = (1 + t / (9 \cdot S))^{-1}$)**.
   - **Teto dinâmico na reta final:** intervalo limitado a `~20%` dos dias restantes até a prova prioritária.
3. **Tratamento cirúrgico das 5 etiquetas de erro:**
   - `chute`: peso **`0.0`** (tratado como erro para impedir falso domínio).
   - `nao_sei` / `confundi`: reduzem a Estabilidade $S$ (e `nao_sei` recorrente dispara alerta de revisão teórica).
   - `interpretacao` / `atencao`: contabilizados à parte como **Erros de Execução** (não derrubam a Estabilidade teórica $S$, com alerta visual quando houver repetição).
4. **Rotina e Marcos configuráveis por usuário (em `/agenda`):**
   - **Blocos clínicos:** padrão `45 min` (configurável em `30 / 45 / 50 min`).
   - **Perfis rápidos ("Semana Atípica"):** `Semana Padrão`, `Semana Leve`, `Sprint Final`.
   - **Marcos individuais:** data de início (simulado de balizamento), data-limite de matéria nova (ex.: `18/09` → inicia reta final direcionada), meta diária de questões (ex.: `50/dia`), simulados aos domingos e regime de descanso progressivo por terços da preparação.
5. **Análise de Desempenho & Predição (`/estatisticas` — Etapa A):**
   - 4 blocos (excluindo *53 Temas Centrais*): (1) Relatório expansível por Matéria e Subdivisões, (2) Matriz de Quadrantes `65% × 500q` (Áreas e Temas Centrais), (3) Histórico de Evolução por snapshots (`gerador_revisao.historico_evolucao_usuario` — migration `0006`) e (4) Predição de Desempenho nas Provas (somente para bancas realmente importadas em `provas_questoes`), além de **Erros de Execução** e botão **Copiar IDs de Erros**.
   - **Regra inviolável de dados reais:** zero dados fictícios ou simulados na tela real enquanto não houver questões resolvidas ou CSVs de provas importados.
