# ADR-0002 — Nova Arquitetura Independente (Supabase + Vercel + GitHub + TDD)

- **Data:** `2026-12-26`
- **Status:** `Aceita`
- **Contexto / Specs:** Substitui a arquitetura local legada (`painel_web.py` + SQLite + Tampermonkey) descrita em `resources/requisitos-iniciais.md`.

## 1. Contexto
O documento [requisitos-iniciais.md](../../resources/requisitos-iniciais.md) descreve as necessidades de negócio a partir de uma versão anterior local (Python + SQLite + Tampermonkey). Após alinhamento com o dono do produto, ficou definido que este é um **projeto totalmente novo, independente e desindexado** do original, construído com planejamento rigoroso, controle de estágios e TDD.

## 2. Decisão
1. **Isolamento absoluto do projeto original:** este projeto não acessará, lerá nem refatorará arquivos ou bancos do projeto original sob nenhuma hipótese. Massas e condições de teste serão fornecidas de forma independente quando oportuno.
2. **Stack Cloud-Native (Free Tier):**
   - **Banco de Dados:** Supabase (PostgreSQL gerenciado, conta gratuita).
   - **Hospedagem da Aplicação:** Vercel.
   - **Código e Controle de Versão:** GitHub.
3. **Ingestão de Dados:** a sincronização passiva legada (Tampermonkey -> servidor local `127.0.0.1` + watcher de `Downloads`) é **descontinuada**. A nova solução consumirá uma **URL de serviço de terceiros** para obter perguntas e respostas, com arquitetura e contrato refinados em especificação própria.
4. **Algoritmo de Revisão/Predição:** será refinado em discussão técnica dedicada e coberto por testes automatizados antes da implementação de UI.
5. **Engenharia orientada a TDD:** desenvolvimento guiado por testes (Red -> Green -> Refactor) obrigatório para regras de domínio, ingestão e contratos de API.

## 3. Consequências
- **Positivas:** elimina definitivamente problemas de concorrência local (`database is locked` do SQLite), permite acesso multi-dispositivo (PC e celular via web), facilita CI/CD via GitHub + Vercel e garante confiabilidade via TDD.
- **Trade-offs / Cuidados:** exige atenção aos limites da camada gratuita do Supabase e Vercel (cold starts, timeouts de serverless, quotas de storage/banda), segurança com autenticação/RLS (Row Level Security) e gestão de segredos exclusivamente via variáveis de ambiente.
- **Ações decorrentes:** atualizar `GEMINI.md`, `docs/specs/` e `.agents/skills/` (substituindo a skill de SQLite local por skills de **TDD** e **Supabase/Vercel**) após concluir o refinamento funcional.
