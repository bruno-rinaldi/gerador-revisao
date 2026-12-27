export interface BlocoAgendaDia {
  subtemaId: string;
  subtemaSlug: string;
  subtemaNome: string;
  temaCentral: string;
  grandeArea: string;
  tipo: "revisao" | "estudo_novo" | "simulado";
  minutos: number;
  score: number | null;
  justificativa: string;
}

export interface DiaProjecaoAgenda {
  dataIso: string;
  diaSemanaLabel: string;
  minutosDisponiveis: number;
  emRetaFinal?: boolean;
  blocos: BlocoAgendaDia[];
}

export interface RevisaoProjetavelItem {
  subtemaId: string;
  subtemaSlug: string;
  subtemaNome: string;
  temaCentral: string;
  grandeArea: string;
  score: number;
  disponivelOffset: number;
  prioridadeOrdenacao: number;
  justificativaAgenda: string;
}

export interface EstudoNovoProjetavelItem {
  subtemaId: string;
  subtemaSlug: string;
  subtemaNome: string;
  temaCentral: string;
  grandeArea: string;
  nivelComplexidade: 1 | 2 | 3;
}

export interface BaseProjecao28Dias {
  inicioIso: string;
  revisoes: RevisaoProjetavelItem[];
  novos: EstudoNovoProjetavelItem[];
}

const WEEKDAY_KEYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;
const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

export const DEFAULT_AGENDA_FIXA: Record<string, number> = {
  dom: 180,
  seg: 180,
  ter: 180,
  qua: 180,
  qui: 180,
  sex: 180,
  sab: 0,
};

function addDaysIsoLocal(baseIso: string, days: number): string {
  const ms = Date.parse(`${baseIso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function getWeekdayIndex(iso: string): number {
  const dt = new Date(`${iso}T12:00:00Z`);
  return dt.getUTCDay();
}

function getMinutosDiaLocal(
  agendaFixa: Record<string, number>,
  dataIso: string,
): number {
  const key = WEEKDAY_KEYS[getWeekdayIndex(dataIso)];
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

/**
 * Monta os 28 dias de projeção a partir das filas já ranqueadas (FSRS + Incidência),
 * adaptando imediatamente o número de blocos de cada dia aos minutos disponíveis
 * na `agendaFixa`, tamanho de bloco (`30/45/50 min`), divisão Revisão × Estudo Novo
 * e marcos (Simulado de Balizamento / Reta Final).
 *
 * Função 100% pura e client-safe: usada no servidor (`.ICS` / SSR) e no cliente
 * (prévia instantânea ao trocar tipo de semana ou minutos diários).
 */
export function montarProjecao28DiasDeBase(params: {
  base: BaseProjecao28Dias;
  agendaFixa: Record<string, number>;
  pctRevisao: number;
  minutosPorBloco: number;
  dataInicioPreparacao?: string | null;
  dataLimiteMateriaNova?: string | null;
}): DiaProjecaoAgenda[] {
  const revisoesPool = params.base.revisoes.map((r) => ({
    ...r,
    agendado: false,
  }));
  const novosPool = params.base.novos;

  let novoIdx = 0;
  const pctRev = Math.min(Math.max(params.pctRevisao, 0), 100) / 100;
  const blocoMin = Math.max(15, params.minutosPorBloco || 45);
  const dataInicioPrep = params.dataInicioPreparacao || null;
  const dataLimiteNovo = params.dataLimiteMateriaNova || null;
  const dias: DiaProjecaoAgenda[] = [];

  for (let offset = 0; offset < 28; offset++) {
    const dataIso = addDaysIsoLocal(params.base.inicioIso, offset);
    const weekdayIdx = getWeekdayIndex(dataIso);
    const diaSemanaLabel = WEEKDAY_LABELS[weekdayIdx] ?? "";
    const minutosDisponiveis = getMinutosDiaLocal(params.agendaFixa, dataIso);
    const emRetaFinal = Boolean(dataLimiteNovo && dataIso > dataLimiteNovo);
    const isDiaInicio = Boolean(dataInicioPrep && dataIso === dataInicioPrep);
    const isDomingo = weekdayIdx === 0;
    const totalBlocos = Math.floor(minutosDisponiveis / blocoMin);
    const blocos: BlocoAgendaDia[] = [];

    if (minutosDisponiveis > 0 && (isDiaInicio || isDomingo)) {
      let isBimestral = false;
      if (isDomingo && !isDiaInicio && !emRetaFinal && dataInicioPrep) {
        const diffMs =
          Date.parse(`${dataIso}T00:00:00Z`) -
          Date.parse(`${dataInicioPrep}T00:00:00Z`);
        const diasDesdeInicio = Math.round(diffMs / 86_400_000);
        // A cada 8 semanas (~2 meses) no domingo: Simulado Bimestral de conteúdo estudado
        if (diasDesdeInicio >= 56 && diasDesdeInicio % 56 < 7) {
          isBimestral = true;
        }
      }

      blocos.push({
        subtemaId: "simulado-domingo",
        subtemaSlug: isDiaInicio
          ? "simulado-balizamento"
          : isBimestral
            ? `simulado-bimestral-${dataIso}`
            : `simulado-${dataIso}`,
        subtemaNome: isDiaInicio
          ? "Simulado de Balizamento (Dia 1)"
          : emRetaFinal
            ? "Prova na Íntegra — Banca Prioritária (Reta Final)"
            : isBimestral
              ? "Simulado Bimestral (Conteúdo Estudado)"
              : "Simulado / Prova Antiga (Domingo)",
        temaCentral: isDiaInicio
          ? "DIAGNÓSTICO INICIAL"
          : isBimestral
            ? "REVISÃO BIMESTRAL · JÁ ESTUDADOS"
            : "PROVAS & SIMULADOS",
        grandeArea: "Simulado",
        tipo: "simulado",
        minutos: minutosDisponiveis,
        score: null,
        justificativa: isDiaInicio
          ? "Mapeia lacunas iniciais para calibrar o FSRS (use o Gerador de Simulados em /estatisticas)"
          : isBimestral
            ? "Consolida a cada 2 meses apenas os subtemas já estudados por você"
            : "Prática em papel reproduzindo condição real de prova",
      });
    } else if (totalBlocos > 0) {
      const pctRevDia = emRetaFinal ? 1.0 : pctRev;
      const disponiveisHoje = revisoesPool
        .filter((r) => !r.agendado && r.disponivelOffset <= offset)
        .sort((a, b) => b.prioridadeOrdenacao - a.prioridadeOrdenacao);

      const qtdRev = Math.min(
        disponiveisHoje.length,
        Math.round(totalBlocos * pctRevDia),
      );
      const qtdNovo = emRetaFinal ? 0 : totalBlocos - qtdRev;

      for (let i = 0; i < qtdRev; i++) {
        const entry = disponiveisHoje[i];
        if (!entry) break;
        entry.agendado = true;
        blocos.push({
          subtemaId: entry.subtemaId,
          subtemaSlug: entry.subtemaSlug,
          subtemaNome: entry.subtemaNome,
          temaCentral: entry.temaCentral,
          grandeArea: entry.grandeArea,
          tipo: "revisao",
          minutos: blocoMin,
          score: entry.score,
          justificativa: entry.justificativaAgenda,
        });
      }

      for (let i = 0; i < qtdNovo; i++) {
        const novo = novosPool[novoIdx++];
        if (!novo) break;
        blocos.push({
          subtemaId: novo.subtemaId,
          subtemaSlug: novo.subtemaSlug,
          subtemaNome: novo.subtemaNome,
          temaCentral: novo.temaCentral,
          grandeArea: novo.grandeArea,
          tipo: "estudo_novo",
          minutos: blocoMin,
          score: null,
          justificativa: `Estudo novo · Nível ${novo.nivelComplexidade}`,
        });
      }
    }

    dias.push({
      dataIso,
      diaSemanaLabel,
      minutosDisponiveis,
      emRetaFinal,
      blocos,
    });
  }

  return dias;
}
