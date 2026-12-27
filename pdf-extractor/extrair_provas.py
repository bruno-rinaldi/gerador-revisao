"""Extrator local de provas em PDF -> CSV compacto (SPEC-006 v1.0).

Módulo Python isolado com vida própria (pdf-extractor/).
Processa PDFs grandes (até 26+ MB com imagens) localmente via PyMuPDF e gera
CSVs leves prontos para classificação externa e importação no app Next.js.

Correções aplicadas sobre a versão original (resources/extrair_provas.py):
  1. Separa e extrai o gabarito final (`Respostas:`), sem vazar para a última questão.
  2. Lê cabeçalho administrativo estritamente contíguo no topo (máx. 6 linhas).
  3. Evita vazamento da 1ª linha do enunciado para tags e deduplica tags repetidas.
  4. Remove letra 'A' isolada colada no fim do enunciado ao cortar alternativas.
  5. Descarta estritamente PII (Nome/CPF) e normaliza ligaduras Unicode (fi/fl).
"""

from __future__ import annotations

import argparse
import csv
from datetime import date
import glob
import os
import re
from typing import Dict, List, Optional, Tuple

COLUNAS_SPEC_006 = [
    "questao_num",
    "id_questao",
    "ano",
    "uf",
    "instituicao",
    "modalidade",
    "esfera",
    "nivel",
    "gabarito",
    "anulada",
    "tags_estrategia",
    "trecho_enunciado",
    "grande_area",
    "especialidade",
    "tema_central",
    "subtema",
]

LIGADURAS = {
    "\ufb00": "ff",
    "\ufb01": "fi",
    "\ufb02": "fl",
    "\ufb03": "ffi",
    "\ufb04": "ffl",
}

PADRAO_ADMIN = re.compile(
    r"(Resid[êe]ncia|Acesso Direto|N[ãa]o se aplica|Privado|P[úu]blico\s*-|"
    r"Funda[çc][ãa]o|Strix|VUNESP|FCC|INEP|ENARE|AMRIGS|PSU|IPSEMG|FELUMA|"
    r"IAMSPE|UNIFESP|UNICAMP|UNESP|USP|HIAE|SUS\s*SP|SCMSP|"
    r"^[A-Z]{2}\s*-\s*|\b\d\s+anos\b|\bR\d\b|^(19|20)\d{2}(\s+(19|20)\d{2})*$)",
    re.IGNORECASE,
)

PADRAO_RUIDO = re.compile(
    r"^(Estrat[ée]gia|MED|Acessar Lista|0\.0|Essa quest[ãa]o possui coment[áa]rio.*|"
    r".*\b\d{3}\.\d{3}\.\d{3}-\d{2}\b.*|\d{9,11})$",
    re.IGNORECASE,
)

PADRAO_INICIO_ENUNCIADO = re.compile(
    r'^(["“\']|Paciente\b|Homem\b|Mulher\b|Crian[çc]a\b|Rec[ée]m-nascid[oa]\b|'
    r"Menin[oa]\b|Idos[oa]\b|Gestante\b|Pu[ée]rpera\b|Adolescente\b|"
    r"Um\s|Uma\s|Na\s|No\s|Nas\s|Nos\s|Em\s|Sobre\s|A\s+respeito\b|"
    r"Considere\b|Diante\b|Durante\b|Assinale\b|Leia\b|Segundo\b|Para\s|"
    r"O\s+[a-zà-ú]|A\s+[a-zà-ú]|Os\s|As\s)",
    re.UNICODE,
)

PADRAO_UF_INST = re.compile(r"^([A-Z]{2})\s*-\s*(.+)$")
PADRAO_ESFERA = re.compile(r"(P[úu]blico\s*-\s*(?:Estadual|Federal|Municipal)|Privado)", re.IGNORECASE)
PADRAO_NIVEL = re.compile(r"(Acesso Direto\s*\(R\d\)|\bR\d\b)", re.IGNORECASE)
PADRAO_MODALIDADE = re.compile(r"(Resid[êe]ncia(?:\s*\([^)]+\))?|Revalida)", re.IGNORECASE)


def normalizar_ligaduras(texto: str) -> str:
    # Remove bytes nulos (\x00) que alguns PDFs emitem e o PostgreSQL rejeita
    if "\x00" in texto:
        texto = texto.replace("\x00", "")
    for lig, rep in LIGADURAS.items():
        if lig in texto:
            texto = texto.replace(lig, rep)
    return texto


def limpar_texto(texto: str) -> str:
    return re.sub(r"\s+", " ", normalizar_ligaduras(texto)).strip()


def separar_gabarito(texto_completo: str) -> Tuple[str, Dict[int, str]]:
    """Separa a seção final `Respostas:` e retorna (corpo_questoes, mapa_gabarito)."""
    matches = list(re.finditer(r"(?im)^Respostas:\s*$", texto_completo))
    if not matches:
        return texto_completo, {}

    corte = matches[-1]
    corpo = texto_completo[: corte.start()]
    bloco_resp = texto_completo[corte.end() :]

    gabarito: Dict[int, str] = {}
    for m in re.finditer(r"\b(\d{1,4})\s+([A-E]|ANULADA|NULA)\b", bloco_resp, re.IGNORECASE):
        num = int(m.group(1))
        val = m.group(2).upper()
        if num not in gabarito:
            gabarito[num] = val

    return corpo, gabarito


def cortar_antes_alternativas(texto: str) -> str:
    """Localiza o início das alternativas (A..D ou A..E) de trás para frente."""
    pos_d = [m.start() for m in re.finditer(r"(?m)^D(?:\s+(?!:)|$)", texto)]
    if pos_d:
        fim_d = pos_d[-1]
        pos_c = [m.start() for m in re.finditer(r"(?m)^C(?:\s+(?!:)|$)", texto[:fim_d])]
        if pos_c:
            fim_c = pos_c[-1]
            pos_b = [m.start() for m in re.finditer(r"(?m)^B(?:\s+(?!:)|$)", texto[:fim_c])]
            if pos_b:
                fim_b = pos_b[-1]
                pos_a = [m.start() for m in re.finditer(r"(?m)^A(?:\s+(?!:)|$)", texto[:fim_b])]
                if pos_a:
                    texto = texto[: pos_a[-1]]

    # Remove letra "A" isolada colada ao fim do enunciado (Bug #4)
    texto = re.sub(r"([.?:])\s+A\s*$", r"\1", texto.strip())
    return texto


def _normalizar_sigla_instituicao(sigla: str) -> str:
    clean = limpar_texto(sigla)
    low = clean.lower()
    if low == "hiae" or "einstein" in low:
        return "EINSTEIN"
    if low in ("psu", "psu mg", "psu-mg"):
        return "PSU-MG"
    if low.startswith("unifesp"):
        return "UNIFESP"
    if low in ("usp rp", "usp-rp") or "ribeirão preto" in low or "ribeirao preto" in low:
        return "USP-RP"
    if low in ("sus sp", "sus-sp"):
        return "SUS-SP"
    return clean


def _extrair_instituicao_curta(linha: str) -> Tuple[str, str]:
    """Extrai (uf, instituicao_curta) de linhas como 'MG - Instituto ... - IPSEMG Não se aplica'."""
    limpa = re.sub(r"\bN[ãa]o se aplica\b", "", linha, flags=re.IGNORECASE)
    limpa = limpar_texto(limpa)
    m = PADRAO_UF_INST.match(limpa)
    if not m:
        return "", ""
    uf = m.group(1).upper()
    resto = m.group(2).strip(" -")
    partes = [p.strip() for p in resto.split(" - ") if p.strip()]
    sigla = partes[-1] if partes else resto
    return uf, _normalizar_sigla_instituicao(sigla)


def _eh_linha_tag(linha: str, proxima_linha: Optional[str]) -> bool:
    if not linha or len(linha) > 90:
        return False
    if re.search(r"[.,?:;]", linha):
        return False
    if re.match(r"^[A-E]\s+", linha):
        return False
    if PADRAO_INICIO_ENUNCIADO.match(linha):
        return False
    # Se a próxima linha começa com minúscula, esta linha provavelmente é a 1ª linha quebrada do enunciado
    if proxima_linha and re.match(r"^[a-zà-ú]", proxima_linha):
        return False
    return True


def extrair_metadados_bloco(
    num_questao: int,
    bloco: str,
    instituicao_fallback: str,
    gabarito_map: Dict[int, str],
) -> Dict[str, str]:
    bloco = normalizar_ligaduras(bloco)
    linhas_raw = [l.strip() for l in bloco.splitlines() if l.strip()]

    match_id = re.search(r"\b400\d{7}\b", bloco)
    id_questao = match_id.group(0) if match_id else ""

    # Remove linhas de ruído / PII (CPF, marca d'água, rodapé, ID isolado)
    linhas = [l for l in linhas_raw if not PADRAO_RUIDO.match(l)]

    # Bug #2 corrigido: cabeçalho administrativo estritamente CONTÍGUO no topo (para na 1ª linha fora do padrão)
    admin_linhas: List[str] = []
    idx_apos_admin = 0
    for idx in range(min(len(linhas), 14)):
        linha = linhas[idx]
        if PADRAO_ADMIN.search(linha) and len(linha) <= 130:
            admin_linhas.append(linha)
            idx_apos_admin = idx + 1
        else:
            break

    texto_admin = " ".join(admin_linhas)
    match_ano = re.search(r"\b(20[0-3]\d)\b", texto_admin)
    ano = match_ano.group(1) if match_ano else ""

    uf = ""
    instituicao = ""
    for l_adm in admin_linhas:
        u, inst = _extrair_instituicao_curta(l_adm)
        if inst:
            uf, instituicao = u, inst
            break
    if not instituicao:
        instituicao = instituicao_fallback

    m_mod = PADRAO_MODALIDADE.search(texto_admin)
    modalidade = m_mod.group(1) if m_mod else ""
    m_esf = PADRAO_ESFERA.search(texto_admin)
    esfera = m_esf.group(1) if m_esf else ""
    m_niv = PADRAO_NIVEL.search(texto_admin)
    nivel = m_niv.group(1) if m_niv else ""

    # Bug #3 corrigido: tags limpas e deduplicadas sem engolir 1ª linha do enunciado
    tags: List[str] = []
    tags_vistos = set()
    idx_enunciado = idx_apos_admin
    for idx in range(idx_apos_admin, min(len(linhas), idx_apos_admin + 6)):
        linha = linhas[idx]
        prox = linhas[idx + 1] if idx + 1 < len(linhas) else None
        if not _eh_linha_tag(linha, prox):
            idx_enunciado = idx
            break
        chave_tag = linha.lower()
        if chave_tag not in tags_vistos:
            tags_vistos.add(chave_tag)
            tags.append(linha)
        idx_enunciado = idx + 1

    corpo_restante = "\n".join(linhas[idx_enunciado:])
    enunciado = limpar_texto(cortar_antes_alternativas(corpo_restante))

    if len(enunciado) > 280:
        trecho = f"{enunciado[:160]} [...] {enunciado[-110:]}"
    else:
        trecho = enunciado

    gab = gabarito_map.get(num_questao, "")
    anulada = "true" if gab in ("ANULADA", "NULA") else "false"

    return {
        "questao_num": str(num_questao),
        "id_questao": id_questao,
        "ano": ano,
        "uf": uf,
        "instituicao": instituicao,
        "modalidade": modalidade,
        "esfera": esfera,
        "nivel": nivel,
        "gabarito": gab,
        "anulada": anulada,
        "tags_estrategia": " | ".join(tags),
        "trecho_enunciado": trecho,
        # Colunas preenchidas na classificação externa (SPEC-006)
        "grande_area": "",
        "especialidade": "",
        "tema_central": "",
        "subtema": "",
    }


def processar_texto_pdf(texto_completo: str, instituicao_fallback: str) -> List[Dict[str, str]]:
    """Função pura de extração (testável em unittest sem precisar abrir PDF)."""
    texto_norm = normalizar_ligaduras(texto_completo)
    corpo, gabarito_map = separar_gabarito(texto_norm)

    # Normaliza "Questão\n12" -> "Questão 12"
    corpo = re.sub(r"Quest[ãa]o\s*\n\s*(\d+)\b", r"Questão \1", corpo)
    partes = re.split(r"(?m)^Quest[ãa]o\s+(\d+)\s*$", corpo)
    if len(partes) < 3:
        return []

    registros: List[Dict[str, str]] = []
    for i in range(1, len(partes), 2):
        num = int(partes[i].strip())
        bloco = partes[i + 1]
        if not re.search(
            r"(20[0-3]\d|Resid[êe]ncia|Acesso Direto|N[ãa]o se aplica)",
            bloco[:600],
            re.IGNORECASE,
        ):
            continue
        registros.append(
            extrair_metadados_bloco(num, bloco, instituicao_fallback, gabarito_map)
        )

    return registros


def extrair_texto_pdf(caminho_pdf: str) -> str:
    try:
        import pymupdf as fitz  # PyMuPDF >= 1.24 (import lazy para permitir unittest sem dependência)
    except ImportError:
        import fitz

    doc = fitz.open(caminho_pdf)
    try:
        return "\n".join(pagina.get_text("text") for pagina in doc)
    finally:
        doc.close()


def processar_pdf(caminho_pdf: str) -> List[Dict[str, str]]:
    nome_base = os.path.splitext(os.path.basename(caminho_pdf))[0].upper()
    texto = extrair_texto_pdf(caminho_pdf)
    return processar_texto_pdf(texto, instituicao_fallback=nome_base)


def salvar_csv_spec006(registros: List[Dict[str, str]], caminho_csv: str) -> None:
    os.makedirs(os.path.dirname(os.path.abspath(caminho_csv)), exist_ok=True)
    with open(caminho_csv, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=COLUNAS_SPEC_006, delimiter=";")
        writer.writeheader()
        writer.writerows(registros)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Converte PDFs de provas (até 26+ MB) em CSVs compactos no padrão SPEC-006."
    )
    parser.add_argument("--entrada", default="entrada", help="Pasta com os arquivos .pdf")
    parser.add_argument("--saida", default="saida", help="Pasta onde os .csv serão salvos")
    args = parser.parse_args()

    os.makedirs(args.saida, exist_ok=True)
    pdfs = sorted(glob.glob(os.path.join(args.entrada, "*.pdf")))
    if not pdfs:
        print(f"Nenhum arquivo .pdf encontrado em '{args.entrada}'.")
        return

    hoje = date.today().isoformat()
    print(f"Encontrados {len(pdfs)} PDF(s). Iniciando extração (SPEC-006 v1.0)...\n")

    for caminho in pdfs:
        nome_base = os.path.splitext(os.path.basename(caminho))[0]
        registros = processar_pdf(caminho)
        if not registros:
            print(f"[PULADO] {nome_base}.pdf -> nenhuma questão detectada.")
            continue

        caminho_csv = os.path.join(args.saida, f"{hoje}_{nome_base}.csv")
        salvar_csv_spec006(registros, caminho_csv)
        com_gab = sum(1 for r in registros if r["gabarito"])
        print(
            f"[OK] {nome_base}.pdf -> {len(registros)} questões ({com_gab} com gabarito) em {caminho_csv}"
        )


if __name__ == "__main__":
    main()
