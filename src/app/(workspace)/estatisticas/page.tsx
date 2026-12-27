import { EstatisticasDashboard } from "@/components/estatisticas-dashboard";
import { requireUser } from "@/lib/auth";
import { carregarEstatisticasUsuario } from "@/lib/estatisticas-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function EstatisticasPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const data = await carregarEstatisticasUsuario(supabase, user.id);

  return <EstatisticasDashboard data={data} />;
}
