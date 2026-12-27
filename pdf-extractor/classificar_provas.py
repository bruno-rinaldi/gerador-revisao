"""Pré-classificador em lote de CSVs de provas guiado pelo Catálogo SPEC-009.

Módulo Python isolado (stdlib pura, zero dependências externas) em `pdf-extractor/`.
Lê CSVs extraídos por `extrair_provas.py` (SPEC-006) ou CSVs brutos legados
(`questao;ano;id_questao;tags_estrategia;trecho_enunciado`), cruza com o
catálogo oficial exportado do app (`GET /api/catalogo/export?format=csv|json`
ou `resources/2026-12-27_catalogo_cronograma.csv`) e grava arquivos prontos
para upload pelo Admin em `/importar` no cabeçalho exato `SPEC-006 v1.0`.
"""

from __future__ import annotations

import argparse
import csv
from datetime import date
import glob
import json
import math
import os
import re
import unicodedata
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

from extrair_provas import (
    COLUNAS_SPEC_006,
    PADRAO_ADMIN,
    PADRAO_RUIDO,
    extrair_texto_pdf,
    normalizar_ligaduras,
    separar_gabarito,
)

STOPWORDS = {
    "a", "as", "o", "os", "um", "uma", "uns", "umas", "de", "da", "do", "das",
    "dos", "em", "na", "no", "nas", "nos", "para", "por", "com", "sem", "sob",
    "sobre", "entre", "ate", "apos", "ante", "e", "ou", "se", "que", "qual",
    "quais", "ao", "aos", "a", "pelo", "pela", "pelos", "pelas", "como", "mais",
    "menos", "muito", "muita", "muitos", "muitas", "nao", "sim", "ja", "ainda",
    "parte", "tipo", "tipos", "geral", "gerais", "outras", "outros", "outra",
    "outro", "principais", "basica", "basico", "abordagem", "manejo", "conduta",
    "tratamento", "diagnostico", "apresentacao", "clinica", "clinico", "sindrome",
    "sindromes", "doenca", "doencas", "disturbio", "disturbios", "transtorno",
    "transtornos", "paciente", "pacientes", "homem", "mulher", "anos", "meses",
    "dias", "assinale", "alternativa", "correta", "incorreta", "segundo", "caso",
    "apresenta", "refere", "exame", "fisico", "quadro", "historia", "realizado",
    "indicado", "indicada", "melhor", "proximo", "passo", "inicial", "primeira",
    "i", "ii", "iii", "iv", "v", "1", "2", "3", "4", "5",
}

INSTITUICOES_CANONICAS = {
    "einstein": "EINSTEIN",
    "hiae": "EINSTEIN",
    "feluma": "FELUMA",
    "iamspe": "IAMSPE",
    "inep": "REVALIDA-INEP",
    "revalida": "REVALIDA-INEP",
    "ipsemg": "IPSEMG",
    "psu": "PSU-MG",
    "psu mg": "PSU-MG",
    "psu-mg": "PSU-MG",
    "scmsp": "SCMSP",
    "sus sp": "SUS-SP",
    "sus-sp": "SUS-SP",
    "unesp": "UNESP",
    "unicamp": "UNICAMP",
    "unifesp": "UNIFESP",
    "usp": "USP-SP",
    "usp sp": "USP-SP",
    "usp-sp": "USP-SP",
    "usp rp": "USP-RP",
    "usp-rp": "USP-RP",
    "enare": "ENARE",
    "amrigs": "AMRIGS",
}

# Expansão enxuta de siglas e termos de alta especificidade em residência médica
EXPANSOES_SIGLAS: Dict[str, str] = {
    "has": "hipertensao arterial sistemica",
    "dm": "diabetes mellitus",
    "dm1": "diabetes mellitus",
    "dm2": "diabetes mellitus",
    "cad": "cetoacidose diabetica diabetes",
    "tep": "tromboembolismo pulmonar",
    "tvp": "trombose venosa profunda tromboembolismo",
    "iam": "infarto agudo miocardio sindrome coronariana",
    "sca": "sindrome coronariana aguda",
    "icc": "insuficiencia cardiaca",
    "dpoc": "doenca pulmonar obstrutiva cronica",
    "drge": "doenca refluxo gastroesofagico",
    "dup": "doenca ulcerosa peptica",
    "hda": "hemorragia digestiva alta",
    "hdb": "hemorragia digestiva baixa",
    "dii": "doenca inflamatoria intestinal",
    "itu": "infeccao trato urinario",
    "ira": "lesao renal aguda insuficiencia renal",
    "drc": "doenca renal cronica",
    "ave": "acidente vascular cerebral avc",
    "avc": "acidente vascular cerebral",
    "atls": "avaliacao inicial trauma",
    "tce": "trauma cranioencefalico glasgow",
    "glasgow": "trauma cranioencefalico avaliacao inicial",
    "dip": "doenca inflamatoria pelvica",
    "sua": "sangramento uterino anormal",
    "sop": "sindrome ovarios policisticos",
    "dpp": "descolamento prematuro placenta sangramento gestacao",
    "hellp": "sindromes hipertensivas gestacao pre eclampsia",
    "sheg": "sindromes hipertensivas gestacao",
    "dheg": "sindromes hipertensivas gestacao",
    "rpmo": "rotura prematura membranas ovulares",
    "pni": "imunizacoes vacinas calendario vacinal",
    "tb": "tuberculose",
    "hiv": "hiv aids",
    "ist": "infeccoes sexualmente transmissiveis ulceras genitais",
    "dst": "infeccoes sexualmente transmissiveis",
    "les": "lupus eritematoso sistemico",
    "ar": "artrite reumatoide",
    "fa": "fibrilacao atrial arritmias",
    "sus": "principios diretrizes sus financiamento",
    "aps": "atencao basica medicina familia comunidade",
    "esf": "atencao basica medicina familia comunidade",
}

PISTAS_GRANDE_AREA: List[Tuple[str, str, Set[str]]] = [
    ("Ginecologia e Obstetrícia", "Ginecologia", {"ginecologia", "vulvovaginite", "amenorreia", "endometriose", "mioma", "mastologia", "colo uterino"}),
    ("Ginecologia e Obstetrícia", "Obstetrícia", {"obstetricia", "gestante", "gestacao", "pre-natal", "puerperio", "parto", "placenta", "eclampsia"}),
    ("Pediatria", "Pediatria", {"pediatria", "neonatologia", "recem-nascido", "lactente", "puericultura", "aleitamento", "imunizacoes", "pediatricas"}),
    ("Cirurgia", "Cirurgia", {"cirurgia", "cirurgica", "cirurgico", "trauma", "abdome agudo", "hernia", "sutura", "pos-operatorio", "queimaduras"}),
    ("Medicina Preventiva", "Preventiva", {"preventiva", "epidemiologia", "saude coletiva", "bioestatistica", "etica medica", "atencao basica", "vigilancia"}),
    ("Clínica Médica", "", {"clinica medica", "cardiologia", "pneumologia", "nefrologia", "gastroenterologia", "endocrinologia", "infectologia", "neurologia", "reumatologia", "hematologia", "psiquiatria", "dermatologia"}),
]


def normalizar_texto(texto: str) -> str:
    nfkd = unicodedata.normalize("NFKD", texto or "")
    sem_acento = "".join(ch for ch in nfkd if not unicodedata.combining(ch))
    limpo = re.sub(r"[^a-z0-9\s]", " ", sem_acento.lower())
    return re.sub(r"\s+", " ", limpo).strip()


def limpar_numeral_tema_central(tema_central: str) -> str:
    limpo = re.sub(r"\s+", " ", (tema_central or "").strip())
    limpo = re.sub(
        r"(?:\s*[-–—]\s*|\s+)(?:\d+|(?:X|IX|IV|V?I{1,3}))\s*$",
        "",
        limpo,
        flags=re.IGNORECASE,
    )
    return limpo.strip()


def tokenizar(texto: str, expandir_siglas: bool = False) -> Set[str]:
    norm = normalizar_texto(texto)
    if not norm:
        return set()
    brutos = norm.split()
    tokens: Set[str] = set()
    for tok in brutos:
        if expandir_siglas and tok in EXPANSOES_SIGLAS:
            for exp_tok in EXPANSOES_SIGLAS[tok].split():
                if len(exp_tok) >= 3 and exp_tok not in STOPWORDS:
                    tokens.add(exp_tok)
        if len(tok) >= 3 and tok not in STOPWORDS:
            tokens.add(tok)
    return tokens


def normalizar_instituicao_arquivo(caminho_arquivo: str) -> str:
    base = os.path.splitext(os.path.basename(caminho_arquivo))[0]
    base = re.sub(r"^\d{4}-\d{2}-\d{2}[_\-\s]+", "", base)
    base = re.sub(r"[_\-\s]+classificad[oa]$", "", base, flags=re.IGNORECASE)
    chave = normalizar_texto(base)
    if chave in INSTITUICOES_CANONICAS:
        return INSTITUICOES_CANONICAS[chave]
    return re.sub(r"\s+", "-", base.strip().upper()) or "DESCONHECIDA"


def _detectar_delimitador(primeira_linha: str) -> str:
    return ";" if primeira_linha.count(";") >= primeira_linha.count(",") else ","


def carregar_catalogo_spec009(caminho: str) -> List[Dict[str, Any]]:
    """Carrega o catálogo oficial SPEC-009 (.csv ou .json), filtrando apenas itens ativos."""
    ext = os.path.splitext(caminho)[1].lower()
    itens_raw: List[Dict[str, Any]] = []

    if ext == ".json":
        with open(caminho, "r", encoding="utf-8-sig") as f:
            payload = json.load(f)
        if isinstance(payload, dict) and isinstance(payload.get("itens"), list):
            itens_raw = payload["itens"]
        elif isinstance(payload, list):
            itens_raw = payload
    else:
        with open(caminho, "r", encoding="utf-8-sig", newline="") as f:
            primeira = f.readline()
            f.seek(0)
            delim = _detectar_delimitador(primeira)
            reader = csv.DictReader(f, delimiter=delim)
            for row in reader:
                itens_raw.append({k.strip().lower(): (v or "").strip() for k, v in row.items() if k})

    catalogo: List[Dict[str, Any]] = []
    for raw in itens_raw:
        ativo_val = raw.get("ativo", True)
        if isinstance(ativo_val, str) and ativo_val.strip().lower() in {"false", "0", "nao", "não"}:
            continue
        if ativo_val is False:
            continue

        subtema = str(raw.get("subtema_principal") or raw.get("subtema") or "").strip()
        grande_area = str(raw.get("grande_area") or "").strip()
        if not subtema or not grande_area:
            continue

        aliases_raw = raw.get("aliases", "")
        if isinstance(aliases_raw, list):
            aliases = [str(a).strip() for a in aliases_raw if str(a).strip()]
        else:
            aliases = [a.strip() for a in str(aliases_raw).split("|") if a.strip()]

        subtema_sec = str(raw.get("subtema_secundario") or "").strip()
        tema_central = limpar_numeral_tema_central(str(raw.get("tema_central") or raw.get("bloco_tema") or ""))
        especialidade = str(raw.get("especialidade") or "").strip()

        frases_exatas = [
            normalizar_texto(p)
            for p in [subtema, subtema_sec, *aliases]
            if len(normalizar_texto(p)) >= 4
        ]
        frases_tema = [
            normalizar_texto(p)
            for p in [tema_central, especialidade]
            if len(normalizar_texto(p)) >= 4
        ]

        tokens_subtema = tokenizar(" ".join([subtema, subtema_sec, *aliases]), expandir_siglas=True)
        tokens_contexto = tokenizar(" ".join([tema_central, especialidade, grande_area]), expandir_siglas=True)

        catalogo.append({
            "codigo": str(raw.get("codigo") or raw.get("slug") or "").strip(),
            "grande_area": grande_area,
            "especialidade": especialidade,
            "tema_central": tema_central,
            "subtema_principal": subtema,
            "subtema_secundario": subtema_sec,
            "aliases": aliases,
            "frases_exatas": frases_exatas,
            "frases_tema": frases_tema,
            "tokens_subtema": tokens_subtema,
            "tokens_contexto": tokens_contexto,
        })

    # Calcula peso IDF (raridade) de cada token no catálogo
    doc_freq: Dict[str, int] = {}
    for item in catalogo:
        uniao = item["tokens_subtema"] | item["tokens_contexto"]
        for tok in uniao:
            doc_freq[tok] = doc_freq.get(tok, 0) + 1

    total_docs = max(1, len(catalogo))
    idf_map = {
        tok: 1.0 + math.log((total_docs + 1) / (df + 1))
        for tok, df in doc_freq.items()
    }
    for item in catalogo:
        item["_idf"] = idf_map

    return catalogo


def _contem_frase(frase: str, texto_norm: str) -> bool:
    if not frase or not texto_norm:
        return False
    return f" {frase} " in f" {texto_norm} "


def _inferir_grande_area_parcial(tags_norm: str, enun_norm: str) -> Tuple[str, str]:
    combinado = f" {tags_norm} {enun_norm} "
    melhor: Tuple[int, str, str] = (0, "", "")
    for grande_area, espec, pistas in PISTAS_GRANDE_AREA:
        hits = 0
        for p in pistas:
            p_norm = normalizar_texto(p)
            if f" {p_norm} " in f" {tags_norm} ":
                hits += 3
            elif f" {p_norm} " in combinado:
                hits += 1
        if hits > melhor[0]:
            melhor = (hits, grande_area, espec)
    return (melhor[1], melhor[2]) if melhor[0] >= 3 else ("", "")


def extrair_blocos_completos_pdf(caminho_pdf: str) -> Dict[str, str]:
    """Extrai mapa questao_num -> enunciado completo + alternativas direto do PDF (sem PII)."""
    texto = normalizar_ligaduras(extrair_texto_pdf(caminho_pdf))
    corpo, _ = separar_gabarito(texto)
    corpo = re.sub(r"Quest[ãa]o\s*\n\s*(\d+)\b", r"Questão \1", corpo)
    partes = re.split(r"(?m)^Quest[ãa]o\s+(\d+)\s*$", corpo)

    blocos: Dict[str, str] = {}
    if len(partes) < 3:
        return blocos

    for i in range(1, len(partes), 2):
        num = partes[i].strip()
        bloco = partes[i + 1]
        if not re.search(
            r"(20[0-3]\d|Resid[êe]ncia|Acesso Direto|N[ãa]o se aplica)",
            bloco[:600],
            re.IGNORECASE,
        ):
            continue

        linhas_raw = [l.strip() for l in bloco.splitlines() if l.strip()]
        linhas = [l for l in linhas_raw if not PADRAO_RUIDO.match(l)]

        idx_apos_admin = 0
        for idx in range(min(len(linhas), 14)):
            if PADRAO_ADMIN.search(linhas[idx]) and len(linhas[idx]) <= 130:
                idx_apos_admin = idx + 1
            else:
                break

        texto_limpo = "\n".join(linhas[idx_apos_admin:])
        texto_limpo = re.sub(r"\b400\d{7}\b", "", texto_limpo)
        texto_limpo = re.sub(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b", "", texto_limpo)
        blocos[num] = texto_limpo.strip()

    return blocos


def localizar_pdf_correspondente(caminho_csv: str, pasta_pdfs: str) -> Optional[str]:
    if not pasta_pdfs or not os.path.isdir(pasta_pdfs):
        return None
    base = os.path.splitext(os.path.basename(caminho_csv))[0]
    base = re.sub(r"^\d{4}-\d{2}-\d{2}[_\-\s]+", "", base)
    base = re.sub(r"[_\-\s]+classificad[oa]$", "", base, flags=re.IGNORECASE)
    chave_csv = re.sub(r"[^a-z0-9]", "", normalizar_texto(base))

    for pdf in glob.glob(os.path.join(pasta_pdfs, "*.pdf")):
        p_base = os.path.splitext(os.path.basename(pdf))[0]
        chave_pdf = re.sub(r"[^a-z0-9]", "", normalizar_texto(p_base))
        if chave_pdf == chave_csv:
            return pdf
    return None


def classificar_registro(
    registro: Dict[str, str],
    catalogo: Sequence[Dict[str, Any]],
    min_score: float = 3.0,
    texto_extra: str = "",
) -> Dict[str, str]:
    """Classifica um único registro de questão usando exclusivamente o vocabulário SPEC-009."""
    tags = registro.get("tags_estrategia", "") or ""
    enunciado = ((registro.get("trecho_enunciado", "") or "") + " " + (texto_extra or "")).strip()

    tags_norm = normalizar_texto(tags)
    enun_norm = normalizar_texto(enunciado)
    tokens_tags = tokenizar(tags, expandir_siglas=True)
    tokens_enun = tokenizar(enunciado, expandir_siglas=True)

    if not tokens_tags and not tokens_enun:
        return {
            "grande_area": registro.get("grande_area", "") or "",
            "especialidade": registro.get("especialidade", "") or "",
            "tema_central": registro.get("tema_central", "") or "",
            "subtema": registro.get("subtema", "") or "",
        }

    melhor_score = 0.0
    melhor_item: Optional[Dict[str, Any]] = None

    for item in catalogo:
        idf_map: Dict[str, float] = item.get("_idf", {})
        score = 0.0

        # 1. Correspondência exata de frase (subtema, secundário ou alias)
        for frase in item["frases_exatas"]:
            if _contem_frase(frase, tags_norm):
                score += 12.0
            elif _contem_frase(frase, enun_norm):
                score += 8.0

        # 2. Correspondência exata de tema_central ou especialidade nas tags
        for frase in item["frases_tema"]:
            if _contem_frase(frase, tags_norm):
                score += 4.5
            elif _contem_frase(frase, enun_norm):
                score += 2.0

        # 3. Overlap ponderado por raridade (IDF) nos tokens do subtema
        for tok in item["tokens_subtema"]:
            peso = idf_map.get(tok, 1.5)
            if tok in tokens_tags:
                score += 2.5 * peso
            elif tok in tokens_enun:
                score += 1.0 * peso

        # 4. Bônus leve de contexto (tema_central / especialidade / grande_area)
        if score > 0:
            for tok in item["tokens_contexto"]:
                if tok in item["tokens_subtema"]:
                    continue
                if tok in tokens_tags:
                    score += 1.1
                elif tok in tokens_enun:
                    score += 0.4

        if score > melhor_score:
            melhor_score = score
            melhor_item = item

    if melhor_item is not None and melhor_score >= min_score:
        return {
            "grande_area": melhor_item["grande_area"],
            "especialidade": melhor_item["especialidade"],
            "tema_central": melhor_item["tema_central"],
            "subtema": melhor_item["subtema_principal"],
        }

    ga_parcial, esp_parcial = _inferir_grande_area_parcial(tags_norm, enun_norm)
    return {
        "grande_area": ga_parcial,
        "especialidade": esp_parcial,
        "tema_central": "",
        "subtema": "",
    }


def classificar_csv_arquivo(
    caminho_entrada: str,
    caminho_saida: str,
    catalogo: Sequence[Dict[str, Any]],
    instituicao_padrao: Optional[str] = None,
    sobrescrever: bool = False,
    min_score: float = 3.0,
    blocos_pdf_completos: Optional[Dict[str, str]] = None,
) -> Dict[str, int]:
    """Lê um CSV bruto (SPEC-006 ou legado), pré-classifica e grava no formato SPEC-006."""
    inst_fallback = instituicao_padrao or normalizar_instituicao_arquivo(caminho_entrada)

    with open(caminho_entrada, "r", encoding="utf-8-sig", newline="") as f:
        primeira = f.readline()
        f.seek(0)
        delim = _detectar_delimitador(primeira)
        reader = csv.DictReader(f, delimiter=delim)
        linhas_in = list(reader)

    saida_rows: List[Dict[str, str]] = []
    classificadas = 0
    parciais = 0
    pendentes = 0
    preservadas = 0

    for raw in linhas_in:
        norm_in = {k.strip().lower(): (v or "").strip() for k, v in raw.items() if k}

        questao_num = norm_in.get("questao_num") or norm_in.get("questao") or ""
        ano = norm_in.get("ano") or ""
        if not questao_num or not ano:
            continue

        row_spec: Dict[str, str] = {
            "questao_num": questao_num,
            "id_questao": norm_in.get("id_questao", ""),
            "ano": ano,
            "uf": norm_in.get("uf", "").upper(),
            "instituicao": norm_in.get("instituicao") or norm_in.get("banca") or inst_fallback,
            "modalidade": norm_in.get("modalidade", ""),
            "esfera": norm_in.get("esfera", ""),
            "nivel": norm_in.get("nivel", ""),
            "gabarito": norm_in.get("gabarito", "").upper(),
            "anulada": norm_in.get("anulada", "false") or "false",
            "tags_estrategia": norm_in.get("tags_estrategia", ""),
            "trecho_enunciado": norm_in.get("trecho_enunciado", ""),
            "grande_area": norm_in.get("grande_area", ""),
            "especialidade": norm_in.get("especialidade", ""),
            "tema_central": norm_in.get("tema_central") or norm_in.get("tema", ""),
            "subtema": norm_in.get("subtema", ""),
        }

        ja_classificada = bool(row_spec["grande_area"] and (row_spec["subtema"] or row_spec["tema_central"]))
        if ja_classificada and not sobrescrever:
            preservadas += 1
            classificadas += 1
        else:
            cls = classificar_registro(row_spec, catalogo, min_score=min_score)
            # 2º passe: se ficou pendente ou parcial, usa enunciado completo + alternativas do PDF
            if (not cls["grande_area"] or not cls["subtema"]) and blocos_pdf_completos:
                bloco_full = blocos_pdf_completos.get(questao_num, "")
                if bloco_full:
                    cls_full = classificar_registro(
                        row_spec,
                        catalogo,
                        min_score=max(2.0, min_score - 0.5),
                        texto_extra=bloco_full,
                    )
                    if cls_full["grande_area"] and cls_full["subtema"]:
                        cls = cls_full
                    elif cls_full["grande_area"] and not cls["grande_area"]:
                        cls = cls_full

            row_spec["grande_area"] = cls["grande_area"]
            row_spec["especialidade"] = cls["especialidade"]
            row_spec["tema_central"] = cls["tema_central"]
            row_spec["subtema"] = cls["subtema"]

            if row_spec["grande_area"] and row_spec["subtema"]:
                classificadas += 1
            elif row_spec["grande_area"]:
                parciais += 1
            else:
                pendentes += 1

        saida_rows.append(row_spec)

    os.makedirs(os.path.dirname(os.path.abspath(caminho_saida)), exist_ok=True)
    with open(caminho_saida, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=COLUNAS_SPEC_006, delimiter=";")
        writer.writeheader()
        writer.writerows(saida_rows)

    return {
        "total": len(saida_rows),
        "classificadas": classificadas,
        "parciais": parciais,
        "pendentes": pendentes,
        "preservadas": preservadas,
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Pré-classifica CSVs de provas usando o catálogo oficial SPEC-009."
    )
    parser.add_argument(
        "--catalogo",
        required=True,
        help="Caminho do catálogo oficial (.csv ou .json) exportado do app (SPEC-009).",
    )
    parser.add_argument(
        "--entrada",
        default="saida",
        help="Arquivo .csv ou pasta com arquivos .csv extraídos.",
    )
    parser.add_argument(
        "--saida",
        default="classificados",
        help="Pasta onde os CSVs prontos (SPEC-006) serão salvos.",
    )
    parser.add_argument(
        "--min-score",
        type=float,
        default=3.0,
        help="Pontuação mínima de confiança para atribuir subtema (padrão: 3.0).",
    )
    parser.add_argument(
        "--pdfs",
        default="",
        help="Pasta opcional com os PDFs originais (ex.: entrada) para reler enunciado completo + alternativas de pendentes/parciais.",
    )
    parser.add_argument(
        "--sobrescrever",
        action="store_true",
        help="Reclassifica também linhas que já tenham classificação manual.",
    )
    args = parser.parse_args()

    catalogo = carregar_catalogo_spec009(args.catalogo)
    if not catalogo:
        raise SystemExit(f"Erro: nenhum item ativo encontrado no catálogo '{args.catalogo}'.")

    if os.path.isfile(args.entrada):
        arquivos = [args.entrada]
    else:
        arquivos = sorted(glob.glob(os.path.join(args.entrada, "*.csv")))

    if not arquivos:
        print(f"Nenhum arquivo .csv encontrado em '{args.entrada}'.")
        return

    hoje = date.today().isoformat()
    print(f"Catálogo SPEC-009 carregado: {len(catalogo)} subtemas ativos.")
    print(f"Processando {len(arquivos)} arquivo(s)...\n")

    tot_q = tot_cls = tot_parc = tot_pend = 0
    for arq in arquivos:
        nome_base = os.path.splitext(os.path.basename(arq))[0]
        nome_limpo = re.sub(r"^\d{4}-\d{2}-\d{2}[_\-\s]+", "", nome_base)
        nome_limpo = re.sub(r"\s+", "_", nome_limpo.strip().lower())
        destino = os.path.join(args.saida, f"{hoje}_{nome_limpo}_classificado.csv")

        blocos_pdf: Optional[Dict[str, str]] = None
        if args.pdfs:
            pdf_match = localizar_pdf_correspondente(arq, args.pdfs)
            if pdf_match:
                blocos_pdf = extrair_blocos_completos_pdf(pdf_match)

        res = classificar_csv_arquivo(
            arq,
            destino,
            catalogo,
            sobrescrever=args.sobrescrever,
            min_score=args.min_score,
            blocos_pdf_completos=blocos_pdf,
        )
        tot_q += res["total"]
        tot_cls += res["classificadas"]
        tot_parc += res["parciais"]
        tot_pend += res["pendentes"]
        pct = (res["classificadas"] / res["total"] * 100.0) if res["total"] else 0.0
        print(
            f"[OK] {os.path.basename(arq)} -> {res['total']} q | "
            f"{res['classificadas']} classificadas ({pct:.1f}%) | "
            f"{res['parciais']} parciais | {res['pendentes']} pendentes -> {destino}"
        )

    pct_geral = (tot_cls / tot_q * 100.0) if tot_q else 0.0
    print(
        f"\nResumo geral: {tot_q} questões | {tot_cls} classificadas ({pct_geral:.1f}%) | "
        f"{tot_parc} parciais | {tot_pend} pendentes."
    )


if __name__ == "__main__":
    main()
