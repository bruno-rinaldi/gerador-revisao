"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "@/lib/auth";
import {
  previewCatalogoAdmin,
  sincronizarCatalogoAdmin,
  type PreviewCatalogoAdminResult,
  type SyncCatalogoAdminSummary,
} from "@/lib/catalogo-service";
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

export interface CatalogoActionState {
  error?: string;
  success?: string;
  preview?: PreviewCatalogoAdminResult;
  summary?: SyncCatalogoAdminSummary;
}

export async function previewCatalogoAction(
  rawContent: string,
): Promise<CatalogoActionState> {
  await requireAdmin();
  if (!rawContent || rawContent.length > MAX_UPLOAD_CHARS) {
    return { error: "Arquivo vazio ou acima do limite permitido (4 MB)." };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const preview = await previewCatalogoAdmin(supabase, rawContent);
    return { preview };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Não foi possível analisar o arquivo do catálogo.",
    };
  }
}

export async function confirmCatalogoAction(
  rawContent: string,
): Promise<CatalogoActionState> {
  await requireAdmin();
  if (!rawContent || rawContent.length > MAX_UPLOAD_CHARS) {
    return { error: "Arquivo vazio ou acima do limite permitido (4 MB)." };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const summary = await sincronizarCatalogoAdmin(supabase, rawContent);

    revalidatePath("/");
    revalidatePath("/importar");
    revalidatePath("/agenda");
    revalidatePath("/estatisticas");

    return {
      summary,
      success: `Catálogo oficial atualizado: ${summary.novos} novos, ${summary.atualizados} atualizados e ${summary.desativados} desativados (histórico preservado).`,
    };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : "Não foi possível sincronizar o catálogo no banco.",
    };
  }
}

export interface ResetHistoryActionState {
  ok: boolean;
  error?: string;
  success?: string;
}

/**
 * Reseta exclusivamente o histórico de estudo do usuário logado (RLS `auth.uid() = user_id`),
 * exigindo confirmação explícita "RESETAR".
 * Preserva base compartilhada de provas, catálogo oficial, agenda, regras de bolso e token do coletor.
 */
export async function resetMyHistoryAction(
  confirmText: string,
): Promise<ResetHistoryActionState> {
  const user = await requireUser();
  if (confirmText.trim().toUpperCase() !== "RESETAR") {
    return {
      ok: false,
      error: 'Digite "RESETAR" para confirmar a limpeza do seu histórico.',
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const tabelas = [
      "respostas_usuario",
      "fila_ingestao_usuario",
      "progresso_subtema_usuario",
      "agenda_itens_usuario",
      "historico_evolucao_usuario",
    ] as const;

    for (const tabela of tabelas) {
      const { error } = await supabase
        .from(tabela)
        .delete()
        .eq("user_id", user.id);
      if (error) {
        throw new Error(`Falha ao limpar ${tabela}: ${error.message}`);
      }
    }

    revalidatePath("/");
    revalidatePath("/areas");
    revalidatePath("/importar");
    revalidatePath("/estatisticas");
    revalidatePath("/agenda");

    return {
      ok: true,
      success:
        "Seu histórico de testes foi zerado com sucesso. Provas, catálogo, agenda e token do coletor foram preservados.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Não foi possível resetar seu histórico.",
    };
  }
}
