import { EstatisticasDashboard } from "@/components/estatisticas-dashboard";
import { requireUser } from "@/lib/auth";
import { getHojeIso } from "@/lib/date-br";
import { carregarAnaliseDesempenhoUsuario } from "@/lib/estatisticas-service";
import { listarSessoesPomodoroUsuario } from "@/lib/pomodoro-historico-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function EstatisticasPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [data, pomodoroSessoes] = await Promise.all([
    carregarAnaliseDesempenhoUsuario(supabase, user.id),
    listarSessoesPomodoroUsuario(supabase, user.id).catch(() => []),
  ]);

  return (
    <EstatisticasDashboard
      data={data}
      pomodoroSessoes={pomodoroSessoes}
      hojeIso={getHojeIso()}
    />
  );
}
