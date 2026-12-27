import { NextResponse, type NextRequest } from "next/server";
import {
  extractBearerToken,
  hashCollectorToken,
} from "@/lib/collector-token";
import { isSupabaseConfigured } from "@/lib/env";
import { importarRespostasParaUsuario } from "@/lib/importar-respostas-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 1_000_000; // 1 MB (muito abaixo do limite de 4,5 MB da Vercel)

/**
 * Endpoint de ingestão direta do Coletor Tampermonkey (ADR-0005 / SPEC-005).
 * - Autentica exclusivamente por Token Pessoal (`Authorization: Bearer gr_...`).
 * - Deriva `user_id` no servidor pelo hash SHA-256 em `gerador_revisao.perfis`
 *   (impossibilita mistura de dados entre múltiplos usuários / múltiplas máquinas).
 * - Processa e grava diretamente em `gerador_revisao.respostas_usuario`.
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { ok: false, error: "Servidor ainda não configurado." },
      { status: 503 },
    );
  }

  const token = extractBearerToken(request.headers.get("authorization"));
  if (!token) {
    return NextResponse.json(
      { ok: false, error: "Token pessoal ausente ou inválido." },
      { status: 401 },
    );
  }

  const rawBody = await request.text();
  if (!rawBody || rawBody.length > MAX_BODY_BYTES) {
    return NextResponse.json(
      { ok: false, error: "Payload vazio ou acima do limite (1 MB)." },
      { status: 400 },
    );
  }

  const adminClient = createSupabaseAdminClient();
  const tokenHash = hashCollectorToken(token);

  const { data: perfil, error: perfilError } = await adminClient
    .from("perfis")
    .select("user_id")
    .eq("collector_token_hash", tokenHash)
    .maybeSingle();

  if (perfilError || !perfil?.user_id) {
    return NextResponse.json(
      { ok: false, error: "Token não autorizado ou revogado." },
      { status: 401 },
    );
  }

  try {
    const summary = await importarRespostasParaUsuario(
      adminClient,
      String(perfil.user_id),
      rawBody,
    );

    return NextResponse.json({ ok: true, ...summary }, { status: 200 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro interno ao processar lote.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
