# Coletor Isolado (`collector/` — Tampermonkey v4.0.1)

Userscript passivo aderente ao **Contrato 1 ([SPEC-005](../docs/specs/05-contrato-json-respostas.md))** e **[ADR-0005](../docs/adr/0005-envio-direto-coletor-vercel-token-pessoal.md)**.

## Como Funciona (Seguro, Direto em Fila e Multi-usuário)
- **Leitura 100% passiva:** lê apenas uma cópia (`response.clone()`) das respostas já recebidas pela página; nunca altera requisições/cookies do site de terceiro.
- **Envio direto via `GM_xmlhttpRequest` exclusivo (sem fallback `window.fetch`):** envia fora do contexto da página apenas para os domínios autorizados (`@connect localhost` e `@connect gerador-revisao.vercel.app`), com `Authorization: Bearer <token-pessoal>`, sem disparar CSP nem ser visível ao site original.
- **Fila no servidor (`202 Accepted`):** cada operação é gravada imediatamente na fila isolada do usuário (`gerador_revisao.fila_ingestao_usuario`). No App Web (`/` ou `/importar`), clique em **Processar minha fila** para consolidar na base definitiva *(com previsão de automação via Cron no futuro)*.
- **Sem histórico acumulado:** ao receber `200`/`202`, nenhum histórico fica guardado na extensão (mantém apenas uma fila transitória de retry em caso de queda de internet, isolada por prefixo do token e esvaziada automaticamente no próximo envio).
- **Multi-usuário / Multi-máquina:** cada usuário gera seu próprio Token Pessoal na tela **Importar** do app e pode usá-lo no PC e no celular sem risco de misturar dados com outros usuários.

## Endpoints Oficiais
- **Produção (Vercel):** `https://gerador-revisao.vercel.app/api/coletor/respostas`
- **Desenvolvimento local:** `http://localhost:3000/api/coletor/respostas`

## Instalação e Conexão (1 vez por dispositivo)
1. No Chrome, abra o painel **Tampermonkey** → **Criar novo script**.
2. Cole o conteúdo de [medtracker-collector.user.js](./medtracker-collector.user.js) e salve (`Ctrl + S`).
3. No **Gerador de Revisão** (tela **Importar**), clique em **Gerar Token Pessoal** e copie o **Token (`gr_...`)**.
4. Na plataforma de questões, clique no botão flutuante **MT** → **⚙ Config**, clique em **Produção (Vercel)** (ou **Local (localhost)** em dev), cole o Token e clique em **Salvar conexão**.
5. Pronto! Cada questão respondida ou classificada (`[1]`–`[5]`) entra na sua fila; depois clique em **Processar minha fila** no app.
