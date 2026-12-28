import { z } from "zod";
import { getHojeIso } from "@/lib/date-br";
import type { PomodoroModo } from "@/lib/pomodoro";

export type PomodoroGatilhoFim = "questao" | "confirmacao_manual";

export interface PomodoroSessaoItem {
  id: string;
  data_referencia: string; // YYYY-MM-DD (America/Sao_Paulo)
  modo: PomodoroModo;
  minutos_foco: number;
  gatilho_fim: PomodoroGatilhoFim;
  iniciada_em: string;
  finalizada_em: string;
}

export interface PomodoroDiaAgregado {
  dataIso: string;
  labelCurto: string; // Ex.: "Seg"
  labelData: string; // Ex.: "28/12"
  minutosQuestoes: number;
  minutosTeoria: number;
  minutosTotal: number;
  ciclos: number;
}

export interface ResumoPomodoroPeriodo {
  janelaDias: number;
  dias: PomodoroDiaAgregado[];
  totalMinutos: number;
  totalCiclos: number;
  minutosQuestoes: number;
  minutosTeoria: number;
  pctQuestoes: number;
  pctTeoria: number;
  diasAtivos: number;
  mediaPorDiaAtivoMin: number;
  mediaGeralDiariaMin: number;
  streakDias: number;
}

const DIAS_SEMANA_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

export const pomodoroSessaoInputSchema = z.object({
  modo: z.enum(["questoes", "teoria"]),
  minutosFoco: z.number().int().min(1).max(180),
  gatilhoFim: z.enum(["questao", "confirmacao_manual"]),
  iniciadaEm: z.string().datetime(),
  finalizadaEm: z.string().datetime(),
  dataReferencia: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export type PomodoroSessaoInput = z.infer<typeof pomodoroSessaoInputSchema>;

export function validarPomodoroSessaoInput(
  raw: unknown,
): { ok: true; data: PomodoroSessaoInput } | { ok: false; error: string } {
  const parsed = pomodoroSessaoInputSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ??
        "Dados de sessão do Pomodoro inválidos.",
    };
  }
  return { ok: true, data: parsed.data };
}

export function calcularMinutosFocoReais(
  inicioMs: number | null,
  fimMs: number,
  fallbackFocoMin: number,
): number {
  const safeFallback = Math.max(1, Math.min(180, Math.round(fallbackFocoMin || 45)));
  if (inicioMs === null || !Number.isFinite(inicioMs) || !Number.isFinite(fimMs)) {
    return safeFallback;
  }
  const diffMin = Math.round((fimMs - inicioMs) / 60_000);
  if (diffMin < 1) return safeFallback;
  return Math.min(180, diffMin);
}

export function formatarMinutosEmHoras(totalMin: number): string {
  const safe = Math.max(0, Math.round(totalMin));
  if (safe === 0) return "0 min";
  const horas = Math.floor(safe / 60);
  const mins = safe % 60;
  if (horas === 0) return `${mins} min`;
  if (mins === 0) return `${horas}h`;
  return `${horas}h ${String(mins).padStart(2, "0")}m`;
}

function deslocarDataIso(baseIso: string, deltaDias: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  if (!y || !m || !d) return baseIso;
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDias));
  return dt.toISOString().slice(0, 10);
}

export function calcularResumoPomodoro(
  sessoes: readonly PomodoroSessaoItem[],
  hojeIso: string = getHojeIso(),
  janelaDias: 7 | 14 = 7,
): ResumoPomodoroPeriodo {
  const porDia = new Map<
    string,
    { questoes: number; teoria: number; ciclos: number }
  >();

  for (const s of sessoes) {
    const key = s.data_referencia.slice(0, 10);
    const cur = porDia.get(key) ?? { questoes: 0, teoria: 0, ciclos: 0 };
    if (s.modo === "teoria") {
      cur.teoria += s.minutos_foco;
    } else {
      cur.questoes += s.minutos_foco;
    }
    cur.ciclos += 1;
    porDia.set(key, cur);
  }

  const dias: PomodoroDiaAgregado[] = [];
  for (let i = janelaDias - 1; i >= 0; i--) {
    const dataIso = deslocarDataIso(hojeIso, -i);
    const [y, m, d] = dataIso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const agg = porDia.get(dataIso) ?? { questoes: 0, teoria: 0, ciclos: 0 };
    dias.push({
      dataIso,
      labelCurto: DIAS_SEMANA_PT[dt.getUTCDay()] ?? "",
      labelData: `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`,
      minutosQuestoes: agg.questoes,
      minutosTeoria: agg.teoria,
      minutosTotal: agg.questoes + agg.teoria,
      ciclos: agg.ciclos,
    });
  }

  const minutosQuestoes = dias.reduce((acc, d) => acc + d.minutosQuestoes, 0);
  const minutosTeoria = dias.reduce((acc, d) => acc + d.minutosTeoria, 0);
  const totalMinutos = minutosQuestoes + minutosTeoria;
  const totalCiclos = dias.reduce((acc, d) => acc + d.ciclos, 0);
  const diasAtivos = dias.filter((d) => d.minutosTotal > 0).length;

  const pctQuestoes =
    totalMinutos > 0 ? Math.round((minutosQuestoes / totalMinutos) * 100) : 0;
  const pctTeoria = totalMinutos > 0 ? 100 - pctQuestoes : 0;

  const mediaPorDiaAtivoMin =
    diasAtivos > 0 ? Math.round(totalMinutos / diasAtivos) : 0;
  const mediaGeralDiariaMin = Math.round(totalMinutos / janelaDias);

  // Streak: se hoje já teve ciclo, conta a partir de hoje; senão, preserva sequência até ontem
  let streakDias = 0;
  const temHoje = (porDia.get(hojeIso)?.ciclos ?? 0) > 0;
  const startOffset = temHoje ? 0 : -1;
  for (let i = 0; i < 180; i++) {
    const iso = deslocarDataIso(hojeIso, startOffset - i);
    if ((porDia.get(iso)?.ciclos ?? 0) > 0) {
      streakDias += 1;
    } else {
      break;
    }
  }

  return {
    janelaDias,
    dias,
    totalMinutos,
    totalCiclos,
    minutosQuestoes,
    minutosTeoria,
    pctQuestoes,
    pctTeoria,
    diasAtivos,
    mediaPorDiaAtivoMin,
    mediaGeralDiariaMin,
    streakDias,
  };
}
