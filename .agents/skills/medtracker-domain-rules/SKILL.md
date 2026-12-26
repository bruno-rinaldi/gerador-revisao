---
name: medtracker-domain-rules
description: >-
  Regras de negócio de referência do Gerador de Revisão (6 Grandes Áreas médicas,
  53 Temas Centrais, 4 módulos do painel, ingestão dual e algoritmo a refinar).
  Use sempre que especificar, testar ou implementar regras médicas, parsers ou UI.
---

# Regras de Domínio — Gerador de Revisão

> **Regra de ouro:** este projeto é 100% independente do original. Nunca acesse arquivos ou banco do projeto anterior. Todos os blocos abaixo serão detalhados e aprovados em suas specs antes de virar código.

## 1. Agrupamento Exato das 6 Grandes Áreas (Referência RF03)

Na visualização por tema (53 Temas Centrais), a raiz deve conter exatamente 6 Grandes Áreas:

1. **Clínica Médica** *(subgrupos por especialidade)*: Cardiologia, Endocrinologia, Infectologia, Pneumologia, Gastroenterologia, Hepatologia, Nefrologia, Hematologia, Neurologia, Reumatologia e **Dermatologia**.
2. **Cirurgia**: Trauma, Abdome Agudo, Temas Gerais em Cirurgia, Cirurgia do Trato Digestivo, Cirurgia Infantil e Especialidades Cirúrgicas (exceto itens de *Outros*).
3. **Ginecologia e Obstetrícia** *(unificadas na raiz; ao expandir, abre **Ginecologia** e **Obstetrícia** e seus temas/subtemas)*.
4. **Pediatria**: todos os temas pediátricos.
5. **Medicina Preventiva**: SUS, Ética Médica, Medidas de Associação, Epidemiologia, Vigilância e Prevenção, Atenção Básica.
6. **Outros** *(exatamente 4 especialidades ao expandir)*:
   - **Psiquiatria**
   - **Oftalmologia** *(dinâmica se houver questões)*
   - **Otorrinolaringologia** *(dinâmica se houver questões)*
   - **Ortopedia**

## 2. Ingestão Dual de Dados (Em Refinamento — Estágio 1B)

1. **Importação Multi-formato no App:** upload/parse de `.csv`, `.pdf`, `.json` e `.md` convertidos para um contrato interno único validado por testes.
2. **Coletor Isolado (`collector/`):** userscript Tampermonkey (Chrome) independente, com vida própria, que interage com a página de terceiro e exporta um `.json` compatível com o importador do app (sem servidor local acoplado).

## 3. Blocos Funcionais do Produto (Em Refinamento — Estágio 1C)

- **Painel de Revisão:** novo algoritmo de revisão espaçada (a especificar em discussão própria), fila prioritária, diagnóstico de erros e caderno de regras de bolso.
- **Agenda & Cronograma:** agenda adaptativa de 28 dias e cronograma de 50 semanas (modos híbrido, trilha, incidência).
- **Análise & Predição:** desempenho por matéria/subdivisão, Matriz de Quadrantes (corte 65% X / 500q Y), 6 Grandes Áreas, histórico de evolução e predição nas 12 provas (Q1/Q2).
- **Agenda Fixa & Calendário:** configuração de slots/presets e exportação `.ICS` / integração Google Calendar.
