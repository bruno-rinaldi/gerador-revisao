import { RegrasBolsoBoard } from "@/components/regras-bolso-board";
import { requireUser } from "@/lib/auth";
import {
  AREAS_REGRAS_BOLSO,
  parsearPrefillNovaRegra,
} from "@/lib/regras-cloze";
import { listarRegrasUsuario } from "@/lib/regras-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type RegrasSearchParams = {
  ativo?: string;
  area?: string;
  nova?: string;
  titulo?: string;
  subtemaId?: string;
  motivo?: string;
};

interface RegrasPageProps {
  searchParams?: Promise<RegrasSearchParams>;
}

export default async function RegrasPage({ searchParams }: RegrasPageProps) {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [regras, params] = await Promise.all([
    listarRegrasUsuario(supabase, user.id),
    searchParams ?? Promise.resolve<RegrasSearchParams>({}),
  ]);

  const prefillInicial = parsearPrefillNovaRegra(params);
  const modoAtivoInicial = !prefillInicial && params.ativo === "1";
  const areaParam = params.area?.trim() ?? "";
  const areaInicial =
    !prefillInicial &&
    (AREAS_REGRAS_BOLSO as readonly string[]).includes(areaParam)
      ? areaParam
      : "Todas";

  return (
    <RegrasBolsoBoard
      regrasIniciais={regras}
      modoAtivoInicial={modoAtivoInicial}
      areaInicial={areaInicial}
      prefillInicial={prefillInicial}
    />
  );
}
