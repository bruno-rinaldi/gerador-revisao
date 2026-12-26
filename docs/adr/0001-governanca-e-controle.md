# ADR-0001 — Governança de Projeto, Specs e Customizações Antigravity

- **Data:** `2026-12-26`
- **Status:** `Aceita`
- **Contexto / Specs:** Infraestrutura inicial do projeto (todos os RFs e RNFs)

## 1. Contexto
O projeto **MedTracker v3.0 (Gerador de Revisão)** possui regras de domínio rígidas (6 Grandes Áreas, captura passiva no Estratégia MED, 4 abas existentes) e um histórico de erro crítico de concorrência no SQLite (`database is locked`). Iniciar o workspace sem governança aumenta o risco de regressões e de decisões arquiteturais inconsistentes entre sessões.

## 2. Decisão
Adotar a seguinte estrutura padrão do ecossistema Antigravity / Gemini:
1. **Regras sempre ativas (`GEMINI.md`):** diretrizes globais do workspace, ambiente Windows/PowerShell, segurança e contexto específico do projeto.
2. **Skills sob demanda (`.agents/skills/` + `.agents/skills.json`):** carregamento progressivo (progressive disclosure) para procedimentos de Spec-Driven Development, regras de domínio, guarda de concorrência SQLite e verificação de QA.
3. **Hooks de ciclo de vida (`.agents/hooks.json`):** definidos como *opt-in* (`"enabled": false`) com scripts PowerShell prontos para lembrete de governança e proteção contra gravação acidental de segredos.
4. **Especificações e ADRs (`docs/specs/` e `docs/adr/`):** fonte única de verdade para RFs, RNFs, rastreabilidade e decisões técnicas.
5. **Controle de versão (`.gitignore`):** configurado antes de qualquer código para proteger segredos, bancos SQLite locais e arquivos temporários.

## 3. Consequências
- **Positivas:** contexto enxuto por carregamento progressivo, proteção contra regressões de negócio e trilha auditável de decisões.
- **Trade-offs:** exige disciplina mínima de atualizar `docs/STATUS.md` e `docs/specs/03-matriz-rastreabilidade.md` ao concluir cada entrega.
