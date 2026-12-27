import { AreasTreeExplorer } from "@/components/areas-tree-explorer";
import { requireUser } from "@/lib/auth";
import { carregarArvoreAreasUsuario } from "@/lib/areas-view-service";
import { podeUsarPromptSocratico } from "@/lib/prompt-socratico";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AreasPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const payload = await carregarArvoreAreasUsuario(supabase, user.id);

  return (
    <AreasTreeExplorer
      arvore={payload.arvore}
      detalhesPorCaminho={payload.detalhesPorCaminho}
      totalRespostas={payload.totalRespostas}
      canUseSocraticPrompt={podeUsarPromptSocratico(user.role)}
    />
  );
}
