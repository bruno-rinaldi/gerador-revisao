import { NextResponse } from "next/server";
import { z } from "zod";
import type { ProvaAlvoConfig } from "@/lib/algoritmo";
import { getCurrentUser } from "@/lib/auth";
import { isProvaRPlus } from "@/lib/lista-bloco-sugestao";
import {
  gerarSimuladoSugerido,
  type QuestaoPoolSimulado,
} from "@/lib/simulado-generator";
import { fetchAllSupabaseRows } from "@/lib/supabase/pagination";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const gerarSchema = z.object({
  modo: z.enum(["balizamento", "bimestral"]),
  quantidade: z.number().int().min(10).max(150).default(100),
  apenasIneditas: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON inválido." }, { status: 400 });
  }

  const parsed = gerarSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Parâmetros inválidos." },
      { status: 400 },
    );
  }

  try {
    const db = await createSupabaseServerClient();

    const [provasRows, respostasRows, { data: progressoRows }, { data: configRow }] =
      await Promise.all([
        fetchAllSupabaseRows((from, to) =>
          db
            .from("provas_questoes")
            .select(
              "id_questao, instituicao, ano, modalidade, grande_area, subtema_id, anulada",
              {
                count: "exact",
              },
            )
            .order("id", { ascending: true })
            .range(from, to),
        ),
        fetchAllSupabaseRows((from, to) =>
          db
            .from("respostas_usuario")
            .select("id_questao, acertou, motivo, subtema_id", { count: "exact" })
            .eq("user_id", user.id)
            .order("id", { ascending: true })
            .range(from, to),
        ),
        db
          .from("progresso_subtema_usuario")
          .select("subtema_id, status")
          .eq("user_id", user.id),
        db
          .from("config_estudo_usuario")
          .select("provas_alvo")
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

    const poolQuestoes: QuestaoPoolSimulado[] = (provasRows ?? [])
      .filter(
        (r) =>
          !isProvaRPlus(
            r.modalidade ? String(r.modalidade) : null,
            String(r.instituicao),
          ),
      )
      .map((r) => ({
        id_questao: r.id_questao ? String(r.id_questao) : null,
        instituicao: String(r.instituicao),
        ano: Number(r.ano),
        grande_area: r.grande_area ? String(r.grande_area) : null,
        subtema_id: r.subtema_id ? String(r.subtema_id) : null,
        anulada: Boolean(r.anulada),
      }));

    const subtemasEstudadosIds = new Set<string>();
    const questoesRespondidasIds = new Set<string>();
    const questoesErradasIds = new Set<string>();

    for (const r of respostasRows ?? []) {
      const qid = String(r.id_questao);
      questoesRespondidasIds.add(qid);
      if (!Boolean(r.acertou) || r.motivo === "chute") {
        questoesErradasIds.add(qid);
      }
      if (r.subtema_id) subtemasEstudadosIds.add(String(r.subtema_id));
    }

    for (const p of progressoRows ?? []) {
      if (p.subtema_id && p.status !== "nao_iniciado") {
        subtemasEstudadosIds.add(String(p.subtema_id));
      }
    }

    const provasAlvo: ProvaAlvoConfig[] = Array.isArray(configRow?.provas_alvo)
      ? (configRow.provas_alvo as ProvaAlvoConfig[])
      : [];

    const resultado = gerarSimuladoSugerido({
      modo: parsed.data.modo,
      quantidade: parsed.data.quantidade,
      apenasIneditas: parsed.data.apenasIneditas,
      provasAlvo,
      poolQuestoes,
      subtemasEstudadosIds,
      questoesRespondidasIds,
      questoesErradasIds,
    });

    return NextResponse.json(resultado, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Falha ao gerar simulado: ${err.message}`
            : "Erro inesperado ao gerar simulado.",
      },
      { status: 500 },
    );
  }
}
