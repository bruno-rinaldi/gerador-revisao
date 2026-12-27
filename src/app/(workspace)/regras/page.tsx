import { RegrasBolsoBoard } from "@/components/regras-bolso-board";
import { requireUser } from "@/lib/auth";
import { listarRegrasUsuario } from "@/lib/regras-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function RegrasPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const regras = await listarRegrasUsuario(supabase, user.id);

  return <RegrasBolsoBoard regrasIniciais={regras} />;
}
