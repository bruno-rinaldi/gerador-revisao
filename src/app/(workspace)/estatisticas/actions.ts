"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { registrarSnapshotEvolucaoUsuario } from "@/lib/estatisticas-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function registrarSnapshotHojeAction(): Promise<{
  ok: boolean;
  message: string;
}> {
  const user = await requireUser();
  try {
    const supabase = await createSupabaseServerClient();
    const res = await registrarSnapshotEvolucaoUsuario(supabase, user.id);

    if (!res.saved) {
      return {
        ok: false,
        message:
          res.reason ??
          "Ainda não há questões consolidadas para registrar um snapshot.",
      };
    }

    revalidatePath("/estatisticas");
    return {
      ok: true,
      message: `Snapshot registrado hoje (${res.snapshot?.acerto_geral_pct.toFixed(1)}% de acerto geral).`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : "Não foi possível registrar o snapshot agora.",
    };
  }
}
