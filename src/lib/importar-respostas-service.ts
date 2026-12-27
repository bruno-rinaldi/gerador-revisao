import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  carregarCatalogoBanco,
  vincularSubtemaEstrito,
} from "@/lib/catalogo-service";
import { registrarSnapshotEvolucaoUsuario } from "@/lib/estatisticas-service";

type GeradorDbClient =
  | ReturnType<typeof createSupabaseAdminClient>
  | Awaited<ReturnType<typeof createSupabaseServerClient>>;
import {
  computeRespostasMerge,
  parseRespostasJson,
  splitTopicPath,
  type DataOrigem,
  type Dificuldade,
  type MotivoResposta,
  type RespostaNormalizada,
  type TopicoItem,
} from "@/lib/parsers/respostas-json";

export interface ImportRespostasSummary {
  schemaVersion: string;
  novos: number;
  atualizados: number;
  ignorados: number;
  bloqueados: number;
  semVinculo?: number;
  invalidos: Array<{ index: number; motivo: string }>;
}

/**
 * Calcula a prévia de um JSON manual (SPEC-005) sem gravar no banco.
 */
export async function previewRespostasJsonParaUsuario(
  db: GeradorDbClient,
  userId: string,
  rawJson: string,
): Promise<ImportRespostasSummary> {
  const parsed = parseRespostasJson(rawJson);

  if (parsed.validos.length === 0) {
    return {
      schemaVersion: parsed.schemaVersion,
      novos: 0,
      atualizados: 0,
      ignorados: 0,
      bloqueados: 0,
      invalidos: parsed.invalidos,
    };
  }

  const { data: configRow } = await db
    .from("config_estudo_usuario")
    .select("cadernos_ignorados")
    .eq("user_id", userId)
    .maybeSingle();

  const ignoredNotebooks: string[] = Array.isArray(configRow?.cadernos_ignorados)
    ? (configRow.cadernos_ignorados as string[])
    : ["mel"];

  const uniqueQuestionIds = [
    ...new Set(parsed.validos.map((r) => r.id_questao)),
  ];

  const { data: existingRows, error: fetchError } = await db
    .from("respostas_usuario")
    .select(
      "source, id_questao, data_resposta, acertou, motivo, grande_area, especialidade, tema_central, tema, tema_path, topicos, caderno_id, caderno_nome, ano_prova, dificuldade, dificuldade_raw, origem, data_origem",
    )
    .eq("user_id", userId)
    .in("id_questao", uniqueQuestionIds);

  if (fetchError) {
    throw new Error(`Falha ao consultar histórico do usuário: ${fetchError.message}`);
  }

  const existing: RespostaNormalizada[] = (existingRows ?? []).map((row) => ({
    source: String(row.source),
    id_questao: String(row.id_questao),
    data: String(row.data_resposta),
    acertou: Boolean(row.acertou),
    motivo: row.motivo as MotivoResposta,
    grande_area: String(row.grande_area),
    especialidade: String(row.especialidade),
    tema_central: String(row.tema_central),
    tema: String(row.tema),
    tema_path: row.tema_path ? String(row.tema_path) : null,
    topic_segments: splitTopicPath(row.tema_path ? String(row.tema_path) : null),
    topicos: Array.isArray(row.topicos) ? (row.topicos as TopicoItem[]) : [],
    caderno_id: row.caderno_id ? String(row.caderno_id) : null,
    caderno_nome: row.caderno_nome ? String(row.caderno_nome) : null,
    ano_prova: typeof row.ano_prova === "number" ? row.ano_prova : null,
    dificuldade: (row.dificuldade ?? "desconhecida") as Dificuldade,
    dificuldade_raw: row.dificuldade_raw ? String(row.dificuldade_raw) : null,
    origem: String(row.origem ?? "QUESTOES"),
    data_origem: (row.data_origem ?? "api") as DataOrigem,
  }));

  const merge = computeRespostasMerge(parsed.validos, existing, ignoredNotebooks);

  return {
    schemaVersion: parsed.schemaVersion,
    novos: merge.novos.length,
    atualizados: merge.atualizaveis.length,
    ignorados: merge.duplicadosIgnorados.length,
    bloqueados: merge.bloqueadosPorCaderno.length,
    invalidos: parsed.invalidos,
  };
}

/**
 * Serviço compartilhado de importação de respostas (SPEC-005 + ADR-0005).
 * Usado TANTO pelo endpoint em tempo real (`POST /api/coletor/respostas`)
 * QUANTO pelo upload manual de `.json` em `/importar`.
 *
 * Isolamento multi-usuário: `userId` é SEMPRE fornecido pela camada autenticada
 * no servidor (sessão HttpOnly ou hash do token pessoal), nunca pelo payload.
 */
export async function importarRespostasParaUsuario(
  db: GeradorDbClient,
  userId: string,
  rawJson: string,
): Promise<ImportRespostasSummary> {
  const parsed = parseRespostasJson(rawJson);

  if (parsed.validos.length === 0) {
    return {
      schemaVersion: parsed.schemaVersion,
      novos: 0,
      atualizados: 0,
      ignorados: 0,
      bloqueados: 0,
      invalidos: parsed.invalidos,
    };
  }

  // 1. Lê cadernos ignorados daquele usuário (default: ['mel'])
  const { data: configRow } = await db
    .from("config_estudo_usuario")
    .select("cadernos_ignorados")
    .eq("user_id", userId)
    .maybeSingle();

  const ignoredNotebooks: string[] = Array.isArray(configRow?.cadernos_ignorados)
    ? (configRow.cadernos_ignorados as string[])
    : ["mel"];

  // 2. Busca apenas tentativas já existentes DESTE userId para os IDs presentes no lote
  const uniqueQuestionIds = [
    ...new Set(parsed.validos.map((r) => r.id_questao)),
  ];

  const { data: existingRows, error: fetchError } = await db
    .from("respostas_usuario")
    .select(
      "source, id_questao, data_resposta, acertou, motivo, grande_area, especialidade, tema_central, tema, tema_path, topicos, caderno_id, caderno_nome, ano_prova, dificuldade, dificuldade_raw, origem, data_origem",
    )
    .eq("user_id", userId)
    .in("id_questao", uniqueQuestionIds);

  if (fetchError) {
    throw new Error(`Falha ao consultar histórico do usuário: ${fetchError.message}`);
  }

  const existing: RespostaNormalizada[] = (existingRows ?? []).map((row) => ({
    source: String(row.source),
    id_questao: String(row.id_questao),
    data: String(row.data_resposta),
    acertou: Boolean(row.acertou),
    motivo: row.motivo as MotivoResposta,
    grande_area: String(row.grande_area),
    especialidade: String(row.especialidade),
    tema_central: String(row.tema_central),
    tema: String(row.tema),
    tema_path: row.tema_path ? String(row.tema_path) : null,
    topic_segments: splitTopicPath(row.tema_path ? String(row.tema_path) : null),
    topicos: Array.isArray(row.topicos) ? (row.topicos as TopicoItem[]) : [],
    caderno_id: row.caderno_id ? String(row.caderno_id) : null,
    caderno_nome: row.caderno_nome ? String(row.caderno_nome) : null,
    ano_prova: typeof row.ano_prova === "number" ? row.ano_prova : null,
    dificuldade: (row.dificuldade ?? "desconhecida") as Dificuldade,
    dificuldade_raw: row.dificuldade_raw ? String(row.dificuldade_raw) : null,
    origem: String(row.origem ?? "QUESTOES"),
    data_origem: (row.data_origem ?? "api") as DataOrigem,
  }));

  // 3. Calcula merge idempotente sem regressão
  const merge = computeRespostasMerge(parsed.validos, existing, ignoredNotebooks);
  const toPersist = [...merge.novos, ...merge.atualizaveis];

  if (toPersist.length === 0) {
    return {
      schemaVersion: parsed.schemaVersion,
      novos: 0,
      atualizados: 0,
      ignorados: merge.duplicadosIgnorados.length,
      bloqueados: merge.bloqueadosPorCaderno.length,
      invalidos: parsed.invalidos,
    };
  }

  // 4. Carrega o catálogo oficial ativo do banco (SPEC-009) para vínculo estrito
  const catalogoBanco = await carregarCatalogoBanco(db);

  // 5. Upsert em lote estritamente vinculado ao userId autenticado
  let semVinculo = 0;
  const rowsToUpsert = toPersist.map((item) => {
    const matched = vincularSubtemaEstrito(item, catalogoBanco);
    const subtemaId = matched ? matched.id : null;
    if (!subtemaId) semVinculo += 1;

    return {
      user_id: userId,
      source: item.source,
      id_questao: item.id_questao,
      data_resposta: item.data,
      acertou: item.acertou,
      motivo: item.motivo,
      grande_area: item.grande_area,
      especialidade: item.especialidade,
      tema_central: item.tema_central,
      tema: item.tema,
      tema_path: item.tema_path,
      topicos: item.topicos,
      caderno_id: item.caderno_id,
      caderno_nome: item.caderno_nome,
      ano_prova: item.ano_prova,
      dificuldade: item.dificuldade,
      dificuldade_raw: item.dificuldade_raw,
      origem: item.origem,
      data_origem: item.data_origem,
      subtema_id: subtemaId,
    };
  });

  const { error: upsertError } = await db
    .from("respostas_usuario")
    .upsert(rowsToUpsert, {
      onConflict: "user_id,source,id_questao,data_resposta",
    });

  if (upsertError) {
    throw new Error(`Falha ao gravar respostas: ${upsertError.message}`);
  }

  // Atualiza snapshot diário de evolução automaticamente (falha silenciosa para não bloquear importação)
  try {
    await registrarSnapshotEvolucaoUsuario(db, userId);
  } catch {
    // Migration 0006 opcional em ambientes ainda não migrados
  }

  return {
    schemaVersion: parsed.schemaVersion,
    novos: merge.novos.length,
    atualizados: merge.atualizaveis.length,
    ignorados: merge.duplicadosIgnorados.length,
    bloqueados: merge.bloqueadosPorCaderno.length,
    semVinculo,
    invalidos: parsed.invalidos,
  };
}
