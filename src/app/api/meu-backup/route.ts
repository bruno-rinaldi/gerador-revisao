import { NextResponse } from "next/server";
import { getHojeIso } from "@/lib/date-br";
import { fetchAllSupabaseRows } from "@/lib/supabase/pagination";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  gerarCsvRegrasBolsoPessoais,
  gerarCsvRespostasPessoais,
  gerarNomeArquivoBackupPessoal,
  montarBackupPessoalJson,
  normalizarFormatoBackupPessoal,
} from "@/lib/user-backup";

export async function GET(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const url = new URL(request.url);
  const formato = normalizarFormatoBackupPessoal(
    url.searchParams.get("formato"),
  );
  const hojeIso = getHojeIso();
  const fileName = gerarNomeArquivoBackupPessoal({ dataIso: hojeIso, formato });

  try {
    if (formato === "csv_respostas") {
      const respostas = await fetchAllSupabaseRows<Record<string, unknown>>(
        (from, to) =>
          supabase
            .from("respostas_usuario")
            .select(
              "data_resposta, id_questao, acertou, motivo, dificuldade, grande_area, especialidade, tema_central, tema, tema_path, caderno_nome",
              { count: "exact" },
            )
            .eq("user_id", user.id)
            .order("data_resposta", { ascending: false })
            .order("id", { ascending: true })
            .range(from, to),
      );

      const csv = gerarCsvRespostasPessoais(respostas);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    if (formato === "csv_regras") {
      const { data, error } = await supabase
        .from("regras_bolso_usuario")
        .select(
          "updated_at, grande_area, motivo_erro, id_questao, titulo, conteudo",
        )
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(2000);

      if (error) {
        throw new Error(`Falha ao exportar regras de bolso: ${error.message}`);
      }

      const csv = gerarCsvRegrasBolsoPessoais(
        (data ?? []) as Array<Record<string, unknown>>,
      );
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    // Formato JSON completo pessoal (todas as tabelas individuais do usuário via RLS)
    const [respostas, regrasRes, simuladosRes, pomodoroRes, configRes] =
      await Promise.all([
        fetchAllSupabaseRows<Record<string, unknown>>((from, to) =>
          supabase
            .from("respostas_usuario")
            .select(
              "id, data_resposta, id_questao, acertou, motivo, dificuldade, grande_area, especialidade, tema_central, tema, tema_path, caderno_nome, subtema_id, created_at",
              { count: "exact" },
            )
            .eq("user_id", user.id)
            .order("data_resposta", { ascending: false })
            .order("id", { ascending: true })
            .range(from, to),
        ),
        supabase
          .from("regras_bolso_usuario")
          .select(
            "id, titulo, conteudo, grande_area, motivo_erro, subtema_id, id_questao, created_at, updated_at",
          )
          .eq("user_id", user.id)
          .order("updated_at", { ascending: false })
          .limit(2000),
        supabase
          .from("simulados_usuario")
          .select(
            "id, data_realizacao, banca, ano, titulo, total_questoes, total_acertos, nota_pct, tempo_minutos, acertos_por_area, observacoes, created_at",
          )
          .eq("user_id", user.id)
          .order("data_realizacao", { ascending: false })
          .limit(500),
        supabase
          .from("pomodoro_sessoes_usuario")
          .select(
            "id, data_referencia, modo, minutos_foco, gatilho_fim, iniciada_em, finalizada_em",
          )
          .eq("user_id", user.id)
          .order("finalizada_em", { ascending: false })
          .limit(2000),
        supabase
          .from("config_estudo_usuario")
          .select(
            "provas_alvo, agenda_fixa, modo_trilha, divisao_revisao_pct, cadernos_ignorados, minutos_por_bloco, meta_questoes_dia, data_inicio_preparacao, data_limite_materia_nova, descanso_progressivo, notas_corte_custom, updated_at",
          )
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

    if (regrasRes.error) {
      throw new Error(`Falha ao exportar regras: ${regrasRes.error.message}`);
    }

    const payload = montarBackupPessoalJson({
      exportedAtIso: new Date().toISOString(),
      userEmail: user.email ?? "",
      respostas,
      regrasBolso: (regrasRes.data ?? []) as Array<Record<string, unknown>>,
      simulados: !simuladosRes.error
        ? ((simuladosRes.data ?? []) as Array<Record<string, unknown>>)
        : [],
      pomodoroSessoes: !pomodoroRes.error
        ? ((pomodoroRes.data ?? []) as Array<Record<string, unknown>>)
        : [],
      configEstudo: !configRes.error
        ? ((configRes.data as Record<string, unknown> | null) ?? null)
        : null,
    });

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Não foi possível gerar seu backup pessoal agora.",
      },
      { status: 500 },
    );
  }
}
