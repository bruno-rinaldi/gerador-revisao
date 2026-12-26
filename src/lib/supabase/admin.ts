import { createClient } from "@supabase/supabase-js";
import { getAdminEnv } from "@/lib/env";

/**
 * Cliente administrativo server-only (service_role).
 * Usar APENAS em rotas/actions de Admin após validar `requireAdmin()`.
 */
export function createSupabaseAdminClient() {
  const { supabaseUrl, supabaseServiceRoleKey } = getAdminEnv();

  return createClient(supabaseUrl, supabaseServiceRoleKey, {
    db: { schema: "gerador_revisao" },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
