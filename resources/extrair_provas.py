import csv
import glob
import os
import re
import fitz  # PyMuPDF

PASTA_PDFS = "."
PASTA_SAIDA = "csv_provas"

# Padrões de linhas administrativas do cabeçalho do Estratégia MED
PADRAO_ADMIN = re.compile(
    r"(Resid[êe]ncia|Acesso Direto|N[ãa]o se aplica|Privado|P[úu]blico\s*-|"
    r"Funda[çc][ãa]o|Strix|VUNESP|FCC|INEP|ENARE|AMRIGS|PSU|IPSEMG|FELUMA|"
    r"IAMSPE|UNIFESP|UNICAMP|UNESP|USP|HIAE|SUS\s*SP|SCMSP|"
    r"^[A-Z]{2}\s*-\s*|\b\d\s+anos\b|\bR\d\b|^(19|20)\d{2}(\s+(19|20)\d{2})*$)",
    re.IGNORECASE,
)

# Linhas de ruído/rodapé que não pertencem ao conteúdo da questão
PADRAO_RUIDO = re.compile(
    r"^(Estrat[ée]gia|MED|Acessar Lista|0\.0|Essa quest[ãa]o possui coment[áa]rio.*|"
    r".*\b\d{3}\.\d{3}\.\d{3}-\d{2}\b.*|\d{9,11})$",
    re.IGNORECASE,
)


def limpar_texto(texto: str) -> str:
    return re.sub(r"\s+", " ", texto).strip()


def cortar_antes_alternativas(texto: str) -> str:
    """Localiza o início das alternativas (A, B, C, D) de trás para frente."""
    pos_d = [m.start() for m in re.finditer(r"(?m)^D(?:\s+(?!:)|$)", texto)]
    if not pos_d:
        return texto
    fim_d = pos_d[-1]

    pos_c = [m.start() for m in re.finditer(r"(?m)^C(?:\s+(?!:)|$)", texto[:fim_d])]
    if not pos_c:
        return texto
    fim_c = pos_c[-1]

    pos_b = [m.start() for m in re.finditer(r"(?m)^B(?:\s+(?!:)|$)", texto[:fim_c])]
    if not pos_b:
        return texto
    fim_b = pos_b[-1]

    pos_a = [m.start() for m in re.finditer(r"(?m)^A(?:\s+(?!:)|$)", texto[:fim_b])]
    if not pos_a:
        return texto
    return texto[: pos_a[-1]]


def extrair_metadados_bloco(num_questao: str, bloco: str) -> dict:
    linhas_raw = [l.strip() for l in bloco.splitlines() if l.strip()]

    # Captura ID numérico do Estratégia (ex.: 4000290243) se existir
    match_id = re.search(r"\b400\d{7}\b", bloco)
    id_questao = match_id.group(0) if match_id else ""

    # Captura o ano da questão no início do bloco
    match_ano = re.search(r"\b(20[12]\d)\b", " ".join(linhas_raw[:10]))
    ano = match_ano.group(1) if match_ano else ""

    # Remove ruídos (rodapé, CPF/cabeçalho, ID isolado, "0.0")
    linhas = [l for l in linhas_raw if not PADRAO_RUIDO.match(l)]

    # Encontra a última linha de metadados administrativos no topo da questão
    ultima_admin = -1
    limite_busca = min(len(linhas), 30)
    for idx in range(limite_busca):
        linha = linhas[idx]
        if PADRAO_ADMIN.search(linha):
            ultima_admin = idx
        elif len(linha) > 120 or re.search(r"[.,?:]", linha):
            # Provavelmente já entrou no enunciado
            if ultima_admin != -1:
                break

    pos_inicio_tags = ultima_admin + 1

    # Separa as linhas de tags de assunto (linhas curtas e sem pontuação de frase)
    tags = []
    idx_enunciado = pos_inicio_tags
    for idx in range(pos_inicio_tags, min(len(linhas), pos_inicio_tags + 8)):
        linha = linhas[idx]
        eh_enunciado = (
            len(linha) > 115
            or bool(re.search(r"[.,?:;]", linha))
            or bool(re.match(r"^(A|B|C|D|E)\s+", linha))
        )
        if eh_enunciado:
            idx_enunciado = idx
            break
        tags.append(linha)
        idx_enunciado = idx + 1

    corpo_restante = "\n".join(linhas[idx_enunciado:])
    enunciado = limpar_texto(cortar_antes_alternativas(corpo_restante))

    # Guarda início + final do enunciado para desambiguar tags genéricas ("Tratamento", "Diagnóstico")
    if len(enunciado) > 280:
        trecho = f"{enunciado[:160]} [...] {enunciado[-110:]}"
    else:
        trecho = enunciado

    return {
        "questao": num_questao,
        "ano": ano,
        "id_questao": id_questao,
        "tags_estrategia": " | ".join(tags),
        "trecho_enunciado": trecho,
    }


def processar_pdf(caminho_pdf: str) -> list[dict]:
    doc = fitz.open(caminho_pdf)
    paginas = [pagina.get_text("text") for pagina in doc]
    doc.close()

    texto_completo = "\n".join(paginas)
    # Normaliza casos em que "Questão" e o número quebram de linha
    texto_completo = re.sub(r"Quest[ãa]o\s*\n\s*(\d+)\b", r"Questão \1", texto_completo)

    partes = re.split(r"(?m)^Quest[ãa]o\s+(\d+)\s*$", texto_completo)
    if len(partes) < 3:
        return []

    registros = []
    for i in range(1, len(partes), 2):
        num = partes[i].strip()
        bloco = partes[i + 1]
        # Garante que é um cabeçalho real de questão e não citação no texto
        if not re.search(r"(20[12]\d|Resid[êe]ncia|Acesso Direto|N[ãa]o se aplica)", bloco[:800], re.IGNORECASE):
            continue
        registros.append(extrair_metadados_bloco(num, bloco))

    return registros


def main():
    os.makedirs(PASTA_SAIDA, exist_ok=True)
    pdfs = sorted(glob.glob(os.path.join(PASTA_PDFS, "*.pdf")))

    if not pdfs:
        print("Nenhum arquivo .pdf encontrado na pasta.")
        return

    print(f"Encontrados {len(pdfs)} PDFs. Iniciando extração...\n")
    for caminho in pdfs:
        nome_base = os.path.splitext(os.path.basename(caminho))[0]
        registros = processar_pdf(caminho)

        if not registros:
            print(f"[PULADO] {nome_base}.pdf -> nenhuma questão detectada.")
            continue

        caminho_csv = os.path.join(PASTA_SAIDA, f"{nome_base}.csv")
        with open(caminho_csv, "w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(
                f,
                fieldnames=["questao", "ano", "id_questao", "tags_estrategia", "trecho_enunciado"],
                delimiter=";",
            )
            writer.writeheader()
            writer.writerows(registros)

        print(f"[OK] {nome_base}.pdf -> {len(registros)} questões salvas em {caminho_csv}")

    print(f"\nConcluído! Os arquivos compactos estão na pasta '{PASTA_SAIDA}/'.")


if __name__ == "__main__":
    main()
