# SPEC-005 — Contrato 1: JSON de Respostas do Estudante

- **ID:** `SPEC-005`
- **Data:** `2026-12-26`
- **Status:** `Aprovada` *(calibrado com `resources/respostas_2026-12-26 (1).json` e `resources/script_tampermonkey.js`)*
- **Relacionado a:** `RF01`, `RF02`, `RF03`, `ADR-0003`, `ADR-0004`, `ADR-0005`, `SPEC-006`

---

## 1. Propósito e Desacoplamento

Define o contrato único `v1.0` de respostas do estudante, consumido pelo **serviço compartilhado de servidor (`src/lib/importar-respostas-service.ts`)** por dois canais equivalentes:

1. **Canal Principal (Coleta em Fila — `ADR-0005`):** o **Coletor Isolado (`collector/` v4.0.1 — Tampermonkey)** envia cada resposta ou classificação (`[1]..[5]`) via **`GM_xmlhttpRequest` exclusivo** para `POST /api/coletor/respostas` (`http://localhost:3000` em dev e `https://gerador-revisao.vercel.app` em produção) autenticado com `Authorization: Bearer <token-pessoal>`. O endpoint valida o contrato e grava em `gerador_revisao.fila_ingestao_usuario` respondendo `202 Accepted`. Em seguida, cada usuário dispara o processamento da própria fila pelo botão **Processar minha fila** em `/` ou `/importar` (preparado para automação futura via Cron), executando exatamente `src/lib/importar-respostas-service.ts`.
2. **Canal Alternativo / Backup:** upload manual de arquivo `.json` na tela `/importar` do App Web (consumindo o mesmo `src/lib/importar-respostas-service.ts`).

- **Isolamento estrito multi-usuário e multi-máquina:** o servidor resolve `user_id` exclusivamente pelo hash SHA-256 do token pessoal (no endpoint) ou pela sessão `HttpOnly` (no upload) — **nunca** aceita `user_id` via payload. Múltiplos usuários em múltiplas máquinas nunca misturam dados; o mesmo usuário em múltiplos dispositivos converge no mesmo `user_id` sem duplicar tentativas.
- **Segurança no site de terceiro:** o `collector/` opera em leitura 100% passiva (`response.clone()`) e usa exclusivamente `GM_xmlhttpRequest` (sem fallback `window.fetch`) para nunca acionar CSP nem ser detectável pela página.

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

## 5. Escopo do Coletor Isolado (`collector/` v4.0.1 — Envio em Fila `ADR-0005`)

- **Remover completamente:** qualquer referência a `127.0.0.1`, qualquer `@connect *` e qualquer fallback `window.fetch()` para o endpoint do app (evita disparo de CSP no site de terceiro).
- **Domínios restritos:** apenas `@connect localhost` (dev: `http://localhost:3000/api/coletor/respostas`) e `@connect gerador-revisao.vercel.app` (prod: `https://gerador-revisao.vercel.app/api/coletor/respostas`).
- **Envio direto para a fila:** `GM_xmlhttpRequest` exclusivo com `Authorization: Bearer <token-pessoal>`, enviando 1 lote único por caderno e 1 item por resposta individual/classificação `[1]..[5]`, recebendo `202 Accepted`.
- **Sem histórico acumulado na extensão:** mantém apenas fila transitória de retry em `GM_getValue` (isolada por prefixo do token) esvaziada automaticamente ao receber `200`/`202`, mais botão discreto de backup JSON em emergência.
- **Configuração simples (`⚙ Config` no painel `MT`):** botões de 1 clique **Produção (Vercel)** / **Local (localhost)** + campo de Token Pessoal salvos uma única vez.

---

## 6. Critérios de Aceite (TDD)

- [ ] Importa 100% dos registros de uma fixture no formato legado (`[ ... ]`) sem erros.
- [ ] Importa 100% dos registros no envelope `schema_version: "1.0"`.
- [ ] Reimportar o mesmo arquivo gera `0` novos registros e mantém contagem idêntica.
- [ ] Reimportar o mesmo arquivo com um erro reclassificado (`nao_classificado` → `confundi`) atualiza o `motivo` sem duplicar.
- [ ] Normaliza espaços extras em `tema_path` (`"Outros [$$]Psiquiatria"` → `["Outros", "Psiquiatria"]`).
- [ ] Aceita `acertou: true` com `motivo: "chute"` e rejeita `data` inválida (`0-12-31`).
