import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { podeUsarPromptSocratico } from "@/lib/prompt-socratico";
import { criarRegraUsuario } from "@/lib/regras-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const salvarSchema = z.object({
  subtemaId: z.string().uuid().nullable().optional(),
  subtemaSlug: z.string().trim().min(1).max(160),
  subtemaNome: z.string().trim().min(1).max(200),
  grandeArea: z.string().trim().min(1).max(80),
  temaCentral: z.string().max(180).nullable().optional(),
  caminhosErros: z.array(z.string().max(300)).max(12).default([]),
  motivoDominante: z.enum(["nao_sei", "confundi"]).nullable().default(null),
  teveTravamento: z.boolean().default(false),
  turnosRealizados: z.number().int().min(0).max(20).default(1),
  tituloRegra: z.string().trim().max(140).default(""),
  regraDeBolso: z.string().trim().max(3800).default(""),
  resumoPontosCegos: z.string().trim().max(1500).default(""),
  divergenciasBrasilIntl: z.string().trim().max(1500).default(""),
  fontesVerificadas: z
    .array(
      z.object({
        title: z.string().max(240),
        url: z.string().url().max(600),
      }),
    )
    .max(20)
    .default([]),
  mensagens: z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        content: z.string().max(4000),
      }),
    )
    .max(30)
    .default([]),
  salvarEmRegras: z.boolean().default(true),
  salvouLocalMd: z.boolean().default(false),
  idQuestaoReferencia: z.string().max(40).nullable().optional(),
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

  const parsed = salvarSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Dados inválidos." },
      { status: 400 },
    );
  }

  const d = parsed.data;
  const deveCriarRegra =
    d.salvarEmRegras && d.regraDeBolso.trim().length > 0;

  try {
    const db = await createSupabaseServerClient();

    if (deveCriarRegra) {
      await criarRegraUsuario(db, user.id, {
        titulo: d.tituloRegra.trim() || d.subtemaNome.slice(0, 140),
        conteudo: d.regraDeBolso.trim(),
        grande_area: d.grandeArea,
        motivo_erro: d.motivoDominante ?? "nao_sei",
        subtema_id: d.subtemaId ?? null,
        id_questao: d.idQuestaoReferencia ?? null,
      });
    }

    const { data: sessaoRow, error } = await db
      .from("sessoes_socraticas_usuario")
      .insert({
        user_id: user.id,
        subtema_id: d.subtemaId ?? null,
        subtema_slug: d.subtemaSlug,
        subtema_nome: d.subtemaNome,
        grande_area: d.grandeArea,
        tema_central: d.temaCentral ?? null,
        caminhos_erros: d.caminhosErros,
        motivo_dominante: d.motivoDominante,
        teve_travamento: d.teveTravamento,
        turnos_realizados: d.turnosRealizados,
        resumo_pontos_cegos: d.resumoPontosCegos || null,
        regra_de_bolso: d.regraDeBolso || null,
        divergencias_brasil_intl: d.divergenciasBrasilIntl || null,
        fontes_verificadas: d.fontesVerificadas,
        // Modelo híbrido enxuto: quando a transcrição completa foi salva localmente em `.md`,
        // guarda apenas metadados leves no Supabase para preservar o tamanho do backup P01.
        mensagens: d.salvouLocalMd ? [] : d.mensagens.slice(-6),
        salvou_em_regras: deveCriarRegra,
      })
      .select("id")
      .single();

    if (error) {
      throw new Error(`Falha ao arquivar sessão socrática: ${error.message}`);
    }

    revalidatePath("/regras");
    revalidatePath("/");

    return NextResponse.json(
      {
        ok: true,
        sessaoId: String(sessaoRow.id),
        salvouEmRegras: deveCriarRegra,
        message: deveCriarRegra
          ? "Regra de Bolso salva em /regras e sessão arquivada!"
          : "Sessão socrática arquivada no histórico.",
      },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Não foi possível salvar a sessão agora.",
      },
      { status: 500 },
    );
  }
}
