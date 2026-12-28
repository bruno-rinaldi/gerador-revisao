import { CatalogoTrilhaCard } from "@/components/catalogo-trilha-card";
import { CollectorTokenCard } from "@/components/collector-token-card";
import { ManualImportCards } from "@/components/manual-import-cards";
import { QueueProcessCard } from "@/components/queue-process-card";
import { ResetHistoryCard } from "@/components/reset-history-card";
import { UserBackupCard } from "@/components/user-backup-card";
import { requireUser } from "@/lib/auth";
import { getServerEnv } from "@/lib/env";
import { obterResumoFilaUsuario } from "@/lib/fila-ingestao-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ImportarPage() {
  const user = await requireUser();
  const { appUrl } = getServerEnv();
  const supabase = await createSupabaseServerClient();

  const [
    { data: perfil },
    resumoFila,
    countRespostas,
    countRegras,
    countSimulados,
    countPomodoro,
    countProvas,
    countCatAtivos,
    countCatInativos,
  ] = await Promise.all([
    supabase
      .from("perfis")
      .select("collector_token_hash, collector_token_updated_at")
      .eq("user_id", user.id)
      .maybeSingle(),
    obterResumoFilaUsuario(supabase, user.id),
    supabase
      .from("respostas_usuario")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
    supabase
      .from("regras_bolso_usuario")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
    supabase
      .from("simulados_usuario")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
    supabase
      .from("pomodoro_sessoes_usuario")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
    supabase
      .from("provas_questoes")
      .select("id", { count: "exact", head: true }),
    supabase
      .from("subtemas_catalogo")
      .select("id", { count: "exact", head: true })
      .eq("ativo", true),
    supabase
      .from("subtemas_catalogo")
      .select("id", { count: "exact", head: true })
      .eq("ativo", false),
  ]);

  const endpointUrl = `${appUrl}/api/coletor/respostas`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-medium text-[#202124]">
          Central de Importação
        </h1>
        <p className="mt-1 text-sm text-[#5f6368]">
          Conecte o coletor automático, processe sua fila de respostas, gerencie
          o catálogo da trilha ou importe arquivos manualmente com prévia.
        </p>
      </div>

      <QueueProcessCard resumo={resumoFila} />

      <CollectorTokenCard
        endpointUrl={endpointUrl}
        hasActiveToken={Boolean(perfil?.collector_token_hash)}
        updatedAt={
          perfil?.collector_token_updated_at
            ? String(perfil.collector_token_updated_at)
            : null
        }
      />

      <CatalogoTrilhaCard
        isAdmin={user.role === "admin"}
        ativosCount={countCatAtivos.count ?? 0}
        inativosCount={countCatInativos.count ?? 0}
      />

      <ManualImportCards
        isAdmin={user.role === "admin"}
        totalRespostas={countRespostas.count ?? 0}
        totalProvas={countProvas.count ?? 0}
      />

      <UserBackupCard
        totalRespostas={countRespostas.count ?? 0}
        totalRegras={countRegras.count ?? 0}
        totalSimulados={countSimulados.count ?? 0}
        totalPomodoro={countPomodoro.count ?? 0}
      />

      <ResetHistoryCard totalRespostas={countRespostas.count ?? 0} />
    </div>
  );
}
