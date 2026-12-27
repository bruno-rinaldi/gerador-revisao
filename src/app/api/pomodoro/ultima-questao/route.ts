import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Endpoint leve server-only consultado pelo Pomodoro apenas enquanto está em
 * `aguardando_gatilho` (após os 45 min de foco) para detectar a conclusão da
 * 1ª questão enviada pelo Tampermonkey e disparar automaticamente o descanso de 18 min.
 */
export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Não autenticado." },
      { status: 401 },
    );
  }

  const desdeRaw = request.nextUrl.searchParams.get("desde")?.trim();
  if (!desdeRaw || Number.isNaN(Date.parse(desdeRaw))) {
    return NextResponse.json(
      { ok: false, error: "Parâmetro 'desde' (ISO timestamp) inválido." },
      { status: 400 },
    );
  }

  const desdeIso = new Date(desdeRaw).toISOString();

  const [{ data: filaRecente }, { data: respRecente }] = await Promise.all([
    supabase
      .from("fila_ingestao_usuario")
      .select("created_at")
      .eq("user_id", user.id)
      .gt("created_at", desdeIso)
      .order("created_at", { ascending: false })
      .limit(1),
    supabase
      .from("respostas_usuario")
      .select("updated_at")
      .eq("user_id", user.id)
      .gt("updated_at", desdeIso)
      .order("updated_at", { ascending: false })
      .limit(1),
  ]);

  const tsFila = filaRecente?.[0]?.created_at
    ? String(filaRecente[0].created_at)
    : null;
  const tsResp = respRecente?.[0]?.updated_at
    ? String(respRecente[0].updated_at)
    : null;

  const ultimaAtividadeEm = [tsFila, tsResp]
    .filter((x): x is string => Boolean(x))
    .sort()
    .at(-1) ?? null;

  return NextResponse.json(
    {
      ok: true,
      concluiuQuestao: Boolean(ultimaAtividadeEm),
      ultimaAtividadeEm,
    },
    { status: 200 },
  );
}
