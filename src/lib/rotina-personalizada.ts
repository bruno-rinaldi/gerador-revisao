import type { ModoTrilha, ProvaAlvoConfig } from "@/lib/algoritmo";

export type PerfilRotinaId = "internato" | "plantonista" | "exclusivo" | "leve";
export type NivelBaseTeorica = "construcao" | "intermediaria" | "reta_final";
export type RitmoEstudoId = "sustentavel" | "moderado" | "intensivo";
export type DivisaoRevisaoModo = "auto" | "40" | "55" | "70";
export type DiaSemanaKey = "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom";

export const DIAS_ROTINA_ORDEM: ReadonlyArray<{
  key: DiaSemanaKey;
  label: string;
  curto: string;
  isDomingo?: boolean;
}> = [
  { key: "seg", label: "Segunda", curto: "Seg" },
  { key: "ter", label: "Terça", curto: "Ter" },
  { key: "qua", label: "Quarta", curto: "Qua" },
  { key: "qui", label: "Quinta", curto: "Qui" },
  { key: "sex", label: "Sexta", curto: "Sex" },
  { key: "sab", label: "Sábado", curto: "Sáb" },
  { key: "dom", label: "Domingo", curto: "Dom", isDomingo: true },
];

export const PRESETS_TURNO_DIA: ReadonlyArray<{
  label: string;
  minutos: number;
  isFolga?: boolean;
}> = [
  { label: "Folga (0h)", minutos: 0, isFolga: true },
  { label: "Corrido (1h30)", minutos: 90 },
  { label: "1 turno (3h)", minutos: 180 },
  { label: "Livre (4h30)", minutos: 270 },
];

export interface PerfilRotinaPreset {
  id: PerfilRotinaId;
  titulo: string;
  descricao: string;
  faixaHorasLabel: string;
  minutosPorBloco: 30 | 45 | 50;
  agenda: Record<DiaSemanaKey, number>;
}

export const PERFIS_ROTINA_PRESETS: Record<PerfilRotinaId, PerfilRotinaPreset> = {
  internato: {
    id: "internato",
    titulo: "Internato (5º / 6º ano)",
    descricao:
      "Rodízios hospitalares durante a semana, noites mais curtas e fim de semana mais livre.",
    faixaHorasLabel: "Base sugerida: ~16h–18h/sem",
    minutosPorBloco: 45,
    agenda: { seg: 135, ter: 135, qua: 135, qui: 135, sex: 135, sab: 180, dom: 180 },
  },
  plantonista: {
    id: "plantonista",
    titulo: "Médico / Plantonista (PSF ou Plantões)",
    descricao:
      "Dias alternados de plantão 12h/24h com dias intermediários livres para blocos maiores.",
    faixaHorasLabel: "Base sugerida: ~18h–21h/sem",
    minutosPorBloco: 45,
    agenda: { seg: 270, ter: 90, qua: 270, qui: 90, sex: 270, sab: 0, dom: 180 },
  },
  exclusivo: {
    id: "exclusivo",
    titulo: "Dedicação Exclusiva (Ano de preparação)",
    descricao:
      "Foco integral nos estudos com 2 turnos por dia e domingo reservado para simulado.",
    faixaHorasLabel: "Base sugerida: ~28h–32h/sem",
    minutosPorBloco: 50,
    agenda: { seg: 300, ter: 300, qua: 300, qui: 300, sex: 300, sab: 180, dom: 180 },
  },
  leve: {
    id: "leve",
    titulo: "Rotina muito apertada / Pós-plantão intenso",
    descricao:
      "Pouco tempo diário; prioridade máxima em constância com blocos curtos de alto rendimento.",
    faixaHorasLabel: "Base sugerida: ~10h–12h/sem",
    minutosPorBloco: 30,
    agenda: { seg: 90, ter: 90, qua: 90, qui: 90, sex: 90, sab: 0, dom: 180 },
  },
};

export interface QuestionarioRotinaInput {
  perfil: PerfilRotinaId;
  baseTeorica: NivelBaseTeorica;
  agendaFixa: Record<string, number>;
  minutosPorBloco: 30 | 45 | 50;
  ritmo: RitmoEstudoId;
  metaQuestoesManual: number | null;
  divisaoModo: DivisaoRevisaoModo;
  descansoProgressivo: boolean;
  provasAlvo: ProvaAlvoConfig[];
  dataInicioPreparacao: string;
  dataLimiteMateriaNovaManual: string | null;
}

export interface AlertaViabilidadeRotina {
  codigo:
    | "carga_ok"
    | "carga_baixa"
    | "carga_alta"
    | "sem_folga"
    | "domingo_zerado"
    | "provas_alvo";
  tipo: "ok" | "warn";
  mensagem: string;
}

export interface CronogramaPersonalizadoResult {
  config: {
    modo_trilha: ModoTrilha;
    pct_revisao: number | null;
    provas_alvo: ProvaAlvoConfig[];
    agenda_fixa: Record<DiaSemanaKey, number>;
    minutos_por_bloco: 30 | 45 | 50;
    meta_questoes_dia: number;
    data_inicio_preparacao: string;
    data_limite_materia_nova: string;
    descanso_progressivo: boolean;
  };
  resumo: {
    horasSemanais: number;
    diasAtivos: number;
    blocosEstudoSemana: number;
    temSimuladoDomingo: boolean;
    pctRevisaoPrevisto: number;
  };
  alertas: AlertaViabilidadeRotina[];
}

function normalizarMinutos(raw: unknown): number {
  const n = typeof raw === "number" && Number.isFinite(raw) ? Math.round(raw) : 0;
  return Math.max(0, Math.min(720, n));
}

export function normalizarAgendaFixa(
  agenda: Record<string, number>,
): Record<DiaSemanaKey, number> {
  return {
    seg: normalizarMinutos(agenda.seg),
    ter: normalizarMinutos(agenda.ter),
    qua: normalizarMinutos(agenda.qua),
    qui: normalizarMinutos(agenda.qui),
    sex: normalizarMinutos(agenda.sex),
    sab: normalizarMinutos(agenda.sab),
    dom: normalizarMinutos(agenda.dom),
  };
}

export function calcularMetaQuestoesSugerida(
  agendaFixa: Record<string, number>,
  ritmo: RitmoEstudoId,
): number {
  const diasEstudoMin = (["seg", "ter", "qua", "qui", "sex", "sab"] as const)
    .map((k) => normalizarMinutos(agendaFixa[k]))
    .filter((m) => m > 0);

  const mediaMin =
    diasEstudoMin.length > 0
      ? diasEstudoMin.reduce((acc, m) => acc + m, 0) / diasEstudoMin.length
      : 120;

  const questoesPorHora =
    ritmo === "sustentavel" ? 14 : ritmo === "intensivo" ? 24 : 18;
  const estimado = (mediaMin / 60) * questoesPorHora;
  const arredondado = Math.round(estimado / 5) * 5;
  return Math.max(20, Math.min(200, arredondado));
}

export function sugerirDataLimiteMateriaNova(
  provasAlvo: ReadonlyArray<ProvaAlvoConfig>,
  fallbackData = "",
): string {
  const datasValidas = provasAlvo
    .map((p) => p.dataProva?.trim() ?? "")
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();

  const primeiraProva = datasValidas[0];
  if (!primeiraProva) {
    return fallbackData;
  }

  const dt = new Date(`${primeiraProva}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - 45);
  return dt.toISOString().slice(0, 10);
}

export function formatarMinutosCurtos(min: number): string {
  if (!min || min <= 0) return "Folga";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

export function gerarCronogramaPersonalizado(
  input: QuestionarioRotinaInput,
): CronogramaPersonalizadoResult {
  const agenda = normalizarAgendaFixa(input.agendaFixa);
  const totalMinSemana = DIAS_ROTINA_ORDEM.reduce(
    (acc, d) => acc + agenda[d.key],
    0,
  );
  const horasSemanais = Number((totalMinSemana / 60).toFixed(1));
  const diasAtivos = DIAS_ROTINA_ORDEM.filter((d) => agenda[d.key] > 0).length;
  const blocosEstudoSemana = DIAS_ROTINA_ORDEM.filter((d) => !d.isDomingo).reduce(
    (acc, d) => acc + Math.floor(agenda[d.key] / input.minutosPorBloco),
    0,
  );
  const temSimuladoDomingo = agenda.dom > 0;

  const modoTrilha: ModoTrilha =
    input.baseTeorica === "construcao" ? "hibrido" : "incidencia";

  const pctRevisao: number | null =
    input.divisaoModo === "auto"
      ? null
      : Math.max(20, Math.min(85, Number(input.divisaoModo)));

  const pctRevisaoPrevisto =
    pctRevisao !== null
      ? pctRevisao
      : input.baseTeorica === "reta_final"
        ? 75
        : input.baseTeorica === "intermediaria"
          ? 60
          : 50;

  const metaQuestoesDia =
    input.metaQuestoesManual !== null && Number.isFinite(input.metaQuestoesManual)
      ? Math.max(10, Math.min(300, Math.round(input.metaQuestoesManual)))
      : calcularMetaQuestoesSugerida(agenda, input.ritmo);

  const provasLimpos: ProvaAlvoConfig[] = input.provasAlvo
    .map((p) => ({
      instituicao: p.instituicao.trim(),
      peso: Math.max(1, Math.min(5, Math.round(p.peso))),
      ...(p.dataProva && /^\d{4}-\d{2}-\d{2}$/.test(p.dataProva)
        ? { dataProva: p.dataProva }
        : {}),
    }))
    .filter((p) => p.instituicao.length > 0);

  const dataLimiteMateriaNova =
    input.dataLimiteMateriaNovaManual &&
    /^\d{4}-\d{2}-\d{2}$/.test(input.dataLimiteMateriaNovaManual)
      ? input.dataLimiteMateriaNovaManual
      : sugerirDataLimiteMateriaNova(provasLimpos, "");

  const alertas: AlertaViabilidadeRotina[] = [];

  if (horasSemanais < 12) {
    alertas.push({
      codigo: "carga_baixa",
      tipo: "warn",
      mensagem:
        "Carga abaixo de 12h/semana: priorize o modo Foco em Incidência para concentrar seu tempo nos subtemas de maior peso nas bancas-alvo.",
    });
  } else if (horasSemanais > 34) {
    alertas.push({
      codigo: "carga_alta",
      tipo: "warn",
      mensagem:
        "Carga acima de 34h/semana: monitore sinais de fadiga e mantenha o descanso progressivo ativo para preservar a retenção no FSRS.",
    });
  } else {
    alertas.push({
      codigo: "carga_ok",
      tipo: "ok",
      mensagem: `Carga semanal sustentável (${horasSemanais.toFixed(1)}h/sem) compatível com evolução consistente até as provas.`,
    });
  }

  if (diasAtivos === 7) {
    alertas.push({
      codigo: "sem_folga",
      tipo: "warn",
      mensagem:
        "Você não reservou nenhum dia de descanso (0h). Manter ao menos 1 dia livre melhora a consolidação de memória.",
    });
  }

  if (!temSimuladoDomingo) {
    alertas.push({
      codigo: "domingo_zerado",
      tipo: "warn",
      mensagem:
        "Domingo está como folga (0h): os Simulados automáticos de domingo não serão agendados enquanto o domingo permanecer zerado.",
    });
  }

  if (provasLimpos.length > 0) {
    alertas.push({
      codigo: "provas_alvo",
      tipo: "ok",
      mensagem: `Incidência ponderada para ${provasLimpos
        .map((p) => `${p.instituicao} (P${p.peso})`)
        .join(", ")}.`,
    });
  }

  return {
    config: {
      modo_trilha: modoTrilha,
      pct_revisao: pctRevisao,
      provas_alvo: provasLimpos,
      agenda_fixa: agenda,
      minutos_por_bloco: input.minutosPorBloco,
      meta_questoes_dia: metaQuestoesDia,
      data_inicio_preparacao: input.dataInicioPreparacao,
      data_limite_materia_nova: dataLimiteMateriaNova,
      descanso_progressivo: input.descansoProgressivo,
    },
    resumo: {
      horasSemanais,
      diasAtivos,
      blocosEstudoSemana,
      temSimuladoDomingo,
      pctRevisaoPrevisto,
    },
    alertas,
  };
}
