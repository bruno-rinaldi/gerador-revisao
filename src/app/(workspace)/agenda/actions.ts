"use server";

import { revalidatePath } from "next/cache";
import {
  configEstudoInputSchema,
  salvarConfigEstudoUsuario,
  type ConfigEstudoInput,
} from "@/lib/agenda-service";
import { requireUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function salvarConfigAgendaAction(
  payload: ConfigEstudoInput,
): Promise<{ ok: boolean; error?: string; success?: string }> {
  const user = await requireUser();
  const parsed = configEstudoInputSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Dados inválidos na configuração.",
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    await salvarConfigEstudoUsuario(supabase, user.id, parsed.data);

    revalidatePath("/");
    revalidatePath("/agenda");
    revalidatePath("/importar");

    return {
      ok: true,
      success:
        "Configurações salvas! Sua fila de Hoje e a projeção de 28 dias já foram recalculadas.",
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Não foi possível salvar suas configurações.",
    };
  }
}
