# Extrator de Provas PDF (`pdf-extractor/`)

Módulo Python isolado com vida própria dentro deste repositório (análogo a `collector/`).

- **Objetivo:** processar localmente PDFs grandes de provas antigas (até 26+ MB com imagens) e gerar um arquivo **`.csv` leve e padronizado** aderente ao **Contrato 2 (`docs/specs/06-contrato-provas-pdf.md`)**, pronto para classificação externa (planilha/IA) e posterior importação no app Next.js.
- **Isolamento:** roda localmente no Windows sem acoplamento com a Vercel (evita o limite de 4,5 MB e evita `pdfjs-dist` no frontend).
- **Status:** aguardando validação dos contratos e correção dos 5 bugs mapeados a partir de `resources/extrair_provas.py`.
