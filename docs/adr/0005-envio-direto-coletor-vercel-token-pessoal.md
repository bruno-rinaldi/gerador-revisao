# ADR-0005 — Envio Direto do Coletor Tampermonkey para API na Vercel (Token Pessoal)

- **Data:** `2026-12-26`
- **Status:** `Aceita`
- **Contexto / Specs:** Evolui `SPEC-004`, `SPEC-005` e `SPEC-008` (substituindo a obrigatoriedade de download/upload manual diário de `.json`).

## 1. Contexto
Para simplificar o uso diário sem exigir exportação/importação manual a cada sessão e sem acumular banco histórico local na extensão Tampermonkey, o coletor precisa enviar cada resposta interagida diretamente para a aplicação na Vercel — preservando **3 garantias invioláveis**:
1. **Segurança no site de terceiro:** o envio não pode ser visível nem disparar violações de CSP (`Content-Security-Policy`) no site original.
2. **Supabase 100% oculto (`ADR-0004`):** nenhum usuário conhece ou acessa o Supabase.
3. **Isolamento multi-usuário e multi-máquina:** múltiplos usuários operando simultaneamente em múltiplos dispositivos nunca podem misturar dados.

## 2. Decisão
1. **Endpoint dedicado na Vercel (`POST /api/coletor/respostas`):**
   - Autenticado por **Token Pessoal por usuário** (`Authorization: Bearer gr_<hex>`), gerado e renovável pelo próprio usuário na tela `/importar`.
   - O banco armazena **apenas o hash SHA-256** (`gerador_revisao.perfis.collector_token_hash UNIQUE`).
   - O servidor deriva o `user_id` exclusivamente pelo hash do token (nunca aceita `user_id` no payload). O mesmo usuário em múltiplas máquinas usa seu próprio token com deduplicação garantida por `UNIQUE (user_id, source, id_questao, data_resposta)`.
2. **Processamento direto na tabela definitiva (sem fila intermediária no Supabase):**
   - Uma única função de servidor (`importarRespostasParaUsuario`) atende tanto o endpoint em tempo real quanto o upload manual de `.json`, gravando diretamente em `gerador_revisao.respostas_usuario` (~10–20 ms, sem workers nem cron jobs).
3. **Coletor Tampermonkey `v4.0.0` (`GM_xmlhttpRequest` exclusivo):**
   - Usa **exclusivamente `GM_xmlhttpRequest`** (sem fallback `window.fetch`, evitando qualquer visibilidade ou relatório CSP na página do terceiro).
   - Não mantém banco histórico permanente; mantém apenas uma **fila transitória de retry** (isolada por prefixo do token e esvaziada automaticamente ao receber `200 OK`) para tolerar oscilações de rede.

## 3. Consequências
- **Positivas:** sincronização instantânea multi-dispositivo, zero atrito manual diário, zero risco de mistura entre usuários, zero exposição do Supabase e zero impacto no site de terceiro.
- **Trade-offs:** exige 1 configuração inicial rápida (colar URL do app + Token Pessoal na `⚙ Config` do painel `MT`).
