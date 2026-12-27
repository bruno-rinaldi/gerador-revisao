"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { concluirBlocoHoje } from "@/lib/hoje-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function concluirBlocoHojeAction(input: {
  subtemaId: string | null;
  tipo: "revisao" | "estudo_novo" | "simulado";
  minutosEstimados: number;
}): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();

  if (input.tipo !== "simulado" && !input.subtemaId) {
    return { ok: false, error: "Subtema inválido." };
  }

  try {
    const supabase = await createSupabaseServerClient();
    await concluirBlocoHoje(supabase, user.id, {
      subtemaId: input.subtemaId,
      tipo: input.tipo,
      minutosEstimados: input.minutosEstimados,
    });

    revalidatePath("/");
    revalidatePath("/agenda");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Não foi possível marcar o bloco como concluído.",
    };
  }
}
