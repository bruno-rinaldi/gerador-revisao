import { NextResponse } from "next/server";
import { carregarPainelAgenda, gerarCalendarioIcs } from "@/lib/agenda-service";
import { getCurrentUser } from "@/lib/auth";
import { getHojeIso } from "@/lib/date-br";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Exporta a projeção adaptativa de 28 dias do usuário autenticado como arquivo `.ics`
 * (RFC 5545) pronto para importar no Google Calendar, Apple Calendar ou Outlook.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const supabase = await createSupabaseServerClient();
  const painel = await carregarPainelAgenda(supabase, user.id);
  const ics = gerarCalendarioIcs(painel.dias28);
  const dateStamp = getHojeIso();

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${dateStamp}_agenda_28d.ics"`,
    },
  });
}
