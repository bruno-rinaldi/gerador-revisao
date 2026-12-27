# ADR-0005 — Envio Direto do Coletor para API + Fila Explícita por Usuário

- **Data:** `2026-12-26`
- **Status:** `Aceita`
- **Contexto / Specs:** Evolui `SPEC-004`, `SPEC-005` e `SPEC-008`.

## 1. Contexto
Para simplificar o uso diário sem acumular banco histórico local na extensão Tampermonkey e garantindo rastreabilidade no processamento dos lotes recebidos:
1. **Segurança no site de terceiro:** o envio não pode ser visível nem disparar violações de CSP (`Content-Security-Policy`) no site original.
2. **Supabase 100% oculto (`ADR-0004`):** nenhum usuário conhece ou acessa o Supabase.
3. **Isolamento multi-usuário e multi-máquina:** múltiplos usuários operando simultaneamente em múltiplos dispositivos nunca podem misturar dados.
4. **Processamento controlado por fila:** inicialmente acionado manualmente por um botão na página de cada usuário e preparado para automação futura via Cron.

## 2. Decisão
1. **Endpoint dedicado de ingestão (`POST /api/coletor/respostas`):**
   - Responde em `http://localhost:3000/api/coletor/respostas` (desenvolvimento) e `https://gerador-revisao.vercel.app/api/coletor/respostas` (produção Vercel).
   - Autenticado por **Token Pessoal por usuário** (`Authorization: Bearer gr_<hex>`), armazenado apenas como hash SHA-256 em `gerador_revisao.perfis.collector_token_hash UNIQUE`.
   - O servidor deriva `user_id` exclusivamente pelo hash do token (nunca aceita `user_id` no payload), enfileira o lote bruto em **`gerador_revisao.fila_ingestao_usuario`** com `status = 'pendente'` e responde rápido (`202 Accepted`).
2. **Processamento Manual por Usuário (Preparado para Cron Futuro):**
   - Função reutilizável `processarFilaDoUsuario(db, userId)` lê os lotes `pendente` apenas daquele `userId` em ordem cronológica (`created_at ASC`), aplica a rotina única `importarRespostasParaUsuario` (`SPEC-005`, filtro `"mel"`, `vincularSubtema`, upsert idempotente sem regressão em `respostas_usuario`) e atualiza cada lote para `processado` (com resumo) ou `erro`.
   - Cada usuário possui em sua página (`/` e `/importar`) o botão **`Processar minha fila`**, que processa apenas os próprios lotes pendentes.
   - Em fase futura, após testes, um Cron Job chamará a mesma função `processarFilaDoUsuario` para cada `user_id` com lotes `pendente`.
3. **Coletor Tampermonkey `v4.0.1` (`GM_xmlhttpRequest` exclusivo):**
   - Usa exclusivamente `GM_xmlhttpRequest` restrito a `@connect localhost` e `@connect gerador-revisao.vercel.app` (sem fallback `window.fetch`, evitando CSP no site de terceiro).
   - Sem banco histórico local; mantém apenas fila transitória de retry isolada por prefixo do token (esvaziada automaticamente no `2xx`).

## 3. Consequências
- **Positivas:** captura instantânea em `202 Accepted`, auditoria clara de lotes pendentes/processados/erro por usuário, zero mistura entre usuários em múltiplas máquinas e transição trivial para Cron no futuro.
- **Trade-offs:** o usuário clica em `Processar minha fila` para refletir os lotes pendentes nos indicadores até que o Cron automático seja ativado.
