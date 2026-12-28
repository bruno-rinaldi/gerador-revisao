import { normalizarGrandeArea } from "@/lib/areas";
import type { GrandeAreaCanon } from "@/lib/catalogo-subtemas";
import type { SimuladoUsuarioItem } from "@/lib/simulados-service";

export const CINCO_GRANDES_AREAS_PESO_IGUAL: readonly GrandeAreaCanon[] = [
  "Clínica Médica",
  "Cirurgia",
  "Ginecologia e Obstetrícia",
  "Pediatria",
  "Medicina Preventiva",
] as const;

export interface PontoEvolucaoArea {
  dataSemana: string; // Segunda-feira ISO (YYYY-MM-DD)
  questoesSemana: number;
  acertoSemanaPct: number;
  questoesAcumuladas: number;
  acertoAcumuladoPct: number;
}

export interface SerieEvolucaoArea {
  grandeArea: GrandeAreaCanon;
  totalQuestoes: number;
  acertoAtualPct: number;
  tendenciaPp: number;
  pontos: PontoEvolucaoArea[];
}

export interface RetornoPorHoraAreaItem {
  grandeArea: GrandeAreaCanon;
  total: number;
  acertos: number;
  acertoPct: number;
  /** Diferença positiva quando abaixo do corte de referência (`corte - acerto`). */
  deficitPp: number;
  /** Delta assinado frente ao corte (`acerto - corte`). */
  deltaCortePp: number;
  /** Score de retorno marginal (peso 20% + penalização por retornos decrescentes acima do corte). */
  scoreRoi: number;
}

export interface ResultadoRetornoPorHora {
  corteReferenciaPct: number;
  ranking: RetornoPorHoraAreaItem[];
  destaque: RetornoPorHoraAreaItem | null;
}

export interface PontoSimuladoArea {
  id: string;
  data_realizacao: string;
  banca: string;
  ano: number | null;
  acertos: number;
  total: number;
  nota_pct: number;
}

function segundaFeiraSemanaIso(dataIso: string): string {
  const clean = dataIso.slice(0, 10);
  const [y, m, d] = clean.split("-").map(Number);
  if (!y || !m || !d) return clean;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Dom .. 6=Sab
  const offset = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + offset);
  return dt.toISOString().slice(0, 10);
}

/**
 * Agrupa cronologicamente por semana (segunda-feira) as respostas reais de cada
 * uma das 6 Grandes Áreas, calculando acerto semanal e acumulado (P08).
 */
export function calcularEvolucaoPorGrandeArea(
  respostas: ReadonlyArray<{
    data_resposta: string;
    acertou: boolean;
    grande_area: string;
  }>,
): Partial<Record<GrandeAreaCanon, SerieEvolucaoArea>> {
  const buckets = new Map<
    GrandeAreaCanon,
    Map<string, { total: number; acertos: number }>
  >();

  for (const r of respostas) {
    if (!r.data_resposta) continue;
    const area = normalizarGrandeArea(r.grande_area);
    const semana = segundaFeiraSemanaIso(r.data_resposta);
    const byWeek = buckets.get(area) ?? new Map();
    const cur = byWeek.get(semana) ?? { total: 0, acertos: 0 };
    cur.total += 1;
    if (r.acertou) cur.acertos += 1;
    byWeek.set(semana, cur);
    buckets.set(area, byWeek);
  }

  const out: Partial<Record<GrandeAreaCanon, SerieEvolucaoArea>> = {};

  for (const [area, byWeek] of buckets.entries()) {
    const semanasOrdenadas = [...byWeek.entries()].sort((a, b) =>
      a[0].localeCompare(b[0]),
    );

    let acumTotal = 0;
    let acumAcertos = 0;
    const pontos: PontoEvolucaoArea[] = [];

    for (const [dataSemana, stats] of semanasOrdenadas) {
      acumTotal += stats.total;
      acumAcertos += stats.acertos;
      const acertoSemanaPct = Number(
        ((stats.acertos / stats.total) * 100).toFixed(1),
      );
      const acertoAcumuladoPct = Number(
        ((acumAcertos / acumTotal) * 100).toFixed(1),
      );
      pontos.push({
        dataSemana,
        questoesSemana: stats.total,
        acertoSemanaPct,
        questoesAcumuladas: acumTotal,
        acertoAcumuladoPct,
      });
    }

    if (pontos.length === 0) continue;
    const primeiro = pontos[0];
    const ultimo = pontos[pontos.length - 1];

    out[area] = {
      grandeArea: area,
      totalQuestoes: acumTotal,
      acertoAtualPct: ultimo.acertoAcumuladoPct,
      tendenciaPp: Number(
        (ultimo.acertoAcumuladoPct - primeiro.acertoAcumuladoPct).toFixed(1),
      ),
      pontos,
    };
  }

  return out;
}

/**
 * Calcula o ranking de "Maior Retorno por Hora" entre as 5 Grandes Áreas de peso igual (20% cada)
 * nas provas brasileiras de Acesso Direto (P08 · PMID 41689547).
 */
export function calcularRetornoPorHoraAreas(params: {
  areas: ReadonlyArray<{
    grandeArea: GrandeAreaCanon;
    acertos: number;
    total: number;
  }>;
  corteReferenciaPct?: number;
  minQuestoesParaDestaque?: number;
}): ResultadoRetornoPorHora {
  const corte = Number((params.corteReferenciaPct ?? 75).toFixed(1));
  const minQ = params.minQuestoesParaDestaque ?? 5;
  const byArea = new Map(params.areas.map((a) => [a.grandeArea, a]));

  const ranking: RetornoPorHoraAreaItem[] = CINCO_GRANDES_AREAS_PESO_IGUAL.map(
    (area) => {
      const found = byArea.get(area);
      const total = found?.total ?? 0;
      const acertos = found?.acertos ?? 0;
      const acertoPct =
        total > 0 ? Number(((acertos / total) * 100).toFixed(1)) : 0;
      const deficitPp =
        total > 0 ? Number(Math.max(0, corte - acertoPct).toFixed(1)) : 0;
      const deltaCortePp =
        total > 0 ? Number((acertoPct - corte).toFixed(1)) : Number((-corte).toFixed(1));
      // Ganho marginal é maior quanto mais abaixo do corte e quanto menor a saturação (retornos decrescentes)
      const scoreRoi =
        total > 0
          ? Number(((100 - acertoPct) * 0.4 + deficitPp * 1.2).toFixed(2))
          : -1;

      return {
        grandeArea: area,
        total,
        acertos,
        acertoPct,
        deficitPp,
        deltaCortePp,
        scoreRoi,
      };
    },
  ).sort((a, b) => {
    if (a.total === 0 && b.total === 0) return 0;
    if (a.total === 0) return 1;
    if (b.total === 0) return -1;
    if (b.scoreRoi !== a.scoreRoi) return b.scoreRoi - a.scoreRoi;
    return a.acertoPct - b.acertoPct;
  });

  const elegiveis = ranking.filter((r) => r.total >= minQ);
  const destaque = elegiveis.length > 0 ? elegiveis[0] : null;

  return {
    corteReferenciaPct: corte,
    ranking,
    destaque,
  };
}

/**
 * Extrai simulados que possuam detalhamento preenchido para a Grande Área selecionada.
 */
export function extrairSimuladosPorArea(
  simulados: readonly SimuladoUsuarioItem[],
  area: GrandeAreaCanon,
): PontoSimuladoArea[] {
  return simulados
    .map((s) => {
      const det = s.acertos_por_area?.[area];
      if (!det || !Number.isFinite(det.total) || det.total <= 0) return null;
      const acertos = Math.max(0, Math.min(det.acertos, det.total));
      return {
        id: s.id,
        data_realizacao: s.data_realizacao,
        banca: s.banca,
        ano: s.ano,
        acertos,
        total: det.total,
        nota_pct: Number(((acertos / det.total) * 100).toFixed(1)),
      };
    })
    .filter((x): x is PontoSimuladoArea => x !== null)
    .sort((a, b) => a.data_realizacao.localeCompare(b.data_realizacao));
}
