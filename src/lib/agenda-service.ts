import { z } from "zod";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  avaliarPrioridadeSubtema,
  calcularDesempenhoEfetivo,
  calcularIncidenciaPonderada,
  ordenarAgendaBase,
  sugerirDivisaoRevisao,
  type ModoTrilha,
  type ProvaAlvoConfig,
  type TentativaAlgoritmo,
} from "@/lib/algoritmo";
import {
  carregarCatalogoBanco,
  type CatalogoDbRow,
} from "@/lib/catalogo-service";
import {
  addDaysIso,
  diffDaysIso,
  extrairMinutosDia,
  getHojeIso,
  type ConfigEstudoHoje,
  type ProgressoSubtemaRow,
  type RespostaHojeRow,
} from "@/lib/hoje-service";
import { limparNumeralTemaCentral } from "@/lib/parsers/catalogo-trilha";
import type { Dificuldade, MotivoResposta } from "@/lib/parsers/respostas-json";

type ServerDb = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export const provaAlvoSchema = z.object({
  instituicao: z.string().trim().min(1, "Informe a instituição.").max(80),
  peso: z.number().int().min(1).max(5),
  dataProva: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
});

export const configEstudoInputSchema = z.object({
  modo_trilha: z.enum(["hibrido", "incidencia", "trilha"]),
  pct_revisao: z.number().int().min(20).max(85).nullable(),
  provas_alvo: z.array(provaAlvoSchema).max(12),
  agenda_fixa: z.record(z.string(), z.number().int().min(0).max(720)),
  cadernos_ignorados: z.array(z.string().trim().min(1).max(100)).max(30),
});

export type ConfigEstudoInput = z.infer<typeof configEstudoInputSchema>;

export interface BlocoAgendaDia {
  subtemaId: string;
  subtemaSlug: string;
  subtemaNome: string;
  temaCentral: string;
  grandeArea: string;
  tipo: "revisao" | "estudo_novo";
  minutos: number;
  score: number | null;
  justificativa: string;
}

export interface DiaProjecaoAgenda {
  dataIso: string;
  diaSemanaLabel: string;
  minutosDisponiveis: number;
  blocos: BlocoAgendaDia[];
}

export interface PainelAgendaData {
  config: ConfigEstudoHoje & { cadernosIgnorados: string[] };
  sugestaoDivisao: {
    pctRevisao: number;
    pctNovo: number;
    justificativa: string;
  };
  horasSemanais: number;
  bancasDisponiveis: string[];
  dias28: DiaProjecaoAgenda[];
}

const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const DEFAULT_AGENDA_FIXA: Record<string, number> = {
  dom: 60,
  seg: 120,
  ter: 120,
  qua: 120,
  qui: 120,
  sex: 120,
  sab: 180,
};

function labelDiaSemana(iso: string): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  return WEEKDAY_LABELS[dt.getUTCDay()] ?? "";
}

/**
 * Projeta a janela adaptativa de 28 dias à frente respeitando a Agenda Fixa (sem bola de neve).
 */
export function gerarProjecao28Dias(params: {
  inicioIso: string;
  catalogo: readonly CatalogoDbRow[];
  respostas: RespostaHojeRow[];
  progressoPorSubtemaId: Map<string, ProgressoSubtemaRow>;
  provasQuestoes: Array<{ instituicao: string; subtemaId: string | null }>;
  config: ConfigEstudoHoje;
}): DiaProjecaoAgenda[] {
  const ativos = params.catalogo.filter((c) => c.ativo);
  const byId = new Map(ativos.map((c) => [c.id, c]));

  const tentativasPorSub = new Map<string, TentativaAlgoritmo[]>();
  for (const r of params.respostas) {
    if (!r.subtema_id || !byId.has(r.subtema_id)) continue;
    const list = tentativasPorSub.get(r.subtema_id) ?? [];
    list.push({
      data: r.data_resposta,
      acertou: r.acertou,
      motivo: r.motivo,
      dificuldade: r.dificuldade,
    });
    tentativasPorSub.set(r.subtema_id, list);
  }

  const incidenciaMap = calcularIncidenciaPonderada(
    params.provasQuestoes.map((q) => ({
      instituicao: q.instituicao,
      subtemaSlug: q.subtemaId ? (byId.get(q.subtemaId)?.slug ?? null) : null,
    })),
    params.config.provasAlvo,
  );

  // Fila de revisões elegíveis (ordenadas por score)
  const estudadosIds = new Set<string>([
    ...tentativasPorSub.keys(),
    ...[...params.progressoPorSubtemaId.values()]
      .filter((p) => p.status !== "nao_iniciado")
      .map((p) => p.subtema_id),
  ]);

  const filaRevisoes = [...estudadosIds]
    .map((subId) => {
      const sub = byId.get(subId);
      if (!sub) return null;
      const tentativas = tentativasPorSub.get(subId) ?? [];
      const prog = params.progressoPorSubtemaId.get(subId);
      const ultima = [
        tentativas.map((t) => t.data).sort().at(-1) ?? null,
        prog?.ultima_revisao_em ?? null,
      ]
        .filter((d): d is string => Boolean(d))
        .sort()
        .at(-1);

      const aval = avaliarPrioridadeSubtema({
        subtemaSlug: sub.slug,
        subtemaNome: sub.subtema,
        dEff: calcularDesempenhoEfetivo(tentativas),
        totalQuestoes: tentativas.length,
        incidenciaUser: incidenciaMap.get(sub.slug) ?? 0.5,
        diasSemVer: ultima ? diffDaysIso(ultima, params.inicioIso) : 7,
        ciclosBons: prog?.ciclos_revisao_bons ?? 0,
      });
      return aval.estado === "elegivel" ? { sub, aval } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.aval.score - a.aval.score);

  // Fila de estudos novos (Frente A)
  const novosOrdenados = ordenarAgendaBase(
    ativos.filter((c) => !estudadosIds.has(c.id)),
    incidenciaMap,
    params.config.modoTrilha,
  );

  let revIdx = 0;
  let novoIdx = 0;
  const pctRev = (params.config.pctRevisao ?? 50) / 100;
  const blocoMin = 30;
  const dias: DiaProjecaoAgenda[] = [];

  for (let offset = 0; offset < 28; offset++) {
    const dataIso = addDaysIso(params.inicioIso, offset);
    const minutosDisponiveis = extrairMinutosDia(
      params.config.agendaFixa,
      dataIso,
    );
    const totalBlocos = Math.floor(minutosDisponiveis / blocoMin);
    const blocos: BlocoAgendaDia[] = [];

    if (totalBlocos > 0) {
      const restantesRev = filaRevisoes.length - revIdx;
      const qtdRev = Math.min(restantesRev, Math.round(totalBlocos * pctRev));
      const qtdNovo = totalBlocos - qtdRev;

      for (let i = 0; i < qtdRev; i++) {
        const entry = filaRevisoes[revIdx++];
        if (!entry) break;
        blocos.push({
          subtemaId: entry.sub.id,
          subtemaSlug: entry.sub.slug,
          subtemaNome: entry.sub.subtema,
          temaCentral: limparNumeralTemaCentral(entry.sub.bloco_tema),
          grandeArea: entry.sub.grande_area,
          tipo: "revisao",
          minutos: blocoMin,
          score: entry.aval.score,
          justificativa: entry.aval.justificativa,
        });
      }

      for (let i = 0; i < qtdNovo; i++) {
        const novo = novosOrdenados[novoIdx++];
        if (!novo) break;
        const sub = ativos.find((a) => a.slug === novo.slug);
        if (!sub) continue;
        blocos.push({
          subtemaId: sub.id,
          subtemaSlug: sub.slug,
          subtemaNome: sub.subtema,
          temaCentral: limparNumeralTemaCentral(sub.bloco_tema),
          grandeArea: sub.grande_area,
          tipo: "estudo_novo",
          minutos: blocoMin,
          score: null,
          justificativa: `Estudo novo · Nível ${sub.nivel_complexidade}`,
        });
      }
    }

    dias.push({
      dataIso,
      diaSemanaLabel: labelDiaSemana(dataIso),
      minutosDisponiveis,
      blocos,
    });
  }

  return dias;
}

function escapeIcsText(texto: string): string {
  return texto
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Gera um arquivo `.ICS` (RFC 5545) compatível com Google Calendar, Apple Calendar e Outlook.
 */
export function gerarCalendarioIcs(dias: DiaProjecaoAgenda[]): string {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Gerador de Revisao//Agenda Adaptativa 28d//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];

  for (const dia of dias) {
    const ymd = dia.dataIso.replace(/-/g, "");
    const nextYmd = addDaysIso(dia.dataIso, 1).replace(/-/g, "");

    dia.blocos.forEach((bloco, idx) => {
      const prefixo = bloco.tipo === "revisao" ? "[Revisão]" : "[Novo]";
      const summary = `${prefixo} ${bloco.subtemaNome} (${bloco.grandeArea.toUpperCase()})`;
      const desc = `${bloco.temaCentral} · ${bloco.justificativa} · ${bloco.minutos} min`;

      lines.push("BEGIN:VEVENT");
      lines.push(`UID:${ymd}-${idx}-${bloco.subtemaSlug}@gerador-revisao`);
      lines.push(`DTSTAMP:${stamp}`);
      lines.push(`DTSTART;VALUE=DATE:${ymd}`);
      lines.push(`DTEND;VALUE=DATE:${nextYmd}`);
      lines.push(`SUMMARY:${escapeIcsText(summary)}`);
      lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
      lines.push("END:VEVENT");
    });
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export async function carregarPainelAgenda(
  db: ServerDb,
  userId: string,
  inicioIso = getHojeIso(),
): Promise<PainelAgendaData> {
  const [
    catalogo,
    { data: configRow },
    { data: respostasRows },
    { data: progressoRows },
    { data: provasRows },
  ] = await Promise.all([
    carregarCatalogoBanco(db),
    db
      .from("config_estudo_usuario")
      .select(
        "provas_alvo, modo_trilha, pct_revisao, agenda_fixa, cadernos_ignorados",
      )
      .eq("user_id", userId)
      .maybeSingle(),
    db
      .from("respostas_usuario")
      .select(
        "id_questao, data_resposta, acertou, motivo, dificuldade, subtema_id, grande_area, especialidade, tema_central, tema",
      )
      .eq("user_id", userId)
      .order("data_resposta", { ascending: false })
      .limit(5000),
    db
      .from("progresso_subtema_usuario")
      .select("subtema_id, status, ciclos_revisao_bons, ultima_revisao_em")
      .eq("user_id", userId),
    db.from("provas_questoes").select("instituicao, subtema_id").limit(10000),
  ]);

  const agendaFixaRaw =
    configRow?.agenda_fixa &&
    typeof configRow.agenda_fixa === "object" &&
    Object.keys(configRow.agenda_fixa as object).length > 0
      ? (configRow.agenda_fixa as Record<string, number>)
      : DEFAULT_AGENDA_FIXA;

  const provasAlvo: ProvaAlvoConfig[] = Array.isArray(configRow?.provas_alvo)
    ? (configRow.provas_alvo as ProvaAlvoConfig[])
    : [];

  const cadernosIgnorados: string[] = Array.isArray(
    configRow?.cadernos_ignorados,
  )
    ? (configRow.cadernos_ignorados as string[])
    : ["mel"];

  const config: ConfigEstudoHoje & { cadernosIgnorados: string[] } = {
    provasAlvo,
    modoTrilha: (configRow?.modo_trilha ?? "hibrido") as ModoTrilha,
    pctRevisao:
      typeof configRow?.pct_revisao === "number" ? configRow.pct_revisao : null,
    agendaFixa: agendaFixaRaw,
    cadernosIgnorados,
  };

  const respostas: RespostaHojeRow[] = (respostasRows ?? []).map((r) => ({
    id_questao: String(r.id_questao),
    data_resposta: String(r.data_resposta),
    acertou: Boolean(r.acertou),
    motivo: r.motivo as MotivoResposta,
    dificuldade: (r.dificuldade ?? "desconhecida") as Dificuldade,
    subtema_id: r.subtema_id ? String(r.subtema_id) : null,
    grande_area: String(r.grande_area),
    especialidade: String(r.especialidade),
    tema_central: String(r.tema_central),
    tema: String(r.tema),
  }));

  const progressoMap = new Map<string, ProgressoSubtemaRow>();
  for (const p of progressoRows ?? []) {
    progressoMap.set(String(p.subtema_id), {
      subtema_id: String(p.subtema_id),
      status: p.status as ProgressoSubtemaRow["status"],
      ciclos_revisao_bons: Number(p.ciclos_revisao_bons ?? 0),
      ultima_revisao_em: p.ultima_revisao_em
        ? String(p.ultima_revisao_em)
        : null,
    });
  }

  const totalMinSemana = Object.values(agendaFixaRaw).reduce(
    (acc, v) => acc + (Number.isFinite(v) ? v : 0),
    0,
  );
  const horasSemanais = Number((totalMinSemana / 60).toFixed(1));

  const datasProvas = provasAlvo
    .map((p) => p.dataProva)
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d)))
    .sort();
  const proxima = datasProvas.find((d) => d >= inicioIso);
  const mesesAteProva = proxima
    ? Number((diffDaysIso(inicioIso, proxima) / 30).toFixed(1))
    : null;

  const taxaAcerto =
    respostas.length > 0
      ? respostas.filter((r) => r.acertou).length / respostas.length
      : null;

  const sugestaoDivisao = sugerirDivisaoRevisao(
    mesesAteProva,
    taxaAcerto,
    horasSemanais,
  );

  const provasQuestoes = (provasRows ?? []).map((p) => ({
    instituicao: String(p.instituicao),
    subtemaId: p.subtema_id ? String(p.subtema_id) : null,
  }));

  const bancasDisponiveis = [
    ...new Set(provasQuestoes.map((p) => p.instituicao.trim()).filter(Boolean)),
  ].sort();

  const dias28 = gerarProjecao28Dias({
    inicioIso,
    catalogo,
    respostas,
    progressoPorSubtemaId: progressoMap,
    provasQuestoes,
    config: {
      ...config,
      pctRevisao: config.pctRevisao ?? sugestaoDivisao.pctRevisao,
    },
  });

  return {
    config,
    sugestaoDivisao,
    horasSemanais,
    bancasDisponiveis,
    dias28,
  };
}

export async function salvarConfigEstudoUsuario(
  db: ServerDb,
  userId: string,
  input: ConfigEstudoInput,
): Promise<void> {
  const provasLimpos = input.provas_alvo.map((p) => ({
    instituicao: p.instituicao.trim(),
    peso: p.peso,
    ...(p.dataProva ? { dataProva: p.dataProva } : {}),
  }));

  const { error } = await db.from("config_estudo_usuario").upsert(
    {
      user_id: userId,
      modo_trilha: input.modo_trilha,
      pct_revisao: input.pct_revisao,
      provas_alvo: provasLimpos,
      agenda_fixa: input.agenda_fixa,
      cadernos_ignorados: input.cadernos_ignorados,
    },
    { onConflict: "user_id" },
  );

  if (error) {
    throw new Error(`Falha ao salvar configuração de agenda: ${error.message}`);
  }
}
