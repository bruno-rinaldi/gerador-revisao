# Guia Prático de Uso — Preceptor Socrático IA (`P19`) + Revisão Ativa (`P25`)

> **Público:** fluxo completo de estudo ativo no **Gerador de Revisão** unindo **Lista Híbrida & Pré-teste (`P24`)**, **Preceptor Socrático IA (`P19` — exclusivo Admin)** e **Revisão Ativa em `/regras` + Lembrete Pós-Teoria (`P25`)**.  
> **Princípio central:** transformar estudo de teoria e correção de erros em **recuperação ativa guiada por evidências**, sem criar filas pesadas paralelas (como Anki) e mantendo o **Pomodoro 100% minimalista**.

---

## 1. Visão Geral do Ciclo Integrado

O sistema conecta 4 momentos do estudo em um fluxo único e leve:

```mermaid
flowchart LR
  A["1. Pré-teste (5-8q)<br/>Hoje / Lista P24"] --> B["2. Roteiro 2PL2R<br/>Preceptor IA + NIH/PubMed"]
  B --> C["3. Teoria Ativa +<br/>Fixação & Cota Livre"]
  C --> D["4. Concluir Bloco<br/>Lembrete Pós-Teoria"]
  D --> E["5. Feynman (2-3 min)<br/>Salva .md local + Regra"]
  E --> F["6. Revisão Ativa<br/>/regras com {{lacunas}}"]
```

- **Onde ficam seus arquivos pesados?** No seu próprio PC, dentro da pasta local `sessoes-socraticas/` (ignorada no Git), preservando o banco Supabase enxuto e o backup `P01` rápido.
- **O que vai para o Supabase?** Apenas metadados enxutos da sessão (para métricas futuras em `P13`/`P14`) e suas **Regras de Bolso** em `/regras`.

---

## 2. Configuração Única Inicial (faça 1 vez no Chrome ou Edge)

1. Acesse **Hoje (`/`)** logado com sua conta **Admin**.
2. Clique em **`Preceptor IA`** em qualquer bloco (ou no botão **`Preceptor pós-pré-teste →`** dentro de `Lista (Nq)`).
3. No cabeçalho do Drawer lateral, clique em **`Vincular sessoes-socraticas/`** e selecione a pasta `sessoes-socraticas` do projeto no seu computador.
4. Autorize a permissão de escrita quando o navegador solicitar.

**O que isso automatiza a partir desse momento:**
- Conversas encerradas são gravadas automaticamente em:
  - `sessoes-socraticas/conversas/<grande-area>/AAAA-MM-DD_<subtema>.md`
- Referências coletadas no NIH/PubMed são arquivadas em:
  - `sessoes-socraticas/referencias/<grande-area>/<subtema>.md`
- *(Caso use um navegador sem suporte à API de pastas, o app faz o download automático do arquivo `.md` como fallback sem perder nada.)*

---

## 3. Os 3 Modos do Preceptor IA — Quando Usar Cada Um

No topo do Drawer do **Preceptor IA**, você alterna com 1 clique entre 3 modos desenhados para momentos diferentes do estudo:

| Modo | Melhor momento | Duração ideal | O que o Preceptor faz |
| :--- | :--- | :--- | :--- |
| **`Roteiro 2PL2R`** | **Antes** de estudar teoria (aula ou apostila) em um **Estudo Novo** | 2 min para gerar + leitura guiada | Entrega **5 a 7 perguntas-guia objetivas sem respostas prontas** (leitura ativa / Modo FBI), cobrindo os pilares do pré-teste e pegadinhas Brasil × Internacional. |
| **`Vinheta`** | **Depois** de errar questões por base teórica (`⚠ Base teórica`) em uma **Revisão** | 5–8 min (máx. 6 turnos) | Apresenta **1 caso clínico curto no cenário brasileiro (SUS)** e conduz perguntas graduais de discriminação diagnóstica/conduta até fechar o ponto cego. |
| **`Feynman`** | **Logo após** concluir a teoria/bloco (evocação livre de memória) | 2–3 min | Pede que você explique com suas próprias palavras os critérios-chave e condutas sem consultar o material; avalia acertos, lacunas e confusões em 1–2 turnos. |

### Botão `Buscar NIH/PubMed` (em qualquer modo)
- Consulta gratuitamente o **Europe PMC / NIH PubMed** direto pelo servidor do app.
- Injeta os resumos reais no contexto da conversa e exibe **chips clicáveis com o PMID** no topo do Drawer para conferência direta na fonte.
- Mantém a hierarquia clínica para Residência Médica no Brasil:
  1. **Ministério da Saúde / CONITEC / PCDT / PNI**
  2. **Sociedades Brasileiras** (FEBRASGO, SBP, SBC, SBPT, CBC, etc.)
  3. **Diretrizes Internacionais** (AHA, ESC, ACOG, KDIGO, GOLD, etc.), sempre sinalizando divergências relevantes para prova.

---

## 4. Fluxo A — Dia de Estudo Novo (Teoria + Questões)

Siga esta sequência quando o bloco em **Hoje (`/`)** estiver marcado como **`Estudo novo`**:

1. **Aqueça com o Pré-teste (`P24` · ~10 min):**
   - Clique em **`Lista (Nq)`** no card do bloco.
   - Na faixa roxa **`Pré-teste (5–8q)`**, clique em **`Copiar IDs`** e resolva essas questões inéditas no Estratégia (sem medo de errar — o objetivo é ativar a atenção e mapear onde dói).
2. **Gere o Roteiro de Leitura Ativa (`P19` · ~1 min):**
   - Na própria faixa roxa, clique em **`Preceptor pós-pré-teste →`**.
   - Selecione a aba **`Roteiro 2PL2R`** (e, se quiser embasamento recente, clique em **`Buscar NIH/PubMed`**).
   - Deixe as 5–7 perguntas-guia abertas como roteiro enquanto lê a apostila ou assiste à aula: **procure respostas ativamente em vez de ler passivamente**.
3. **Consolide com Fixação + Cota Livre (`P24`):**
   - Copie os IDs da faixa azul (**Fixação**) e complete a **Cota Livre** (faixa amarela) escolhendo a banca que preferir no Estratégia.
4. **Conclua o bloco e feche a teoria de memória (`P25` · ~2–3 min):**
   - Clique em **`Concluir bloco`** no card em **Hoje (`/`)**.
   - O **Pomodoro** continua limpo e intocado; logo acima da fila surge uma **faixa verde discreta pós-teoria**.
   - Clique em **`Feynman no Preceptor →`** — o Drawer abre já no modo **Feynman** para aquele subtema.
   - Explique o núcleo do tema de memória *(dica no Windows: pressione **`Win + H`** para ditar por voz em 60 segundos!)*.
5. **Transforme em ativo permanente (`P19 → P25`):**
   - Clique em **`Encerrar e gerar Regra de Bolso`** → revise a regra sugerida → clique em **`Salvar`**.
   - A conversa completa vai para `sessoes-socraticas/conversas/` e a síntese já entra direto em **`/regras`**.
   - *(Se estiver sem tempo no final do bloco, basta clicar no `×` da faixa verde e seguir para o próximo bloco.)*

---

## 5. Fluxo B — Dia de Revisão (Correção Rápida de Pontos Cegos)

Quando o bloco em **Hoje (`/`)** for **`Revisão`**:

1. Resolva a **`Lista (Nq)`** (Fixação + Cota Livre) ou clique em **`Copiar IDs`** para refazer erros anteriores do subtema.
2. Se o bloco exibir o alerta **`⚠ Base teórica`** (ou se você travar em um conceito):
   - Clique em **`Preceptor IA`** (abre por padrão no modo **`Vinheta`**).
   - Responda em turnos curtos (máximo 6 turnos). Se responder *"não sei"* ou errar 2 vezes seguidas, o Preceptor entrega uma síntese estruturada curta (máx. 8 linhas) + 1 pergunta de aplicação imediata.
3. Clique em **`Encerrar e gerar Regra de Bolso`** → **`Salvar`** para gravar o `.md` local e atualizar `/regras`.

---

## 6. Fluxo C — Revisão Ativa em `/regras` (`P25`)

O módulo **`/regras`** continua sendo seu caderno enxuto estilo Google Keep, agora com um modo opcional e **100% reversível** de recuperação ativa por lacunas (*Cloze*):

### Como criar lacunas `{{...}}`
1. Ao criar ou editar qualquer regra em `/regras`, escreva normalmente (ex.: *"Antídoto na intoxicação por sulfato de magnésio é gluconato de cálcio 10%."*).
2. Selecione com o mouse apenas o trecho crítico que você precisa puxar de memória (`gluconato de cálcio 10%`) e clique em **`{{ Marcar lacuna }}`** (ou digite `{{...}}` manualmente).
3. **No modo normal (toggle desligado):** as chaves `{{ }}` ficam ocultas e o termo aparece limpo com um destaque suave — seu caderno continua fácil de ler.

### Como fazer uma Revisão Relâmpago (5 min/dia ou pré-prova)
1. Abra **`/regras`** (ou clique em **`Revisão ativa em /regras →`** na faixa pós-bloco em Hoje, que já abre o modo ativo filtrado naquela Grande Área).
2. Ligue o toggle **`Revisão ativa`** no canto superior direito:
   - Regras com `{{...}}` ocultam cada trecho marcado em uma pílula **`[ ••• ]`**. Tente lembrar mentalmente e clique na pílula para revelar.
   - **Regras antigas sem `{{...}}`** também funcionam automaticamente: o corpo fica oculto atrás do botão **`Revelar regra`**.
3. Use os controles enxutos da barra azul conforme precisar:
   - **`Só com {{lacunas}}`** — filtra apenas as regras marcadas com Cloze;
   - **`Revelar tudo` / `Ocultar tudo`** — alterna todos os cards de uma vez;
   - **`Marcar revisada`** — contador local de sessão (`X/Y revisadas`), sem criar fila atrasada ou cobrança diária.

### Garantia de Reversibilidade
- Nenhuma tabela ou coluna extra foi criada no banco para isso; o texto salvo é texto puro.
- Se não gostar do modo Cloze, basta deixar o toggle desligado (ou remover a função no futuro) sem perder absolutamente nada das suas regras.

---

## 7. Boas Práticas e Armadilhas a Evitar

- **Use voz no modo Feynman (`Win + H` no Windows):** explicar em voz alta por 45–60 segundos é muito mais rápido que digitar e expõe imediatamente onde o raciocínio engasga.
- **Menos lacunas, melhor qualidade:** marque apenas **1 a 3 termos críticos por regra** (pontos de corte, 1ª linha de tratamento, critérios de gravidade, divergências SUS × Internacional). Evite transformar parágrafos inteiros em lacunas.
- **Respeite o teto do Preceptor:** 2–3 minutos no **Feynman** e no máximo 6 turnos na **Vinheta**. O objetivo é destravar e voltar para questões, não passar 40 minutos conversando.
- **Mantenha o Pomodoro simples:** o cronômetro no cabeçalho serve apenas para proteger seus blocos de foco (`45–50/18`); toda a recuperação pós-teoria acontece de forma opcional e fora dele.

---

## 8. Cola Rápida (Resumo de 30 Segundos)

- **Antes da teoria (Estudo Novo):** `Lista` → **Pré-teste (5–8q)** → **`Preceptor pós-pré-teste →`** → aba **`Roteiro 2PL2R`**.
- **Depois da teoria / bloco:** **`Concluir bloco`** → faixa verde → **`Feynman no Preceptor →`** (2 min) → **`Encerrar e gerar Regra`** → **`Salvar`**.
- **Erro teórico em Revisão:** **`Preceptor IA`** → aba **`Vinheta`** (até 6 turnos) → **`Salvar`** Regra de Bolso.
- **Revisão relâmpago (5 min):** **`/regras`** → ligar **`Revisão ativa`** → clicar nos **`[ ••• ]`** → marcar **`✓ Revisada`**.
