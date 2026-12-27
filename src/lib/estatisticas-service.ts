import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { calcularDesempenhoEfetivo } from "@/lib/algoritmo";
import { GRANDES_AREAS, normalizarGrandeArea } from "@/lib/areas";
import {
  carregarCatalogoBanco,
  type CatalogoDbRow,
} from "@/lib/catalogo-service";
import type { GrandeAreaCanon } from "@/lib/catalogo-subtemas";
import { limparNumeralTemaCentral } from "@/lib/parsers/catalogo-trilha";
import type { Dificuldade, MotivoResposta } from "@/lib/parsers/respostas-json";

type ServerDb = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface RespostaEstatisticaRow {
  id_questao: string;
  data_resposta: string;
  acertou: boolean;
  motivo: MotivoResposta;
  dificuldade: Dificuldade;
  grande_area: string;
  especialidade: string;
  tema_central: string;
  subtema_id: string | null;
}

export interface ProvaEstatisticaRow {
  instituicao: string;
  ano: number;
  grande_area: string | null;
  subtema_id: string | null;
}

export type QuadranteTipo =
  | "consolidado" // >= 65% e >= 500q
  | "aprofundar" // >= 65% e < 500q
  | "critico_alto_volume" // < 65% e >= 500q
  | "prioridade_maxima"; // < 65% e < 500q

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
  semana: string; // YYYY-MM-DD (segunda-feira da semana)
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

function getWeekStartIso(dateIso: string): string {
  const dt = new Date(`${dateIso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateIso;
  const day = dt.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

function classificarQuadrante(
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

/**
 * Função pura que cruza respostas individuais do usuário com a base compartilhada
 * de provas antigas (`provas_questoes`) e o catálogo SPEC-009.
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
      let list = subBuckets.get(r.subtema_id);
      if (!list) {
        list = [];
        subBuckets.set(r.subtema_id, list);
      }
      list.push(r);
    }

    const week = getWeekStartIso(r.data_resposta);
    const w = weekBuckets.get(week) ?? { total: 0, acertos: 0 };
    w.total += 1;
    if (r.acertou) w.acertos += 1;
    weekBuckets.set(week, w);
  }

  // Matriz de Quadrantes (65% / 500 questões) por Grande Área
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
    const { quadrante, label } = classificarQuadrante(pctAcerto, lista.length);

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

  // Evolução semanal (últimas 12 semanas com dados)
  const evolucaoSemanal: EvolucaoSemanaItem[] = [...weekBuckets.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12)
    .map(([semana, v]) => ({
      semana,
      total: v.total,
      acertos: v.acertos,
      pctAcerto: v.total > 0 ? Math.round((v.acertos / v.total) * 100) : 0,
    }));

  // Bancas e Incidência na base compartilhada de provas
  const bancaMap = new Map<string, { total: number; anos: Set<number> }>();
  const provaSubCount = new Map<string, number>();

  for (const p of params.provas) {
    const inst = p.instituicao.trim();
    const b = bancaMap.get(inst) ?? { total: 0, anos: new Set<number>() };
    b.total += 1;
    b.anos.add(p.ano);
    bancaMap.set(inst, b);

    if (p.subtema_id && bySubId.has(p.subtema_id)) {
      provaSubCount.set(p.subtema_id, (provaSubCount.get(p.subtema_id) ?? 0) + 1);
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

  // Ranking de fraquezas (subtemas com >= 3 questões ordenados pelo menor dEff)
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

export async function carregarEstatisticasUsuario(
  db: ServerDb,
  userId: string,
): Promise<PainelEstatisticasData> {
  const [catalogo, { data: respostasRows }, { data: provasRows }] =
    await Promise.all([
      carregarCatalogoBanco(db),
      db
        .from("respostas_usuario")
        .select(
          "id_questao, data_resposta, acertou, motivo, dificuldade, grande_area, especialidade, tema_central, subtema_id",
        )
        .eq("user_id", userId)
        .order("data_resposta", { ascending: false })
        .limit(5000),
      db
        .from("provas_questoes")
        .select("instituicao, ano, grande_area, subtema_id")
        .limit(12000),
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
    subtema_id: r.subtema_id ? String(r.subtema_id) : null,
  }));

  const provas: ProvaEstatisticaRow[] = (provasRows ?? []).map((p) => ({
    instituicao: String(p.instituicao),
    ano: Number(p.ano),
    grande_area: p.grande_area ? String(p.grande_area) : null,
    subtema_id: p.subtema_id ? String(p.subtema_id) : null,
  }));

  return calcularEstatisticasPainel({ respostas, provas, catalogo });
}
