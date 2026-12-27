import { HojeQueueBoard } from "@/components/hoje-queue-board";
import { QueueProcessCard } from "@/components/queue-process-card";
import { requireUser } from "@/lib/auth";
import { obterResumoFilaUsuario } from "@/lib/fila-ingestao-service";
import { carregarPainelHoje } from "@/lib/hoje-service";
import { podeUsarPromptSocratico } from "@/lib/prompt-socratico";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function HojePage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const [resumoFila, painelHoje] = await Promise.all([
    obterResumoFilaUsuario(supabase, user.id),
    carregarPainelHoje(supabase, user.id),
  ]);

  return (
    <div className="space-y-6">
      <QueueProcessCard resumo={resumoFila} />
      <HojeQueueBoard
        resumo={painelHoje}
        userEmail={user.email}
        canUseSocraticPrompt={podeUsarPromptSocratico(user.role)}
      />
    </div>
  );
}
