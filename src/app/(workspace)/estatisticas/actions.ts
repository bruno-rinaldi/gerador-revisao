"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import {
  registrarSnapshotEvolucaoUsuario,
  salvarNotaCorteCustomUsuario,
} from "@/lib/estatisticas-service";
import {
  ESPECIALIDADES_ACESSO_DIRETO,
  type EspecialidadeAcessoDireto,
  type NotasCorteCustomMap,
} from "@/lib/notas-corte-bancas";
import { excluirSessaoPomodoroUsuario } from "@/lib/pomodoro-historico-service";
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

const notaCorteCustomSchema = z.object({
  banca: z.string().trim().min(1, "Banca inválida.").max(80),
  especialidade: z.enum(ESPECIALIDADES_ACESSO_DIRETO),
  restaurar: z.boolean().optional(),
  primeiraFasePct: z.number().min(0).max(100).optional(),
  notaFinalPct: z.number().min(0).max(100).nullable().optional(),
  observacao: z.string().trim().max(140).optional(),
});

export async function salvarNotaCorteCustomAction(input: {
  banca: string;
  especialidade: EspecialidadeAcessoDireto;
  restaurar?: boolean;
  primeiraFasePct?: number;
  notaFinalPct?: number | null;
  observacao?: string;
}): Promise<{
  ok: boolean;
  message: string;
  notasCorteCustom?: NotasCorteCustomMap;
}> {
  const user = await requireUser();
  const parsed = notaCorteCustomSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Dados de nota de corte inválidos.",
    };
  }

  const d = parsed.data;
  if (!d.restaurar && typeof d.primeiraFasePct !== "number") {
    return {
      ok: false,
      message: "Informe a nota de corte da 1ª fase (0 a 100%).",
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const notasCorteCustom = await salvarNotaCorteCustomUsuario(
      supabase,
      user.id,
      {
        banca: d.banca,
        especialidade: d.especialidade,
        entry: d.restaurar
          ? null
          : {
              primeiraFasePct: d.primeiraFasePct!,
              notaFinalPct: d.notaFinalPct ?? null,
              observacao: d.observacao,
            },
      },
    );
    revalidatePath("/estatisticas");
    return {
      ok: true,
      message: d.restaurar
        ? `Corte padrão restaurado para ${d.banca} (${d.especialidade}).`
        : `Corte salvo para ${d.banca} (${d.especialidade}).`,
      notasCorteCustom,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : "Não foi possível salvar a nota de corte agora.",
    };
  }
}

export async function excluirSessaoPomodoroAction(
  sessaoId: string,
): Promise<{ ok: boolean; message: string }> {
  const user = await requireUser();
  if (!sessaoId || typeof sessaoId !== "string") {
    return { ok: false, message: "ID de sessão inválido." };
  }

  try {
    const supabase = await createSupabaseServerClient();
    await excluirSessaoPomodoroUsuario(supabase, user.id, sessaoId);
    revalidatePath("/estatisticas");
    return { ok: true, message: "Sessão removida." };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : "Não foi possível excluir a sessão agora.",
    };
  }
}
