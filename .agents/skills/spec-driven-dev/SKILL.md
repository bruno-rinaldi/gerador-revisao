---
name: spec-driven-dev
description: >-
  Workflow de Desenvolvimento Orientado a Especificações (Spec-Driven Development)
  para o MedTracker. Use antes de implementar qualquer funcionalidade, correção de
  arquitetura, alteração de regra de negócio ou criação de novos módulos.
---

# Spec-Driven Development (MedTracker)

Garante que toda alteração de código nasça de uma especificação revisada e mantenha a rastreabilidade viva.

## Procedimento

1. **Consultar o estado atual:**
   - Leia [STATUS.md](../../../docs/STATUS.md) para ver bloqueios, riscos ativos e decisões pendentes.
   - Leia a especificação aplicável em `docs/specs/` ([01-requisitos-funcionais.md](../../../docs/specs/01-requisitos-funcionais.md) ou [02-requisitos-nao-funcionais.md](../../../docs/specs/02-requisitos-nao-funcionais.md)).
2. **Verificar lacunas ou mudanças de escopo:**
   - Se um requisito estiver marcado como `[A DEFINIR]` ou houver conflito com o pedido do usuário, **pare e esclareça** antes de escrever código.
   - Para funcionalidades novas fora dos RFs existentes, crie uma nova spec usando [TEMPLATE-SPEC.md](../../../docs/specs/TEMPLATE-SPEC.md).
3. **Registrar decisões arquiteturais:**
   - Se a tarefa envolver escolha técnica relevante (ex.: persistência, estratégia de concorrência, separação de frontend, migração de schema), crie um ADR em `docs/adr/` a partir de [0000-template-adr.md](../../../docs/adr/0000-template-adr.md).
4. **Propor plano curto e aguardar aprovação:**
   - Apresente em tópicos os arquivos a criar/alterar e o critério de verificação antes de fazer mudanças amplas.
5. **Atualizar rastreabilidade e documentação viva ao concluir:**
   - Atualize [03-matriz-rastreabilidade.md](../../../docs/specs/03-matriz-rastreabilidade.md), [STATUS.md](../../../docs/STATUS.md), [CHANGELOG.md](../../../docs/CHANGELOG.md) e o [README.md](../../../README.md) na raiz (incluindo as seções de usuário: iniciar, usar e encerrar o sistema sempre que afetadas).

## Validação

- Todo RF/RNF tocado possui critério de aceite verificado.
- Nenhum código contraria um ADR ativo sem criar um ADR substituto (`Superseded`).
