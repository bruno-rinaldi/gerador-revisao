# Extrator de Provas PDF (`pdf-extractor/` — v2.0 / SPEC-006)

Módulo Python isolado com vida própria dentro deste repositório (análogo a `collector/`).

- **Objetivo:** processar localmente PDFs grandes de provas antigas (até 26+ MB com imagens) e gerar um `.csv` leve (~200 KB) já no cabeçalho oficial da **[SPEC-006](../docs/specs/06-contrato-provas-pdf.md)**, pronto para classificação externa (planilha/IA) e posterior importação no app Next.js.
- **Correções incluídas:** extração do gabarito final (`Respostas:`), cabeçalho administrativo contíguo, tags deduplicadas sem vazamento de enunciado, remoção de `" A"` solto no fim do enunciado, descarte estrito de PII (CPF/nome) e normalização de ligaduras (`fi`/`fl`).

## Instalação e Uso (Windows PowerShell)

```powershell
cd pdf-extractor
python -m pip install -r requirements.txt

# Coloque os PDFs em pdf-extractor\entrada\ e execute:
python extrair_provas.py
```

Os arquivos `.csv` serão gerados em `pdf-extractor\saida\AAAA-MM-DD_<banca>.csv` com as colunas finais (`grande_area`, `especialidade`, `tema_central`, `subtema`) prontas para preenchimento externo.

## Executar Testes Unitários (sem dependências extras)

```powershell
cd pdf-extractor
python -m unittest -v test_extrair_provas.py
```
