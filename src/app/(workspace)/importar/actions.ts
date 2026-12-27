"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "@/lib/auth";
import {
  generateCollectorToken,
  hashCollectorToken,
} from "@/lib/collector-token";
import {
  processarFilaDoUsuario,
  type ProcessamentoFilaConsolidado,
} from "@/lib/fila-ingestao-service";
import {
  importarProvasCsvParaAdmin,
  previewProvasCsvParaAdmin,
  type ImportProvasCsvSummary,
  type PreviewProvasCsvResult,
} from "@/lib/importar-provas-service";
import {
  importarRespostasParaUsuario,
  previewRespostasJsonParaUsuario,
  type ImportRespostasSummary,
} from "@/lib/importar-respostas-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const MAX_UPLOAD_CHARS = 4 * 1024 * 1024; // 4 MB (margem segura Vercel Free Tier)

export interface CollectorTokenActionState {
  error?: string;
  success?: string;
  plainToken?: string;
}

export interface ProcessQueueActionState {
  error?: string;
  success?: string;
  summary?: ProcessamentoFilaConsolidado;
}

/**
 * Gera ou renova o Token Pessoal do usuário logado (isolado por `user.id`).
 * Apenas o hash SHA-256 é salvo em `gerador_revisao.perfis`.
 */
export async function generateCollectorTokenAction(): Promise<CollectorTokenActionState> {
  const user = await requireUser();
  const plainToken = generateCollectorToken();
  const tokenHash = hashCollectorToken(plainToken);

  const adminClient = createSupabaseAdminClient();
  const { error } = await adminClient
    .from("perfis")
    .update({
      collector_token_hash: tokenHash,
      collector_token_updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id);

  if (error) {
    return {
      error:
        "Não foi possível gerar o token. Verifique se a migration 0003 foi aplicada.",
    };
  }

  revalidatePath("/importar");
  return {
    plainToken,
    success:
      "Novo token gerado! Copie agora — por segurança, ele só é exibido uma vez.",
  };
}

export async function revokeCollectorTokenAction(): Promise<CollectorTokenActionState> {
  const user = await requireUser();

  const adminClient = createSupabaseAdminClient();
  const { error } = await adminClient
    .from("perfis")
    .update({
      collector_token_hash: null,
      collector_token_updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id);

  if (error) {
    return { error: "Não foi possível revogar o token." };
  }

  revalidatePath("/importar");
  return {
    success: "Token revogado. Extensões antigas não poderão mais enviar dados.",
  };
}

/**
 * Processa manualmente todos os lotes pendentes na fila DO PRÓPRIO usuário logado.
 * Usa o cliente autenticado (RLS `auth.uid() = user_id`), garantindo isolamento total.
 */
export async function processMyQueueAction(): Promise<ProcessQueueActionState> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  try {
    const summary = await processarFilaDoUsuario(supabase, user.id);

    revalidatePath("/");
    revalidatePath("/importar");
    revalidatePath("/areas");

    if (summary.lotesProcessados === 0 && summary.lotesComErro === 0) {
      return {
        summary,
        success: "Sua fila já está em dia — nenhum lote pendente.",
      };
    }

    return {
      summary,
      success: `Fila processada: ${summary.novos} novas, ${summary.atualizados} atualizadas, ${summary.ignorados} já existentes.`,
    };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Não foi possível processar sua fila. Verifique a migration 0004.",
    };
  }
}

export interface ManualJsonActionState {
  error?: string;
  success?: string;
  summary?: ImportRespostasSummary;
}

export interface ManualCsvActionState {
  error?: string;
  success?: string;
  preview?: PreviewProvasCsvResult;
  summary?: ImportProvasCsvSummary;
}

export async function previewManualJsonAction(
  rawJson: string,
): Promise<ManualJsonActionState> {
  const user = await requireUser();
  if (!rawJson || rawJson.length > MAX_UPLOAD_CHARS) {
    return {
      error: "Arquivo JSON vazio ou acima do limite permitido (4 MB).",
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const summary = await previewRespostasJsonParaUsuario(
      supabase,
      user.id,
      rawJson,
    );
    return { summary };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Não foi possível analisar o JSON enviado.",
    };
  }
}

export async function confirmManualJsonAction(
  rawJson: string,
): Promise<ManualJsonActionState> {
  const user = await requireUser();
  if (!rawJson || rawJson.length > MAX_UPLOAD_CHARS) {
    return {
      error: "Arquivo JSON vazio ou acima do limite permitido (4 MB).",
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const summary = await importarRespostasParaUsuario(
      supabase,
      user.id,
      rawJson,
    );

    revalidatePath("/");
    revalidatePath("/importar");
    revalidatePath("/areas");
    revalidatePath("/estatisticas");

    return {
      summary,
      success: `Importação concluída: ${summary.novos} novas, ${summary.atualizados} atualizadas, ${summary.ignorados} já existentes.`,
    };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Não foi possível gravar o JSON no banco.",
    };
  }
}

export async function previewProvasCsvAction(
  rawCsv: string,
): Promise<ManualCsvActionState> {
  await requireAdmin();
  if (!rawCsv || rawCsv.length > MAX_UPLOAD_CHARS) {
    return {
      error: "Arquivo CSV vazio ou acima do limite permitido (4 MB).",
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const preview = await previewProvasCsvParaAdmin(supabase, rawCsv);
    return { preview };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Não foi possível analisar o CSV enviado.",
    };
  }
}

export async function confirmProvasCsvAction(
  rawCsv: string,
): Promise<ManualCsvActionState> {
  await requireAdmin();
  if (!rawCsv || rawCsv.length > MAX_UPLOAD_CHARS) {
    return {
      error: "Arquivo CSV vazio ou acima do limite permitido (4 MB).",
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const summary = await importarProvasCsvParaAdmin(supabase, rawCsv);

    revalidatePath("/");
    revalidatePath("/importar");
    revalidatePath("/estatisticas");

    return {
      summary,
      success: `Base compartilhada atualizada: ${summary.novos} novas questões e ${summary.atualizaveis} atualizadas.`,
    };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Não foi possível gravar o CSV de provas.",
    };
  }
}
