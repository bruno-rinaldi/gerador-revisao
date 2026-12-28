import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  calcularDesempenhoEfetivo,
  type ProvaAlvoConfig,
} from "@/lib/algoritmo";
import {
  construirArvore6Areas,
  GRANDES_AREAS,
  normalizarGrandeArea,
  type ArvoreAreaNode,
} from "@/lib/areas";
import {
  carregarCatalogoBanco,
  type CatalogoDbRow,
} from "@/lib/catalogo-service";
import type { GrandeAreaCanon } from "@/lib/catalogo-subtemas";
import {
  calcularEvolucaoPorGrandeArea,
  type SerieEvolucaoArea,
} from "@/lib/evolucao-areas";
import { getHojeIso } from "@/lib/hoje-service";
import { isProvaRPlus } from "@/lib/lista-bloco-sugestao";
import {
  chaveNotaCorteCustom,
  normalizarNotasCorteCustomMap,
  type EspecialidadeAcessoDireto,
  type NotaCorteCustomEntry,
  type NotasCorteCustomMap,
} from "@/lib/notas-corte-bancas";
import type { ErroCopiavelItem } from "@/lib/erros-filter";
import { limparNumeralTemaCentral } from "@/lib/parsers/catalogo-trilha";
import {
  mapSimuladoRow,
  type SimuladoUsuarioItem,
} from "@/lib/simulados-service";

export type { ErroCopiavelItem } from "@/lib/erros-filter";
import {
  splitTopicPath,
  type Dificuldade,
  type MotivoResposta,
  type RespostaNormalizada,
} from "@/lib/parsers/respostas-json";
import { fetchAllSupabaseRows } from "@/lib/supabase/pagination";

type GeradorDbClient =
  | ReturnType<typeof createSupabaseAdminClient>
  | Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface RespostaEstatisticaRow {
  id_questao: string;
  data_resposta: string;
  acertou: boolean;
  motivo: MotivoResposta;
  dificuldade: Dificuldade;
  grande_area: string;
  especialidade: string;
  tema_central: string;
  tema?: string;
  tema_path?: string | null;
  caderno_nome?: string | null;
  subtema_id: string | null;
}

export interface ProvaEstatisticaRow {
  instituicao: string;
  ano: number;
  id_questao?: string | null;
  modalidade?: string | null;
  grande_area: string | null;
  tema_central?: string | null;
  subtema_id: string | null;
}

export interface SnapshotEvolucaoRow {
  data_snapshot: string;
  total_respostas: number;
  acerto_geral_pct: number;
  nota_media_q1_pct: number | null;
}

export interface PontoQuadrante {
  nome: string;
  grandeArea: GrandeAreaCanon;
  acertos: number;
  total: number;
  pctAcerto: number;
  quadrante: "Q1" | "Q2" | "Q3" | "Q4";
}

export interface PredicaoBancaItem {
  instituicao: string;
  tier: "Q1" | "Q2" | "Q3";
  peso: number;
  perfilDificuldade: string;
  totalQuestoesBase: number;
  anos: number[];
  notaEstimadaPct: number;
  margemPct: number;
  coberturaPct: number;
  confianca: "Baixa" | "Moderada" | "Alta";
  naPropriaBanca: {
    acertos: number;
    total: number;
    pct: number | null;
  };
  gargalos: Array<{
    tema: string;
    acertoPct: number;
    minhasQuestoes: number;
    incidenciaPct: number;
  }>;
}

export interface AnaliseDesempenhoData {
  totalRespostas: number;
  taxaAcertoGeral: number;
  dEffGeralPct: number;
  totalProvasQuestoes: number;
  /** Bloco 1: somente Grandes Áreas que realmente possuem questões (> 0). */
  arvoreDesempenho: ArvoreAreaNode[];
  /** Bloco 2: pontos reais da Matriz de Quadrantes (65% x 500q). */
  pontosQuadranteAreas: PontoQuadrante[];
  pontosQuadranteTemas: PontoQuadrante[];
  /** Bloco 3: histórico real de snapshots do usuário. */
  evolucaoSnapshots: SnapshotEvolucaoRow[];
  /** Bloco 3 (P08): evolução cronológica semanal por Grande Área. */
  evolucaoPorArea: Partial<Record<GrandeAreaCanon, SerieEvolucaoArea>>;
  /** Bloco 3/4 (P03): simulados e provas na íntegra lançados manualmente pelo usuário. */
  simulados: SimuladoUsuarioItem[];
  /** Bloco 4: predição real apenas para bancas importadas em `provas_questoes`. */
  predicoesProvas: PredicaoBancaItem[];
  /** Bloco 4 (P05): notas de corte customizadas pelo usuário por especialidade/banca. */
  notasCorteCustom: NotasCorteCustomMap;
  /** Radiografia complementar (Erros Teóricos vs. Erros de Execução + IDs copiáveis). */
  motivosErro: Record<MotivoResposta, number>;
  errosExecucao: {
    interpretacao: number;
    atencao: number;
    total: number;
  };
  idsErrosCopiaveis: string[];
  errosCopiaveisDetalhados: ErroCopiavelItem[];
}

// Retrocompatibilidade com testes anteriores (bloco-5b.test.ts)
export type QuadranteTipo =
  | "consolidado"
  | "aprofundar"
  | "critico_alto_volume"
  | "prioridade_maxima";

export interface QuadranteAreaItem {
  grandeArea: GrandeAreaCanon;
  totalQuestoes: number;
  acertos: number;
  pctAcerto: number;
  dEffPct: number;
  quadrante: QuadranteTipo;
  labelQuadrante: string;
}

export interface BancaResumoItem {
  instituicao: string;
  totalQuestoes: number;
  anos: number[];
}

export interface IncidenciaSubtemaItem {
  subtemaId: string;
  subtemaNome: string;
  temaCentral: string;
  grandeArea: GrandeAreaCanon;
  ocorrenciasProvas: number;
  pctProvas: number;
  minhasQuestoes: number;
  meuAcertoPct: number | null;
}

export interface EvolucaoSemanaItem {
  semana: string;
  total: number;
  acertos: number;
  pctAcerto: number;
}

export interface PainelEstatisticasData {
  totalRespostas: number;
  taxaAcertoGeral: number;
  dEffGeralPct: number;
  totalProvasQuestoes: number;
  bancas: BancaResumoItem[];
  quadrantes: QuadranteAreaItem[];
  motivosErro: Record<MotivoResposta, number>;
  evolucaoSemanal: EvolucaoSemanaItem[];
  topIncidencia: IncidenciaSubtemaItem[];
  topFraquezas: Array<{
    subtemaId: string;
    subtemaNome: string;
    temaCentral: string;
    grandeArea: GrandeAreaCanon;
    total: number;
    pctAcerto: number;
    dEffPct: number;
  }>;
}

const LIMIAR_ACERTO_PCT = 65;
const LIMIAR_VOLUME_Q = 500;
const BAYES_M_PRIOR = 5;

interface PerfilBancaCalibrado {
  perfil: string;
  fatorBanca: number;
  dist: { facil: number; media: number; dificil: number };
  aliases: string[];
}

const PERFIS_BANCAS: Record<string, PerfilBancaCalibrado> = {
  IPSEMG: {
    perfil: "Moderada-Alta",
    fatorBanca: 0.99,
    dist: { facil: 0.28, media: 0.47, dificil: 0.25 },
    aliases: ["ipsemg"],
  },
  "PSU MG": {
    perfil: "Alta (Clínica/Casos)",
    fatorBanca: 0.96,
    dist: { facil: 0.22, media: 0.48, dificil: 0.3 },
    aliases: ["psu", "psu mg", "psu-mg"],
  },
  SCMSP: {
    perfil: "Alta",
    fatorBanca: 0.95,
    dist: { facil: 0.2, media: 0.48, dificil: 0.32 },
    aliases: ["scmsp", "santa casa"],
  },
  IAMSPE: {
    perfil: "Moderada-Alta",
    fatorBanca: 0.98,
    dist: { facil: 0.25, media: 0.5, dificil: 0.25 },
    aliases: ["iamspe"],
  },
  UNIFESP: {
    perfil: "Muito Alta",
    fatorBanca: 0.91,
    dist: { facil: 0.16, media: 0.44, dificil: 0.4 },
    aliases: ["unifesp"],
  },
  "USP RP": {
    perfil: "Muito Alta",
    fatorBanca: 0.9,
    dist: { facil: 0.15, media: 0.45, dificil: 0.4 },
    aliases: ["usp rp", "usp-rp", "fmrp"],
  },
  FELUMA: {
    perfil: "Moderada",
    fatorBanca: 1.02,
    dist: { facil: 0.32, media: 0.48, dificil: 0.2 },
    aliases: ["feluma"],
  },
  ENAMED: {
    perfil: "Moderada (Diretrizes)",
    fatorBanca: 1.01,
    dist: { facil: 0.3, media: 0.5, dificil: 0.2 },
    aliases: ["enamed", "inep", "revalida"],
  },
  UNICAMP: {
    perfil: "Muito Alta",
    fatorBanca: 0.92,
    dist: { facil: 0.18, media: 0.44, dificil: 0.38 },
    aliases: ["unicamp"],
  },
  EINSTEIN: {
    perfil: "Alta (Raciocínio)",
    fatorBanca: 0.93,
    dist: { facil: 0.2, media: 0.45, dificil: 0.35 },
    aliases: ["einstein", "hiae"],
  },
  UNESP: {
    perfil: "Moderada-Alta",
    fatorBanca: 0.97,
    dist: { facil: 0.24, media: 0.48, dificil: 0.28 },
    aliases: ["unesp", "botucatu"],
  },
  "SUS SP": {
    perfil: "Moderada (Direta)",
    fatorBanca: 1.01,
    dist: { facil: 0.32, media: 0.46, dificil: 0.22 },
    aliases: ["sus sp", "sus-sp"],
  },
};

function buscarPerfilBanca(instituicao: string): PerfilBancaCalibrado {
  const normInst = instituicao.trim().toUpperCase().replace(/-/g, " ");
  if (PERFIS_BANCAS[normInst]) return PERFIS_BANCAS[normInst];
  const low = instituicao.trim().toLowerCase();
  for (const cfg of Object.values(PERFIS_BANCAS)) {
    if (cfg.aliases.some((al) => low.includes(al))) return cfg;
  }
  return {
    perfil: "Padrão",
    fatorBanca: 1.0,
    dist: { facil: 0.25, media: 0.5, dificil: 0.25 },
    aliases: [low],
  };
}

function classificarQuadranteQ(
  pctAcerto: number,
  total: number,
): "Q1" | "Q2" | "Q3" | "Q4" {
  const altoAcerto = pctAcerto >= LIMIAR_ACERTO_PCT;
  const altoVolume = total >= LIMIAR_VOLUME_Q;
  if (!altoAcerto && !altoVolume) return "Q1";
  if (!altoAcerto && altoVolume) return "Q2";
  if (altoAcerto && altoVolume) return "Q3";
  return "Q4";
}

function classificarQuadranteLegacy(
  pctAcerto: number,
  total: number,
): { quadrante: QuadranteTipo; label: string } {
  const altoAcerto = pctAcerto >= LIMIAR_ACERTO_PCT;
  const altoVolume = total >= LIMIAR_VOLUME_Q;
  if (altoAcerto && altoVolume) {
    return { quadrante: "consolidado", label: "Consolidado (≥65% · ≥500q)" };
  }
  if (altoAcerto && !altoVolume) {
    return { quadrante: "aprofundar", label: "Ganhar volume (≥65% · <500q)" };
  }
  if (!altoAcerto && altoVolume) {
    return {
      quadrante: "critico_alto_volume",
      label: "Revisão cirúrgica (<65% · ≥500q)",
    };
  }
  return {
    quadrante: "prioridade_maxima",
    label: "Prioridade máxima (<65% · <500q)",
  };
}

function getWeekStartIso(dateIso: string): string {
  const dt = new Date(`${dateIso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateIso;
  const day = dt.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

function resolveTier(peso: number): "Q1" | "Q2" | "Q3" {
  if (peso >= 4) return "Q1";
  if (peso === 3) return "Q2";
  return "Q3";
}

/**
 * Motor puro principal da nova página `/estatisticas` (Etapa A).
 * Regra inviolável: ZERO dados fictícios quando `respostas` ou `provas` estão vazios.
 */
export function calcularAnaliseDesempenho(params: {
  respostas: RespostaEstatisticaRow[];
  provas: ProvaEstatisticaRow[];
  catalogo: readonly CatalogoDbRow[];
  provasAlvo: ProvaAlvoConfig[];
  snapshots: SnapshotEvolucaoRow[];
  simulados?: SimuladoUsuarioItem[];
  notasCorteCustom?: NotasCorteCustomMap;
}): AnaliseDesempenhoData {
  const bySubId = new Map(params.catalogo.map((c) => [c.id, c]));

  const motivosErro: Record<MotivoResposta, number> = {
    acerto_consciente: 0,
    nao_classificado: 0,
    nao_sei: 0,
    confundi: 0,
    interpretacao: 0,
    atencao: 0,
    chute: 0,
  };

  let totalAcertos = 0;
  const respostasPorIdQuestao = new Map<string, RespostaEstatisticaRow>();
  const errosIdsOrdenados: string[] = [];
  const errosIdsSeen = new Set<string>();
  const errosDetalhados: ErroCopiavelItem[] = [];
  const errosDiaIdSeen = new Set<string>();

  const respostasOrdenadas = [...params.respostas].sort((a, b) =>
    b.data_resposta.localeCompare(a.data_resposta),
  );

  // Agrupamentos reais por Grande Área, Tema Central e Subtema
  const areaStats = new Map<GrandeAreaCanon, { acertos: number; total: number }>();
  const temaStats = new Map<
    string,
    { nome: string; grandeArea: GrandeAreaCanon; acertos: number; total: number }
  >();
  const subStats = new Map<string, { acertos: number; total: number }>();

  for (const r of respostasOrdenadas) {
    if (r.acertou) totalAcertos += 1;
    motivosErro[r.motivo] = (motivosErro[r.motivo] ?? 0) + 1;

    // Guarda a tentativa mais recente por id_questao para cruzamento 1:1 com provas
    if (!respostasPorIdQuestao.has(r.id_questao)) {
      respostasPorIdQuestao.set(r.id_questao, r);
    }

    const areaCanon = normalizarGrandeArea(r.grande_area, r.especialidade);
    const aStat = areaStats.get(areaCanon) ?? { acertos: 0, total: 0 };
    aStat.total += 1;
    if (r.acertou) aStat.acertos += 1;
    areaStats.set(areaCanon, aStat);

    const catRow = r.subtema_id ? bySubId.get(r.subtema_id) : undefined;
    const temaLimpo = limparNumeralTemaCentral(
      catRow?.bloco_tema ?? r.tema_central ?? "",
    );

    if (!r.acertou || r.motivo === "chute") {
      if (!errosIdsSeen.has(r.id_questao)) {
        errosIdsSeen.add(r.id_questao);
        errosIdsOrdenados.push(r.id_questao);
      }

      const diaKey = `${r.data_resposta}::${r.id_questao}`;
      if (!errosDiaIdSeen.has(diaKey)) {
        errosDiaIdSeen.add(diaKey);
        const segs = splitTopicPath(r.tema_path ?? null);
        const subNome =
          catRow?.subtema ??
          (r.tema && r.tema.toLowerCase() !== "pendente"
            ? r.tema
            : segs.at(-1) ?? "");
        const temaRotulo =
          temaLimpo && temaLimpo.toLowerCase() !== "pendente"
            ? temaLimpo
            : areaCanon;
        const topicoLabel =
          subNome && subNome.toLowerCase() !== temaRotulo.toLowerCase()
            ? `${temaRotulo} · ${subNome}`
            : subNome || temaRotulo;

        errosDetalhados.push({
          idQuestao: r.id_questao,
          dataResposta: r.data_resposta,
          grandeArea: areaCanon,
          temaCentral: temaRotulo,
          subtema: subNome || temaRotulo,
          topicoLabel,
          motivo: r.motivo,
        });
      }
    }
    if (temaLimpo && temaLimpo.toLowerCase() !== "pendente") {
      const key = `${areaCanon}::${temaLimpo.toUpperCase()}`;
      const tStat = temaStats.get(key) ?? {
        nome: temaLimpo,
        grandeArea: areaCanon,
        acertos: 0,
        total: 0,
      };
      tStat.total += 1;
      if (r.acertou) tStat.acertos += 1;
      temaStats.set(key, tStat);
    }

    if (r.subtema_id) {
      const sStat = subStats.get(r.subtema_id) ?? { acertos: 0, total: 0 };
      sStat.total += 1;
      if (r.acertou) sStat.acertos += 1;
      subStats.set(r.subtema_id, sStat);
    }
  }

  // Bloco 1: Árvore expansível real (somente Grandes Áreas com total > 0)
  const normalizadas: RespostaNormalizada[] = params.respostas.map((r) => ({
    source: "estrategia-med",
    id_questao: r.id_questao,
    data: r.data_resposta,
    acertou: r.acertou,
    motivo: r.motivo,
    grande_area: r.grande_area,
    especialidade: r.especialidade,
    tema_central: r.tema_central,
    tema: r.tema ?? r.tema_central,
    tema_path: r.tema_path ?? null,
    topic_segments: splitTopicPath(r.tema_path ?? null),
    topicos: [],
    caderno_id: null,
    caderno_nome: null,
    ano_prova: null,
    dificuldade: r.dificuldade,
    dificuldade_raw: null,
    origem: "QUESTOES",
    data_origem: "api",
  }));

  const arvoreDesempenho =
    params.respostas.length > 0
      ? construirArvore6Areas(normalizadas).filter((node) => node.total > 0)
      : [];

  // Bloco 2: Pontos reais da Matriz de Quadrantes
  const pontosQuadranteAreas: PontoQuadrante[] = GRANDES_AREAS.map(
    (area): PontoQuadrante | null => {
      const stat = areaStats.get(area);
      if (!stat || stat.total === 0) return null;
      const pctAcerto = Number(((stat.acertos / stat.total) * 100).toFixed(1));
      return {
        nome: area,
        grandeArea: area,
        acertos: stat.acertos,
        total: stat.total,
        pctAcerto,
        quadrante: classificarQuadranteQ(pctAcerto, stat.total),
      };
    },
  ).filter((x): x is PontoQuadrante => x !== null);

  const pontosQuadranteTemas: PontoQuadrante[] = [...temaStats.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, 26)
    .map((t) => {
      const pctAcerto = Number(((t.acertos / t.total) * 100).toFixed(1));
      return {
        nome: t.nome,
        grandeArea: t.grandeArea,
        acertos: t.acertos,
        total: t.total,
        pctAcerto,
        quadrante: classificarQuadranteQ(pctAcerto, t.total),
      };
    });

  // Bloco 4: Predição real por banca (exclusivamente Acesso Direto e restrita silenciosamente às Provas-Alvo quando cadastradas)
  const normBancaKey = (s: string) =>
    s.trim().toUpperCase().replace(/-/g, " ").replace(/\s+/g, " ");
  const pesoPorBanca = new Map<string, number>();
  for (const p of params.provasAlvo) {
    const key = normBancaKey(p.instituicao);
    if (key) pesoPorBanca.set(key, p.peso);
  }

  const taxaAcertoGeral =
    params.respostas.length > 0
      ? Number(((totalAcertos / params.respostas.length) * 100).toFixed(1))
      : 0;

  // Estatísticas empíricas por dificuldade (para calibrar rigor das bancas)
  const statsDif: Record<"facil" | "media" | "dificil", { total: number; pontos: number }> = {
    facil: { total: 0, pontos: 0 },
    media: { total: 0, pontos: 0 },
    dificil: { total: 0, pontos: 0 },
  };
  let ptsGlobalSolidos = 0;
  for (const r of params.respostas) {
    const pts = r.acertou && r.motivo !== "chute" ? 1 : 0;
    ptsGlobalSolidos += pts;
    if (r.dificuldade === "facil" || r.dificuldade === "media" || r.dificuldade === "dificil") {
      statsDif[r.dificuldade].total += 1;
      statsDif[r.dificuldade].pontos += pts;
    }
  }
  const priorGlobalFrac =
    params.respostas.length > 0 ? ptsGlobalSolidos / params.respostas.length : 0.5;
  const totalDifConhecida =
    statsDif.facil.total + statsDif.media.total + statsDif.dificil.total;

  const provasPorBanca = new Map<string, ProvaEstatisticaRow[]>();
  for (const p of params.provas) {
    const inst = p.instituicao.trim();
    if (!inst) continue;
    // Blindagem estatística: provas R+ não entram na predição de Acesso Direto
    if (isProvaRPlus(p.modalidade, inst)) continue;
    // Quando o usuário cadastrou Provas-Alvo, mostra silenciosamente apenas elas
    if (pesoPorBanca.size > 0 && !pesoPorBanca.has(normBancaKey(inst))) {
      continue;
    }
    const list = provasPorBanca.get(inst) ?? [];
    list.push(p);
    provasPorBanca.set(inst, list);
  }

  const predicoesProvas: PredicaoBancaItem[] = [];

  for (const [instituicao, listaProvas] of provasPorBanca.entries()) {
    const peso = pesoPorBanca.get(normBancaKey(instituicao)) ?? 2;
    const tier = resolveTier(peso);
    const perfilCfg = buscarPerfilBanca(instituicao);
    const anos = [...new Set(listaProvas.map((q) => q.ano))].sort((a, b) => b - a);

    // Cruzamento 1:1 na própria banca via id_questao + fallback por caderno_nome (sem duplicar)
    let propriaTotal = 0;
    let propriaAcertos = 0;
    const idsContadosBanca = new Set<string>();
    for (const q of listaProvas) {
      if (!q.id_questao) continue;
      const resp = respostasPorIdQuestao.get(q.id_questao);
      if (resp && !idsContadosBanca.has(resp.id_questao)) {
        idsContadosBanca.add(resp.id_questao);
        propriaTotal += 1;
        if (resp.acertou) propriaAcertos += 1;
      }
    }
    for (const r of respostasOrdenadas) {
      if (!r.caderno_nome || idsContadosBanca.has(r.id_questao)) continue;
      const cnLow = r.caderno_nome.toLowerCase();
      if (perfilCfg.aliases.some((al) => al && cnLow.includes(al))) {
        idsContadosBanca.add(r.id_questao);
        propriaTotal += 1;
        if (r.acertou) propriaAcertos += 1;
      }
    }

    // P03: integra resultados de simulados/provas na íntegra feitos em papel para a própria banca
    const instNorm = instituicao.trim().toLowerCase().replace(/-/g, " ");
    for (const sim of params.simulados ?? []) {
      const simLow = sim.banca.trim().toLowerCase();
      const simNorm = simLow.replace(/-/g, " ");
      const matchBanca =
        simNorm === instNorm ||
        simNorm.includes(instNorm) ||
        instNorm.includes(simNorm) ||
        perfilCfg.aliases.some(
          (al) => al && (simLow.includes(al) || simNorm.includes(al)),
        );
      if (matchBanca) {
        propriaTotal += sim.total_questoes;
        propriaAcertos += sim.total_acertos;
      }
    }

    // Incidência por tema dentro desta banca
    const temaCountBanca = new Map<
      string,
      { label: string; count: number; subIds: Set<string>; area: GrandeAreaCanon }
    >();
    let totalClassificadas = 0;

    for (const q of listaProvas) {
      const catRow = q.subtema_id ? bySubId.get(q.subtema_id) : undefined;
      const temaLabel = limparNumeralTemaCentral(
        catRow?.bloco_tema ?? q.tema_central ?? "",
      );
      if (!temaLabel) continue;
      totalClassificadas += 1;
      const areaCanon = catRow
        ? catRow.grande_area
        : normalizarGrandeArea(q.grande_area ?? "Clínica Médica");
      const key = `${areaCanon}::${temaLabel.toUpperCase()}`;
      const cur = temaCountBanca.get(key) ?? {
        label: temaLabel,
        count: 0,
        subIds: new Set<string>(),
        area: areaCanon,
      };
      cur.count += 1;
      if (q.subtema_id) cur.subIds.add(q.subtema_id);
      temaCountBanca.set(key, cur);
    }

    let somaPonderada = 0;
    let pesoCoberto = 0;
    const gargalosCandidatos: Array<{
      tema: string;
      acertoPct: number;
      minhasQuestoes: number;
      incidenciaPct: number;
      impactoPerda: number;
    }> = [];

    for (const [key, info] of temaCountBanca.entries()) {
      const incFrac = totalClassificadas > 0 ? info.count / totalClassificadas : 0;
      const incPct = Number((incFrac * 100).toFixed(2));

      const statTema = temaStats.get(key);
      let minhasQ = statTema?.total ?? 0;
      let meusAcertos = statTema?.acertos ?? 0;

      if (minhasQ === 0 && info.subIds.size > 0) {
        for (const sid of info.subIds) {
          const st = subStats.get(sid);
          if (st) {
            minhasQ += st.total;
            meusAcertos += st.acertos;
          }
        }
      }

      if (minhasQ > 0) {
        // Suavização Bayesiana (m = 5): evita extremos com 1 ou 2 questões
        const accSuav =
          (meusAcertos + BAYES_M_PRIOR * priorGlobalFrac) /
          (minhasQ + BAYES_M_PRIOR);
        const accRealPct = Number(((meusAcertos / minhasQ) * 100).toFixed(1));
        somaPonderada += incFrac * (accSuav * 100);
        pesoCoberto += incFrac;
        gargalosCandidatos.push({
          tema: info.label,
          acertoPct: accRealPct,
          minhasQuestoes: minhasQ,
          incidenciaPct: incPct,
          impactoPerda: incFrac * (100 - accRealPct),
        });
      }
    }

    const coberturaPct = Number((pesoCoberto * 100).toFixed(1));
    const notaBase =
      somaPonderada + (1 - pesoCoberto) * (priorGlobalFrac * 100);

    // Ajuste pelo perfil de dificuldade da banca (+ empírico se >= 10 questões com dificuldade)
    let fatorDif = perfilCfg.fatorBanca;
    if (totalDifConhecida >= 10) {
      let accEsp = 0;
      for (const k of ["facil", "media", "dificil"] as const) {
        const s = statsDif[k];
        const accD = (s.pontos + 3 * priorGlobalFrac) / (s.total + 3);
        accEsp += perfilCfg.dist[k] * accD;
      }
      fatorDif =
        (accEsp / Math.max(0.15, priorGlobalFrac)) *
        (0.5 + 0.5 * perfilCfg.fatorBanca);
    }

    const notaEstimadaPct =
      params.respostas.length === 0
        ? 0
        : Number(Math.max(0, Math.min(100, notaBase * fatorDif)).toFixed(1));

    const margemPct =
      params.respostas.length === 0
        ? 0
        : Number(
            Math.max(
              2.5,
              Math.min(
                12,
                18 / Math.sqrt(Math.max(1, params.respostas.length)) +
                  (1 - coberturaPct / 100) * 6,
              ),
            ).toFixed(1),
          );

    const confianca: "Baixa" | "Moderada" | "Alta" =
      coberturaPct >= 60 && params.respostas.length >= 100
        ? "Alta"
        : coberturaPct >= 25 && params.respostas.length >= 20
          ? "Moderada"
          : "Baixa";

    const gargalos = gargalosCandidatos
      .sort((a, b) => b.impactoPerda - a.impactoPerda)
      .slice(0, 10)
      .map(({ tema, acertoPct, minhasQuestoes, incidenciaPct }) => ({
        tema,
        acertoPct,
        minhasQuestoes,
        incidenciaPct,
      }));

    predicoesProvas.push({
      instituicao,
      tier,
      peso,
      perfilDificuldade: perfilCfg.perfil,
      totalQuestoesBase: listaProvas.length,
      anos,
      notaEstimadaPct,
      margemPct,
      coberturaPct,
      confianca,
      naPropriaBanca: {
        acertos: propriaAcertos,
        total: propriaTotal,
        pct:
          propriaTotal > 0
            ? Number(((propriaAcertos / propriaTotal) * 100).toFixed(1))
            : null,
      },
      gargalos,
    });
  }

  predicoesProvas.sort(
    (a, b) => b.peso - a.peso || a.instituicao.localeCompare(b.instituicao),
  );

  const dEffGeral =
    params.respostas.length > 0
      ? calcularDesempenhoEfetivo(
          params.respostas.map((r) => ({
            data: r.data_resposta,
            acertou: r.acertou,
            motivo: r.motivo,
            dificuldade: r.dificuldade,
          })),
        )
      : 0;

  return {
    totalRespostas: params.respostas.length,
    taxaAcertoGeral,
    dEffGeralPct: Math.round(dEffGeral * 100),
    totalProvasQuestoes: params.provas.length,
    arvoreDesempenho,
    pontosQuadranteAreas,
    pontosQuadranteTemas,
    evolucaoSnapshots: [...params.snapshots].sort((a, b) =>
      a.data_snapshot.localeCompare(b.data_snapshot),
    ),
    evolucaoPorArea: calcularEvolucaoPorGrandeArea(params.respostas),
    simulados: [...(params.simulados ?? [])].sort((a, b) =>
      a.data_realizacao.localeCompare(b.data_realizacao),
    ),
    predicoesProvas,
    notasCorteCustom: params.notasCorteCustom ?? {},
    motivosErro,
    errosExecucao: {
      interpretacao: motivosErro.interpretacao,
      atencao: motivosErro.atencao,
      total: motivosErro.interpretacao + motivosErro.atencao,
    },
    idsErrosCopiaveis: errosIdsOrdenados,
    errosCopiaveisDetalhados: errosDetalhados,
  };
}

/**
 * Mantida para compatibilidade com a suíte TDD do Bloco 5B (`tests/unit/bloco-5b.test.ts`).
 */
export function calcularEstatisticasPainel(params: {
  respostas: RespostaEstatisticaRow[];
  provas: ProvaEstatisticaRow[];
  catalogo: readonly CatalogoDbRow[];
}): PainelEstatisticasData {
  const bySubId = new Map(params.catalogo.map((c) => [c.id, c]));

  const motivosErro: Record<MotivoResposta, number> = {
    acerto_consciente: 0,
    nao_classificado: 0,
    nao_sei: 0,
    confundi: 0,
    interpretacao: 0,
    atencao: 0,
    chute: 0,
  };

  const areaBuckets = new Map<GrandeAreaCanon, RespostaEstatisticaRow[]>();
  for (const area of GRANDES_AREAS) areaBuckets.set(area, []);

  const subBuckets = new Map<string, RespostaEstatisticaRow[]>();
  const weekBuckets = new Map<string, { total: number; acertos: number }>();

  let totalAcertos = 0;

  for (const r of params.respostas) {
    if (r.acertou) totalAcertos += 1;
    motivosErro[r.motivo] = (motivosErro[r.motivo] ?? 0) + 1;

    const areaCanon = normalizarGrandeArea(r.grande_area, r.especialidade);
    areaBuckets.get(areaCanon)!.push(r);

    if (r.subtema_id && bySubId.has(r.subtema_id)) {
      const list = subBuckets.get(r.subtema_id) ?? [];
      list.push(r);
      subBuckets.set(r.subtema_id, list);
    }

    const week = getWeekStartIso(r.data_resposta);
    const w = weekBuckets.get(week) ?? { total: 0, acertos: 0 };
    w.total += 1;
    if (r.acertou) w.acertos += 1;
    weekBuckets.set(week, w);
  }

  const quadrantes: QuadranteAreaItem[] = GRANDES_AREAS.map((area) => {
    const lista = areaBuckets.get(area) ?? [];
    const acertos = lista.filter((r) => r.acertou).length;
    const pctAcerto =
      lista.length > 0 ? Math.round((acertos / lista.length) * 100) : 0;
    const dEff = calcularDesempenhoEfetivo(
      lista.map((r) => ({
        data: r.data_resposta,
        acertou: r.acertou,
        motivo: r.motivo,
        dificuldade: r.dificuldade,
      })),
    );
    const { quadrante, label } = classificarQuadranteLegacy(
      pctAcerto,
      lista.length,
    );
    return {
      grandeArea: area,
      totalQuestoes: lista.length,
      acertos,
      pctAcerto,
      dEffPct: Math.round(dEff * 100),
      quadrante,
      labelQuadrante: label,
    };
  });

  const evolucaoSemanal: EvolucaoSemanaItem[] = [...weekBuckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12)
    .map(([semana, v]) => ({
      semana,
      total: v.total,
      acertos: v.acertos,
      pctAcerto: v.total > 0 ? Math.round((v.acertos / v.total) * 100) : 0,
    }));

  const bancaMap = new Map<string, { total: number; anos: Set<number> }>();
  const provaSubCount = new Map<string, number>();

  for (const p of params.provas) {
    const inst = p.instituicao.trim();
    const b = bancaMap.get(inst) ?? { total: 0, anos: new Set<number>() };
    b.total += 1;
    b.anos.add(p.ano);
    bancaMap.set(inst, b);

    if (p.subtema_id && bySubId.has(p.subtema_id)) {
      provaSubCount.set(
        p.subtema_id,
        (provaSubCount.get(p.subtema_id) ?? 0) + 1,
      );
    }
  }

  const bancas: BancaResumoItem[] = [...bancaMap.entries()]
    .map(([instituicao, info]) => ({
      instituicao,
      totalQuestoes: info.total,
      anos: [...info.anos].sort((a, b) => b - a),
    }))
    .sort((a, b) => b.totalQuestoes - a.totalQuestoes);

  const totalProvasClassificadas = [...provaSubCount.values()].reduce(
    (acc, v) => acc + v,
    0,
  );

  const topIncidencia: IncidenciaSubtemaItem[] = [...provaSubCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([subtemaId, count]) => {
      const sub = bySubId.get(subtemaId)!;
      const minhas = subBuckets.get(subtemaId) ?? [];
      const meusAcertos = minhas.filter((m) => m.acertou).length;

      return {
        subtemaId,
        subtemaNome: sub.subtema,
        temaCentral: limparNumeralTemaCentral(sub.bloco_tema),
        grandeArea: sub.grande_area,
        ocorrenciasProvas: count,
        pctProvas:
          totalProvasClassificadas > 0
            ? Number(((count / totalProvasClassificadas) * 100).toFixed(1))
            : 0,
        minhasQuestoes: minhas.length,
        meuAcertoPct:
          minhas.length > 0
            ? Math.round((meusAcertos / minhas.length) * 100)
            : null,
      };
    });

  const topFraquezas = [...subBuckets.entries()]
    .filter(([, lista]) => lista.length >= 3)
    .map(([subtemaId, lista]) => {
      const sub = bySubId.get(subtemaId)!;
      const acertos = lista.filter((r) => r.acertou).length;
      const dEff = calcularDesempenhoEfetivo(
        lista.map((r) => ({
          data: r.data_resposta,
          acertou: r.acertou,
          motivo: r.motivo,
          dificuldade: r.dificuldade,
        })),
      );
      return {
        subtemaId,
        subtemaNome: sub.subtema,
        temaCentral: limparNumeralTemaCentral(sub.bloco_tema),
        grandeArea: sub.grande_area,
        total: lista.length,
        pctAcerto: Math.round((acertos / lista.length) * 100),
        dEffPct: Math.round(dEff * 100),
      };
    })
    .sort((a, b) => a.dEffPct - b.dEffPct)
    .slice(0, 10);

  const dEffGeral = calcularDesempenhoEfetivo(
    params.respostas.map((r) => ({
      data: r.data_resposta,
      acertou: r.acertou,
      motivo: r.motivo,
      dificuldade: r.dificuldade,
    })),
  );

  return {
    totalRespostas: params.respostas.length,
    taxaAcertoGeral:
      params.respostas.length > 0
        ? Math.round((totalAcertos / params.respostas.length) * 100)
        : 0,
    dEffGeralPct: Math.round(dEffGeral * 100),
    totalProvasQuestoes: params.provas.length,
    bancas,
    quadrantes,
    motivosErro,
    evolucaoSemanal,
    topIncidencia,
    topFraquezas,
  };
}

export async function carregarAnaliseDesempenhoUsuario(
  db: GeradorDbClient,
  userId: string,
): Promise<AnaliseDesempenhoData> {
  const [
    catalogo,
    respostasRows,
    provasRows,
    { data: configRow },
    { data: snapshotsRows },
    simuladosResult,
  ] = await Promise.all([
    carregarCatalogoBanco(db),
    fetchAllSupabaseRows((from, to) =>
      db
        .from("respostas_usuario")
        .select(
          "id_questao, data_resposta, acertou, motivo, dificuldade, grande_area, especialidade, tema_central, tema, tema_path, caderno_nome, subtema_id",
          { count: "exact" },
        )
        .eq("user_id", userId)
        .order("data_resposta", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllSupabaseRows((from, to) =>
      db
        .from("provas_questoes")
        .select(
          "instituicao, ano, id_questao, modalidade, grande_area, tema_central, subtema_id",
          { count: "exact" },
        )
        .order("id", { ascending: true })
        .range(from, to),
    ),
    db
      .from("config_estudo_usuario")
      .select("provas_alvo, notas_corte_custom")
      .eq("user_id", userId)
      .maybeSingle(),
    db
      .from("historico_evolucao_usuario")
      .select("data_snapshot, total_respostas, acerto_geral_pct, nota_media_q1_pct")
      .eq("user_id", userId)
      .order("data_snapshot", { ascending: true })
      .limit(180),
    db
      .from("simulados_usuario")
      .select(
        "id, data_realizacao, banca, ano, titulo, total_questoes, total_acertos, tempo_minutos, acertos_por_area, observacoes",
      )
      .eq("user_id", userId)
      .order("data_realizacao", { ascending: true })
      .limit(180),
  ]);

  const respostas: RespostaEstatisticaRow[] = (respostasRows ?? []).map((r) => ({
    id_questao: String(r.id_questao),
    data_resposta: String(r.data_resposta),
    acertou: Boolean(r.acertou),
    motivo: r.motivo as MotivoResposta,
    dificuldade: (r.dificuldade ?? "desconhecida") as Dificuldade,
    grande_area: String(r.grande_area),
    especialidade: String(r.especialidade),
    tema_central: String(r.tema_central),
    tema: r.tema ? String(r.tema) : String(r.tema_central),
    tema_path: r.tema_path ? String(r.tema_path) : null,
    caderno_nome: r.caderno_nome ? String(r.caderno_nome) : null,
    subtema_id: r.subtema_id ? String(r.subtema_id) : null,
  }));

  const provas: ProvaEstatisticaRow[] = (provasRows ?? []).map((p) => ({
    instituicao: String(p.instituicao),
    ano: Number(p.ano),
    id_questao: p.id_questao ? String(p.id_questao) : null,
    modalidade: p.modalidade ? String(p.modalidade) : null,
    grande_area: p.grande_area ? String(p.grande_area) : null,
    tema_central: p.tema_central ? String(p.tema_central) : null,
    subtema_id: p.subtema_id ? String(p.subtema_id) : null,
  }));

  const provasAlvo: ProvaAlvoConfig[] = Array.isArray(configRow?.provas_alvo)
    ? (configRow.provas_alvo as ProvaAlvoConfig[])
    : [];

  const snapshots: SnapshotEvolucaoRow[] = (snapshotsRows ?? []).map((s) => ({
    data_snapshot: String(s.data_snapshot),
    total_respostas: Number(s.total_respostas ?? 0),
    acerto_geral_pct: Number(s.acerto_geral_pct ?? 0),
    nota_media_q1_pct:
      s.nota_media_q1_pct !== null && s.nota_media_q1_pct !== undefined
        ? Number(s.nota_media_q1_pct)
        : null,
  }));

  const simulados: SimuladoUsuarioItem[] =
    !simuladosResult.error && Array.isArray(simuladosResult.data)
      ? simuladosResult.data.map((row) =>
          mapSimuladoRow(row as Record<string, unknown>),
        )
      : [];

  const notasCorteCustom = normalizarNotasCorteCustomMap(
    configRow?.notas_corte_custom,
  );

  return calcularAnaliseDesempenho({
    respostas,
    provas,
    catalogo,
    provasAlvo,
    snapshots,
    simulados,
    notasCorteCustom,
  });
}

/**
 * Salva ou restaura (quando `entry === null`) a nota de corte personalizada de uma
 * banca/especialidade em `gerador_revisao.config_estudo_usuario.notas_corte_custom` (P05).
 */
export async function salvarNotaCorteCustomUsuario(
  db: GeradorDbClient,
  userId: string,
  params: {
    banca: string;
    especialidade: EspecialidadeAcessoDireto;
    entry: NotaCorteCustomEntry | null;
  },
): Promise<NotasCorteCustomMap> {
  const { data: existing, error: readErr } = await db
    .from("config_estudo_usuario")
    .select("notas_corte_custom")
    .eq("user_id", userId)
    .maybeSingle();

  if (readErr) {
    throw new Error(`Falha ao ler notas de corte customizadas: ${readErr.message}`);
  }

  const mapaAtual = normalizarNotasCorteCustomMap(existing?.notas_corte_custom);
  const chave = chaveNotaCorteCustom(params.especialidade, params.banca);

  if (params.entry === null) {
    delete mapaAtual[chave];
  } else {
    mapaAtual[chave] = {
      primeiraFasePct: Number(params.entry.primeiraFasePct.toFixed(1)),
      notaFinalPct:
        params.entry.notaFinalPct !== null
          ? Number(params.entry.notaFinalPct.toFixed(1))
          : null,
      ...(params.entry.observacao?.trim()
        ? { observacao: params.entry.observacao.trim().slice(0, 140) }
        : {}),
    };
  }

  const { error: upsertErr } = await db
    .from("config_estudo_usuario")
    .upsert(
      {
        user_id: userId,
        notas_corte_custom: mapaAtual,
      },
      { onConflict: "user_id" },
    );

  if (upsertErr) {
    throw new Error(`Falha ao salvar nota de corte customizada: ${upsertErr.message}`);
  }

  return mapaAtual;
}

/**
 * Grava (ou atualiza) o snapshot diário real do usuário em `historico_evolucao_usuario`.
 * Não grava quando `totalRespostas === 0` (regra de zero dados fictícios).
 */
export async function registrarSnapshotEvolucaoUsuario(
  db: GeradorDbClient,
  userId: string,
  dataIso = getHojeIso(),
): Promise<{ saved: boolean; reason?: string; snapshot?: SnapshotEvolucaoRow }> {
  const analise = await carregarAnaliseDesempenhoUsuario(db, userId);

  if (analise.totalRespostas === 0) {
    return {
      saved: false,
      reason:
        "Resolva e consolide pelo menos 1 questão antes de registrar um snapshot.",
    };
  }

  const q1 = analise.predicoesProvas.filter((p) => p.tier === "Q1");
  const poolNotas = q1.length > 0 ? q1 : analise.predicoesProvas;
  const notaMediaQ1 =
    poolNotas.length > 0
      ? Number(
          (
            poolNotas.reduce((acc, p) => acc + p.notaEstimadaPct, 0) /
            poolNotas.length
          ).toFixed(2),
        )
      : null;

  const { error } = await db.from("historico_evolucao_usuario").upsert(
    {
      user_id: userId,
      data_snapshot: dataIso,
      total_respostas: analise.totalRespostas,
      acerto_geral_pct: analise.taxaAcertoGeral,
      nota_media_q1_pct: notaMediaQ1,
    },
    { onConflict: "user_id,data_snapshot" },
  );

  if (error) {
    throw new Error(`Falha ao registrar snapshot de evolução: ${error.message}`);
  }

  return {
    saved: true,
    snapshot: {
      data_snapshot: dataIso,
      total_respostas: analise.totalRespostas,
      acerto_geral_pct: analise.taxaAcertoGeral,
      nota_media_q1_pct: notaMediaQ1,
    },
  };
}
