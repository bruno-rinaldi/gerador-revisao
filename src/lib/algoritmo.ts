import type { Dificuldade, MotivoResposta } from "@/lib/parsers/respostas-json";

export type ModoTrilha = "hibrido" | "incidencia" | "trilha";

export interface TentativaAlgoritmo {
  data: string; // YYYY-MM-DD
  acertou: boolean;
  motivo: MotivoResposta;
  dificuldade: Dificuldade;
}

export interface ProvaAlvoConfig {
  instituicao: string;
  peso: number;
  dataProva?: string;
}

export interface AvaliacaoSubtemaInput {
  subtemaSlug: string;
  subtemaNome: string;
  dEff: number; // 0..1
  totalQuestoes: number;
  incidenciaUser: number; // 0..1
  diasSemVer: number;
  ciclosBons: number;
}

export interface AvaliacaoSubtemaResult {
  subtemaSlug: string;
  subtemaNome: string;
  estado: "elegivel" | "em_dia";
  score: number; // 0..100
  intervaloAlvoDias: number;
  diasSemVer: number;
  dEff: number;
  incidenciaUser: number;
  justificativa: string;
}

export interface SubtemaAgendaBase {
  slug: string;
  subtema: string;
  nivel_complexidade: 1 | 2 | 3;
  ordem_pedagogica: number;
}

export interface ItemFilaHoje {
  subtemaSlug: string;
  subtemaNome: string;
  tipo: "revisao" | "estudo_novo";
  minutosEstimados: number;
  score: number | null;
  justificativa: string;
}

const JANELA_TENTATIVAS = 25;
const PRIOR_BAYES_N = 3;
const PRIOR_BAYES_MEDIA = 0.65;
const TETO_INTERVALO_DIAS = 45;

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

function pontuacaoMotivo(acertou: boolean, motivo: MotivoResposta): number {
  if (acertou) {
    return motivo === "chute" ? 0.35 : 1.0;
  }
  switch (motivo) {
    case "atencao":
      return 0.2;
    case "interpretacao":
      return 0.15;
    case "confundi":
    case "nao_classificado":
      return 0.05;
    case "nao_sei":
    default:
      return 0.0;
  }
}

function pesoDificuldade(acertou: boolean, dificuldade: Dificuldade): number {
  if (dificuldade === "facil") return acertou ? 0.8 : 1.2;
  if (dificuldade === "dificil") return acertou ? 1.25 : 0.75;
  return 1.0;
}

/**
 * Calcula Desempenho Efetivo (0..1) nas últimas 25 tentativas, ponderando
 * dificuldade, motivo (incluindo chutes) e suavização bayesiana para n < 5.
 */
export function calcularDesempenhoEfetivo(
  tentativas: TentativaAlgoritmo[],
): number {
  if (tentativas.length === 0) return PRIOR_BAYES_MEDIA;

  const recentes = [...tentativas]
    .sort((a, b) => a.data.localeCompare(b.data))
    .slice(-JANELA_TENTATIVAS);

  let somaPonderada = 0;
  let somaPesos = 0;

  for (const t of recentes) {
    const peso = pesoDificuldade(t.acertou, t.dificuldade);
    const pontos = pontuacaoMotivo(t.acertou, t.motivo);
    somaPonderada += pontos * peso;
    somaPesos += peso;
  }

  if (recentes.length < 5) {
    const ajustado =
      (somaPonderada + PRIOR_BAYES_N * PRIOR_BAYES_MEDIA) /
      (somaPesos + PRIOR_BAYES_N);
    return Number(clamp(ajustado, 0, 1).toFixed(4));
  }

  return Number(clamp(somaPonderada / somaPesos, 0, 1).toFixed(4));
}

/**
 * Calcula incidência normalizada (0..1) por subtema a partir da base CSV compartilhada
 * ponderada pelas provas-alvo do usuário. Retorna mapa vazio (fallback neutro 0.5) sem dados.
 */
export function calcularIncidenciaPonderada(
  provasQuestoes: Array<{ instituicao: string; subtemaSlug: string | null }>,
  provasAlvo: ProvaAlvoConfig[],
): Map<string, number> {
  const resultado = new Map<string, number>();
  if (provasQuestoes.length === 0) return resultado;

  const pesos = new Map<string, number>();
  if (provasAlvo.length > 0) {
    const somaPesos = provasAlvo.reduce((acc, p) => acc + Math.max(0, p.peso), 0);
    for (const p of provasAlvo) {
      if (p.peso > 0 && somaPesos > 0) {
        pesos.set(p.instituicao.trim().toUpperCase(), p.peso / somaPesos);
      }
    }
  } else {
    const bancas = new Set(
      provasQuestoes.map((q) => q.instituicao.trim().toUpperCase()),
    );
    const w = bancas.size > 0 ? 1 / bancas.size : 0;
    for (const b of bancas) pesos.set(b, w);
  }

  const totalPorBanca = new Map<string, number>();
  const contagemPorBancaSubtema = new Map<string, Map<string, number>>();

  for (const q of provasQuestoes) {
    const banca = q.instituicao.trim().toUpperCase();
    if (!pesos.has(banca) || !q.subtemaSlug) continue;

    totalPorBanca.set(banca, (totalPorBanca.get(banca) ?? 0) + 1);
    let subMap = contagemPorBancaSubtema.get(banca);
    if (!subMap) {
      subMap = new Map();
      contagemPorBancaSubtema.set(banca, subMap);
    }
    subMap.set(q.subtemaSlug, (subMap.get(q.subtemaSlug) ?? 0) + 1);
  }

  const bruta = new Map<string, number>();
  for (const [banca, subMap] of contagemPorBancaSubtema.entries()) {
    const total = totalPorBanca.get(banca) ?? 0;
    const pesoBanca = pesos.get(banca) ?? 0;
    if (total === 0 || pesoBanca === 0) continue;

    for (const [slug, count] of subMap.entries()) {
      const freq = count / total;
      bruta.set(slug, (bruta.get(slug) ?? 0) + freq * pesoBanca);
    }
  }

  let maxVal = 0;
  for (const v of bruta.values()) {
    if (v > maxVal) maxVal = v;
  }

  if (maxVal === 0) return resultado;
  for (const [slug, v] of bruta.entries()) {
    resultado.set(slug, Number(clamp(v / maxVal, 0, 1).toFixed(4)));
  }

  return resultado;
}

/**
 * Camada 1: intervalo alvo de revisão em dias (SPEC-007).
 */
export function calcularIntervaloAlvo(
  dEff: number,
  totalQuestoes: number,
  incidenciaUser: number,
  ciclosBons: number,
): number {
  let base: number;
  if (dEff < 0.55) {
    base = 3;
  } else if (dEff < 0.65) {
    base = 7;
  } else if (dEff < 0.75) {
    base = 14;
  } else if (dEff < 0.85 || totalQuestoes < 12) {
    base = 21;
  } else {
    base = 35;
  }

  const fatorIncidencia = 1.15 - 0.3 * clamp(incidenciaUser, 0, 1);
  const fatorMemoria = Math.pow(1.3, Math.max(0, ciclosBons));
  const dias = Math.round(base * fatorIncidencia * fatorMemoria);

  return clamp(dias, 2, TETO_INTERVALO_DIAS);
}

/**
 * Camada 2: aplica trava "em_dia" e calcula Score (45% Incidência + 35% Fraqueza + 20% Atraso).
 */
export function avaliarPrioridadeSubtema(
  input: AvaliacaoSubtemaInput,
): AvaliacaoSubtemaResult {
  const inc = clamp(input.incidenciaUser, 0, 1);
  const dEff = clamp(input.dEff, 0, 1);
  const intervalo = calcularIntervaloAlvo(
    dEff,
    input.totalQuestoes,
    inc,
    input.ciclosBons,
  );

  // Trava "em_dia": tema dominado (>=80%) com menos de 50% do intervalo não fura fila
  if (dEff >= 0.8 && input.diasSemVer < intervalo * 0.5) {
    return {
      subtemaSlug: input.subtemaSlug,
      subtemaNome: input.subtemaNome,
      estado: "em_dia",
      score: 0,
      intervaloAlvoDias: intervalo,
      diasSemVer: input.diasSemVer,
      dEff,
      incidenciaUser: inc,
      justificativa: `Em dia (${Math.round(dEff * 100)}% efetivo · próximo ciclo em ${Math.max(1, intervalo - input.diasSemVer)}d)`,
    };
  }

  const urgenciaAtraso = Math.min(input.diasSemVer / intervalo, 1.5) / 1.5;
  const fraqueza = 1 - dEff;
  const score = Math.round(45 * inc + 35 * fraqueza + 20 * urgenciaAtraso);

  const motivos: string[] = [];
  if (inc >= 0.7) motivos.push("alta incidência");
  if (dEff < 0.65) motivos.push(`desempenho ${Math.round(dEff * 100)}%`);
  if (input.diasSemVer >= intervalo) {
    motivos.push(`atrasado ${Math.max(1, input.diasSemVer - intervalo)}d`);
  }

  return {
    subtemaSlug: input.subtemaSlug,
    subtemaNome: input.subtemaNome,
    estado: "elegivel",
    score: clamp(score, 0, 100),
    intervaloAlvoDias: intervalo,
    diasSemVer: input.diasSemVer,
    dEff,
    incidenciaUser: inc,
    justificativa:
      motivos.length > 0
        ? motivos.join(" · ")
        : `revisão preventiva (${input.diasSemVer}d/${intervalo}d)`,
  };
}

/**
 * Sugestão automática explicada de divisão Revisão × Estudo Novo (SPEC-007).
 */
export function sugerirDivisaoRevisao(
  mesesAteProva: number | null,
  desempenhoMedio: number | null,
  horasSemanais: number | null,
): { pctRevisao: number; pctNovo: number; justificativa: string } {
  let base = 50;
  let fase = "intermediária (3–6m)";
  if (mesesAteProva !== null) {
    if (mesesAteProva > 6) {
      base = 30;
      fase = "base (>6m)";
    } else if (mesesAteProva < 3) {
      base = 75;
      fase = "reta final (<3m)";
    }
  }

  let ajusteDesempenho = 0;
  if (desempenhoMedio !== null) {
    if (desempenhoMedio < 0.65) ajusteDesempenho = 10;
    else if (desempenhoMedio >= 0.8) ajusteDesempenho = -10;
  }

  let ajusteCarga = 0;
  if (horasSemanais !== null) {
    if (horasSemanais < 10) ajusteCarga = 5;
    else if (horasSemanais >= 20) ajusteCarga = -5;
  }

  const pctRevisao = clamp(base + ajusteDesempenho + ajusteCarga, 20, 85);
  const pctNovo = 100 - pctRevisao;

  const partes = [`fase ${fase} (${base}%)`];
  if (ajusteDesempenho !== 0) {
    partes.push(
      `desempenho (${ajusteDesempenho > 0 ? "+" : ""}${ajusteDesempenho}%)`,
    );
  }
  if (ajusteCarga !== 0) {
    partes.push(`carga semanal (${ajusteCarga > 0 ? "+" : ""}${ajusteCarga}%)`);
  }

  return {
    pctRevisao,
    pctNovo,
    justificativa: `Sugestão ${pctRevisao}/${pctNovo}: ${partes.join(" · ")}`,
  };
}

/**
 * Frente A: ordena subtemas novos conforme modo escolhido (`hibrido`, `incidencia`, `trilha`).
 */
export function ordenarAgendaBase(
  subtemasNovos: SubtemaAgendaBase[],
  incidenciaMap: Map<string, number>,
  modo: ModoTrilha = "hibrido",
): SubtemaAgendaBase[] {
  const getInc = (slug: string) => incidenciaMap.get(slug) ?? 0.5;

  return [...subtemasNovos].sort((a, b) => {
    if (modo === "trilha") {
      return a.ordem_pedagogica - b.ordem_pedagogica;
    }
    if (modo === "incidencia") {
      const diff = getInc(b.slug) - getInc(a.slug);
      return diff !== 0 ? diff : a.ordem_pedagogica - b.ordem_pedagogica;
    }
    // hibrido: complexidade (1 -> 2 -> 3), desempate por incidência decrescente
    if (a.nivel_complexidade !== b.nivel_complexidade) {
      return a.nivel_complexidade - b.nivel_complexidade;
    }
    const diffInc = getInc(b.slug) - getInc(a.slug);
    return diffInc !== 0 ? diffInc : a.ordem_pedagogica - b.ordem_pedagogica;
  });
}

/**
 * Monta a fila executável de Hoje respeitando estritamente o tempo da Agenda Fixa (anti-bola de neve).
 */
export function montarFilaHoje(params: {
  revisoesAvaliadas: AvaliacaoSubtemaResult[];
  agendaBaseOrdenada: SubtemaAgendaBase[];
  minutosDisponiveisHoje: number;
  pctRevisao: number;
  minutosPorBloco?: number;
}): ItemFilaHoje[] {
  const bloco = Math.max(15, params.minutosPorBloco ?? 30);
  const totalBlocos = Math.floor(
    Math.max(0, params.minutosDisponiveisHoje) / bloco,
  );
  if (totalBlocos === 0) return [];

  const elegiveis = params.revisoesAvaliadas
    .filter((r) => r.estado === "elegivel")
    .sort((a, b) => b.score - a.score);

  const pctRev = clamp(params.pctRevisao, 0, 100) / 100;
  const alvoBlocosRev = Math.min(
    elegiveis.length,
    Math.round(totalBlocos * pctRev),
  );
  const alvoBlocosNovo = Math.min(
    params.agendaBaseOrdenada.length,
    totalBlocos - alvoBlocosRev,
  );

  const fila: ItemFilaHoje[] = [];

  for (const rev of elegiveis.slice(0, alvoBlocosRev)) {
    fila.push({
      subtemaSlug: rev.subtemaSlug,
      subtemaNome: rev.subtemaNome,
      tipo: "revisao",
      minutosEstimados: bloco,
      score: rev.score,
      justificativa: rev.justificativa,
    });
  }

  for (const novo of params.agendaBaseOrdenada.slice(0, alvoBlocosNovo)) {
    fila.push({
      subtemaSlug: novo.slug,
      subtemaNome: novo.subtema,
      tipo: "estudo_novo",
      minutosEstimados: bloco,
      score: null,
      justificativa: `Estudo novo · Nível ${novo.nivel_complexidade}`,
    });
  }

  return fila;
}
