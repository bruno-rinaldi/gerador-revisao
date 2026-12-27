"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import {
  generateCollectorToken,
  hashCollectorToken,
} from "@/lib/collector-token";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface CollectorTokenActionState {
  error?: string;
  success?: string;
  plainToken?: string;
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
