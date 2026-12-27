/**
 * Máquina de estados pura do Temporizador Pomodoro Inteligente:
 * - Foco configurável de 45 a 50 min (padrão 45 min)
 * - Descanso fixo de 18 min
 * - Gatilho de transição Foco -> Descanso:
 *   1. Em modo "questoes": ao completar `focoMin` (ex.: 45 min), entra em `aguardando_gatilho`.
 *      Assim que a 1ª questão após esse marco for concluída, inicia automaticamente os 18 min de descanso.
 *      Se nenhuma questão for concluída até o teto de 50 min (ex.: usuário vendo teoria),
 *      dispara `aguardando_confirmacao_teoria` exigindo resposta explícita para iniciar o descanso.
 *   2. Em modo "teoria": ao completar `focoMin`, dispara imediatamente `aguardando_confirmacao_teoria`
 *      exigindo resposta explícita para começar os 18 min de descanso.
 */

export type PomodoroFase =
  | "ocioso"
  | "foco"
  | "aguardando_gatilho"
  | "aguardando_confirmacao_teoria"
  | "descanso"
  | "descanso_concluido";

export type PomodoroModo = "questoes" | "teoria";

export interface PomodoroState {
  fase: PomodoroFase;
  modo: PomodoroModo;
  focoMin: number; // 45..50
  descansoMin: number; // 18
  /** Timestamp (ms) em que a fase atual começou */
  inicioFaseMs: number | null;
  /** Timestamp (ms) em que o foco terminou (marco a partir do qual a 1ª questão dispara o descanso) */
  marcoFimFocoMs: number | null;
  /** Timestamp (ms) limite para disparar notificação de teoria caso nenhuma questão chegue (teto 50 min) */
  tetoNotificacaoTeoriaMs: number | null;
  /** Motivo do início do descanso atual (para feedback visual ao usuário) */
  gatilhoDescanso: "questao" | "confirmacao_manual" | null;
  ciclosConcluidos: number;
}

export const POMODORO_FOCO_MIN_PADRAO = 45;
export const POMODORO_FOCO_MIN_LIMITE_INF = 45;
export const POMODORO_FOCO_MIN_LIMITE_SUP = 50;
export const POMODORO_DESCANSO_MIN = 18;

export function clampFocoMin(min: number): number {
  const arred = Math.round(min);
  if (!Number.isFinite(arred)) return POMODORO_FOCO_MIN_PADRAO;
  return Math.min(
    POMODORO_FOCO_MIN_LIMITE_SUP,
    Math.max(POMODORO_FOCO_MIN_LIMITE_INF, arred),
  );
}

export function criarEstadoPomodoroInicial(
  focoMin = POMODORO_FOCO_MIN_PADRAO,
  modo: PomodoroModo = "questoes",
): PomodoroState {
  return {
    fase: "ocioso",
    modo,
    focoMin: clampFocoMin(focoMin),
    descansoMin: POMODORO_DESCANSO_MIN,
    inicioFaseMs: null,
    marcoFimFocoMs: null,
    tetoNotificacaoTeoriaMs: null,
    gatilhoDescanso: null,
    ciclosConcluidos: 0,
  };
}

export function iniciarFocoPomodoro(
  prev: PomodoroState,
  agoraMs: number,
  options?: { focoMin?: number; modo?: PomodoroModo },
): PomodoroState {
  const focoMin = clampFocoMin(options?.focoMin ?? prev.focoMin);
  const modo = options?.modo ?? prev.modo;
  const marcoFimFocoMs = agoraMs + focoMin * 60_000;
  // Teto máximo de 50 min (ou +5 min se usuário escolheu exatamente 50 min -> dispara já em 50 min)
  const tetoMin = Math.max(focoMin, POMODORO_FOCO_MIN_LIMITE_SUP);
  const tetoNotificacaoTeoriaMs = agoraMs + tetoMin * 60_000;

  return {
    ...prev,
    fase: "foco",
    modo,
    focoMin,
    descansoMin: POMODORO_DESCANSO_MIN,
    inicioFaseMs: agoraMs,
    marcoFimFocoMs,
    tetoNotificacaoTeoriaMs,
    gatilhoDescanso: null,
  };
}

export function confirmarInicioDescanso(
  prev: PomodoroState,
  agoraMs: number,
  gatilho: "questao" | "confirmacao_manual" = "confirmacao_manual",
): PomodoroState {
  return {
    ...prev,
    fase: "descanso",
    inicioFaseMs: agoraMs,
    marcoFimFocoMs: null,
    tetoNotificacaoTeoriaMs: null,
    gatilhoDescanso: gatilho,
  };
}

export function adiarNotificacaoTeoria(
  prev: PomodoroState,
  agoraMs: number,
  minutosExtra = 5,
): PomodoroState {
  if (
    prev.fase !== "aguardando_confirmacao_teoria" &&
    prev.fase !== "aguardando_gatilho"
  ) {
    return prev;
  }
  return {
    ...prev,
    fase: "aguardando_gatilho",
    tetoNotificacaoTeoriaMs: agoraMs + minutosExtra * 60_000,
  };
}

export function resetarPomodoro(prev: PomodoroState): PomodoroState {
  return {
    ...criarEstadoPomodoroInicial(prev.focoMin, prev.modo),
    ciclosConcluidos: prev.ciclosConcluidos,
  };
}

/**
 * Avalia transições automáticas dado o relógio atual (`agoraMs`) e se uma nova questão
 * foi concluída após `marcoFimFocoMs`.
 */
export function avaliarTransicaoPomodoro(
  state: PomodoroState,
  agoraMs: number,
  novaQuestaoAposMarco = false,
): { next: PomodoroState; evento?: "entrou_aguardando" | "notificar_teoria" | "iniciou_descanso_questao" | "fim_descanso" } {
  if (state.fase === "foco" && state.marcoFimFocoMs !== null) {
    if (agoraMs >= state.marcoFimFocoMs) {
      if (state.modo === "teoria") {
        return {
          next: {
            ...state,
            fase: "aguardando_confirmacao_teoria",
          },
          evento: "notificar_teoria",
        };
      }

      // Em modo "questoes", se já bateu o teto de 50 min (ex.: usuário escolheu 50 min),
      // ainda entra em aguardando_gatilho se acabou de chegar, ou se passou do teto dispara alerta
      return {
        next: {
          ...state,
          fase: "aguardando_gatilho",
        },
        evento: "entrou_aguardando",
      };
    }
    return { next: state };
  }

  if (state.fase === "aguardando_gatilho") {
    if (novaQuestaoAposMarco) {
      return {
        next: confirmarInicioDescanso(state, agoraMs, "questao"),
        evento: "iniciou_descanso_questao",
      };
    }

    if (
      state.tetoNotificacaoTeoriaMs !== null &&
      agoraMs >= state.tetoNotificacaoTeoriaMs
    ) {
      return {
        next: {
          ...state,
          fase: "aguardando_confirmacao_teoria",
        },
        evento: "notificar_teoria",
      };
    }

    return { next: state };
  }

  if (state.fase === "aguardando_confirmacao_teoria") {
    // Mesmo durante a notificação de teoria, se o usuário concluir uma questão, inicia descanso automaticamente
    if (novaQuestaoAposMarco) {
      return {
        next: confirmarInicioDescanso(state, agoraMs, "questao"),
        evento: "iniciou_descanso_questao",
      };
    }
    return { next: state };
  }

  if (state.fase === "descanso" && state.inicioFaseMs !== null) {
    const fimDescansoMs = state.inicioFaseMs + state.descansoMin * 60_000;
    if (agoraMs >= fimDescansoMs) {
      return {
        next: {
          ...state,
          fase: "descanso_concluido",
          inicioFaseMs: null,
          ciclosConcluidos: state.ciclosConcluidos + 1,
        },
        evento: "fim_descanso",
      };
    }
  }

  return { next: state };
}

export function calcularSegundosExibicao(
  state: PomodoroState,
  agoraMs: number,
): number {
  if (state.fase === "foco" && state.marcoFimFocoMs !== null) {
    return Math.max(0, Math.ceil((state.marcoFimFocoMs - agoraMs) / 1000));
  }
  if (
    (state.fase === "aguardando_gatilho" ||
      state.fase === "aguardando_confirmacao_teoria") &&
    state.inicioFaseMs !== null
  ) {
    return Math.max(0, Math.floor((agoraMs - state.inicioFaseMs) / 1000));
  }
  if (state.fase === "descanso" && state.inicioFaseMs !== null) {
    const fimMs = state.inicioFaseMs + state.descansoMin * 60_000;
    return Math.max(0, Math.ceil((fimMs - agoraMs) / 1000));
  }
  return state.focoMin * 60;
}

export function formatarTempoMmSs(totalSegundos: number): string {
  const safe = Math.max(0, Math.floor(totalSegundos));
  const min = Math.floor(safe / 60);
  const seg = safe % 60;
  return `${String(min).padStart(2, "0")}:${String(seg).padStart(2, "0")}`;
}
