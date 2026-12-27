import { normalizarGrandeArea } from "@/lib/areas";

export interface ProvaQuestaoCsv {
  chave_unica: string;
  questao_num: number;
  id_questao: string | null;
  ano: number;
  uf: string | null;
  instituicao: string;
  modalidade: string | null;
  esfera: string | null;
  nivel: string | null;
  gabarito: string | null;
  anulada: boolean;
  tags_estrategia: string | null;
  trecho_enunciado: string | null;
  grande_area: string | null;
  especialidade: string | null;
  tema_central: string | null;
  subtema: string | null;
  classificacao_pendente: boolean;
}

export interface ParseProvasCsvResult {
  delimiter: ";" | ",";
  validos: ProvaQuestaoCsv[];
  semClassificacao: number;
  invalidos: Array<{ line: number; motivo: string }>;
}

export interface ProvasMergePreview {
  novos: ProvaQuestaoCsv[];
  atualizaveis: ProvaQuestaoCsv[];
}

function detectDelimiter(headerLine: string): ";" | "," {
  const semicolons = (headerLine.match(/;/g) ?? []).length;
  const commas = (headerLine.match(/,/g) ?? []).length;
  return semicolons >= commas ? ";" : ",";
}

/**
 * Parser CSV RFC-4180 minimalista suportando aspas escapadas (""),
 * delimitador dentro de campos citados e quebras CRLF/LF.
 */
function parseCsvMatrix(content: string, delimiter: ";" | ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];

    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (content[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function parseBool(raw: string | undefined, gabarito: string | null): boolean {
  const norm = (raw ?? "").trim().toLowerCase();
  if (norm === "true" || norm === "1" || norm === "sim" || norm === "s") {
    return true;
  }
  if (gabarito && /^(anulada|nula)$/i.test(gabarito)) {
    return true;
  }
  return false;
}

function optText(raw: string | undefined): string | null {
  const t = (raw ?? "").trim();
  return t.length > 0 ? t : null;
}

/**
 * Normaliza variações de cabeçalho de PDF para nomes canônicos de banca,
 * evitando divisão da mesma instituição em duas linhas nas estatísticas.
 */
export function normalizarInstituicaoBanca(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, " ");
  if (!clean) return "";
  const low = clean.toLowerCase();

  if (low === "hiae" || low.includes("einstein")) return "EINSTEIN";
  if (low === "psu" || low === "psu mg" || low === "psu-mg") return "PSU-MG";
  if (low.startsWith("unifesp")) return "UNIFESP";
  if (
    low === "usp rp" ||
    low === "usp-rp" ||
    low.includes("ribeirão preto") ||
    low.includes("ribeirao preto")
  ) {
    return "USP-RP";
  }
  if (low === "usp sp" || low === "usp-sp") return "USP-SP";
  if (low === "sus sp" || low === "sus-sp") return "SUS-SP";
  return clean;
}

export function parseProvasCsv(rawCsv: string): ParseProvasCsvResult {
  // Remove BOM e bytes nulos (\u0000), rejeitados pelo PostgreSQL UTF-8
  const cleaned = rawCsv.replace(/^\uFEFF/, "").replace(/\u0000/g, "").trim();
  if (!cleaned) {
    return {
      delimiter: ";",
      validos: [],
      semClassificacao: 0,
      invalidos: [{ line: 1, motivo: "Arquivo CSV vazio." }],
    };
  }

  const firstNewline = cleaned.search(/\r?\n/);
  const headerLine =
    firstNewline === -1 ? cleaned : cleaned.slice(0, firstNewline);
  const delimiter = detectDelimiter(headerLine);
  const matrix = parseCsvMatrix(cleaned, delimiter);

  if (matrix.length < 2) {
    return {
      delimiter,
      validos: [],
      semClassificacao: 0,
      invalidos: [{ line: 1, motivo: "CSV sem linhas de dados." }],
    };
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase());
  const colIndex = new Map<string, number>();
  headers.forEach((h, i) => colIndex.set(h, i));

  const getCell = (row: string[], ...aliases: string[]): string | undefined => {
    for (const alias of aliases) {
      const idx = colIndex.get(alias);
      if (idx !== undefined) return row[idx];
    }
    return undefined;
  };

  const validos: ProvaQuestaoCsv[] = [];
  const invalidos: Array<{ line: number; motivo: string }> = [];
  let semClassificacao = 0;

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i];
    const lineNum = i + 1;

    const questaoNum = Number((getCell(row, "questao_num", "questao") ?? "").trim());
    const ano = Number((getCell(row, "ano") ?? "").trim());
    const instituicao = normalizarInstituicaoBanca(
      getCell(row, "instituicao", "banca") ?? "",
    );

    if (!Number.isInteger(questaoNum) || questaoNum <= 0) {
      invalidos.push({ line: lineNum, motivo: "questao_num inválido." });
      continue;
    }
    if (!Number.isInteger(ano) || ano < 1990 || ano > 2035) {
      invalidos.push({ line: lineNum, motivo: "ano inválido (1990..2035)." });
      continue;
    }
    if (!instituicao) {
      invalidos.push({ line: lineNum, motivo: "instituicao obrigatória." });
      continue;
    }

    const idQuestao = optText(getCell(row, "id_questao"));
    const gabaritoRaw = optText(getCell(row, "gabarito"));
    const gabarito = gabaritoRaw ? gabaritoRaw.toUpperCase() : null;
    const anulada = parseBool(getCell(row, "anulada"), gabarito);

    const grandeAreaRaw = optText(getCell(row, "grande_area"));
    const especialidade = optText(getCell(row, "especialidade"));
    const temaCentral = optText(getCell(row, "tema_central", "tema"));
    const subtema = optText(getCell(row, "subtema"));

    const grandeArea = grandeAreaRaw
      ? normalizarGrandeArea(grandeAreaRaw, especialidade ?? undefined)
      : null;

    const classificacaoPendente = !grandeArea || (!temaCentral && !subtema);
    if (classificacaoPendente) semClassificacao++;

    const chaveUnica = idQuestao
      ? idQuestao
      : `${instituicao.toUpperCase()}|${ano}|${questaoNum}`;

    validos.push({
      chave_unica: chaveUnica,
      questao_num: questaoNum,
      id_questao: idQuestao,
      ano,
      uf: optText(getCell(row, "uf"))?.toUpperCase() ?? null,
      instituicao,
      modalidade: optText(getCell(row, "modalidade")),
      esfera: optText(getCell(row, "esfera")),
      nivel: optText(getCell(row, "nivel")),
      gabarito,
      anulada,
      tags_estrategia: optText(getCell(row, "tags_estrategia")),
      trecho_enunciado: optText(getCell(row, "trecho_enunciado")),
      grande_area: grandeArea,
      especialidade,
      tema_central: temaCentral,
      subtema,
      classificacao_pendente: classificacaoPendente,
    });
  }

  return { delimiter, validos, semClassificacao, invalidos };
}

export function computeProvasMerge(
  incoming: ProvaQuestaoCsv[],
  existingKeys: Set<string>,
): ProvasMergePreview {
  const novos: ProvaQuestaoCsv[] = [];
  const atualizaveis: ProvaQuestaoCsv[] = [];
  const seen = new Set<string>();

  for (const item of incoming) {
    if (seen.has(item.chave_unica)) continue;
    seen.add(item.chave_unica);

    if (existingKeys.has(item.chave_unica)) {
      atualizaveis.push(item);
    } else {
      novos.push(item);
    }
  }

  return { novos, atualizaveis };
}
