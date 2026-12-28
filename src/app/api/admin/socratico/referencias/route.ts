import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { podeUsarPromptSocratico } from "@/lib/prompt-socratico";
import { buscarReferenciasPubMed } from "@/lib/pubmed-referencias";

export const dynamic = "force-dynamic";

const refsSchema = z.object({
  subtemaNome: z.string().trim().min(1).max(200),
  temaCentral: z.string().max(180).nullable().optional(),
  pilaresPreTeste: z.array(z.string().max(160)).max(10).optional(),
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

  const parsed = refsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Parâmetros inválidos." },
      { status: 400 },
    );
  }

  try {
    const referencias = await buscarReferenciasPubMed(parsed.data);
    return NextResponse.json({ ok: true, referencias }, { status: 200 });
  } catch {
    return NextResponse.json({ ok: true, referencias: [] }, { status: 200 });
  }
}
