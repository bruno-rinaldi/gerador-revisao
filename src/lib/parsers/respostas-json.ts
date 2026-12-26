import { z } from "zod";

export const MOTIVOS_RESPOSTA = [
  "acerto_consciente",
  "nao_classificado",
  "nao_sei",
  "confundi",
  "interpretacao",
  "atencao",
  "chute",
] as const;

export type MotivoResposta = (typeof MOTIVOS_RESPOSTA)[number];

export const DIFICULDADES = [
  "facil",
  "media",
  "dificil",
  "desconhecida",
] as const;

export type Dificuldade = (typeof DIFICULDADES)[number];

export const DATA_ORIGENS = [
  "api",
  "captura_pc",
  "fallback_hoje",
  "fallback_migracao",
] as const;

export type DataOrigem = (typeof DATA_ORIGENS)[number];

export interface TopicoItem {
  id: string | null;
  nome: string;
  path: string | null;
  is_main: boolean;
}

export interface RespostaNormalizada {
  source: string;
  id_questao: string;
  data: string;
  acertou: boolean;
  motivo: MotivoResposta;
  grande_area: string;
  especialidade: string;
  tema_central: string;
  tema: string;
  tema_path: string | null;
  topic_segments: string[];
  topicos: TopicoItem[];
  caderno_id: string | null;
  caderno_nome: string | null;
  ano_prova: number | null;
  dificuldade: Dificuldade;
  dificuldade_raw: string | null;
  origem: string;
  data_origem: DataOrigem;
}

export interface ParseRespostasResult {
  schemaVersion: string;
  source: string;
  validos: RespostaNormalizada[];
  invalidos: Array<{ index: number; motivo: string }>;
}

export interface RespostasMergePreview {
  novos: RespostaNormalizada[];
  atualizaveis: RespostaNormalizada[];
  duplicadosIgnorados: RespostaNormalizada[];
  bloqueadosPorCaderno: RespostaNormalizada[];
}

const topicoSchema = z.object({
  id: z.string().nullable().optional(),
  nome: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
  path: z.string().nullable().optional(),
  is_main: z.boolean().optional(),
  is_main_classification: z.boolean().optional(),
});

const rawItemSchema = z.object({
  id_questao: z.union([z.string(), z.number()]).transform((v) => String(v).trim()),
  data: z.string().trim(),
  acertou: z.boolean(),
  motivo: z.enum(MOTIVOS_RESPOSTA).optional(),
  grande_area: z.string().optional(),
  especialidade: z.string().optional(),
  tema_central: z.string().optional(),
  tema: z.string().optional(),
  tema_path: z.string().nullable().optional(),
  topicos: z.array(topicoSchema).optional(),
  caderno_id: z.string().nullable().optional(),
  caderno_nome: z.string().nullable().optional(),
  ano_prova: z.number().int().min(1990).max(2035).nullable().optional(),
  dificuldade: z.enum(DIFICULDADES).optional(),
  dificuldade_raw: z.string().nullable().optional(),
  origem: z.string().optional(),
  data_origem: z.enum(DATA_ORIGENS).optional(),
});

export function splitTopicPath(pathStr: string | null | undefined): string[] {
  if (!pathStr || typeof pathStr !== "string") return [];
  const limpo = pathStr.trim();
  if (!limpo) return [];

  if (limpo.includes("[$$]")) {
    return limpo
      .split("[$$]")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (/\s*>\s*/.test(limpo)) {
    return limpo
      .split(/\s*>\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [limpo];
}

function isValidRespostaDate(dateStr: string): boolean {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 2020 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function cleanField(val: string | undefined, fallback = "pendente"): string {
  const trimmed = (val ?? "").trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export function parseRespostasJson(rawJson: string): ParseRespostasResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson.replace(/^\uFEFF/, ""));
  } catch {
    return {
      schemaVersion: "unknown",
      source: "estrategia-med",
      validos: [],
      invalidos: [{ index: -1, motivo: "JSON inválido ou malformado." }],
    };
  }

  let schemaVersion = "0.9-legacy";
  let source = "estrategia-med";
  let rawItems: unknown[];

  if (Array.isArray(parsed)) {
    rawItems = parsed;
  } else if (
    parsed &&
    typeof parsed === "object" &&
    Array.isArray((parsed as { items?: unknown }).items)
  ) {
    const env = parsed as {
      schema_version?: unknown;
      source?: unknown;
      items: unknown[];
    };
    schemaVersion =
      typeof env.schema_version === "string" ? env.schema_version : "1.0";
    source =
      typeof env.source === "string" && env.source.trim()
        ? env.source.trim()
        : "estrategia-med";
    rawItems = env.items;
  } else {
    return {
      schemaVersion: "unknown",
      source,
      validos: [],
      invalidos: [
        {
          index: -1,
          motivo:
            "Estrutura não reconhecida: esperado envelope { schema_version, items[] } ou array JSON.",
        },
      ],
    };
  }

  const validos: RespostaNormalizada[] = [];
  const invalidos: Array<{ index: number; motivo: string }> = [];

  rawItems.forEach((raw, index) => {
    const check = rawItemSchema.safeParse(raw);
    if (!check.success) {
      invalidos.push({
        index,
        motivo: check.error.issues[0]?.message || "Item inválido.",
      });
      return;
    }

    const item = check.data;
    if (!item.id_questao) {
      invalidos.push({ index, motivo: "id_questao obrigatório." });
      return;
    }
    if (!isValidRespostaDate(item.data)) {
      invalidos.push({
        index,
        motivo: `Data inválida (${item.data}); esperado YYYY-MM-DD com ano >= 2020.`,
      });
      return;
    }

    const segments = splitTopicPath(item.tema_path);
    const motivo: MotivoResposta =
      item.motivo ?? (item.acertou ? "acerto_consciente" : "nao_classificado");

    const topicos: TopicoItem[] = (item.topicos ?? [])
      .map((t) => {
        const nome = (t.nome ?? t.name ?? "").trim();
        if (!nome) return null;
        return {
          id: t.id ?? null,
          nome,
          path: t.path ? t.path.trim() : null,
          is_main: Boolean(t.is_main ?? t.is_main_classification),
        };
      })
      .filter((t): t is TopicoItem => t !== null);

    validos.push({
      source,
      id_questao: item.id_questao,
      data: item.data,
      acertou: item.acertou,
      motivo,
      grande_area: cleanField(item.grande_area, segments[0] ?? "pendente"),
      especialidade: cleanField(item.especialidade, segments[1] ?? "pendente"),
      tema_central: cleanField(item.tema_central, segments[2] ?? "pendente"),
      tema: cleanField(
        item.tema,
        segments[segments.length - 1] ?? "pendente",
      ),
      tema_path: item.tema_path ? item.tema_path.trim() : null,
      topic_segments: segments,
      topicos,
      caderno_id: item.caderno_id ? item.caderno_id.trim().toLowerCase() : null,
      caderno_nome: item.caderno_nome ? item.caderno_nome.trim() : null,
      ano_prova: item.ano_prova ?? null,
      dificuldade: item.dificuldade ?? "desconhecida",
      dificuldade_raw: item.dificuldade_raw ?? null,
      origem: cleanField(item.origem, "QUESTOES"),
      data_origem: item.data_origem ?? "api",
    });
  });

  return { schemaVersion, source, validos, invalidos };
}

export function respostaKey(r: Pick<RespostaNormalizada, "source" | "id_questao" | "data">): string {
  return `${r.source}|${r.id_questao}|${r.data}`;
}

function mergeSemRegressao(
  atual: RespostaNormalizada,
  novo: RespostaNormalizada,
): { merged: RespostaNormalizada; changed: boolean } {
  let changed = false;
  const merged: RespostaNormalizada = { ...atual };

  const camposTexto = [
    "grande_area",
    "especialidade",
    "tema_central",
    "tema",
  ] as const;

  for (const campo of camposTexto) {
    if (
      atual[campo] === "pendente" &&
      novo[campo] &&
      novo[campo] !== "pendente"
    ) {
      merged[campo] = novo[campo];
      changed = true;
    }
  }

  if (!atual.tema_path && novo.tema_path) {
    merged.tema_path = novo.tema_path;
    merged.topic_segments = novo.topic_segments;
    changed = true;
  }

  if (atual.topicos.length === 0 && novo.topicos.length > 0) {
    merged.topicos = novo.topicos;
    changed = true;
  }

  if (atual.dificuldade === "desconhecida" && novo.dificuldade !== "desconhecida") {
    merged.dificuldade = novo.dificuldade;
    merged.dificuldade_raw = novo.dificuldade_raw;
    changed = true;
  }

  if (!atual.caderno_id && novo.caderno_id) {
    merged.caderno_id = novo.caderno_id;
    changed = true;
  }

  if (!atual.caderno_nome && novo.caderno_nome) {
    merged.caderno_nome = novo.caderno_nome;
    changed = true;
  }

  if (!atual.ano_prova && novo.ano_prova) {
    merged.ano_prova = novo.ano_prova;
    changed = true;
  }

  // Reclassificação permitida; nunca regredir um motivo já classificado para nao_classificado
  if (novo.motivo !== "nao_classificado" && novo.motivo !== atual.motivo) {
    merged.motivo = novo.motivo;
    changed = true;
  }

  return { merged, changed };
}

export function computeRespostasMerge(
  incoming: RespostaNormalizada[],
  existing: RespostaNormalizada[],
  ignoredNotebooks: string[] = ["mel"],
): RespostasMergePreview {
  const ignoredSet = new Set(
    ignoredNotebooks.map((s) => s.trim().toLowerCase()).filter(Boolean),
  );
  const existingMap = new Map<string, RespostaNormalizada>();
  for (const r of existing) {
    existingMap.set(respostaKey(r), r);
  }

  const seenNew = new Map<string, RespostaNormalizada>();
  const novos: RespostaNormalizada[] = [];
  const atualizaveis: RespostaNormalizada[] = [];
  const duplicadosIgnorados: RespostaNormalizada[] = [];
  const bloqueadosPorCaderno: RespostaNormalizada[] = [];

  for (const item of incoming) {
    const cadNome = item.caderno_nome?.toLowerCase() ?? "";
    const cadId = item.caderno_id?.toLowerCase() ?? "";
    if (
      (cadNome && ignoredSet.has(cadNome)) ||
      (cadId && ignoredSet.has(cadId))
    ) {
      bloqueadosPorCaderno.push(item);
      continue;
    }

    const key = respostaKey(item);
    const prev = existingMap.get(key);

    if (prev) {
      const { merged, changed } = mergeSemRegressao(prev, item);
      if (changed) {
        existingMap.set(key, merged);
        atualizaveis.push(merged);
      } else {
        duplicadosIgnorados.push(item);
      }
      continue;
    }

    const prevNew = seenNew.get(key);
    if (prevNew) {
      const { merged } = mergeSemRegressao(prevNew, item);
      seenNew.set(key, merged);
      const idx = novos.indexOf(prevNew);
      if (idx >= 0) novos[idx] = merged;
    } else {
      seenNew.set(key, item);
      novos.push(item);
    }
  }

  return { novos, atualizaveis, duplicadosIgnorados, bloqueadosPorCaderno };
}
