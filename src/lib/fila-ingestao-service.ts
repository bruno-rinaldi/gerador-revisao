import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { importarRespostasParaUsuario } from "@/lib/importar-respostas-service";

type GeradorDbClient =
  | ReturnType<typeof createSupabaseAdminClient>
  | Awaited<ReturnType<typeof createSupabaseServerClient>>;

export type ValidacaoFilaResult =
  | { ok: true; payload: unknown; totalItens: number }
  | { ok: false; motivo: string };

export interface ResumoFilaUsuario {
  lotesPendentes: number;
  itensPendentes: number;
  lotesComErro: number;
  ultimoProcessadoEm: string | null;
}

export interface LoteProcessadoItem {
  ok: boolean;
  novos?: number;
  atualizados?: number;
  ignorados?: number;
  bloqueados?: number;
  invalidos?: number;
  erro?: string;
}

export interface ProcessamentoFilaConsolidado {
  lotesProcessados: number;
  lotesComErro: number;
  novos: number;
  atualizados: number;
  ignorados: number;
  bloqueados: number;
  invalidos: number;
}

export function validarPayloadParaFila(rawBody: string): ValidacaoFilaResult {
  let payload: unknown;
  try {
    payload = JSON.parse(rawBody.replace(/^\uFEFF/, ""));
  } catch {
    return { ok: false, motivo: "JSON inválido ou malformado." };
  }

  let items: unknown[] | null = null;
  if (Array.isArray(payload)) {
    items = payload;
  } else if (
    payload &&
    typeof payload === "object" &&
    Array.isArray((payload as { items?: unknown }).items)
  ) {
    items = (payload as { items: unknown[] }).items;
  }

  if (!items || items.length === 0) {
    return {
      ok: false,
      motivo: "Payload sem itens de resposta para enfileirar.",
    };
  }

  return { ok: true, payload, totalItens: items.length };
}

export function agregarResultadosFila(
  resultados: LoteProcessadoItem[],
): ProcessamentoFilaConsolidado {
  const acc: ProcessamentoFilaConsolidado = {
    lotesProcessados: 0,
    lotesComErro: 0,
    novos: 0,
    atualizados: 0,
    ignorados: 0,
    bloqueados: 0,
    invalidos: 0,
  };

  for (const r of resultados) {
    if (!r.ok) {
      acc.lotesComErro++;
      continue;
    }
    acc.lotesProcessados++;
    acc.novos += r.novos ?? 0;
    acc.atualizados += r.atualizados ?? 0;
    acc.ignorados += r.ignorados ?? 0;
    acc.bloqueados += r.bloqueados ?? 0;
    acc.invalidos += r.invalidos ?? 0;
  }

  return acc;
}

/**
 * Enfileira um lote bruto exclusivamente na fila do `userId` autenticado.
 */
export async function enfileirarLoteParaUsuario(
  db: GeradorDbClient,
  userId: string,
  rawBody: string,
  origem: "coletor_api" | "upload_json" = "coletor_api",
): Promise<{ queueId: string; totalItens: number }> {
  const check = validarPayloadParaFila(rawBody);
  if (!check.ok) {
    throw new Error(check.motivo);
  }

  const { data, error } = await db
    .from("fila_ingestao_usuario")
    .insert({
      user_id: userId,
      origem,
      payload: check.payload,
      total_itens: check.totalItens,
      status: "pendente",
    })
    .select("id")
    .single();

  if (error || !data?.id) {
    throw new Error(
      `Falha ao enfileirar lote: ${error?.message || "sem ID retornado"}`,
    );
  }

  return {
    queueId: String(data.id),
    totalItens: check.totalItens,
  };
}

/**
 * Consulta o estado atual da fila apenas do `userId` autenticado.
 */
export async function obterResumoFilaUsuario(
  db: GeradorDbClient,
  userId: string,
): Promise<ResumoFilaUsuario> {
  const { data: pendentes } = await db
    .from("fila_ingestao_usuario")
    .select("total_itens, status")
    .eq("user_id", userId)
    .in("status", ["pendente", "erro"]);

  let lotesPendentes = 0;
  let itensPendentes = 0;
  let lotesComErro = 0;

  for (const row of pendentes ?? []) {
    if (row.status === "pendente") {
      lotesPendentes++;
      itensPendentes += Number(row.total_itens ?? 0);
    } else if (row.status === "erro") {
      lotesComErro++;
    }
  }

  const { data: ultimo } = await db
    .from("fila_ingestao_usuario")
    .select("processed_at")
    .eq("user_id", userId)
    .eq("status", "processado")
    .order("processed_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return {
    lotesPendentes,
    itensPendentes,
    lotesComErro,
    ultimoProcessadoEm: ultimo?.processed_at
      ? String(ultimo.processed_at)
      : null,
  };
}

/**
 * Processa todos os lotes `pendente` de um único `userId` em ordem cronológica.
 * Usada pelo botão manual na tela do usuário hoje e pronta para o Cron futuro.
 */
export async function processarFilaDoUsuario(
  db: GeradorDbClient,
  userId: string,
): Promise<ProcessamentoFilaConsolidado> {
  const { data: lotes, error } = await db
    .from("fila_ingestao_usuario")
    .select("id, payload")
    .eq("user_id", userId)
    .eq("status", "pendente")
    .order("created_at", { ascending: true });

  if (error) {
    throw new Error(`Falha ao ler fila do usuário: ${error.message}`);
  }

  const resultados: LoteProcessadoItem[] = [];

  for (const lote of lotes ?? []) {
    try {
      const summary = await importarRespostasParaUsuario(
        db,
        userId,
        JSON.stringify(lote.payload),
      );

      await db
        .from("fila_ingestao_usuario")
        .update({
          status: "processado",
          resumo: {
            novos: summary.novos,
            atualizados: summary.atualizados,
            ignorados: summary.ignorados,
            bloqueados: summary.bloqueados,
            invalidos: summary.invalidos.length,
          },
          erro_mensagem: null,
          processed_at: new Date().toISOString(),
        })
        .eq("id", lote.id)
        .eq("user_id", userId);

      resultados.push({
        ok: true,
        novos: summary.novos,
        atualizados: summary.atualizados,
        ignorados: summary.ignorados,
        bloqueados: summary.bloqueados,
        invalidos: summary.invalidos.length,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao processar lote da fila.";

      await db
        .from("fila_ingestao_usuario")
        .update({
          status: "erro",
          erro_mensagem: msg,
          processed_at: new Date().toISOString(),
        })
        .eq("id", lote.id)
        .eq("user_id", userId);

      resultados.push({ ok: false, erro: msg });
    }
  }

  return agregarResultadosFila(resultados);
}
