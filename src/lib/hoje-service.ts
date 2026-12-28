import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { getHojeIso } from "@/lib/date-br";
import {
  avaliarPrioridadeSubtema,
  calcularDesempenhoEfetivo,
  calcularEstadoFsrs,
  calcularIncidenciaPonderada,
  calcularIntervaloAlvo,
  ordenarAgendaBase,
  sugerirDivisaoRevisao,
  type AvaliacaoSubtemaResult,
  type ItemFilaHoje,
  type ModoTrilha,
  type ProvaAlvoConfig,
  type TentativaAlgoritmo,
} from "@/lib/algoritmo";
import {
  DEFAULT_AGENDA_FIXA,
  montarProjecao28DiasDeBase,
  type BaseProjecao28Dias,
  type EstudoNovoProjetavelItem,
  type RevisaoProjetavelItem,
} from "@/lib/agenda-projection";
import {
  carregarCatalogoBanco,
  vincularSubtemaEstrito,
  type CatalogoDbRow,
} from "@/lib/catalogo-service";
import type { GrandeAreaCanon } from "@/lib/catalogo-subtemas";
import {
  extrairTagsSubdivisao,
  isProvaRPlus,
  sugerirTamanhoListaBloco,
  type BancaPesoItem,
  type QuestaoCandidataListaBloco,
  type SubdivisaoPesoItem,
  type SugestaoListaBlocoMeta,
} from "@/lib/lista-bloco-sugestao";
import { limparNumeralTemaCentral } from "@/lib/parsers/catalogo-trilha";
import {
  splitTopicPath,
  type Dificuldade,
  type MotivoResposta,
} from "@/lib/parsers/respostas-json";
import { construirCaminhoCompletoQuestao } from "@/lib/prompt-socratico";
import { fetchAllSupabaseRows } from "@/lib/supabase/pagination";

type ServerDb = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface SubtemaDbItem {
  id: string;
  slug: string;
  grande_area: GrandeAreaCanon;
  especialidade: string;
  bloco_tema: string;
  subtema: string;
  subtema_secundario?: string | null;
  aliases?: string[];
  ativo?: boolean;
  nivel_complexidade: 1 | 2 | 3;
  ordem_pedagogica: number;
}

export interface RespostaHojeRow {
  id_questao: string;
  data_resposta: string;
  acertou: boolean;
  motivo: MotivoResposta;
  dificuldade: Dificuldade;
  subtema_id: string | null;
  grande_area: string;
  especialidade: string;
  tema_central: string;
  tema: string;
  tema_path?: string | null;
}

export interface ProgressoSubtemaRow {
  subtema_id: string;
  status: "nao_iniciado" | "em_andamento" | "concluido";
  ciclos_revisao_bons: number;
  ultima_revisao_em: string | null;
  estabilidade_dias?: number | null;
  dificuldade_fsrs?: number | null;
}

export interface ConfigEstudoHoje {
  provasAlvo: ProvaAlvoConfig[];
  modoTrilha: ModoTrilha;
  pctRevisao: number | null;
  agendaFixa: Record<string, number>;
  minutosPorBloco?: 30 | 45 | 50;
  metaQuestoesDia?: number;
  dataInicioPreparacao?: string | null;
  dataLimiteMateriaNova?: string | null;
  descansoProgressivo?: boolean;
}

export interface BlocoFilaHojeView extends Omit<ItemFilaHoje, "tipo"> {
  tipo: "revisao" | "estudo_novo" | "simulado";
  subtemaId: string | null;
  grandeArea: string;
  blocoTema: string;
  concluidoHoje: boolean;
  errosIds: string[];
  caminhosErrosTeoricos: string[];
  temErroTeorico: boolean;
  motivoDominante: "nao_sei" | "confundi" | null;
  alertaExecucao: boolean;
  alertaTeoria: boolean;
  estabilidadeDias?: number;
  recuperabilidade?: number;
  sugestaoLista?: SugestaoListaBlocoMeta;
}

export interface ResumoPainelHoje {
  hojeIso: string;
  filaHoje: BlocoFilaHojeView[];
  revisoesEmDia: AvaliacaoSubtemaResult[];
  metricas: {
    totalRespostas: number;
    taxaAcertoGeral: number;
    questoesHoje: number;
    acertosHoje: number;
    taxaAcertoHoje: number | null;
    pctMetaQuestoesHoje: number;
    subtemasEstudados: number;
    totalCatalogo: number;
    minutosHoje: number;
    minutosPorBloco: number;
    metaQuestoesDia: number;
    emRetaFinal: boolean;
    pctRevisao: number;
    justificativaDivisao: string;
    concluidosHoje: number;
  };
}

const WEEKDAY_KEYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;

export { getHojeIso };

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function addDaysIso(baseIso: string, days: number): string {
  const ms = Date.parse(`${baseIso}T00:00:00Z`) + days * 86_400_000;
  const d = new Date(ms);
  return d.toISOString().slice(0, 10);
}

/**
 * Lê a carga horária (em minutos) configurada para o dia da semana na Agenda Fixa.
 */
export function extrairMinutosDia(
  agendaFixa: Record<string, number> | null | undefined,
  hojeIso: string,
): number {
  const dt = new Date(`${hojeIso}T12:00:00Z`);
  const key = WEEKDAY_KEYS[dt.getUTCDay()];
  const mapa =
    agendaFixa && Object.keys(agendaFixa).length > 0
      ? agendaFixa
      : DEFAULT_AGENDA_FIXA;
  const raw = mapa[key];
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    return Math.round(raw);
  }
  return DEFAULT_AGENDA_FIXA[key] ?? 180;
}

function calcularHorasSemanais(agendaFixa: Record<string, number>): number | null {
  const values = Object.values(agendaFixa).filter(
    (v) => typeof v === "number" && Number.isFinite(v) && v >= 0,
  );
  if (values.length === 0) return null;
  const totalMin = values.reduce((acc, v) => acc + v, 0);
  return Number((totalMin / 60).toFixed(1));
}

function calcularMesesAteProximaProva(
  provasAlvo: ProvaAlvoConfig[],
  hojeIso: string,
): number | null {
  const datas = provasAlvo
    .map((p) => p.dataProva)
    .filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();

  const proxima = datas.find((d) => d >= hojeIso);
  if (!proxima) return null;
  return Number((diffDaysIso(hojeIso, proxima) / 30).toFixed(1));
}

/**
 * Motor puro de composição da tela Hoje (`/`), conectando respostas reais,
 * catálogo de subtemas, incidência das provas e algoritmo `SPEC-007`.
 */
export function montarResumoHoje(params: {
  hojeIso: string;
  respostas: RespostaHojeRow[];
  catalogo: SubtemaDbItem[];
  progressoPorSubtemaId: Map<string, ProgressoSubtemaRow>;
  provasQuestoes: Array<{
    instituicao: string;
    subtemaId: string | null;
    tagsEstrategia?: string | null;
    idQuestao?: string | null;
    ano?: number | null;
    nivel?: string | null;
    modalidade?: string | null;
    anulada?: boolean | null;
  }>;
  config: ConfigEstudoHoje;
  concluidosHojeSlugs: Set<string>;
}): ResumoPainelHoje {
  const byId = new Map<string, SubtemaDbItem>();
  const bySlug = new Map<string, SubtemaDbItem>();
  for (const s of params.catalogo) {
    byId.set(s.id, s);
    bySlug.set(s.slug, s);
  }

  const catalogoParaVinculo: CatalogoDbRow[] = params.catalogo.map((s) => ({
    id: s.id,
    slug: s.slug,
    grande_area: s.grande_area,
    especialidade: s.especialidade,
    bloco_tema: limparNumeralTemaCentral(s.bloco_tema),
    subtema: s.subtema,
    subtema_secundario: s.subtema_secundario ?? null,
    nivel_complexidade: s.nivel_complexidade,
    ordem_pedagogica: s.ordem_pedagogica,
    aliases: s.aliases ?? [],
    ativo: s.ativo !== false,
  }));

  // 1. Mapeia tentativas, IDs de erros e motivos teóricos por subtema
  const tentativasPorSubtemaId = new Map<string, TentativaAlgoritmo[]>();
  const errosIdsPorSubtemaId = new Map<string, string[]>();
  const errosTeoricosPorSubtemaId = new Map<
    string,
    { nao_sei: number; confundi: number }
  >();
  const caminhosTeoricosPorSubtemaId = new Map<string, Map<string, number>>();
  const subdivisoesHistPorSubtemaId = new Map<
    string,
    Map<string, TentativaAlgoritmo[]>
  >();
  let totalAcertos = 0;
  let questoesHoje = 0;
  let acertosHoje = 0;

  const idsRespondidos = new Set<string>();
  for (const r of params.respostas) {
    const qid = r.id_questao?.trim();
    if (qid) idsRespondidos.add(qid);
    if (r.acertou) totalAcertos += 1;
    if (r.data_resposta === params.hojeIso) {
      questoesHoje += 1;
      if (r.acertou) acertosHoje += 1;
    }

    let subtemaId = r.subtema_id;
    if (!subtemaId) {
      const matched = vincularSubtemaEstrito(r, catalogoParaVinculo);
      subtemaId = matched ? matched.id : null;
    }
    if (!subtemaId || !byId.has(subtemaId)) continue;

    let list = tentativasPorSubtemaId.get(subtemaId);
    if (!list) {
      list = [];
      tentativasPorSubtemaId.set(subtemaId, list);
    }
    list.push({
      data: r.data_resposta,
      acertou: r.acertou,
      motivo: r.motivo,
      dificuldade: r.dificuldade,
    });

    // Agrupa tentativas por subdivisão de último nível (tema_path) para sugestão de lista em Revisões (P17)
    const segs = splitTopicPath(r.tema_path);
    const subLabel =
      (segs.length > 0 ? segs[segs.length - 1] : r.tema)?.trim() ?? "";
    if (subLabel && subLabel.toLowerCase() !== "pendente") {
      let subMap = subdivisoesHistPorSubtemaId.get(subtemaId);
      if (!subMap) {
        subMap = new Map<string, TentativaAlgoritmo[]>();
        subdivisoesHistPorSubtemaId.set(subtemaId, subMap);
      }
      const subTent = subMap.get(subLabel) ?? [];
      subTent.push({
        data: r.data_resposta,
        acertou: r.acertou,
        motivo: r.motivo,
        dificuldade: r.dificuldade,
      });
      subMap.set(subLabel, subTent);
    }

    if (!r.acertou || r.motivo === "chute") {
      let errs = errosIdsPorSubtemaId.get(subtemaId);
      if (!errs) {
        errs = [];
        errosIdsPorSubtemaId.set(subtemaId, errs);
      }
      if (!errs.includes(r.id_questao)) {
        errs.push(r.id_questao);
      }
    }

    if (!r.acertou && (r.motivo === "nao_sei" || r.motivo === "confundi")) {
      const cur = errosTeoricosPorSubtemaId.get(subtemaId) ?? {
        nao_sei: 0,
        confundi: 0,
      };
      cur[r.motivo] += 1;
      errosTeoricosPorSubtemaId.set(subtemaId, cur);

      const caminhoCompleto = construirCaminhoCompletoQuestao(r);
      if (caminhoCompleto) {
        let freq = caminhosTeoricosPorSubtemaId.get(subtemaId);
        if (!freq) {
          freq = new Map<string, number>();
          caminhosTeoricosPorSubtemaId.set(subtemaId, freq);
        }
        freq.set(caminhoCompleto, (freq.get(caminhoCompleto) ?? 0) + 1);
      }
    }
  }

  // 2. Incidência ponderada nas provas-alvo (apenas Acesso Direto, sem anuladas) e distância até a próxima prova
  const provasComSlug = params.provasQuestoes
    .filter((q) => !q.anulada && !isProvaRPlus(q.modalidade, q.instituicao))
    .map((q) => ({
      instituicao: q.instituicao,
      subtemaSlug: q.subtemaId ? (byId.get(q.subtemaId)?.slug ?? null) : null,
    }));
  const incidenciaMap = calcularIncidenciaPonderada(
    provasComSlug,
    params.config.provasAlvo,
  );

  const datasProvas = params.config.provasAlvo
    .map((p) => p.dataProva)
    .filter((d): d is string => Boolean(d && /^\d{4}-\d{2}-\d{2}$/.test(d)))
    .sort();
  const proximaProva = datasProvas.find((d) => d >= params.hojeIso);
  const diasAteProvaPrioritaria = proximaProva
    ? diffDaysIso(params.hojeIso, proximaProva)
    : null;

  // 3. Avalia revisões (Frente B — motor FSRS) para subtemas já estudados
  const revisoesAvaliadas: AvaliacaoSubtemaResult[] = [];
  const avaliacaoPorSlug = new Map<string, AvaliacaoSubtemaResult>();
  const estudadosIds = new Set<string>([
    ...tentativasPorSubtemaId.keys(),
    ...[...params.progressoPorSubtemaId.values()]
      .filter((p) => p.status !== "nao_iniciado")
      .map((p) => p.subtema_id),
  ]);

  for (const subId of estudadosIds) {
    const sub = byId.get(subId);
    if (!sub) continue;

    const tentativas = tentativasPorSubtemaId.get(subId) ?? [];
    const prog = params.progressoPorSubtemaId.get(subId);
    const dEff = calcularDesempenhoEfetivo(tentativas);
    const incUser = incidenciaMap.get(sub.slug) ?? 0.5;

    const fsrs = calcularEstadoFsrs(tentativas, {
      hojeIso: params.hojeIso,
      incidenciaUser: incUser,
      diasAteProvaPrioritaria,
    });

    const datasAtividade = [
      ...tentativas.map((t) => t.data),
      ...(prog?.ultima_revisao_em ? [prog.ultima_revisao_em] : []),
    ]
      .filter((d): d is string => Boolean(d))
      .sort();

    const ultimaReferencia = datasAtividade.at(-1);
    const primeiraReferencia = datasAtividade[0];

    const diasSemVer = ultimaReferencia
      ? diffDaysIso(ultimaReferencia, params.hojeIso)
      : 7;

    // Estudado pela 1ª vez hoje: todas as atividades ocorreram hoje (>= hojeIso) e sem ciclos anteriores
    const estudadoPelaPrimeiraVezHoje =
      Boolean(primeiraReferencia) &&
      primeiraReferencia >= params.hojeIso &&
      (prog?.ciclos_revisao_bons ?? 0) === 0;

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
      diasAteProvaPrioritaria,
      estudadoPelaPrimeiraVezHoje,
    });
    aval.alertaTeoria = fsrs.alertaTeoria;

    revisoesAvaliadas.push(aval);
    avaliacaoPorSlug.set(sub.slug, aval);
  }

  // 4. Ordena subtemas novos (Frente A) — apenas itens ativos do catálogo SPEC-009
  const catalogoAtivo = params.catalogo.filter((s) => s.ativo !== false);
  const subtemasNovos = catalogoAtivo.filter((s) => !estudadosIds.has(s.id));
  const agendaBaseOrdenada = ordenarAgendaBase(
    subtemasNovos,
    incidenciaMap,
    params.config.modoTrilha,
  );

  // 5. Calcula carga do dia, Reta Final e divisão Revisão x Estudo Novo
  const minutosHoje = extrairMinutosDia(params.config.agendaFixa, params.hojeIso);
  const minutosPorBloco = params.config.minutosPorBloco ?? 45;
  const metaQuestoesDia = params.config.metaQuestoesDia ?? 50;
  const emRetaFinal = Boolean(
    params.config.dataLimiteMateriaNova &&
      params.hojeIso > params.config.dataLimiteMateriaNova,
  );

  const taxaAcertoGeral =
    params.respostas.length > 0
      ? Math.round((totalAcertos / params.respostas.length) * 100)
      : 0;

  const sugestao = sugerirDivisaoRevisao(
    calcularMesesAteProximaProva(params.config.provasAlvo, params.hojeIso),
    params.respostas.length > 0 ? totalAcertos / params.respostas.length : null,
    calcularHorasSemanais(params.config.agendaFixa),
  );

  const pctRevisaoBase = params.config.pctRevisao ?? sugestao.pctRevisao;
  const pctRevisao = emRetaFinal ? 100 : pctRevisaoBase;
  const justificativaDivisao = emRetaFinal
    ? `Modo Reta Final (100% revisão após corte ${params.config.dataLimiteMateriaNova})`
    : params.config.pctRevisao !== null
      ? `Divisão personalizada: ${pctRevisao}% revisão / ${100 - pctRevisao}% novo (${sugestao.justificativa})`
      : sugestao.justificativa;

  // 6. Fonte única de verdade (P15): deriva a fila de Hoje do Dia 0 da Projeção Adaptativa
  const agendaFixaEfetiva =
    params.config.agendaFixa && Object.keys(params.config.agendaFixa).length > 0
      ? params.config.agendaFixa
      : DEFAULT_AGENDA_FIXA;

  const revisoesProjetaveis: RevisaoProjetavelItem[] = revisoesAvaliadas
    .filter((aval) => aval.estado === "elegivel")
    .map((aval): RevisaoProjetavelItem | null => {
      const sub = bySlug.get(aval.subtemaSlug);
      if (!sub) return null;
      return {
        subtemaId: sub.id,
        subtemaSlug: sub.slug,
        subtemaNome: sub.subtema,
        temaCentral: limparNumeralTemaCentral(sub.bloco_tema),
        grandeArea: sub.grande_area,
        score: aval.score,
        disponivelOffset: 0,
        prioridadeOrdenacao: aval.score,
        justificativaAgenda: aval.justificativa,
      };
    })
    .filter((x): x is RevisaoProjetavelItem => x !== null);

  const novosProjetaveis: EstudoNovoProjetavelItem[] = agendaBaseOrdenada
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

  const baseProjecao: BaseProjecao28Dias = {
    inicioIso: params.hojeIso,
    revisoes: revisoesProjetaveis,
    novos: novosProjetaveis,
  };

  const diaHoje = montarProjecao28DiasDeBase({
    base: baseProjecao,
    agendaFixa: agendaFixaEfetiva,
    pctRevisao,
    minutosPorBloco,
    dataInicioPreparacao: params.config.dataInicioPreparacao,
    dataLimiteMateriaNova: params.config.dataLimiteMateriaNova,
  })[0];

  // Pré-indexa tags_estrategia e disponibilidade por banca apenas para os subtemas exibidos hoje (P17)
  const subtemasHojeIds = new Set(
    (diaHoje?.blocos ?? [])
      .filter((b) => b.tipo !== "simulado")
      .map((b) => b.subtemaId),
  );
  const pesoBancaAlvo = new Map<string, number>();
  for (const p of params.config.provasAlvo) {
    const k = p.instituicao.trim().toUpperCase().replace(/-/g, " ");
    if (k) pesoBancaAlvo.set(k, Math.max(pesoBancaAlvo.get(k) ?? 0, p.peso));
  }

  const tagsIncidenciaPorSubId = new Map<
    string,
    Map<string, { peso: number; count: number }>
  >();
  const bancasPorSubId = new Map<
    string,
    Map<string, { label: string; count: number; peso: number }>
  >();
  const candidatasPorSubId = new Map<
    string,
    { ad: QuestaoCandidataListaBloco[]; rPlus: QuestaoCandidataListaBloco[]; seen: Set<string> }
  >();

  for (const pq of params.provasQuestoes) {
    if (!pq.subtemaId || !subtemasHojeIds.has(pq.subtemaId)) continue;
    if (pq.anulada) continue;

    const rPlus = isProvaRPlus(pq.modalidade, pq.instituicao);
    const bancaKey = pq.instituicao.trim().toUpperCase().replace(/-/g, " ");
    const isAlvo = pesoBancaAlvo.has(bancaKey);
    const pesoB = pesoBancaAlvo.get(bancaKey) ?? (pesoBancaAlvo.size > 0 ? 1 : 2);
    const tags = extrairTagsSubdivisao(pq.tagsEstrategia);

    // Pool de candidatas inéditas para a Lista Híbrida (P24)
    const idQ = pq.idQuestao?.trim() ?? "";
    if (idQ && !idsRespondidos.has(idQ)) {
      let bucket = candidatasPorSubId.get(pq.subtemaId);
      if (!bucket) {
        bucket = { ad: [], rPlus: [], seen: new Set() };
        candidatasPorSubId.set(pq.subtemaId, bucket);
      }
      if (!bucket.seen.has(idQ)) {
        bucket.seen.add(idQ);
        const cand: QuestaoCandidataListaBloco = {
          idQuestao: idQ,
          banca: pq.instituicao.trim(),
          ano: typeof pq.ano === "number" && Number.isFinite(pq.ano) ? pq.ano : 0,
          nivel: pq.nivel ? pq.nivel.trim() : null,
          isAlvo,
          pesoBanca: pesoB,
          isRPlus: rPlus,
          subdivisao: tags[0] ?? null,
        };
        if (rPlus) {
          bucket.rPlus.push(cand);
        } else {
          bucket.ad.push(cand);
        }
      }
    }

    // Estatísticas de incidência e bancas do bloco usam apenas Acesso Direto
    if (rPlus) continue;

    let bMap = bancasPorSubId.get(pq.subtemaId);
    if (!bMap) {
      bMap = new Map();
      bancasPorSubId.set(pq.subtemaId, bMap);
    }
    const curB = bMap.get(bancaKey) ?? {
      label: pq.instituicao.trim(),
      count: 0,
      peso: pesoB,
    };
    curB.count += 1;
    bMap.set(bancaKey, curB);

    if (tags.length > 0) {
      let tMap = tagsIncidenciaPorSubId.get(pq.subtemaId);
      if (!tMap) {
        tMap = new Map();
        tagsIncidenciaPorSubId.set(pq.subtemaId, tMap);
      }
      for (const tag of tags) {
        const curT = tMap.get(tag) ?? { peso: 0, count: 0 };
        curT.peso += pesoB;
        curT.count += 1;
        tMap.set(tag, curT);
      }
    }
  }

  const totalBlocosEstudoHoje = (diaHoje?.blocos ?? []).filter(
    (b) => b.tipo !== "simulado",
  ).length;
  const tamanhoPadraoLista = sugerirTamanhoListaBloco(
    metaQuestoesDia,
    totalBlocosEstudoHoje,
  );

  const filaHoje: BlocoFilaHojeView[] = (diaHoje?.blocos ?? []).map((item) => {
    if (item.tipo === "simulado") {
      return {
        tipo: "simulado",
        subtemaId: null,
        subtemaSlug: item.subtemaSlug,
        subtemaNome: item.subtemaNome,
        grandeArea: item.grandeArea,
        blocoTema: item.temaCentral,
        score: null,
        minutosEstimados: item.minutos,
        justificativa: item.justificativa,
        concluidoHoje:
          params.concluidosHojeSlugs.has("simulado") ||
          params.concluidosHojeSlugs.has(item.subtemaSlug),
        errosIds: [],
        caminhosErrosTeoricos: [],
        temErroTeorico: false,
        motivoDominante: null,
        alertaExecucao: false,
        alertaTeoria: false,
      };
    }

    const sub = bySlug.get(item.subtemaSlug)!;
    const aval = avaliacaoPorSlug.get(item.subtemaSlug);
    const errosIds = errosIdsPorSubtemaId.get(sub.id) ?? [];
    const caminhosFreq = caminhosTeoricosPorSubtemaId.get(sub.id);
    const caminhosErrosTeoricos = caminhosFreq
      ? [...caminhosFreq.entries()]
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .map(([path]) => path)
      : [];
    const teoricos = errosTeoricosPorSubtemaId.get(sub.id);
    const temErroTeorico = Boolean(
      teoricos && (teoricos.nao_sei > 0 || teoricos.confundi > 0),
    );
    const motivoDominante: "nao_sei" | "confundi" | null = temErroTeorico
      ? (teoricos!.nao_sei >= teoricos!.confundi ? "nao_sei" : "confundi")
      : null;

    // Monta metadados de sugestão de lista por subdivisão e por banca (P17 — Opção B Híbrida)
    const subdivisoesHistMap = subdivisoesHistPorSubtemaId.get(sub.id);
    const subdivisoes: SubdivisaoPesoItem[] = [];

    if (
      item.tipo === "revisao" &&
      subdivisoesHistMap &&
      subdivisoesHistMap.size >= 2
    ) {
      for (const [nomeSub, tents] of subdivisoesHistMap.entries()) {
        const dSub = calcularDesempenhoEfetivo(tents);
        subdivisoes.push({
          nome: nomeSub,
          peso: Math.max(0.15, 1 - dSub + 0.15),
          origem: "historico",
          detalhe: `${Math.round(dSub * 100)}% efetivo (${tents.length}q)`,
        });
      }
    } else {
      const tagsMap = tagsIncidenciaPorSubId.get(sub.id);
      if (tagsMap && tagsMap.size >= 2) {
        for (const [tag, info] of tagsMap.entries()) {
          subdivisoes.push({
            nome: tag,
            peso: info.peso,
            origem: "incidencia",
            detalhe: `${info.count}q nas bancas`,
          });
        }
      } else if (sub.subtema_secundario) {
        for (const sec of extrairTagsSubdivisao(
          sub.subtema_secundario.replace(/\+/g, "|"),
        )) {
          subdivisoes.push({
            nome: sec,
            peso: 1,
            origem: "catalogo",
            detalhe: "Catálogo oficial",
          });
        }
      }
    }

    const bancasMap = bancasPorSubId.get(sub.id);
    const bancas: BancaPesoItem[] = bancasMap
      ? [...bancasMap.values()].map((b) => ({
          banca: b.label,
          peso: b.peso,
          disponiveis: b.count,
        }))
      : [];

    const bucketCand = candidatasPorSubId.get(sub.id);
    const candidatas: QuestaoCandidataListaBloco[] = bucketCand
      ? [
          ...[...bucketCand.ad]
            .sort((a, b) => b.ano - a.ano || b.pesoBanca - a.pesoBanca)
            .slice(0, 42),
          ...[...bucketCand.rPlus]
            .sort((a, b) => b.ano - a.ano || b.pesoBanca - a.pesoBanca)
            .slice(0, 12),
        ]
      : [];

    const sugestaoLista: SugestaoListaBlocoMeta = {
      tamanhoPadrao: tamanhoPadraoLista,
      dEffBlocoPct: aval ? Math.round(aval.dEff * 100) : null,
      subdivisoes,
      bancas,
      candidatas,
    };

    return {
      tipo: item.tipo,
      subtemaId: sub.id,
      subtemaSlug: item.subtemaSlug,
      subtemaNome: item.subtemaNome,
      grandeArea: sub.grande_area,
      blocoTema: limparNumeralTemaCentral(sub.bloco_tema),
      score: item.score,
      minutosEstimados: item.minutos,
      justificativa: item.justificativa,
      concluidoHoje: params.concluidosHojeSlugs.has(item.subtemaSlug),
      errosIds,
      caminhosErrosTeoricos,
      temErroTeorico,
      motivoDominante,
      alertaExecucao: Boolean(aval?.alertaExecucao),
      alertaTeoria: Boolean(aval?.alertaTeoria),
      estabilidadeDias: aval?.estabilidadeDias,
      recuperabilidade: aval?.recuperabilidade,
      sugestaoLista,
    };
  });

  const revisoesEmDia = revisoesAvaliadas
    .filter((r) => r.estado === "em_dia")
    .sort((a, b) => b.dEff - a.dEff);

  const taxaAcertoHoje =
    questoesHoje > 0 ? Math.round((acertosHoje / questoesHoje) * 100) : null;
  const pctMetaQuestoesHoje = Math.min(
    100,
    Math.round((questoesHoje / Math.max(1, metaQuestoesDia)) * 100),
  );

  return {
    hojeIso: params.hojeIso,
    filaHoje,
    revisoesEmDia,
    metricas: {
      totalRespostas: params.respostas.length,
      taxaAcertoGeral,
      questoesHoje,
      acertosHoje,
      taxaAcertoHoje,
      pctMetaQuestoesHoje,
      subtemasEstudados: estudadosIds.size,
      totalCatalogo: catalogoAtivo.length,
      minutosHoje,
      minutosPorBloco,
      metaQuestoesDia,
      emRetaFinal,
      pctRevisao,
      justificativaDivisao,
      concluidosHoje: filaHoje.filter((b) => b.concluidoHoje).length,
    },
  };
}

/**
 * Carrega todas as fontes necessárias do Supabase (respeitando RLS do usuário logado)
 * e monta o painel completo da tela Hoje (`/`).
 */
export async function carregarPainelHoje(
  db: ServerDb,
  userId: string,
  hojeIso = getHojeIso(),
): Promise<ResumoPainelHoje> {
  const [
    catalogoDb,
    respostasRows,
    { data: progressoRows },
    { data: configRow },
    provasRows,
    { data: agendaHojeRows },
  ] = await Promise.all([
    carregarCatalogoBanco(db),
    fetchAllSupabaseRows((from, to) =>
      db
        .from("respostas_usuario")
        .select(
          "id_questao, data_resposta, acertou, motivo, dificuldade, subtema_id, grande_area, especialidade, tema_central, tema, tema_path",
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
    db
      .from("config_estudo_usuario")
      .select(
        "provas_alvo, modo_trilha, pct_revisao, agenda_fixa, minutos_por_bloco, meta_questoes_dia, data_inicio_preparacao, data_limite_materia_nova, descanso_progressivo",
      )
      .eq("user_id", userId)
      .maybeSingle(),
    fetchAllSupabaseRows((from, to) =>
      db
        .from("provas_questoes")
        .select(
          "id_questao, instituicao, ano, nivel, modalidade, anulada, subtema_id, tags_estrategia",
          { count: "exact" },
        )
        .order("id", { ascending: true })
        .range(from, to),
    ),
    db
      .from("agenda_itens_usuario")
      .select("subtema_id, tipo, concluido")
      .eq("user_id", userId)
      .eq("data_agendada", hojeIso)
      .eq("concluido", true),
  ]);

  const catalogo: SubtemaDbItem[] = catalogoDb;

  const idToSlug = new Map(catalogo.map((s) => [s.id, s.slug]));

  const respostas: RespostaHojeRow[] = (respostasRows ?? []).map((row) => ({
    id_questao: String(row.id_questao),
    data_resposta: String(row.data_resposta),
    acertou: Boolean(row.acertou),
    motivo: row.motivo as MotivoResposta,
    dificuldade: (row.dificuldade ?? "desconhecida") as Dificuldade,
    subtema_id: row.subtema_id ? String(row.subtema_id) : null,
    grande_area: String(row.grande_area),
    especialidade: String(row.especialidade),
    tema_central: String(row.tema_central),
    tema: String(row.tema),
    tema_path: row.tema_path ? String(row.tema_path) : null,
  }));

  const progressoPorSubtemaId = new Map<string, ProgressoSubtemaRow>();
  for (const row of progressoRows ?? []) {
    progressoPorSubtemaId.set(String(row.subtema_id), {
      subtema_id: String(row.subtema_id),
      status: row.status as ProgressoSubtemaRow["status"],
      ciclos_revisao_bons: Number(row.ciclos_revisao_bons ?? 0),
      ultima_revisao_em: row.ultima_revisao_em
        ? String(row.ultima_revisao_em)
        : null,
      estabilidade_dias:
        typeof row.estabilidade_dias === "number"
          ? Number(row.estabilidade_dias)
          : null,
      dificuldade_fsrs:
        typeof row.dificuldade_fsrs === "number"
          ? Number(row.dificuldade_fsrs)
          : null,
    });
  }

  const rawBloco = Number(configRow?.minutos_por_bloco ?? 45);
  const minutosPorBloco: 30 | 45 | 50 =
    rawBloco === 30 || rawBloco === 50 ? rawBloco : 45;

  const config: ConfigEstudoHoje = {
    provasAlvo: Array.isArray(configRow?.provas_alvo)
      ? (configRow.provas_alvo as ProvaAlvoConfig[])
      : [],
    modoTrilha: (configRow?.modo_trilha ?? "hibrido") as ModoTrilha,
    pctRevisao:
      typeof configRow?.pct_revisao === "number" ? configRow.pct_revisao : null,
    agendaFixa:
      configRow?.agenda_fixa && typeof configRow.agenda_fixa === "object"
        ? (configRow.agenda_fixa as Record<string, number>)
        : {},
    minutosPorBloco,
    metaQuestoesDia: Number(configRow?.meta_questoes_dia ?? 50),
    dataInicioPreparacao: configRow?.data_inicio_preparacao
      ? String(configRow.data_inicio_preparacao)
      : null,
    dataLimiteMateriaNova: configRow?.data_limite_materia_nova
      ? String(configRow.data_limite_materia_nova)
      : null,
    descansoProgressivo: configRow?.descanso_progressivo !== false,
  };

  const concluidosHojeSlugs = new Set<string>();
  for (const row of agendaHojeRows ?? []) {
    if (row.tipo === "simulado") {
      concluidosHojeSlugs.add("simulado");
    }
    if (row.subtema_id) {
      const slug = idToSlug.get(String(row.subtema_id));
      if (slug) concluidosHojeSlugs.add(slug);
    }
  }

  return montarResumoHoje({
    hojeIso,
    respostas,
    catalogo,
    progressoPorSubtemaId,
    provasQuestoes: (provasRows ?? []).map((r) => ({
      instituicao: String(r.instituicao),
      subtemaId: r.subtema_id ? String(r.subtema_id) : null,
      tagsEstrategia: r.tags_estrategia ? String(r.tags_estrategia) : null,
      idQuestao: r.id_questao ? String(r.id_questao) : null,
      ano: typeof r.ano === "number" ? Number(r.ano) : null,
      nivel: r.nivel ? String(r.nivel) : null,
      modalidade: r.modalidade ? String(r.modalidade) : null,
      anulada: Boolean(r.anulada),
    })),
    config,
    concluidosHojeSlugs,
  });
}

/**
 * Registra a conclusão de um bloco de Hoje (`agenda_itens_usuario`) e atualiza
 * a memória de revisão do subtema (`progresso_subtema_usuario`).
 */
export async function concluirBlocoHoje(
  db: ServerDb,
  userId: string,
  params: {
    subtemaId: string | null;
    tipo: "revisao" | "estudo_novo" | "simulado";
    minutosEstimados: number;
    hojeIso?: string;
  },
): Promise<void> {
  const hojeIso = params.hojeIso ?? getHojeIso();

  if (params.tipo === "simulado" || !params.subtemaId) {
    const { data: existingSimulado } = await db
      .from("agenda_itens_usuario")
      .select("id")
      .eq("user_id", userId)
      .eq("tipo", "simulado")
      .eq("data_agendada", hojeIso)
      .maybeSingle();

    if (existingSimulado?.id) {
      await db
        .from("agenda_itens_usuario")
        .update({
          concluido: true,
          concluido_em: new Date().toISOString(),
        })
        .eq("id", existingSimulado.id)
        .eq("user_id", userId);
    } else {
      const { error: insertErr } = await db.from("agenda_itens_usuario").insert({
        user_id: userId,
        subtema_id: null,
        data_agendada: hojeIso,
        tipo: "simulado",
        minutos_estimados: params.minutosEstimados,
        concluido: true,
        concluido_em: new Date().toISOString(),
      });
      if (insertErr) {
        throw new Error(`Falha ao registrar simulado concluído: ${insertErr.message}`);
      }
    }
    return;
  }

  // 1. Verifica se já existe registro hoje para evitar duplicar
  const { data: existingAgenda } = await db
    .from("agenda_itens_usuario")
    .select("id")
    .eq("user_id", userId)
    .eq("subtema_id", params.subtemaId)
    .eq("data_agendada", hojeIso)
    .maybeSingle();

  if (existingAgenda?.id) {
    await db
      .from("agenda_itens_usuario")
      .update({
        concluido: true,
        concluido_em: new Date().toISOString(),
      })
      .eq("id", existingAgenda.id)
      .eq("user_id", userId);
  } else {
    const { error: insertErr } = await db.from("agenda_itens_usuario").insert({
      user_id: userId,
      subtema_id: params.subtemaId,
      data_agendada: hojeIso,
      tipo: params.tipo,
      minutos_estimados: params.minutosEstimados,
      concluido: true,
      concluido_em: new Date().toISOString(),
    });
    if (insertErr) {
      throw new Error(`Falha ao registrar bloco concluído: ${insertErr.message}`);
    }
  }

  // 2. Atualiza memória do algoritmo no subtema
  const [{ data: prog }, { data: tentativasRows }] = await Promise.all([
    db
      .from("progresso_subtema_usuario")
      .select("ciclos_revisao_bons")
      .eq("user_id", userId)
      .eq("subtema_id", params.subtemaId)
      .maybeSingle(),
    db
      .from("respostas_usuario")
      .select("data_resposta, acertou, motivo, dificuldade")
      .eq("user_id", userId)
      .eq("subtema_id", params.subtemaId)
      .order("data_resposta", { ascending: false })
      .limit(25),
  ]);

  const tentativas: TentativaAlgoritmo[] = (tentativasRows ?? []).map((r) => ({
    data: String(r.data_resposta),
    acertou: Boolean(r.acertou),
    motivo: r.motivo as MotivoResposta,
    dificuldade: (r.dificuldade ?? "desconhecida") as Dificuldade,
  }));

  const dEff = calcularDesempenhoEfetivo(tentativas);
  const ciclosAtuais = Number(prog?.ciclos_revisao_bons ?? 0);
  const novosCiclos =
    params.tipo === "revisao" && dEff >= 0.75 ? ciclosAtuais + 1 : ciclosAtuais;

  const fsrs = calcularEstadoFsrs(tentativas, {
    hojeIso,
    incidenciaUser: 0.5,
  });

  const intervaloDias =
    tentativas.length > 0
      ? fsrs.intervaloAlvoDias
      : calcularIntervaloAlvo(dEff, tentativas.length, 0.5, novosCiclos);

  const { error: upsertErr } = await db
    .from("progresso_subtema_usuario")
    .upsert(
      {
        user_id: userId,
        subtema_id: params.subtemaId,
        status: dEff >= 0.8 && tentativas.length >= 10 ? "concluido" : "em_andamento",
        ciclos_revisao_bons: novosCiclos,
        ultima_revisao_em: hojeIso,
        proxima_revisao_em: addDaysIso(hojeIso, intervaloDias),
        estabilidade_dias: fsrs.estabilidadeDias,
        dificuldade_fsrs: fsrs.dificuldadeFsrs,
      },
      { onConflict: "user_id,subtema_id" },
    );

  if (upsertErr) {
    throw new Error(
      `Falha ao atualizar progresso do subtema: ${upsertErr.message}`,
    );
  }
}
