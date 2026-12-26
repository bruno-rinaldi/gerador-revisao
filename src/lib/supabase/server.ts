import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getServerEnv } from "@/lib/env";

const isProd = process.env.NODE_ENV === "production";

type CookieToSet = { name: string; value: string; options: CookieOptions };

/**
 * Cliente Supabase 100% server-only conectado ao schema dedicado `gerador_revisao`.
 * Cookies são gravados como HttpOnly para que o navegador nunca acesse o Supabase.
 */
export async function createSupabaseServerClient() {
  const { supabaseUrl, supabaseAnonKey } = getServerEnv();
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    db: { schema: "gerador_revisao" },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
              secure: isProd,
            });
          }
        } catch {
          // Em Server Components somente leitura, o refresh de cookie ocorre no middleware.
        }
      },
    },
  });
}
