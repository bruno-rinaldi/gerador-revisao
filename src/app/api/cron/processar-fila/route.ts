import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import {
  processarFilasPendentesTodosUsuarios,
  validarAutorizacaoCron,
} from "@/lib/fila-ingestao-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Rota de rede de segurança acionada pelo Vercel Cron (`vercel.json`).
 * Consolida quaisquer lotes que tenham permanecido `pendente` em `fila_ingestao_usuario`,
 * mantendo estrito isolamento por `user_id`.
 */
export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { ok: false, error: "Supabase não configurado no servidor." },
      { status: 503 },
    );
  }

  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET não configurado." },
      { status: 503 },
    );
  }

  if (!validarAutorizacaoCron(request.headers.get("authorization"), cronSecret)) {
    return NextResponse.json(
      { ok: false, error: "Não autorizado." },
      { status: 401 },
    );
  }

  try {
    const adminClient = createSupabaseAdminClient();
    const resumo = await processarFilasPendentesTodosUsuarios(adminClient);
    return NextResponse.json({ ok: true, resumo }, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao processar filas no Cron.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
