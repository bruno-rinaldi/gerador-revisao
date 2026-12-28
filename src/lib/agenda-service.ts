import { z } from "zod";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  avaliarPrioridadeSubtema,
  calcularDesempenhoEfetivo,
  calcularEstadoFsrs,
  calcularIncidenciaPonderada,
  calcularRegimeDescansoTerco,
  ordenarAgendaBase,
  sugerirDivisaoRevisao,
  type ModoTrilha,
  type ProvaAlvoConfig,
  type RegimeDescansoTerco,
  type TentativaAlgoritmo,
} from "@/lib/algoritmo";
import {
  carregarCatalogoBanco,
  vincularSubtemaEstrito,
  type CatalogoDbRow,
} from "@/lib/catalogo-service";
import {
  addDaysIso,
  diffDaysIso,
  getHojeIso,
  type ConfigEstudoHoje,
  type ProgressoSubtemaRow,
  type RespostaHojeRow,
} from "@/lib/hoje-service";
import {
  DEFAULT_AGENDA_FIXA,
  montarProjecao28DiasDeBase,
  type BaseProjecao28Dias,
  type DiaProjecaoAgenda,
  type EstudoNovoProjetavelItem,
  type RevisaoProjetavelItem,
} from "@/lib/agenda-projection";
import { isProvaRPlus } from "@/lib/lista-bloco-sugestao";
import { limparNumeralTemaCentral } from "@/lib/parsers/catalogo-trilha";
import type { Dificuldade, MotivoResposta } from "@/lib/parsers/respostas-json";
import { fetchAllSupabaseRows } from "@/lib/supabase/pagination";

export type {
  BaseProjecao28Dias,
  BlocoAgendaDia,
  DiaProjecaoAgenda,
} from "@/lib/agenda-projection";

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
  minutos_por_bloco: z.union([z.literal(30), z.literal(45), z.literal(50)]).optional(),
  meta_questoes_dia: z.number().int().min(10).max(300).optional(),
  data_inicio_preparacao: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  data_limite_materia_nova: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  descanso_progressivo: z.boolean().optional(),
});

export type ConfigEstudoInput = z.infer<typeof configEstudoInputSchema>;

export interface PainelAgendaData {
  config: ConfigEstudoHoje & {
    cadernosIgnorados: string[];
    minutosPorBloco: 30 | 45 | 50;
    metaQuestoesDia: number;
    dataInicioPreparacao: string;
    dataLimiteMateriaNova: string;
    descansoProgressivo: boolean;
  };
  regimeDescanso: RegimeDescansoTerco | null;
  sugestaoDivisao: {
    pctRevisao: number;
    pctNovo: number;
    justificativa: string;
  };
  horasSemanais: number;
  bancasDisponiveis: string[];
  projecaoBase: BaseProjecao28Dias;
  dias28: DiaProjecaoAgenda[];
}

/**
 * Monta as filas ranqueadas (FSRS + Incidência) que alimentam a projeção de 28 dias,
 * permitindo tanto o cálculo no servidor quanto a reprojeção instantânea no cliente.
 */
export function construirBaseProjecao28Dias(params: {
  inicioIso: string;
  catalogo: readonly CatalogoDbRow[];
  respostas: RespostaHojeRow[];
  progressoPorSubtemaId: Map<string, ProgressoSubtemaRow>;
  provasQuestoes: Array<{ instituicao: string; subtemaId: string | null }>;
  config: ConfigEstudoHoje;
}): BaseProjecao28Dias {
  const ativos = params.catalogo.filter((c) => c.ativo);
  const byId = new Map(ativos.map((c) => [c.id, c]));

  const tentativasPorSub = new Map<string, TentativaAlgoritmo[]>();
  for (const r of params.respostas) {
    let subtemaId = r.subtema_id;
    if (!subtemaId) {
      const matched = vincularSubtemaEstrito(r, ativos);
      subtemaId = matched ? matched.id : null;
    }
    if (!subtemaId || !byId.has(subtemaId)) continue;
    const list = tentativasPorSub.get(subtemaId) ?? [];
    list.push({
      data: r.data_resposta,
      acertou: r.acertou,
      motivo: r.motivo,
      dificuldade: r.dificuldade,
    });
    tentativasPorSub.set(subtemaId, list);
  }

  const incidenciaMap = calcularIncidenciaPonderada(
    params.provasQuestoes.map((q) => ({
      instituicao: q.instituicao,
      subtemaSlug: q.subtemaId ? (byId.get(q.subtemaId)?.slug ?? null) : null,
    })),
    params.config.provasAlvo,
  );

  const datasProvas = params.config.provasAlvo
    .map((p) => p.dataProva)
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d)))
    .sort();
  const proximaProva = datasProvas.find((d) => d >= params.inicioIso);
  const diasAteProva = proximaProva
    ? diffDaysIso(params.inicioIso, proximaProva)
    : null;

  const estudadosIds = new Set<string>([
    ...tentativasPorSub.keys(),
    ...[...params.progressoPorSubtemaId.values()]
      .filter((p) => p.status !== "nao_iniciado")
      .map((p) => p.subtema_id),
  ]);

  const revisoes: RevisaoProjetavelItem[] = [...estudadosIds]
    .map((subId): RevisaoProjetavelItem | null => {
      const sub = byId.get(subId);
      if (!sub) return null;
      const tentativas = tentativasPorSub.get(subId) ?? [];
      const prog = params.progressoPorSubtemaId.get(subId);
      const incUser = incidenciaMap.get(sub.slug) ?? 0.5;
      const fsrs = calcularEstadoFsrs(tentativas, {
        hojeIso: params.inicioIso,
        incidenciaUser: incUser,
        diasAteProvaPrioritaria: diasAteProva,
      });

      const datasAtividade = [
        ...tentativas.map((t) => t.data),
        ...(prog?.ultima_revisao_em ? [prog.ultima_revisao_em] : []),
      ]
        .filter((d): d is string => Boolean(d))
        .sort();
      const primeiraReferencia = datasAtividade[0];
      const ultimaReferencia = datasAtividade.at(-1);
      const diasSemVer = ultimaReferencia
        ? diffDaysIso(ultimaReferencia, params.inicioIso)
        : fsrs.diasSemVer;

      const estudadoPelaPrimeiraVezHoje =
        Boolean(primeiraReferencia) &&
        primeiraReferencia >= params.inicioIso &&
        (prog?.ciclos_revisao_bons ?? 0) === 0;

      const dEff = calcularDesempenhoEfetivo(tentativas);

      const aval = avaliarPrioridadeSubtema({
        subtemaSlug: sub.slug,
        subtemaNome: sub.subtema,
        dEff,
        totalQuestoes: tentativas.length,
        incidenciaUser: incUser,
        diasSemVer,
        ciclosBons: prog?.ciclos_revisao_bons ?? 0,
        estabilidadeDias:
          tentativas.length > 0
            ? fsrs.estabilidadeDias
            : (prog?.estabilidade_dias ?? undefined),
        dificuldadeFsrs:
          tentativas.length > 0
            ? fsrs.dificuldadeFsrs
            : (prog?.dificuldade_fsrs ?? undefined),
        recuperabilidade:
          tentativas.length > 0 ? fsrs.recuperabilidade : undefined,
        errosExecucao: fsrs.errosExecucao,
        diasAteProvaPrioritaria: diasAteProva,
        estudadoPelaPrimeiraVezHoje,
      });

      const temaLimpo = limparNumeralTemaCentral(sub.bloco_tema);

      if (aval.estado === "elegivel") {
        return {
          subtemaId: sub.id,
          subtemaSlug: sub.slug,
          subtemaNome: sub.subtema,
          temaCentral: temaLimpo,
          grandeArea: sub.grande_area,
          score: aval.score,
          disponivelOffset: 0,
          prioridadeOrdenacao: aval.score,
          justificativaAgenda: aval.justificativa,
        };
      }

      const offsetAlvo = Math.max(1, aval.intervaloAlvoDias - diasSemVer);
      if (offsetAlvo < 28) {
        const scoreProjetado = Math.round(
          45 * incUser + 35 * (1 - dEff) + 20 * 0.6,
        );
        return {
          subtemaId: sub.id,
          subtemaSlug: sub.slug,
          subtemaNome: sub.subtema,
          temaCentral: temaLimpo,
          grandeArea: sub.grande_area,
          score: scoreProjetado,
          disponivelOffset: offsetAlvo,
          prioridadeOrdenacao: scoreProjetado,
          justificativaAgenda: estudadoPelaPrimeiraVezHoje
            ? `1ª revisão pós-estudo (${Math.round(dEff * 100)}% efetivo · ciclo ${aval.intervaloAlvoDias}d)`
            : `Revisão programada (${Math.round(dEff * 100)}% efetivo · ciclo ${aval.intervaloAlvoDias}d)`,
        };
      }

      return null;
    })
    .filter((x): x is RevisaoProjetavelItem => x !== null);

  const novosOrdenados = ordenarAgendaBase(
    ativos.filter((c) => !estudadosIds.has(c.id)),
    incidenciaMap,
    params.config.modoTrilha,
  );

  const bySlug = new Map(ativos.map((a) => [a.slug, a]));
  const novos: EstudoNovoProjetavelItem[] = novosOrdenados
    .map((n): EstudoNovoProjetavelItem | null => {
      const sub = bySlug.get(n.slug);
      if (!sub) return null;
      return {
        subtemaId: sub.id,
        subtemaSlug: sub.slug,
        subtemaNome: sub.subtema,
        temaCentral: limparNumeralTemaCentral(sub.bloco_tema),
        grandeArea: sub.grande_area,
        nivelComplexidade: sub.nivel_complexidade,
      };
    })
    .filter((x): x is EstudoNovoProjetavelItem => x !== null);

  return {
    inicioIso: params.inicioIso,
    revisoes,
    novos,
  };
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
  config: ConfigEstudoHoje & {
    minutosPorBloco?: 30 | 45 | 50;
    dataInicioPreparacao?: string | null;
    dataLimiteMateriaNova?: string | null;
  };
}): DiaProjecaoAgenda[] {
  const base = construirBaseProjecao28Dias(params);
  return montarProjecao28DiasDeBase({
    base,
    agendaFixa: params.config.agendaFixa,
    pctRevisao: params.config.pctRevisao ?? 50,
    minutosPorBloco: params.config.minutosPorBloco ?? 45,
    dataInicioPreparacao: params.config.dataInicioPreparacao,
    dataLimiteMateriaNova: params.config.dataLimiteMateriaNova,
  });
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
      const prefixo =
        bloco.tipo === "simulado"
          ? "[Simulado]"
          : bloco.tipo === "revisao"
            ? "[Revisão]"
            : "[Novo]";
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
    respostasRows,
    { data: progressoRows },
    provasRows,
  ] = await Promise.all([
    carregarCatalogoBanco(db),
    db
      .from("config_estudo_usuario")
      .select(
        "provas_alvo, modo_trilha, pct_revisao, agenda_fixa, cadernos_ignorados, minutos_por_bloco, meta_questoes_dia, data_inicio_preparacao, data_limite_materia_nova, descanso_progressivo",
      )
      .eq("user_id", userId)
      .maybeSingle(),
    fetchAllSupabaseRows((from, to) =>
      db
        .from("respostas_usuario")
        .select(
          "id_questao, data_resposta, acertou, motivo, dificuldade, subtema_id, grande_area, especialidade, tema_central, tema",
          { count: "exact" },
        )
        .eq("user_id", userId)
        .order("data_resposta", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    db
      .from("progresso_subtema_usuario")
      .select(
        "subtema_id, status, ciclos_revisao_bons, ultima_revisao_em, estabilidade_dias, dificuldade_fsrs",
      )
      .eq("user_id", userId),
    fetchAllSupabaseRows((from, to) =>
      db
        .from("provas_questoes")
        .select("instituicao, subtema_id, modalidade, anulada", { count: "exact" })
        .order("id", { ascending: true })
        .range(from, to),
    ),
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

  const minutosPorBlocoRaw = Number(configRow?.minutos_por_bloco ?? 45);
  const minutosPorBloco: 30 | 45 | 50 =
    minutosPorBlocoRaw === 30 || minutosPorBlocoRaw === 50
      ? minutosPorBlocoRaw
      : 45;
  const metaQuestoesDia = Number(configRow?.meta_questoes_dia ?? 50);
  const dataInicioPreparacao = configRow?.data_inicio_preparacao
    ? String(configRow.data_inicio_preparacao)
    : "";
  const dataLimiteMateriaNova = configRow?.data_limite_materia_nova
    ? String(configRow.data_limite_materia_nova)
    : "";
  const descansoProgressivo = configRow?.descanso_progressivo !== false;

  const config: PainelAgendaData["config"] = {
    provasAlvo,
    modoTrilha: (configRow?.modo_trilha ?? "hibrido") as ModoTrilha,
    pctRevisao:
      typeof configRow?.pct_revisao === "number" ? configRow.pct_revisao : null,
    agendaFixa: agendaFixaRaw,
    cadernosIgnorados,
    minutosPorBloco,
    metaQuestoesDia,
    dataInicioPreparacao,
    dataLimiteMateriaNova,
    descansoProgressivo,
  };

  const regimeDescanso =
    descansoProgressivo && dataInicioPreparacao && dataLimiteMateriaNova
      ? calcularRegimeDescansoTerco({
          hojeIso: inicioIso,
          inicioIso: dataInicioPreparacao,
          fimIso: dataLimiteMateriaNova,
        })
      : null;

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
      estabilidade_dias:
        typeof p.estabilidade_dias === "number"
          ? Number(p.estabilidade_dias)
          : null,
      dificuldade_fsrs:
        typeof p.dificuldade_fsrs === "number"
          ? Number(p.dificuldade_fsrs)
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

  const provasQuestoes = (provasRows ?? [])
    .filter(
      (p) =>
        !Boolean(p.anulada) &&
        !isProvaRPlus(
          p.modalidade ? String(p.modalidade) : null,
          String(p.instituicao),
        ),
    )
    .map((p) => ({
      instituicao: String(p.instituicao),
      subtemaId: p.subtema_id ? String(p.subtema_id) : null,
    }));

  const bancasDisponiveis = [
    ...new Set(provasQuestoes.map((p) => p.instituicao.trim()).filter(Boolean)),
  ].sort();

  const projecaoBase = construirBaseProjecao28Dias({
    inicioIso,
    catalogo,
    respostas,
    progressoPorSubtemaId: progressoMap,
    provasQuestoes,
    config,
  });

  const dias28 = montarProjecao28DiasDeBase({
    base: projecaoBase,
    agendaFixa: config.agendaFixa,
    pctRevisao: config.pctRevisao ?? sugestaoDivisao.pctRevisao,
    minutosPorBloco: config.minutosPorBloco,
    dataInicioPreparacao: config.dataInicioPreparacao || null,
    dataLimiteMateriaNova: config.dataLimiteMateriaNova || null,
  });

  return {
    config,
    regimeDescanso,
    sugestaoDivisao,
    horasSemanais,
    bancasDisponiveis,
    projecaoBase,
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
      minutos_por_bloco: input.minutos_por_bloco ?? 45,
      meta_questoes_dia: input.meta_questoes_dia ?? 50,
      data_inicio_preparacao: input.data_inicio_preparacao || null,
      data_limite_materia_nova: input.data_limite_materia_nova || null,
      descanso_progressivo: input.descanso_progressivo ?? true,
    },
    { onConflict: "user_id" },
  );

  if (error) {
    throw new Error(`Falha ao salvar configuração de agenda: ${error.message}`);
  }
}
