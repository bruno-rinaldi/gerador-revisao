import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { normalizarGrandeArea } from "@/lib/areas";
import type { GrandeAreaCanon } from "@/lib/catalogo-subtemas";
import {
  limparNumeralTemaCentral,
  parseCatalogoTrilha,
  type CatalogoItemSpec009,
} from "@/lib/parsers/catalogo-trilha";

type GeradorDbClient =
  | ReturnType<typeof createSupabaseAdminClient>
  | Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface CatalogoDbRow {
  id: string;
  slug: string;
  grande_area: GrandeAreaCanon;
  especialidade: string;
  bloco_tema: string;
  subtema: string;
  subtema_secundario: string | null;
  nivel_complexidade: 1 | 2 | 3;
  ordem_pedagogica: number;
  aliases: string[];
  ativo: boolean;
}

export interface PreviewCatalogoAdminResult {
  format: "csv" | "json";
  totalValidas: number;
  novos: number;
  atualizados: number;
  desativados: number;
  invalidos: Array<{ line: number; motivo: string }>;
  amostra: Array<{
    codigo: string;
    grande_area: GrandeAreaCanon;
    tema_central: string;
    subtema_principal: string;
    subtema_secundario: string | null;
  }>;
}

export interface SyncCatalogoAdminSummary {
  format: "csv" | "json";
  novos: number;
  atualizados: number;
  desativados: number;
  invalidos: Array<{ line: number; motivo: string }>;
}

function norm(texto: string | null | undefined): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function singularize(texto: string): string {
  return texto
    .split(" ")
    .map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w))
    .join(" ");
}

function sameTerm(a: string, b: string): boolean {
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  return na === nb || singularize(na) === singularize(nb);
}

/**
 * Vínculo determinístico e estrito (`SPEC-009`):
 * 1) `codigo` (slug exato)
 * 2) `subtema_principal` exato (normalizado/singularizado) dentro da mesma Grande Área
 * 3) `subtema_secundario` ou `aliases[]` dentro da mesma Grande Área
 * 4) Sem correspondência -> `null` (não cria subtema fantasma).
 */
export function vincularSubtemaEstrito(
  input: {
    codigo?: string | null;
    grande_area?: string | null;
    especialidade?: string | null;
    tema_central?: string | null;
    tema?: string | null;
    subtema?: string | null;
  },
  catalogo: readonly CatalogoDbRow[],
): CatalogoDbRow | null {
  if (catalogo.length === 0) return null;

  // 1. Match exato por codigo/slug
  const codigoLimpo = (input.codigo ?? "").trim().toLowerCase();
  if (codigoLimpo) {
    const bySlug = catalogo.find((c) => c.slug.toLowerCase() === codigoLimpo);
    if (bySlug) return bySlug;
  }

  const areaCanon = input.grande_area
    ? normalizarGrandeArea(input.grande_area, input.especialidade ?? undefined)
    : null;

  const ativos = catalogo.filter((c) => c.ativo);
  const base = ativos.length > 0 ? ativos : catalogo;
  const pool = areaCanon
    ? base.filter((c) => c.grande_area === areaCanon)
    : base;

  const targets = [
    input.subtema,
    input.tema_central,
    input.tema,
    input.especialidade,
  ]
    .map((t) => (t ?? "").trim())
    .filter((t) => t.length > 0 && t.toLowerCase() !== "pendente");

  if (targets.length === 0) return null;

  // 2. Match exato por subtema_principal (`c.subtema`)
  for (const target of targets) {
    const matchPrincipal = pool.find((c) => sameTerm(c.subtema, target));
    if (matchPrincipal) return matchPrincipal;
  }

  // 3. Match exato por subtema_secundario ou aliases[]
  for (const target of targets) {
    const matchSecOuAlias = pool.find(
      (c) =>
        (c.subtema_secundario && sameTerm(c.subtema_secundario, target)) ||
        c.aliases.some((alias) => sameTerm(alias, target)),
    );
    if (matchSecOuAlias) return matchSecOuAlias;
  }

  // 4. Sem vínculo (não polui o catálogo)
  return null;
}

export function calcularDiffCatalogo(
  incoming: CatalogoItemSpec009[],
  existing: readonly CatalogoDbRow[],
): {
  novos: CatalogoItemSpec009[];
  atualizados: CatalogoItemSpec009[];
  desativarSlugs: string[];
} {
  const existingBySlug = new Map(existing.map((e) => [e.slug, e]));
  const incomingSlugs = new Set(incoming.map((i) => i.codigo));

  const novos: CatalogoItemSpec009[] = [];
  const atualizados: CatalogoItemSpec009[] = [];

  for (const item of incoming) {
    if (existingBySlug.has(item.codigo)) {
      atualizados.push(item);
    } else {
      novos.push(item);
    }
  }

  const desativarSlugs = existing
    .filter((e) => e.ativo && !incomingSlugs.has(e.slug))
    .map((e) => e.slug);

  return { novos, atualizados, desativarSlugs };
}

export async function carregarCatalogoBanco(
  db: GeradorDbClient,
  options?: { apenasAtivos?: boolean },
): Promise<CatalogoDbRow[]> {
  let query = db
    .from("subtemas_catalogo")
    .select(
      "id, slug, grande_area, especialidade, bloco_tema, subtema, subtema_secundario, nivel_complexidade, ordem_pedagogica, aliases, ativo",
    )
    .order("ordem_pedagogica", { ascending: true });

  if (options?.apenasAtivos) {
    query = query.eq("ativo", true);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(`Falha ao carregar catálogo de subtemas: ${error.message}`);
  }

  return (data ?? []).map((row) => ({
    id: String(row.id),
    slug: String(row.slug),
    grande_area: row.grande_area as GrandeAreaCanon,
    especialidade: String(row.especialidade),
    bloco_tema: limparNumeralTemaCentral(String(row.bloco_tema)),
    subtema: String(row.subtema),
    subtema_secundario: row.subtema_secundario
      ? String(row.subtema_secundario)
      : null,
    nivel_complexidade: Number(row.nivel_complexidade) as 1 | 2 | 3,
    ordem_pedagogica: Number(row.ordem_pedagogica),
    aliases: Array.isArray(row.aliases)
      ? (row.aliases as unknown[]).map((a) => String(a))
      : [],
    ativo: row.ativo !== false,
  }));
}

export function mapDbRowsToSpec009(
  rows: readonly CatalogoDbRow[],
): CatalogoItemSpec009[] {
  return rows.map((r) => ({
    codigo: r.slug,
    grande_area: r.grande_area,
    especialidade: r.especialidade,
    tema_central: limparNumeralTemaCentral(r.bloco_tema),
    subtema_principal: r.subtema,
    subtema_secundario: r.subtema_secundario,
    nivel_complexidade: r.nivel_complexidade,
    ordem_pedagogica: r.ordem_pedagogica,
    aliases: r.aliases,
    ativo: r.ativo,
  }));
}

export async function previewCatalogoAdmin(
  db: GeradorDbClient,
  rawContent: string,
): Promise<PreviewCatalogoAdminResult> {
  const parsed = parseCatalogoTrilha(rawContent);
  if (parsed.validos.length === 0) {
    return {
      format: parsed.format,
      totalValidas: 0,
      novos: 0,
      atualizados: 0,
      desativados: 0,
      invalidos: parsed.invalidos,
      amostra: [],
    };
  }

  const existing = await carregarCatalogoBanco(db);
  const diff = calcularDiffCatalogo(parsed.validos, existing);

  return {
    format: parsed.format,
    totalValidas: parsed.validos.length,
    novos: diff.novos.length,
    atualizados: diff.atualizados.length,
    desativados: diff.desativarSlugs.length,
    invalidos: parsed.invalidos,
    amostra: parsed.validos.slice(0, 6).map((i) => ({
      codigo: i.codigo,
      grande_area: i.grande_area,
      tema_central: i.tema_central,
      subtema_principal: i.subtema_principal,
      subtema_secundario: i.subtema_secundario,
    })),
  };
}

/**
 * Sincroniza o arquivo único universal (`SPEC-009`):
 * - Upsert dos itens presentes (by slug)
 * - Marca itens ausentes como `ativo = false` (nunca deleta, preservando histórico)
 */
export async function sincronizarCatalogoAdmin(
  db: GeradorDbClient,
  rawContent: string,
): Promise<SyncCatalogoAdminSummary> {
  const parsed = parseCatalogoTrilha(rawContent);
  if (parsed.validos.length === 0) {
    return {
      format: parsed.format,
      novos: 0,
      atualizados: 0,
      desativados: 0,
      invalidos: parsed.invalidos,
    };
  }

  const existing = await carregarCatalogoBanco(db);
  const diff = calcularDiffCatalogo(parsed.validos, existing);

  const upsertRows = parsed.validos.map((item) => ({
    slug: item.codigo,
    grande_area: item.grande_area,
    especialidade: item.especialidade,
    bloco_tema: item.tema_central,
    subtema: item.subtema_principal,
    subtema_secundario: item.subtema_secundario,
    nivel_complexidade: item.nivel_complexidade,
    ordem_pedagogica: item.ordem_pedagogica,
    aliases: item.aliases,
    ativo: item.ativo,
    dinamico: false,
  }));

  const batchSize = 200;
  for (let i = 0; i < upsertRows.length; i += batchSize) {
    const batch = upsertRows.slice(i, i + batchSize);
    const { error } = await db
      .from("subtemas_catalogo")
      .upsert(batch, { onConflict: "slug" });
    if (error) {
      throw new Error(`Falha ao gravar catálogo de subtemas: ${error.message}`);
    }
  }

  if (diff.desativarSlugs.length > 0) {
    for (let i = 0; i < diff.desativarSlugs.length; i += batchSize) {
      const slice = diff.desativarSlugs.slice(i, i + batchSize);
      const { error } = await db
        .from("subtemas_catalogo")
        .update({ ativo: false })
        .in("slug", slice);
      if (error) {
        throw new Error(
          `Falha ao desativar itens antigos do catálogo: ${error.message}`,
        );
      }
    }
  }

  return {
    format: parsed.format,
    novos: diff.novos.length,
    atualizados: diff.atualizados.length,
    desativados: diff.desativarSlugs.length,
    invalidos: parsed.invalidos,
  };
}
