import { AgendaWorkspace } from "@/components/agenda-workspace";
import { carregarPainelAgenda } from "@/lib/agenda-service";
import { requireUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AgendaPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const painel = await carregarPainelAgenda(supabase, user.id);

  return <AgendaWorkspace painel={painel} />;
}
