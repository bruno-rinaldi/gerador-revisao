import { getHojeIso } from "@/lib/date-br";
import type {
  PomodoroGatilhoFim,
  PomodoroSessaoInput,
  PomodoroSessaoItem,
} from "@/lib/pomodoro-historico";
import type { PomodoroModo } from "@/lib/pomodoro";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerDb = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function mapPomodoroRow(row: Record<string, unknown>): PomodoroSessaoItem {
  const modo: PomodoroModo = row.modo === "teoria" ? "teoria" : "questoes";
  const gatilho: PomodoroGatilhoFim =
    row.gatilho_fim === "questao" ? "questao" : "confirmacao_manual";

  return {
    id: String(row.id),
    data_referencia: String(row.data_referencia).slice(0, 10),
    modo,
    minutos_foco: Number(row.minutos_foco ?? 45),
    gatilho_fim: gatilho,
    iniciada_em: String(row.iniciada_em),
    finalizada_em: String(row.finalizada_em),
  };
}

export async function listarSessoesPomodoroUsuario(
  db: ServerDb,
  userId: string,
  limit = 180,
): Promise<PomodoroSessaoItem[]> {
  const { data, error } = await db
    .from("pomodoro_sessoes_usuario")
    .select(
      "id, data_referencia, modo, minutos_foco, gatilho_fim, iniciada_em, finalizada_em",
    )
    .eq("user_id", userId)
    .order("finalizada_em", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Falha ao carregar sessões do Pomodoro: ${error.message}`);
  }

  return (data ?? []).map((r) => mapPomodoroRow(r as Record<string, unknown>));
}

export async function registrarSessaoPomodoroUsuario(
  db: ServerDb,
  userId: string,
  input: PomodoroSessaoInput,
): Promise<PomodoroSessaoItem> {
  const finalizadaDate = new Date(input.finalizadaEm);
  const dataReferencia =
    input.dataReferencia ??
    getHojeIso(
      Number.isFinite(finalizadaDate.getTime()) ? finalizadaDate : new Date(),
    );

  const { data, error } = await db
    .from("pomodoro_sessoes_usuario")
    .upsert(
      {
        user_id: userId,
        data_referencia: dataReferencia,
        modo: input.modo,
        minutos_foco: input.minutosFoco,
        gatilho_fim: input.gatilhoFim,
        iniciada_em: input.iniciadaEm,
        finalizada_em: input.finalizadaEm,
      },
      { onConflict: "user_id,iniciada_em" },
    )
    .select(
      "id, data_referencia, modo, minutos_foco, gatilho_fim, iniciada_em, finalizada_em",
    )
    .single();

  if (error || !data) {
    throw new Error(
      `Falha ao registrar sessão do Pomodoro: ${error?.message ?? "sem retorno"}`,
    );
  }

  return mapPomodoroRow(data as Record<string, unknown>);
}

export async function excluirSessaoPomodoroUsuario(
  db: ServerDb,
  userId: string,
  sessaoId: string,
): Promise<void> {
  const { error } = await db
    .from("pomodoro_sessoes_usuario")
    .delete()
    .eq("id", sessaoId)
    .eq("user_id", userId);

  if (error) {
    throw new Error(`Falha ao excluir sessão do Pomodoro: ${error.message}`);
  }
}
