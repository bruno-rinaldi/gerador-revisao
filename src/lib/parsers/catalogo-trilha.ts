import { normalizarGrandeArea } from "@/lib/areas";
import type { GrandeAreaCanon } from "@/lib/catalogo-subtemas";
import { getHojeIso } from "@/lib/date-br";

export interface CatalogoItemSpec009 {
  codigo: string;
  grande_area: GrandeAreaCanon;
  especialidade: string;
  tema_central: string;
  subtema_principal: string;
  subtema_secundario: string | null;
  nivel_complexidade: 1 | 2 | 3;
  ordem_pedagogica: number;
  aliases: string[];
  ativo: boolean;
}

export interface ParseCatalogoResult {
  format: "csv" | "json";
  validos: CatalogoItemSpec009[];
  invalidos: Array<{ line: number; motivo: string }>;
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugifyCatalogo(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Remove numeral arábico (1, 2, 3...) ou romano (I, II, III...) ao final do Tema Central.
 * Ex.: "CARDIOLOGIA 1" -> "CARDIOLOGIA"; "ESPECIALIDADES CIRÚRGICAS II" -> "ESPECIALIDADES CIRÚRGICAS".
 */
export function limparNumeralTemaCentral(texto: string): string {
  return texto
    .trim()
    .replace(/\s+(?:\d+|[IVXLCDM]+)$/i, "")
    .trim();
}

/**
 * Regra SPEC-009: cada termo separado por "+" em `subtema_principal` vira uma tarefa distinta.
 */
export function expandirSubtemasPorMais(subtemaPrincipal: string): string[] {
  return subtemaPrincipal
    .split("+")
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

function detectDelimiter(headerLine: string): ";" | "," {
  const semi = (headerLine.match(/;/g) ?? []).length;
  const comma = (headerLine.match(/,/g) ?? []).length;
  return semi >= comma ? ";" : ",";
}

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

function parseBoolAtivo(raw: unknown): boolean {
  if (typeof raw === "boolean") return raw;
  const norm = String(raw ?? "true")
    .trim()
    .toLowerCase();
  if (norm === "false" || norm === "0" || norm === "nao" || norm === "não") {
    return false;
  }
  return true;
}

function parseAliases(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return [
      ...new Set(
        raw
          .map((a) => String(a ?? "").trim())
          .filter((a) => a.length > 0),
      ),
    ];
  }
  const text = String(raw ?? "").trim();
  if (!text) return [];
  return [
    ...new Set(
      text
        .split("|")
        .map((a) => a.trim())
        .filter((a) => a.length > 0),
    ),
  ];
}

interface RawRecordInput {
  codigo?: unknown;
  grande_area?: unknown;
  especialidade?: unknown;
  tema_central?: unknown;
  subtema_principal?: unknown;
  subtema_secundario?: unknown;
  nivel_complexidade?: unknown;
  ordem_pedagogica?: unknown;
  aliases?: unknown;
  ativo?: unknown;
}

function normalizeRecords(
  records: Array<{ line: number; data: RawRecordInput }>,
): {
  validos: CatalogoItemSpec009[];
  invalidos: Array<{ line: number; motivo: string }>;
} {
  const validos: CatalogoItemSpec009[] = [];
  const invalidos: Array<{ line: number; motivo: string }> = [];
  const seenSlugs = new Set<string>();
  let ordemSequencial = 0;

  for (const { line, data } of records) {
    const rawArea = String(data.grande_area ?? "").trim();
    const especialidade = String(data.especialidade ?? "").trim() || rawArea;
    const rawTemaCentral = String(data.tema_central ?? "").trim();
    const rawSubPrincipal = String(data.subtema_principal ?? "").trim();
    const rawSubSecundario = String(data.subtema_secundario ?? "").trim();
    const nivel = Number(data.nivel_complexidade ?? 1);
    const ordemBase = Number(data.ordem_pedagogica ?? 0);

    if (!rawArea) {
      invalidos.push({ line, motivo: "grande_area obrigatória." });
      continue;
    }
    if (!rawTemaCentral) {
      invalidos.push({ line, motivo: "tema_central obrigatório." });
      continue;
    }
    if (!rawSubPrincipal) {
      invalidos.push({ line, motivo: "subtema_principal obrigatório." });
      continue;
    }
    if (!Number.isInteger(nivel) || nivel < 1 || nivel > 3) {
      invalidos.push({ line, motivo: "nivel_complexidade deve ser 1, 2 ou 3." });
      continue;
    }

    const grandeArea = normalizarGrandeArea(rawArea, especialidade);
    const temaCentral = limparNumeralTemaCentral(rawTemaCentral);
    const partes = expandirSubtemasPorMais(rawSubPrincipal);
    if (partes.length === 0) {
      invalidos.push({ line, motivo: "subtema_principal vazio após limpeza." });
      continue;
    }

    const baseCodigo = String(data.codigo ?? "").trim().toLowerCase();
    const aliases = parseAliases(data.aliases);
    const ativo = parseBoolAtivo(data.ativo);

    partes.forEach((parte, idx) => {
      ordemSequencial += 1;
      const ordem =
        Number.isInteger(ordemBase) && ordemBase >= 1 && partes.length === 1
          ? ordemBase
          : Number.isInteger(ordemBase) && ordemBase >= 1
            ? ordemBase * 10 + idx
            : ordemSequencial;

      let codigo =
        partes.length === 1
          ? baseCodigo || slugifyCatalogo(`${temaCentral}-${parte}`)
          : baseCodigo
            ? `${baseCodigo}-${slugifyCatalogo(parte) || idx + 1}`
            : slugifyCatalogo(`${temaCentral}-${parte}`);

      if (!SLUG_RE.test(codigo)) {
        codigo = slugifyCatalogo(codigo);
      }

      if (!codigo) {
        invalidos.push({ line, motivo: "codigo inválido." });
        return;
      }

      if (seenSlugs.has(codigo)) {
        invalidos.push({
          line,
          motivo: `codigo duplicado no arquivo: '${codigo}'.`,
        });
        return;
      }

      seenSlugs.add(codigo);
      validos.push({
        codigo,
        grande_area: grandeArea,
        especialidade: especialidade || grandeArea,
        tema_central: temaCentral,
        subtema_principal: parte,
        subtema_secundario: rawSubSecundario || null,
        nivel_complexidade: nivel as 1 | 2 | 3,
        ordem_pedagogica: ordem,
        aliases,
        ativo,
      });
    });
  }

  return { validos, invalidos };
}

/**
 * Faz o parse do arquivo único do Catálogo da Trilha (`SPEC-009 v1.0`) em `.csv` ou `.json`.
 */
export function parseCatalogoTrilha(rawContent: string): ParseCatalogoResult {
  const cleaned = rawContent.replace(/^\uFEFF/, "").trim();
  if (!cleaned) {
    return {
      format: "csv",
      validos: [],
      invalidos: [{ line: 1, motivo: "Arquivo vazio." }],
    };
  }

  // Formato JSON
  if (cleaned.startsWith("{") || cleaned.startsWith("[")) {
    try {
      const parsed = JSON.parse(cleaned) as unknown;
      const items = Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === "object" &&
            Array.isArray((parsed as { items?: unknown }).items)
          ? (parsed as { items: unknown[] }).items
          : null;

      if (!items) {
        return {
          format: "json",
          validos: [],
          invalidos: [
            {
              line: 1,
              motivo: "JSON deve conter um array `items` (SPEC-009 v1.0).",
            },
          ],
        };
      }

      const records = items.map((item, idx) => ({
        line: idx + 1,
        data: (item && typeof item === "object" ? item : {}) as RawRecordInput,
      }));
      const { validos, invalidos } = normalizeRecords(records);
      return { format: "json", validos, invalidos };
    } catch {
      return {
        format: "json",
        validos: [],
        invalidos: [{ line: 1, motivo: "JSON malformado." }],
      };
    }
  }

  // Formato CSV
  const firstNl = cleaned.search(/\r?\n/);
  const headerLine = firstNl === -1 ? cleaned : cleaned.slice(0, firstNl);
  const delimiter = detectDelimiter(headerLine);
  const matrix = parseCsvMatrix(cleaned, delimiter);

  if (matrix.length < 2) {
    return {
      format: "csv",
      validos: [],
      invalidos: [{ line: 1, motivo: "CSV sem linhas de dados." }],
    };
  }

  const headers = matrix[0].map((h) => h.trim().toLowerCase());
  const idxMap = new Map<string, number>();
  headers.forEach((h, i) => idxMap.set(h, i));

  const cell = (row: string[], ...aliases: string[]): string | undefined => {
    for (const a of aliases) {
      const idx = idxMap.get(a);
      if (idx !== undefined) return row[idx];
    }
    return undefined;
  };

  const records: Array<{ line: number; data: RawRecordInput }> = [];
  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i];
    records.push({
      line: i + 1,
      data: {
        codigo: cell(r, "codigo", "slug"),
        grande_area: cell(r, "grande_area"),
        especialidade: cell(r, "especialidade"),
        tema_central: cell(r, "tema_central", "bloco_tema"),
        subtema_principal: cell(r, "subtema_principal", "subtema", "tarefa"),
        subtema_secundario: cell(r, "subtema_secundario"),
        nivel_complexidade: cell(r, "nivel_complexidade", "nivel"),
        ordem_pedagogica: cell(r, "ordem_pedagogica", "ordem"),
        aliases: cell(r, "aliases"),
        ativo: cell(r, "ativo"),
      },
    });
  }

  const { validos, invalidos } = normalizeRecords(records);
  return { format: "csv", validos, invalidos };
}

function escapeCsvCell(value: string): string {
  if (/[;"\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportarCatalogoCsv(items: CatalogoItemSpec009[]): string {
  const header =
    "codigo;grande_area;especialidade;tema_central;subtema_principal;subtema_secundario;nivel_complexidade;ordem_pedagogica;aliases;ativo";
  const lines = items.map((item) =>
    [
      item.codigo,
      item.grande_area,
      item.especialidade,
      limparNumeralTemaCentral(item.tema_central),
      item.subtema_principal,
      item.subtema_secundario ?? "",
      String(item.nivel_complexidade),
      String(item.ordem_pedagogica),
      item.aliases.join("|"),
      item.ativo ? "true" : "false",
    ]
      .map(escapeCsvCell)
      .join(";"),
  );
  return [header, ...lines].join("\n");
}

export function exportarCatalogoJson(
  items: CatalogoItemSpec009[],
  meta?: { nome?: string; versao?: string },
): string {
  return JSON.stringify(
    {
      schema_version: "1.0",
      catalogo_nome: meta?.nome ?? "Cronograma Oficial",
      catalogo_versao: meta?.versao ?? getHojeIso(),
      items,
    },
    null,
    2,
  );
}
