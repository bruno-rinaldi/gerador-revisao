# SPEC-006 — Contrato 2: Provas Antigas (Extrator Python `pdf-extractor/` → CSV Classificado → App Web)

- **ID:** `SPEC-006`
- **Data:** `2026-12-26`
- **Status:** `Aprovada` *(calibrado com `resources/ipsemg.pdf`, `resources/extrair_provas.py` e `resources/ipsemg.csv`)*
- **Relacionado a:** `RF01`, `RF02`, `RF03`, `RF06`, `ADR-0003`, `ADR-0004`, `SPEC-005`

---

## 1. Fluxo Desacoplado em 3 Etapas (Base Estatística Compartilhada)

Como os PDFs originais chegam a **26+ MB** por conterem imagens e a Vercel Free Tier possui limite de **4,5 MB** por requisição, o pipeline de provas antigas opera de forma desacoplada por contrato:

```text
[PDFs 26 MB] ──▶ pdf-extractor/ (Python local) ──▶ [CSV leve ~200 KB]
                                                         │
                                            Classificação externa (Planilha / IA)
                                            usando trecho_enunciado + tags_estrategia
                                                         ▼
                                            [CSV Classificado v1.0] ──▶ App Next.js (Upload Admin)
                                                                              │
                                                                              ▼
                                                        Base Compartilhada (leitura p/ todos os usuários)
```

- **Escopo multi-usuário (`ADR-0004`):** os registros importados deste CSV formam uma **base estatística compartilhada** disponível em **leitura para todos os usuários autenticados** (cada usuário cruza essa base global com seus próprios JSONs individuais). A importação/atualização do CSV é restrita ao **Admin**.
- O app Next.js importa **apenas arquivos pequenos** (`.json` de respostas individuais + `.csv` classificado de provas), sem bibliotecas pesadas de PDF no frontend nem limites de payload na Vercel.
- O `pdf-extractor/` já gera o `.csv` com **exatamente o cabeçalho do Contrato 2**, deixando apenas as colunas de classificação prontas para preenchimento externo (sem retrabalho de renomear colunas).

---

## 2. Contrato Canônico do CSV (`v1.0`)

- **Codificação:** UTF-8 (aceita com ou sem BOM — `utf-8-sig`).
- **Delimitador:** `;` (ponto e vírgula, padrão Excel PT-BR e `extrair_provas.py`; o importador do app também tolera `,`).
- **Nome de saída sugerido:** `AAAA-MM-DD_<banca>.csv`.

### Cabeçalho Oficial (`v1.0`)

```csv
questao_num;id_questao;ano;uf;instituicao;modalidade;esfera;nivel;gabarito;anulada;tags_estrategia;trecho_enunciado;grande_area;especialidade;tema_central;subtema
```

### Exemplo de Linha Completa (Pronta para o App Web)

```csv
1;4000297235;2027;MG;IPSEMG;Residência (Acesso Direto);Público - Estadual;Acesso Direto (R1);D;false;Fios de Sutura;A escolha do fio de sutura considera composição [...] a força tênsil em três semanas. Assinale a alternativa que apresenta a associação correta, de cima para baixo:;Cirurgia;Temas Gerais em Cirurgia;Fios de Sutura;Propriedades dos Fios
```

---

## 3. Especificação das Colunas

### Grupo A — Preenchidas automaticamente pelo `pdf-extractor/` (Python)

| Coluna | Tipo | Obrigatória no App | Regra / Origem no PDF |
| :--- | :--- | :---: | :--- |
| `questao_num` | `integer` | Sim | Número sequencial após `Questão N` (ex.: `1`..`800`). |
| `id_questao` | `string` | Não* | ID numérico de 10 dígitos (`\b400\d{7}\b`, ex.: `4000297235`). **Chave de cruzamento 1:1 com `SPEC-005`**. |
| `ano` | `integer` | Sim | Ano extraído do cabeçalho (`2000`..`2035`). |
| `uf` | `string` | Não | Sigla do estado (ex.: `MG`, `SP`). |
| `instituicao` | `string` | Sim | Banca/instituição normalizada (ex.: `IPSEMG`, `USP-SP`, `ENARE`). Fallback: nome do arquivo. |
| `modalidade` | `string` | Não | Ex.: `Residência (Acesso Direto)`. |
| `esfera` | `string` | Não | Ex.: `Público - Estadual`, `Privado`. |
| `nivel` | `string` | Não | Ex.: `Acesso Direto (R1)`, `R3`. |
| `gabarito` | `string` | Não | Letra oficial (`A`..`E`) obtida da seção `Respostas:` ao final do PDF (ou vazio se ausente). |
| `anulada` | `boolean` | Não | `true` / `false` (default `false`; detecta `ANULADA`/`NULA` no gabarito). |
| `tags_estrategia` | `string` | Não | Tags extraídas do PDF separadas por ` \| `, já deduplicadas (ex.: `Apresentação Clínica \| Diagnóstico`). |
| `trecho_enunciado` | `string` | Não | Enunciado sem alternativas, compactado (`<= 280` chars: primeiros 160 + ` [...] ` + últimos 110) para uso na classificação externa e economia no Supabase Free Tier. |

### Grupo B — Preenchidas na Classificação Externa (Planilha / IA) antes da Importação

| Coluna | Tipo | Obrigatória no App | Regra de Validação |
| :--- | :--- | :---: | :--- |
| `grande_area` | `string` | Recomendada* | Uma das **6 Grandes Áreas** (ou `Ginecologia` / `Obstetrícia`, que o app normaliza sob `Ginecologia e Obstetrícia`). |
| `especialidade` | `string` | Não | Subgrupo dentro da Grande Área (ex.: `Cardiologia`, `Ginecologia`, `Obstetrícia`, `Psiquiatria`, `Oftalmologia`, `Otorrinolaringologia`, `Ortopedia`). |
| `tema_central` | `string` | Recomendada* | Tema principal alinhado aos **53 Temas Centrais** (RF03). |
| `subtema` | `string` | Não | Detalhamento fino do assunto. |

> *Se `grande_area` ou `tema_central` vierem vazios em alguma linha, o importador tenta enriquecer automaticamente via `id_questao` (caso exista em `SPEC-005`) ou marca a linha como `classificacao_pendente` na prévia — sem bloquear as demais linhas válidas.

---

## 4. Correções Obrigatórias no `pdf-extractor/` (vs `resources/extrair_provas.py`)

Quando validarmos e implementarmos o `pdf-extractor/` em Python, ele deverá corrigir os **5 bugs** identificados na auditoria de `resources/ipsemg.pdf` / `resources/ipsemg.csv`:

1. **Extração prévia do Gabarito (`Respostas:`) — *[Bug #1]*:** cortar o bloco `(?m)^Respostas:\s*$` antes do split de questões (evita vazar gabarito na última questão como ocorreu na Q800) e extrair `Map<questao_num, gabarito>` deduplicando repetições de quebra de página (ex.: Q681–Q688).
2. **Cabeçalho administrativo estritamente contíguo — *[Bug #2]*:** ler apenas o bloco contíguo no topo (máximo 6 linhas após `Questão N`) e parar imediatamente na primeira linha não administrativa — evita engolir tags/enunciado quando o caso clínico contém `"2 anos"`, `"SUS"` ou `"R1"` (Q37, Q72, Q73, Q782, Q789, Q790).
3. **Separação limpa de `tags_estrategia` + deduplicação — *[Bug #3]*:** evitar capturar a 1ª linha do enunciado como tag (Q6, Q15, Q19, Q31, Q62, Q63) e deduplicar tags repetidas preservando a ordem (Q13).
4. **Corte limpo antes das alternativas — *[Bug #4]*:** localizar `A..D`/`A..E` de trás para frente e remover eventual letra `A` isolada colada ao fim do enunciado (Q27, Q30, Q31, Q35, Q79, Q773, Q793).
5. **Descarte estrito de PII (Privacidade) + normalização de ligaduras:** descartar sempre nome/CPF da página 1 e rodapés; normalizar ligaduras tipográficas Unicode (`ﬁ -> fi`, `ﬂ -> fl`).

---

## 5. Idempotência e Prévia na Importação (App Web)

- **Chave de idempotência:** `id_questao` quando presente (`400xxxxxxx`); fallback determinístico `(instituicao, ano, questao_num)` se ausente.
- Reimportar o mesmo CSV (por exemplo, após corrigir ou completar a classificação de alguns temas na planilha) faz **upsert** limpo, atualizando a classificação sem duplicar contagens estatísticas.
- **Prévia obrigatória no App:** antes de gravar no Supabase, exibir `Total lidas`, `Novas`, `Atualizações`, `Sem classificação (pendentes)` e `Linhas com erro (número + motivo)`.

---

## 6. Critérios de Aceite (TDD)

- [ ] `pdf-extractor/` (pytest) extrai todas as 800 questões de uma fixture do padrão `ipsemg.pdf` com `gabarito`, sem vazar `Respostas:`, sem CPF e com os 5 bugs corrigidos.
- [ ] Parser CSV no app (`src/lib/parsers/provas-csv.ts`, Vitest) aceita delimitador `;` e `,`, UTF-8 com/sem BOM e aspas escapadas.
- [ ] Reimportar o mesmo CSV com `tema_central` atualizado faz update sem duplicar registros.
- [ ] Cruza corretamente `id_questao` entre `SPEC-005` (respostas JSON) e `SPEC-006` (provas CSV).
- [ ] Gera relatório claro de linhas inválidas ou sem classificação sem abortar a prévia.
