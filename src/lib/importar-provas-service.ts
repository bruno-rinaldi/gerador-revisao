import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { vincularSubtema } from "@/lib/areas";
import {
  carregarCatalogoBanco,
  vincularSubtemaEstrito,
  type CatalogoDbRow,
} from "@/lib/catalogo-service";
import {
  computeProvasMerge,
  parseProvasCsv,
  type ProvaQuestaoCsv,
} from "@/lib/parsers/provas-csv";

type GeradorDbClient =
  | ReturnType<typeof createSupabaseAdminClient>
  | Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface PreviewProvasCsvResult {
  delimiter: ";" | ",";
  totalValidas: number;
  novos: number;
  atualizaveis: number;
  semClassificacao: number;
  invalidos: Array<{ line: number; motivo: string }>;
  amostra: Array<{
    instituicao: string;
    ano: number;
    questao_num: number;
    grande_area: string | null;
    subtema: string | null;
  }>;
}

export interface ImportProvasCsvSummary {
  delimiter: ";" | ",";
  novos: number;
  atualizaveis: number;
  semClassificacao: number;
  invalidos: Array<{ line: number; motivo: string }>;
}

/**
 * Converte linhas validadas do CSV no formato de upsert para `gerador_revisao.provas_questoes`,
 * vinculando `subtema_id` estritamente pelo catálogo SPEC-009 (quando fornecido) ou fallback de mapa.
 */
export function prepararLinhasProvasUpsert(
  items: ProvaQuestaoCsv[],
  slugToUuid: Map<string, string>,
  catalogoDb?: readonly CatalogoDbRow[],
) {
  return items.map((item) => {
    let subtemaId: string | null = null;
    if (catalogoDb && catalogoDb.length > 0) {
      const matched = vincularSubtemaEstrito(
        {
          grande_area: item.grande_area,
          especialidade: item.especialidade,
          tema_central: item.tema_central,
          subtema: item.subtema,
        },
        catalogoDb,
      );
      subtemaId = matched ? matched.id : null;
    } else {
      const matched = vincularSubtema({
        grande_area: item.grande_area,
        especialidade: item.especialidade,
        tema_central: item.tema_central,
        subtema: item.subtema,
      });
      subtemaId = matched ? (slugToUuid.get(matched.slug) ?? null) : null;
    }

    return {
      chave_unica: item.chave_unica,
      id_questao: item.id_questao,
      questao_num: item.questao_num,
      ano: item.ano,
      uf: item.uf,
      instituicao: item.instituicao,
      modalidade: item.modalidade,
      esfera: item.esfera,
      nivel: item.nivel,
      gabarito: item.gabarito,
      anulada: item.anulada,
      tags_estrategia: item.tags_estrategia,
      trecho_enunciado: item.trecho_enunciado,
      grande_area: item.grande_area,
      especialidade: item.especialidade,
      tema_central: item.tema_central,
      subtema: item.subtema,
      subtema_id: subtemaId,
    };
  });
}

async function fetchExistingKeys(
  db: GeradorDbClient,
  keys: string[],
): Promise<Set<string>> {
  const existing = new Set<string>();
  const chunkSize = 400;

  for (let i = 0; i < keys.length; i += chunkSize) {
    const slice = keys.slice(i, i + chunkSize);
    const { data, error } = await db
      .from("provas_questoes")
      .select("chave_unica")
      .in("chave_unica", slice);

    if (error) {
      throw new Error(`Falha ao verificar provas existentes: ${error.message}`);
    }
    for (const row of data ?? []) {
      existing.add(String(row.chave_unica));
    }
  }

  return existing;
}

export async function previewProvasCsvParaAdmin(
  db: GeradorDbClient,
  rawCsv: string,
): Promise<PreviewProvasCsvResult> {
  const parsed = parseProvasCsv(rawCsv);
  if (parsed.validos.length === 0) {
    return {
      delimiter: parsed.delimiter,
      totalValidas: 0,
      novos: 0,
      atualizaveis: 0,
      semClassificacao: 0,
      invalidos: parsed.invalidos,
      amostra: [],
    };
  }

  const keys = [...new Set(parsed.validos.map((q) => q.chave_unica))];
  const existingKeys = await fetchExistingKeys(db, keys);
  const merge = computeProvasMerge(parsed.validos, existingKeys);

  return {
    delimiter: parsed.delimiter,
    totalValidas: parsed.validos.length,
    novos: merge.novos.length,
    atualizaveis: merge.atualizaveis.length,
    semClassificacao: parsed.semClassificacao,
    invalidos: parsed.invalidos,
    amostra: parsed.validos.slice(0, 5).map((q) => ({
      instituicao: q.instituicao,
      ano: q.ano,
      questao_num: q.questao_num,
      grande_area: q.grande_area,
      subtema: q.subtema ?? q.tema_central,
    })),
  };
}

export async function importarProvasCsvParaAdmin(
  db: GeradorDbClient,
  rawCsv: string,
): Promise<ImportProvasCsvSummary> {
  const parsed = parseProvasCsv(rawCsv);
  if (parsed.validos.length === 0) {
    return {
      delimiter: parsed.delimiter,
      novos: 0,
      atualizaveis: 0,
      semClassificacao: 0,
      invalidos: parsed.invalidos,
    };
  }

  const keys = [...new Set(parsed.validos.map((q) => q.chave_unica))];
  const existingKeys = await fetchExistingKeys(db, keys);
  const merge = computeProvasMerge(parsed.validos, existingKeys);
  const toPersist = [...merge.novos, ...merge.atualizaveis];

  const catalogoBanco = await carregarCatalogoBanco(db);
  const slugToUuid = new Map<string, string>(
    catalogoBanco.map((s) => [s.slug, s.id]),
  );

  const rows = prepararLinhasProvasUpsert(toPersist, slugToUuid, catalogoBanco);
  const batchSize = 400;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const { error } = await db
      .from("provas_questoes")
      .upsert(batch, { onConflict: "chave_unica" });

    if (error) {
      throw new Error(`Falha ao gravar base de provas: ${error.message}`);
    }
  }

  return {
    delimiter: parsed.delimiter,
    novos: merge.novos.length,
    atualizaveis: merge.atualizaveis.length,
    semClassificacao: parsed.semClassificacao,
    invalidos: parsed.invalidos,
  };
}
