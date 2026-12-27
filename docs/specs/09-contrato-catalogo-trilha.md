# SPEC-009 — Contrato 3: Catálogo Canônico de Subtemas (Cronograma / Trilha)

- **ID:** `SPEC-009`
- **Data:** `2026-12-27`
- **Status:** `Aprovada`
- **Fonte de referência inicial:** `resources/cronograma.pdf` (*Trilha Minas Gerais — Cronograma de 90 Semanas*, substituindo a antiga *Trilha ENARE*)
- **Relacionado a:** `RF03`, `RF04`, `RF05`, `ADR-0003`, `ADR-0004`, `SPEC-005`, `SPEC-006`, `SPEC-007`, `SPEC-008`

---

## 1. Propósito e Papel no Ecossistema

Define o **Contrato 3 (`v1.0`)**: um **arquivo único canônico** (`.csv` ou `.json`), carregado e mantido exclusivamente pelo **Admin** em `/importar`, que serve universalmente em leitura a todos os usuários como a **espinha dorsal (vocabulário controlado)** do Gerador de Revisão.

Este contrato governa todos os programas que consomem a taxonomia de estudos:

1. **Coletor / Respostas do Usuário (`SPEC-005`):** define os destinos válidos (`subtema_id`) e os sinônimos (`aliases`) usados no vínculo das questões respondidas pelo estudante.
2. **Provas Antigas (`SPEC-006`):** fornece o vocabulário oficial exportável pelo app (`.csv` / `.json`) para classificar os CSVs de provas (`resources/provas-csv/`) sem divergência de nomenclatura.
3. **Motor de Revisão e Telas (`SPEC-007` — `Hoje`, `6 Grandes Áreas`, `Estatísticas`, `Agenda`, `Regras`):** define a unidade agendável (`subtema_principal`), a exibição padronizada na fila (`Hoje`), o nível de complexidade (`1..3`), a ordem pedagógica e o ciclo de vida (`ativo`) sem quebra de histórico.

---

## 2. Formatos Aceitos pelo Importador do Admin

O importador em `/importar` (seção **Catálogo da Trilha — Somente Admin**) aceita **CSV** (delimitador `;` ou `,`, UTF-8 com ou sem BOM) ou **JSON** com envelope `schema_version: "1.0"`.

### 2.1 Formato Canônico CSV (`v1.0` — recomendado para edição em planilha)

Cabeçalho obrigatório:

```csv
codigo;grande_area;especialidade;tema_central;subtema_principal;subtema_secundario;nivel_complexidade;ordem_pedagogica;aliases;ativo
```

Exemplos reais (extraídos de `resources/cronograma.pdf`):

```csv
cardiologia-has;Clínica Médica;Cardiologia;CARDIOLOGIA;Hipertensão Arterial Sistêmica;Tratamento;1;16;HAS|Crise Hipertensiva|Hipertensão Arterial;true
abdome-agudo-apendicite;Cirurgia;Cirurgia;ABDOME AGUDO;Abdome Agudo Inflamatório;Apendicite Aguda;1;24;Apendicite;true
emergencias-pediatricas;Pediatria;Pediatria;EMERGÊNCIAS PEDIÁTRICAS;Emergências Pediátricas;;1;1;Urgências Pediátricas;true
```

### 2.2 Formato Canônico JSON (`v1.0`)

```json
{
  "schema_version": "1.0",
  "catalogo_nome": "Cronograma Trilha Minas Gerais (90 Semanas)",
  "catalogo_versao": "2026.1",
  "items": [
    {
      "codigo": "cardiologia-has",
      "grande_area": "Clínica Médica",
      "especialidade": "Cardiologia",
      "tema_central": "CARDIOLOGIA",
      "subtema_principal": "Hipertensão Arterial Sistêmica",
      "subtema_secundario": "Tratamento",
      "nivel_complexidade": 1,
      "ordem_pedagogica": 16,
      "aliases": ["HAS", "Crise Hipertensiva", "Hipertensão Arterial"],
      "ativo": true
    }
  ]
}
```

---

## 3. Especificação dos Campos (`items[]`)

| Campo | Tipo | Obrigatório | Regra de Validação e Normalização |
| :--- | :--- | :---: | :--- |
| `codigo` | `string` (slug) | Sim | Identificador único estável (`^[a-z0-9]+(?:-[a-z0-9]+)*$`). Chave de idempotência (`UNIQUE` em `gerador_revisao.subtemas_catalogo.slug`). Nunca reutilizar um `codigo` para outro assunto. |
| `grande_area` | enum (6 áreas) | Sim | Normalizado para exatamente uma das 6 Grandes Áreas canônicas: `Clínica Médica`, `Cirurgia`, `Ginecologia e Obstetrícia`, `Pediatria`, `Medicina Preventiva`, `Outros`. |
| `especialidade` | `string` | Sim | Especialidade de origem (ex.: `Cardiologia`, `Gastroenterologia`, `Obstetrícia`, `Psiquiatria`, `Cirurgia`, `Pediatria`, `Preventiva`). |
| `tema_central` | `string` | Sim | Bloco/agrupador macro (persistido em `bloco_tema`). **Regra de normalização:** se possuir numeral arábico ou romano ao final (ex.: `CARDIOLOGIA 1`, `INFECTOLOGIA 3`, `ESPECIALIDADES CIRÚRGICAS II`), **o numeral final é ignorado/removido** (`CARDIOLOGIA`, `INFECTOLOGIA`, `ESPECIALIDADES CIRÚRGICAS`). |
| `subtema_principal` | `string` | Sim | Nome principal do assunto (persistido em `subtema`). É a **unidade atômica** do algoritmo e o **título exibido** na fila prioritária da página `Hoje`. **Regra de desdobramento (`+`):** se `subtema_principal` contiver termos separados por `+` (ex.: `Indicadores Demográficos + Transição Demográfica-Epidemiológica`), cada termo é automaticamente separado em uma tarefa distinta no catálogo, herdando `grande_area`, `especialidade`, `tema_central` e `nivel_complexidade`, com `codigo` único derivado por termo. |
| `subtema_secundario` | `string \| null` | Não | Detalhamento opcional (ex.: `Apendicite Aguda`, `Choque`, `Tratamento`), usado como metadado de apoio e referência de busca/vínculo. |
| `nivel_complexidade` | `1 \| 2 \| 3` | Sim | `1` (base), `2` (intermediário), `3` (avançado/específico). Usado no modo `hibrido` da `SPEC-007`. |
| `ordem_pedagogica` | `integer >= 1` | Sim | Ordem de progressão inicial (`1..N`). |
| `aliases` | `string[]` | Não | Sinônimos opcionais separados por `|` no CSV (ou array no JSON) para casar variações de nome vindas do Estratégia (`SPEC-005`) ou de provas (`SPEC-006`). Default `[]`. |
| `ativo` | `boolean` | Não | Default `true`. Se `false`, sai da fila de **Estudo Novo** mas preserva 100% do histórico já vinculado. |

---

## 4. Regras de Carga, Versionamento e Preservação de Histórico

1. **Arquivo único universal (substituição segura por sincronização):**
   - Somente o **Admin** pode carregar/atualizar o arquivo do catálogo em `/importar` (protegido por `requireAdmin()` + RLS `gerador_revisao.is_admin()`).
   - **Prévia obrigatória antes de gravar:** exibe `{ novos, atualizados, desativados, invalidos }` antes de confirmar.
   - Itens presentes no arquivo sofrem **upsert** pela chave `codigo` (`slug`).
   - **Preservação absoluta de histórico:** itens que existiam no banco mas **não** constam na nova versão do arquivo **nunca são deletados** — são automaticamente marcados como **`ativo = false`**, preservando `respostas_usuario`, `provas_questoes`, `progresso_subtema_usuario`, `agenda_itens_usuario` e `regras_bolso_usuario`.
2. **Exportação oficial do catálogo (`.csv` e `.json`):**
   - A tela `/importar` oferece botão **Exportar Catálogo Oficial (`.csv` / `.json`)** gerando o arquivo exatamente no contrato `SPEC-009 v1.0`, pronto para ser entregue à IA/planilha na classificação externa dos 12 CSVs de provas (`resources/provas-csv/`) ou para edição e recarga pelo Admin.

---

## 5. Como este Contrato Influencia os Demais Módulos

### 5.1 Vínculo de Respostas (`SPEC-005`) e Provas (`SPEC-006`) — Regra Estrita (Sem Poluição)
Ao importar respostas JSON ou provas CSV, o vínculo com `subtemas_catalogo` segue estritamente esta ordem determinística:

1. **Match exato por `codigo` (`slug`)** (se informado no CSV/JSON).
2. **Match exato normalizado (sem acento/case/plural simples) por `subtema_principal`** dentro da mesma `grande_area`.
3. **Match exato normalizado por `subtema_secundario` ou `aliases[]`** dentro da mesma `grande_area`.
4. **Sem correspondência → `subtema_id = null` (`sem vínculo`):**
   - **Não** cria subtemas dinâmicos automaticamente no catálogo oficial.
   - Em **`6 Grandes Áreas` (`/areas`)**, a questão continua aparecendo normalmente na árvore real construída pelo `tema_path`.
   - Em **`/importar`**, o resumo informa quantas questões ficaram **sem vínculo**, permitindo ao Admin adicionar um alias no arquivo único do catálogo e reimportar.

### 5.2 Exibição na Página `Hoje` (`/`)
- **Título do bloco na fila prioritária:** **`subtema_principal`** (ex.: `Hipertensão Arterial Sistêmica`, `Abdome Agudo Inflamatório`, `Emergências Pediátricas`).
- **Subtítulo do bloco:** **`tema_central` sem numeral final** (ex.: `CARDIOLOGIA 1` → `CARDIOLOGIA`; `ESPECIALIDADES CIRÚRGICAS II` → `ESPECIALIDADES CIRÚRGICAS`), acompanhado da justificativa transparente do score/tipo.
- **Grande Área em CAIXA ALTA e grifada com cor exclusiva para cada uma das 6 Grandes Áreas:**
  - `CLÍNICA MÉDICA` → Azul (`#E8F0FE` / `#174EA6`)
  - `CIRURGIA` → Vermelho (`#FCE8E6` / `#A50E0E`)
  - `GINECOLOGIA E OBSTETRÍCIA` → Rosa/Magenta (`#FCE4EC` / `#AD1457`)
  - `PEDIATRIA` → Verde (`#E6F4EA` / `#137333`)
  - `MEDICINA PREVENTIVA` → Âmbar (`#FEF7E0` / `#B06000`)
  - `OUTROS` → Roxo (`#F3E8FD` / `#6A1B9A`)
- **Modo inicial (`0` questões consolidadas):** exibe os blocos iniciais de **Estudo Novo** (apenas itens `ativo = true`) acompanhados do aviso explícito:
  > **`"Tarefas iniciais. Resolva questões para atualizar."`**

### 5.3 Banco de Dados (`SPEC-008` — Migration `0005`)
Adiciona em `gerador_revisao.subtemas_catalogo` (exclusivamente no schema `gerador_revisao`):
- `subtema_secundario text`
- `aliases text[] NOT NULL DEFAULT '{}'::text[]`
- `ativo boolean NOT NULL DEFAULT true`
- `updated_at timestamptz NOT NULL DEFAULT now()` + trigger `set_updated_at()`
- Índice `idx_subtemas_ativo_ordem (ativo, ordem_pedagogica)`

---

## 6. Critérios de Aceite (TDD)

- [ ] `limparNumeralTemaCentral` remove numerais arábicos (`CARDIOLOGIA 1` → `CARDIOLOGIA`) e romanos (`ESPECIALIDADES CIRÚRGICAS II` → `ESPECIALIDADES CIRÚRGICAS`) ao final do nome sem afetar numerais internos.
- [ ] Parser `SPEC-009` desdobra automaticamente qualquer `subtema_principal` contendo `+` (ex.: `A + B`) em tarefas distintas com `codigo` único derivado, validando `.csv` (`;` ou `,`) e `.json` (`schema_version: "1.0"`).
- [ ] Sincronização de nova versão marca itens ausentes como `ativo = false` sem deletar registros existentes.
- [ ] Exportador gera CSV/JSON 100% compatível com o próprio parser (round-trip idempotente).
- [ ] Vinculador casa por `codigo` → `subtema_principal` → `subtema_secundario` / `aliases` e retorna `null` quando não há match.
- [ ] Página `Hoje` exibe `subtema_principal` como título, `tema_central` (sem numeral final) como subtítulo, badge da `GRANDE ÁREA` em caixa alta com sua cor específica, ignora itens `ativo = false` na Frente A e mostra o aviso `"Tarefas iniciais. Resolva questões para atualizar."` quando `totalRespostas === 0`.
