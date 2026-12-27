import { CollectorTokenCard } from "@/components/collector-token-card";
import { ModulePlaceholder } from "@/components/module-placeholder";
import { requireUser } from "@/lib/auth";
import { getServerEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function ImportarPage() {
  const user = await requireUser();
  const { appUrl } = getServerEnv();
  const supabase = await createSupabaseServerClient();

  const { data: perfil } = await supabase
    .from("perfis")
    .select("collector_token_hash, collector_token_updated_at")
    .eq("user_id", user.id)
    .maybeSingle();

  const endpointUrl = `${appUrl}/api/coletor/respostas`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-medium text-[#202124]">
          Central de Importação
        </h1>
        <p className="mt-1 text-sm text-[#5f6368]">
          Conecte o coletor automático para envio em tempo real ou importe
          arquivos manualmente.
        </p>
      </div>

      <CollectorTokenCard
        endpointUrl={endpointUrl}
        hasActiveToken={Boolean(perfil?.collector_token_hash)}
        updatedAt={
          perfil?.collector_token_updated_at
            ? String(perfil.collector_token_updated_at)
            : null
        }
      />

      <ModulePlaceholder
        title="Upload Manual de Arquivos"
        description={
          user.role === "admin"
            ? "Upload com prévia para JSON individual de backup (SPEC-005) e CSV compartilhado de provas antigas (SPEC-006)."
            : "Upload com prévia para JSON individual de backup (SPEC-005)."
        }
        stage="Estágio 5"
      />
    </div>
  );
}
