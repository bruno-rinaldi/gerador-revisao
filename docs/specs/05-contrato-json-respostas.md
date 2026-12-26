# SPEC-005 — Contrato 1: JSON de Respostas do Estudante

- **ID:** `SPEC-005`
- **Data:** `2026-12-26`
- **Status:** `Aprovada` *(calibrado com `resources/respostas_2026-12-26 (1).json` e `resources/script_tampermonkey.js`)*
- **Relacionado a:** `RF01`, `RF02`, `RF03`, `ADR-0003`, `ADR-0004`, `SPEC-006`

---

## 1. Propósito e Desacoplamento

Define a fronteira única entre o **Coletor Isolado (`collector/` — Userscript Tampermonkey)** e a **Central de Importação do App Web (`src/lib/parsers/respostas-json.ts`)**.

- **Escopo estritamente individual (multi-usuário):** cada usuário autenticado (incluindo o Admin) importa e visualiza **exclusivamente seus próprios JSONs** (`user_id` atribuído no servidor Next.js a partir da sessão autenticada — nunca aceito via payload do cliente).
- Qualquer mudança na página do terceiro é absorvida exclusivamente pelo `collector/`, desde que continue emitindo este contrato.

---

## 2. Formatos de Entrada Aceitos pelo Importador

Para evitar atrito na transição, o importador aceita **dois formatos** e converte ambos para o mesmo modelo interno validado:

1. **Formato Canônico `v1.0` (Envelope — emitido pelo novo `collector/`):**
   ```json
   {
     "schema_version": "1.0",
     "source": "estrategia-med",
     "collector_version": "3.0.0",
     "exported_at": "2026-12-26T18:30:00Z",
     "items": [
       {
         "id_questao": "4000268027",
         "caderno_id": "6cef7cc7-cc2a-4fb8-982a-c34b6a4c57bc",
         "caderno_nome": "IPSEMG 2026 R1",
         "data": "2026-12-19",
         "data_origem": "fallback_hoje",
         "origem": "QUESTOES",
         "grande_area": "Pediatria",
         "especialidade": "Emergências Pediátricas",
         "tema_central": "Corpo Estranho/Engasgo",
         "tema": "Broncoscopia",
         "tema_path": "Pediatria[$$]Emergências Pediátricas[$$]Corpo Estranho/Engasgo[$$]Tratamento[$$]Broncoscopia",
         "topicos": [
           {
             "id": "310995fe-68e9-4015-943f-195f6deb6975",
             "nome": "Broncoscopia",
             "path": "Pediatria[$$]Emergências Pediátricas[$$]Corpo Estranho/Engasgo[$$]Tratamento[$$]Broncoscopia",
             "is_main": true
           }
         ],
         "ano_prova": 2026,
         "acertou": false,
         "dificuldade": "desconhecida",
         "dificuldade_raw": null,
         "motivo": "nao_classificado"
       }
     ]
   }
   ```
2. **Formato Legado (`v2.7-rt` — retrocompatibilidade):** array JSON puro `[ { ... }, { ... } ]` sem envelope (como `respostas_2026-12-26 (1).json`), encapsulado automaticamente pelo importador como `schema_version: "0.9-legacy"`.

---

## 3. Especificação dos Campos (`items[]`)

| Campo | Tipo | Obrigatório | Regra de Validação e Normalização |
| :--- | :--- | :---: | :--- |
| `id_questao` | `string` | Sim | String numérica não vazia (ex.: `"4000268027"`). **Chave de cruzamento 1:1 com o Contrato 2 (`SPEC-006`)**. |
| `data` | `string` (`YYYY-MM-DD`) | Sim | Data válida com `ano >= 2020`. Datas inválidas (`0-12-31`, `1970-...`) são rejeitadas ou sinalizadas na prévia. |
| `acertou` | `boolean` | Sim | `true` (acerto) ou `false` (erro). |
| `motivo` | enum | Sim* | `"acerto_consciente" \| "nao_classificado" \| "nao_sei" \| "confundi" \| "interpretacao" \| "atencao" \| "chute"`. *(Se ausente: `"acerto_consciente"` se `acertou=true`, senão `"nao_classificado"`.)* Nota: `acertou=true` com `motivo="chute"` é **válido**. |
| `grande_area` | `string` | Sim | Trimmed. Preserva o valor bruto da origem (ex.: `"Ginecologia"`, `"Obstetrícia"`, `"Outros"`). A unificação em **Ginecologia e Obstetrícia** ocorre na camada de visualização/agrupamento (RF03). |
| `especialidade` | `string` | Sim | Trimmed (default `"pendente"`). |
| `tema_central` | `string` | Sim | Trimmed (default `"pendente"`). |
| `tema` | `string` | Sim | Trimmed (default `"pendente"`). |
| `tema_path` | `string \| null` | Não | Path completo da origem. O parser quebra por `[$$]` (ou `>`) aplicando `.trim()` em cada segmento (corrige espaços extras como `"Outros [$$]Psiquiatria"`). |
| `topicos` | `Topico[]` | Não | Lista `{ id, nome, path, is_main }`. Default `[]`. Preserva classificações secundárias (`is_main: false`). |
| `caderno_id` | `string \| null` | Não | UUID do caderno em lowercase (se presente). |
| `caderno_nome` | `string \| null` | Não | Nome da lista/caderno (ex.: `"IPSEMG 2026 R1"`, `"feluma"`). |
| `ano_prova` | `integer \| null` | Não | Entre `1990` e `2035` (ou `null`). |
| `dificuldade` | enum | Não | `"facil" \| "media" \| "dificil" \| "desconhecida"` (default `"desconhecida"`). |
| `dificuldade_raw` | `string \| null` | Não | Valor bruto da origem (ex.: `"MEDIUM"`, `null`). |
| `origem` | `string` | Não | Ex.: `"QUESTOES"`, `"NOTEBOOK"` (default `"QUESTOES"`). |
| `data_origem` | enum | Não | `"api" \| "captura_pc" \| "fallback_hoje" \| "fallback_migracao"`. |

---

## 4. Regras de Idempotência, Enriquecimento e Exclusão

1. **Chave natural de idempotência:** `(user_id, source, id_questao, data)`.
   - Reimportar o mesmo JSON **não duplica** registros.
   - Responder a mesma `id_questao` em **outra data** cria uma nova tentativa (preservando histórico de revisão/evolução).
2. **Merge inteligente no re-upload (sem perda de dados):**
   - Valores `"pendente"` ou `"desconhecida"` **nunca** sobrescrevem dados já preenchidos.
   - `"nao_classificado"` **nunca** sobrescreve um `motivo` já classificado; o inverso (`nao_classificado` → `confundi`) **atualiza** o registro existente.
3. **Filtro de listas ignoradas (ex.: `"mel"`):**
   - O `collector/` continua bloqueando e expurgando pastas/listas ignoradas na origem.
   - O importador do app permite configurar nomes/IDs de cadernos ignorados como segunda barreira de segurança.
4. **Prévia obrigatória antes de gravar:**
   - O parser retorna `{ novos, atualizaveis, duplicados_ignorados, invalidos: [{ index, motivo }] }` para confirmação do usuário.

---

## 5. Escopo do Novo Coletor Isolado (`collector/` — Evolução do `v2.7-rt`)

- **Remover completamente:** `MEDTRACKER_URL`, `GM_xmlhttpRequest`, `@connect 127.0.0.1`, `enviarParaMedTracker`, `enviadasTempoReal`.
- **Manter:** interceptação passiva `fetch` + `XHR` em `/bff/questions/`, filtro da pasta `"mel"`, parse `[$$]` com fallback de `is_main` raso, correção de data inválida, fila de classificação (botão flutuante `MT` arrastável + atalhos `1..5`), `Copiar Debug` sanitizado e `Baixar JSON`.
- **Melhorar:** exportar no envelope `schema_version: "1.0"` (nome `AAAA-MM-DD_respostas.json`) e aplicar `.trim()` limpo em todos os segmentos de `tema_path`.

---

## 6. Critérios de Aceite (TDD)

- [ ] Importa 100% dos registros de uma fixture no formato legado (`[ ... ]`) sem erros.
- [ ] Importa 100% dos registros no envelope `schema_version: "1.0"`.
- [ ] Reimportar o mesmo arquivo gera `0` novos registros e mantém contagem idêntica.
- [ ] Reimportar o mesmo arquivo com um erro reclassificado (`nao_classificado` → `confundi`) atualiza o `motivo` sem duplicar.
- [ ] Normaliza espaços extras em `tema_path` (`"Outros [$$]Psiquiatria"` → `["Outros", "Psiquiatria"]`).
- [ ] Aceita `acertou: true` com `motivo: "chute"` e rejeita `data` inválida (`0-12-31`).
