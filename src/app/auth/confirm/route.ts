import { NextResponse, type NextRequest } from "next/server";
import { confirmParamsSchema } from "@/lib/auth-rules";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Confirma links de convite e redefinição de senha no servidor Next.js,
 * gravando sessão HttpOnly no domínio do app sem expor a URL do Supabase.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(new URL("/login?erro=config", request.url));
  }

  const supabase = await createSupabaseServerClient();

  // Compatibilidade com fluxo PKCE padrão do Supabase Free Tier (?code=...)
  const code = url.searchParams.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(
        new URL("/login?erro=link_expirado", request.url),
      );
    }
    return NextResponse.redirect(new URL("/definir-senha", request.url));
  }

  const parsed = confirmParamsSchema.safeParse({
    token_hash: url.searchParams.get("token_hash") ?? "",
    type: url.searchParams.get("type") ?? "",
  });

  if (!parsed.success) {
    return NextResponse.redirect(
      new URL("/login?erro=link_invalido", request.url),
    );
  }

  const { error } = await supabase.auth.verifyOtp({
    token_hash: parsed.data.token_hash,
    type: parsed.data.type,
  });

  if (error) {
    return NextResponse.redirect(
      new URL("/login?erro=link_expirado", request.url),
    );
  }

  return NextResponse.redirect(new URL("/definir-senha", request.url));
}
