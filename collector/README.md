# Coletor Isolado (`collector/` — Tampermonkey v4.0.0)

Userscript passivo aderente ao **Contrato 1 ([SPEC-005](../docs/specs/05-contrato-json-respostas.md))** e **[ADR-0005](../docs/adr/0005-envio-direto-coletor-vercel-token-pessoal.md)**.

## Como Funciona (Seguro, Direto e Multi-usuário)
- **Leitura 100% passiva:** lê apenas uma cópia (`response.clone()`) das respostas já recebidas pela página; nunca altera requisições/cookies do site de terceiro.
- **Envio direto via `GM_xmlhttpRequest` exclusivo (sem fallback `window.fetch`):** envia fora do contexto da página para `POST https://<app-vercel>/api/coletor/respostas` com `Authorization: Bearer <token-pessoal>`, sem disparar CSP nem ser visível ao site original.
- **Sem histórico acumulado:** ao receber `200 OK`, nenhum histórico fica guardado na extensão (mantém apenas uma fila transitória de retry em caso de queda de internet, isolada por prefixo do token e esvaziada automaticamente no próximo envio).
- **Multi-usuário / Multi-máquina:** cada usuário gera seu próprio Token Pessoal na tela **Importar** do app e pode usá-lo no PC e no celular sem risco de misturar dados com outros usuários.

## Instalação e Conexão (1 vez por dispositivo)
1. No Chrome, abra o painel **Tampermonkey** → **Criar novo script**.
2. Cole o conteúdo de [medtracker-collector.user.js](./medtracker-collector.user.js) e salve (`Ctrl + S`).
3. No **Gerador de Revisão** (tela **Importar**), clique em **Gerar Token Pessoal** e copie a **URL do Endpoint** e o **Token (`gr_...`)**.
4. Na plataforma de questões, clique no botão flutuante **MT** → **⚙ Config**, cole a URL e o Token e clique em **Salvar conexão**.
5. Pronto! Cada questão respondida ou classificada (`[1]`–`[5]`) é sincronizada automaticamente.
