import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { gerarResumoFechamentoGemini } from "@/lib/gemini-socratico";
import { podeUsarPromptSocratico } from "@/lib/prompt-socratico";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const resumoSchema = z.object({
  subtemaNome: z.string().trim().min(1).max(200),
  grandeArea: z.string().trim().min(1).max(80),
  mensagens: z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        content: z.string().trim().min(1).max(4000),
      }),
    )
    .min(1)
    .max(24),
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

  const parsed = resumoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Parâmetros inválidos." },
      { status: 400 },
    );
  }

  try {
    const resumo = await gerarResumoFechamentoGemini(parsed.data);
    return NextResponse.json({ ok: true, resumo }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Não foi possível gerar o resumo da sessão.",
      },
      { status: 500 },
    );
  }
}
