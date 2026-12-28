import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import {
  abrirStreamGeminiSocratico,
  extrairDeltaSseGemini,
  type FonteVerificadaSocratica,
} from "@/lib/gemini-socratico";
import { podeUsarPromptSocratico } from "@/lib/prompt-socratico";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const chatSchema = z.object({
  contexto: z.object({
    subtemaId: z.string().nullable().optional(),
    subtemaSlug: z.string().max(140).optional(),
    subtemaNome: z.string().trim().min(1).max(200),
    grandeArea: z.string().trim().min(1).max(80),
    temaCentral: z.string().max(180).nullable().optional(),
    caminhosErros: z.array(z.string().max(300)).max(12).default([]),
    errosIds: z.array(z.string().max(40)).max(20).default([]),
    motivoDominante: z.enum(["nao_sei", "confundi"]).nullable().default(null),
    usarBuscaWeb: z.boolean().default(false),
    modo: z.enum(["vinheta", "feynman", "roteiro_2pl2r"]).default("vinheta"),
    pilaresPreTeste: z.array(z.string().max(180)).max(10).default([]),
    referenciasPubMed: z
      .array(
        z.object({
          pmid: z.string().max(24),
          title: z.string().max(260),
          journal: z.string().max(120),
          year: z.string().max(10),
          url: z.string().url().max(400),
          abstractSnippet: z.string().max(400),
        }),
      )
      .max(6)
      .default([]),
  }),
  mensagens: z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        content: z.string().trim().min(1).max(4000),
      }),
    )
    .min(1)
    .max(20),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (!podeUsarPromptSocratico(user.role)) {
    return NextResponse.json(
      { error: "Recurso exclusivo do administrador." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON inválido." }, { status: 400 });
  }

  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Parâmetros inválidos." },
      { status: 400 },
    );
  }

  try {
    const { response: upstream, groundingFallback } =
      await abrirStreamGeminiSocratico({
        contexto: parsed.data.contexto,
        mensagens: parsed.data.mensagens,
      });

    if (!upstream.ok || !upstream.body) {
      const errText = await upstream.text().catch(() => "");
      return NextResponse.json(
        {
          error: `Erro na API do Gemini (HTTP ${upstream.status}). ${errText.slice(0, 180)}`,
        },
        { status: upstream.status === 429 ? 429 : 502 },
      );
    }

    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const upstreamBody = upstream.body;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const sendEvent = (obj: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
        };

        if (groundingFallback) {
          sendEvent({ type: "meta", groundingFallback: true });
        }

        const reader = upstreamBody.getReader();
        let buffer = "";
        const seenUrls = new Set<string>();
        const allSources: FonteVerificadaSocratica[] = [];

        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            const lines = buffer.split(/\r?\n/);
            buffer = lines.pop() ?? "";

            for (const line of lines) {
              const delta = extrairDeltaSseGemini(line);
              if (delta.text) {
                sendEvent({ type: "delta", text: delta.text });
              }
              if (delta.sources.length > 0) {
                const novas: FonteVerificadaSocratica[] = [];
                for (const s of delta.sources) {
                  if (!seenUrls.has(s.url)) {
                    seenUrls.add(s.url);
                    allSources.push(s);
                    novas.push(s);
                  }
                }
                if (novas.length > 0) {
                  sendEvent({ type: "sources", sources: allSources });
                }
              }
            }
          }

          if (buffer.trim()) {
            const delta = extrairDeltaSseGemini(buffer);
            if (delta.text) sendEvent({ type: "delta", text: delta.text });
          }

          sendEvent({ type: "done" });
          controller.close();
        } catch (err) {
          sendEvent({
            type: "error",
            message:
              err instanceof Error
                ? err.message
                : "Conexão interrompida durante o streaming.",
          });
          controller.close();
        } finally {
          reader.releaseLock();
        }
      },
    });

    return new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Não foi possível conectar à API do Gemini.",
      },
      { status: 500 },
    );
  }
}
