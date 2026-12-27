"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { registrarSnapshotEvolucaoUsuario } from "@/lib/estatisticas-service";
import {
  criarSimuladoUsuario,
  excluirSimuladoUsuario,
  validarSimuladoInput,
  type SimuladoInput,
  type SimuladoUsuarioItem,
} from "@/lib/simulados-service";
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

export async function criarSimuladoAction(
  input: SimuladoInput,
): Promise<{ ok: boolean; message: string; simulado?: SimuladoUsuarioItem }> {
  const user = await requireUser();
  const validacao = validarSimuladoInput(input);
  if (!validacao.ok) {
    return { ok: false, message: validacao.error };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const simulado = await criarSimuladoUsuario(
      supabase,
      user.id,
      validacao.data,
    );
    revalidatePath("/estatisticas");
    revalidatePath("/");
    return {
      ok: true,
      message: `Simulado ${simulado.banca}${simulado.ano ? ` ${simulado.ano}` : ""} registrado (${simulado.nota_pct.toFixed(1)}%).`,
      simulado,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o simulado agora.",
    };
  }
}

export async function excluirSimuladoAction(
  simuladoId: string,
): Promise<{ ok: boolean; message: string }> {
  const user = await requireUser();
  if (!simuladoId || typeof simuladoId !== "string") {
    return { ok: false, message: "ID de simulado inválido." };
  }

  try {
    const supabase = await createSupabaseServerClient();
    await excluirSimuladoUsuario(supabase, user.id, simuladoId);
    revalidatePath("/estatisticas");
    revalidatePath("/");
    return { ok: true, message: "Simulado removido." };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : "Não foi possível excluir o simulado agora.",
    };
  }
}
