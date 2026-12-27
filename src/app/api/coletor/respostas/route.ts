import { after, NextResponse, type NextRequest } from "next/server";
import {
  extractBearerToken,
  hashCollectorToken,
} from "@/lib/collector-token";
import { isSupabaseConfigured } from "@/lib/env";
import {
  enfileirarLoteParaUsuario,
  processarFilaDoUsuario,
  validarPayloadParaFila,
} from "@/lib/fila-ingestao-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 1_000_000; // 1 MB (muito abaixo do limite de 4,5 MB da Vercel)

/**
 * Endpoint de coleta em tempo real (ADR-0005 / SPEC-005).
 * - Desenvolvimento: http://localhost:3000/api/coletor/respostas
 * - Produção Vercel: https://gerador-revisao.vercel.app/api/coletor/respostas
 *
 * Autentica exclusivamente por Token Pessoal (`Authorization: Bearer gr_...`),
 * deriva `user_id` pelo hash SHA-256 em `gerador_revisao.perfis` e enfileira
 * o lote na fila individual `fila_ingestao_usuario` (`202 Accepted`).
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

  const check = validarPayloadParaFila(rawBody);
  if (!check.ok) {
    return NextResponse.json(
      { ok: false, error: check.motivo },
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
    const userId = String(perfil.user_id);
    const queued = await enfileirarLoteParaUsuario(
      adminClient,
      userId,
      rawBody,
      "coletor_api",
    );

    // Processa automaticamente a fila deste usuário em segundo plano após responder 202
    // (sem atrasar o Tampermonkey; se falhar, o lote permanece pendente para o Cron diário)
    after(async () => {
      try {
        await processarFilaDoUsuario(adminClient, userId);
      } catch (bgErr) {
        console.error(
          "[coletor/after] Falha transitória ao processar fila automática:",
          bgErr instanceof Error ? bgErr.message : bgErr,
        );
      }
    });

    return NextResponse.json(
      {
        ok: true,
        enfileirado: true,
        processamento: "automatico",
        queue_id: queued.queueId,
        total_itens: queued.totalItens,
      },
      { status: 202 },
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro interno ao enfileirar lote.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
