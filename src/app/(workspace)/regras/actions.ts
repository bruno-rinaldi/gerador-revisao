"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import {
  atualizarRegraUsuario,
  criarRegraUsuario,
  excluirRegraUsuario,
  regraBolsoSchema,
  type RegraBolsoInput,
} from "@/lib/regras-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function criarRegraAction(
  payload: RegraBolsoInput,
): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const parsed = regraBolsoSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Preencha título e conteúdo.",
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    await criarRegraUsuario(supabase, user.id, parsed.data);
    revalidatePath("/regras");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Erro ao salvar regra de bolso.",
    };
  }
}

export async function atualizarRegraAction(
  id: string,
  payload: RegraBolsoInput,
): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  const parsed = regraBolsoSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados inválidos.",
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    await atualizarRegraUsuario(supabase, user.id, id, parsed.data);
    revalidatePath("/regras");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Erro ao atualizar regra de bolso.",
    };
  }
}

export async function excluirRegraAction(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  try {
    const supabase = await createSupabaseServerClient();
    await excluirRegraUsuario(supabase, user.id, id);
    revalidatePath("/regras");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Erro ao excluir regra de bolso.",
    };
  }
}
