# Extrator e Pré-Classificador de Provas (`pdf-extractor/` — v2.1 / SPEC-006 + SPEC-009)

Módulo Python isolado com vida própria dentro deste repositório (análogo a `collector/`).

- **Extrator (`extrair_provas.py`):** processa localmente PDFs grandes de provas antigas (até 26+ MB com imagens) e gera um `.csv` leve (~200 KB) já no cabeçalho oficial da **[SPEC-006](../docs/specs/06-contrato-provas-pdf.md)**.
  - **Correções incluídas:** extração do gabarito final (`Respostas:`), cabeçalho administrativo contíguo, tags deduplicadas sem vazamento de enunciado, remoção de `" A"` solto no fim do enunciado, descarte estrito de PII (CPF/nome) e normalização de ligaduras (`fi`/`fl`).
- **Pré-Classificador em lote (`classificar_provas.py`):** usa apenas a biblioteca padrão do Python (zero dependências extras) para cruzar os CSVs extraídos (ou CSVs brutos legados) com o **Catálogo Canônico Universal (`SPEC-009`)** exportado do app (`GET /api/catalogo/export?format=csv|json`), preenchendo `instituicao`, `grande_area`, `especialidade`, `tema_central` e `subtema` prontos para revisão cirúrgica e upload em `/importar`.

## Instalação e Uso (Windows PowerShell)

```powershell
cd pdf-extractor
python -m pip install -r requirements.txt

# 1. Coloque os PDFs em pdf-extractor\entrada\ e extraia para CSV:
python extrair_provas.py

# 2. Pré-classifique em lote usando o catálogo oficial exportado do app (CSV ou JSON).
#    Passe `--pdfs entrada` para reler enunciado completo + alternativas dos PDFs nas pendentes/parciais:
python classificar_provas.py --catalogo ..\resources\2026-12-27_catalogo_cronograma.csv --entrada saida --saida classificados --pdfs entrada
```

- Os CSVs extraídos são salvos em `pdf-extractor\saida\AAAA-MM-DD_<banca>.csv`.
- Os CSVs pré-classificados são salvos em `pdf-extractor\classificados\AAAA-MM-DD_<banca>_classificado.csv` já no contrato `SPEC-006 v1.0`.
- Reexecutar `classificar_provas.py` preserva linhas já classificadas manualmente (passe `--sobrescrever` se quiser reclassificar tudo, ou ajuste `--min-score` para calibrar a rigidez).

## Executar Testes Unitários (sem dependências extras)

```powershell
cd pdf-extractor
python -m unittest discover -p "test_*.py" -v
```
