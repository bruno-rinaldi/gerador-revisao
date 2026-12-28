"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  adiarNotificacaoTeoria,
  avaliarTransicaoPomodoro,
  calcularSegundosExibicao,
  confirmarInicioDescanso,
  criarEstadoPomodoroInicial,
  formatarTempoMmSs,
  iniciarFocoPomodoro,
  POMODORO_DESCANSO_MIN,
  resetarPomodoro,
  type PomodoroModo,
  type PomodoroState,
} from "@/lib/pomodoro";
import {
  calcularMinutosFocoReais,
  type PomodoroGatilhoFim,
} from "@/lib/pomodoro-historico";

const STORAGE_KEY = "gr_pomodoro_v1";

function tocarSinalSuave(tipo: "alerta" | "descanso" | "fim") {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value =
      tipo === "alerta" ? 660 : tipo === "descanso" ? 523.25 : 783.99;
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.48);
  } catch {
    // AudioContext bloqueado ou indisponível
  }
}

function emitirNotificacaoNavegador(
  titulo: string,
  corpo: string,
  onClick?: () => void,
) {
  try {
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      Notification.permission !== "granted"
    ) {
      return;
    }
    const notif = new Notification(titulo, {
      body: corpo,
      requireInteraction: true,
    });
    if (onClick) {
      notif.onclick = () => {
        window.focus();
        onClick();
        notif.close();
      };
    }
  } catch {
    // Notification API indisponível
  }
}

export function PomodoroTimer() {
  const [state, setState] = useState<PomodoroState>(() =>
    criarEstadoPomodoroInicial(),
  );
  const [agoraMs, setAgoraMs] = useState<number>(() => Date.now());
  const [aberto, setAberto] = useState(false);
  const [notifPerm, setNotifPerm] = useState<string>("default");
  const hydratedRef = useRef(false);
  const ultimaSessaoGravadaRef = useRef<number | null>(null);

  const registrarSessaoSilenciosa = useCallback(
    (
      snapshot: PomodoroState,
      fimMs: number,
      gatilho: PomodoroGatilhoFim,
    ) => {
      const inicioMs = snapshot.inicioFaseMs;
      if (inicioMs === null) return;
      if (ultimaSessaoGravadaRef.current === inicioMs) return;
      ultimaSessaoGravadaRef.current = inicioMs;

      const minutosFoco = calcularMinutosFocoReais(
        inicioMs,
        fimMs,
        snapshot.focoMin,
      );

      void fetch("/api/pomodoro/sessoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modo: snapshot.modo,
          minutosFoco,
          gatilhoFim: gatilho,
          iniciadaEm: new Date(inicioMs).toISOString(),
          finalizadaEm: new Date(fimMs).toISOString(),
        }),
      }).catch(() => {
        // Falha transitória não bloqueia o cronômetro
      });
    },
    [],
  );

  // Restaura estado do localStorage ao montar
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PomodoroState;
        if (parsed && typeof parsed.fase === "string") {
          setState(parsed);
        }
      }
      if ("Notification" in window) {
        setNotifPerm(Notification.permission);
      }
    } catch {
      // ignora erro de storage
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  // Persiste no localStorage
  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignora erro de storage
    }
  }, [state]);

  const dispararEvento = useCallback(
    (
      evento:
        | "entrou_aguardando"
        | "notificar_teoria"
        | "iniciou_descanso_questao"
        | "fim_descanso"
        | undefined,
    ) => {
      if (!evento) return;
      if (evento === "notificar_teoria") {
        tocarSinalSuave("alerta");
        emitirNotificacaoNavegador(
          "Pomodoro — Tempo de foco concluído!",
          `Responda no Gerador de Revisão para iniciar seus ${POMODORO_DESCANSO_MIN} min de descanso.`,
          () => setAberto(true),
        );
      } else if (evento === "iniciou_descanso_questao") {
        tocarSinalSuave("descanso");
        emitirNotificacaoNavegador(
          "Questão concluída — Descanso iniciado!",
          `Seu descanso de ${POMODORO_DESCANSO_MIN} min começou automaticamente.`,
        );
      } else if (evento === "fim_descanso") {
        tocarSinalSuave("fim");
        emitirNotificacaoNavegador(
          "Descanso de 18 min concluído!",
          "Pronto para iniciar o próximo ciclo de foco no Gerador de Revisão.",
        );
      }
    },
    [],
  );

  // Tick de 1 segundo quando ativo
  useEffect(() => {
    if (state.fase === "ocioso" || state.fase === "descanso_concluido") return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setAgoraMs(now);
      setState((prev) => {
        const { next, evento } = avaliarTransicaoPomodoro(prev, now, false);
        if (evento) {
          window.setTimeout(() => dispararEvento(evento), 0);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.fase, dispararEvento]);

  // Polling leve (a cada 5s) SOMENTE enquanto aguarda a 1ª questão após os 45–50 min
  useEffect(() => {
    if (
      (state.fase !== "aguardando_gatilho" &&
        state.fase !== "aguardando_confirmacao_teoria") ||
      state.marcoFimFocoMs === null
    ) {
      return;
    }

    const desdeIso = new Date(state.marcoFimFocoMs).toISOString();
    let cancelled = false;

    async function checarNovaQuestao() {
      try {
        const res = await fetch(
          `/api/pomodoro/ultima-questao?desde=${encodeURIComponent(desdeIso)}`,
          { cache: "no-store" },
        );
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as { concluiuQuestao?: boolean };
        if (json.concluiuQuestao && !cancelled) {
          const now = Date.now();
          setAgoraMs(now);
          setState((prev) => {
            const { next, evento } = avaliarTransicaoPomodoro(prev, now, true);
            if (evento === "iniciou_descanso_questao") {
              registrarSessaoSilenciosa(prev, now, "questao");
            }
            if (evento) {
              window.setTimeout(() => dispararEvento(evento), 0);
            }
            return next;
          });
        }
      } catch {
        // ignora falha transitória de rede
      }
    }

    void checarNovaQuestao();
    const id = window.setInterval(() => {
      void checarNovaQuestao();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [state.fase, state.marcoFimFocoMs, dispararEvento, registrarSessaoSilenciosa]);

  // Atualiza título da aba enquanto o Pomodoro está ativo
  const segundos = calcularSegundosExibicao(state, agoraMs);
  const tempoFormatado = formatarTempoMmSs(segundos);

  useEffect(() => {
    if (state.fase === "foco") {
      document.title = `⏱ ${tempoFormatado} · Foco | Gerador de Revisão`;
    } else if (state.fase === "aguardando_gatilho") {
      document.title = `⏳ ${tempoFormatado} · Aguardando 1ª q | Gerador de Revisão`;
    } else if (state.fase === "aguardando_confirmacao_teoria") {
      document.title = `🔔 Responder para descansar | Gerador de Revisão`;
    } else if (state.fase === "descanso") {
      document.title = `☕ ${tempoFormatado} · Descanso | Gerador de Revisão`;
    } else {
      document.title = "Gerador de Revisão";
    }
  }, [state.fase, tempoFormatado]);

  async function solicitarPermissaoNotificacao() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPerm(perm);
    } catch {
      // ignora
    }
  }

  function handleIniciar() {
    if (notifPerm === "default") {
      void solicitarPermissaoNotificacao();
    }
    const now = Date.now();
    setAgoraMs(now);
    setState((prev) => iniciarFocoPomodoro(prev, now));
    setAberto(false);
  }

  function handleConfirmarDescanso() {
    const now = Date.now();
    setAgoraMs(now);
    setState((prev) => {
      if (
        prev.fase === "foco" ||
        prev.fase === "aguardando_gatilho" ||
        prev.fase === "aguardando_confirmacao_teoria"
      ) {
        registrarSessaoSilenciosa(prev, now, "confirmacao_manual");
      }
      return confirmarInicioDescanso(prev, now, "confirmacao_manual");
    });
    tocarSinalSuave("descanso");
  }

  function handleAdiar() {
    const now = Date.now();
    setAgoraMs(now);
    setState((prev) => adiarNotificacaoTeoria(prev, now, 5));
  }

  function handleResetar() {
    setState((prev) => resetarPomodoro(prev));
  }

  const pillClasses =
    state.fase === "foco"
      ? "border-[#aecbfa] bg-[#e8f0fe] text-[#174ea6]"
      : state.fase === "aguardando_gatilho"
        ? "border-[#fdd663] bg-[#fef7e0] text-[#b06000]"
        : state.fase === "aguardando_confirmacao_teoria"
          ? "border-[#f6aea9] bg-[#fce8e6] text-[#c5221f] animate-pulse"
          : state.fase === "descanso"
            ? "border-[#a8dab5] bg-[#e6f4ea] text-[#137333]"
            : state.fase === "descanso_concluido"
              ? "border-[#a8dab5] bg-[#e6f4ea] text-[#137333]"
              : "border-[#dadce0] bg-white text-[#5f6368] hover:bg-[#f1f3f4]";

  const pillLabel =
    state.fase === "foco"
      ? `Foco ${tempoFormatado}`
      : state.fase === "aguardando_gatilho"
        ? `Aguard. 1ª q (${tempoFormatado})`
        : state.fase === "aguardando_confirmacao_teoria"
          ? "Confirmar descanso"
          : state.fase === "descanso"
            ? `Descanso ${tempoFormatado}`
            : state.fase === "descanso_concluido"
              ? "Descanso fim ✓"
              : "Pomodoro";

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium tabular-nums transition ${pillClasses}`}
      >
        <span aria-hidden="true">⏱</span>
        <span>{pillLabel}</span>
      </button>

      {/* Popover de controle */}
      {aberto && (
        <div className="absolute right-0 top-11 z-40 w-80 rounded-2xl border border-[#dadce0] bg-white p-4 shadow-lg">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#202124]">
              Pomodoro Inteligente
            </h3>
            <button
              type="button"
              onClick={() => setAberto(false)}
              className="rounded-full px-2 py-0.5 text-xs text-[#5f6368] hover:bg-[#f1f3f4]"
            >
              ✕
            </button>
          </div>

          <p className="mt-1 text-[11px] text-[#5f6368]">
            Foco de <strong>45–50 min</strong> + descanso de{" "}
            <strong>{POMODORO_DESCANSO_MIN} min</strong>. Ao concluir o foco, a{" "}
            <strong>1ª questão</strong> (ou sua confirmação em teoria) inicia o
            descanso.
          </p>

          {/* Relógio central */}
          <div className="mt-3 rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3 text-center">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[#5f6368]">
              {state.fase === "ocioso" && "Pronto para iniciar"}
              {state.fase === "foco" &&
                `Em foco (${state.modo === "questoes" ? "Questões" : "Teoria"})`}
              {state.fase === "aguardando_gatilho" &&
                "Foco cumprido · aguardando 1ª questão"}
              {state.fase === "aguardando_confirmacao_teoria" &&
                "Aguardando sua resposta para descansar"}
              {state.fase === "descanso" &&
                `Descanso (${state.gatilhoDescanso === "questao" ? "iniciado pela questão" : "confirmado"})`}
              {state.fase === "descanso_concluido" &&
                "Descanso de 18 min concluído!"}
            </p>
            <p className="mt-1 text-3xl font-bold text-[#202124] tabular-nums">
              {tempoFormatado}
            </p>
            {state.ciclosConcluidos > 0 && (
              <p className="mt-1 text-[11px] text-[#137333]">
                {state.ciclosConcluidos} ciclo(s) concluído(s) hoje
              </p>
            )}
          </div>

          {/* Configurações quando ocioso ou concluído */}
          {(state.fase === "ocioso" || state.fase === "descanso_concluido") && (
            <div className="mt-3 space-y-3">
              <div>
                <div className="flex justify-between text-xs text-[#5f6368]">
                  <span>Tempo de foco</span>
                  <strong className="text-[#202124] tabular-nums">
                    {state.focoMin} min
                  </strong>
                </div>
                <input
                  type="range"
                  min={45}
                  max={50}
                  step={1}
                  value={state.focoMin}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      focoMin: Number(e.target.value),
                    }))
                  }
                  className="mt-1 w-full accent-[#1a73e8]"
                />
                <div className="flex justify-between text-[10px] text-[#5f6368]">
                  <span>45 min</span>
                  <span>50 min</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ["questoes", "Questões (Auto)"],
                    ["teoria", "Teoria (Notificar)"],
                  ] as Array<[PomodoroModo, string]>
                ).map(([modoKey, label]) => (
                  <button
                    key={modoKey}
                    type="button"
                    onClick={() =>
                      setState((prev) => ({ ...prev, modo: modoKey }))
                    }
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      state.modo === modoKey
                        ? "border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8]"
                        : "border-[#dadce0] bg-white text-[#5f6368] hover:bg-[#f1f3f4]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleIniciar}
                className="w-full rounded-lg bg-[#1a73e8] py-2 text-xs font-medium text-white transition hover:bg-[#1557b0]"
              >
                Iniciar foco ({state.focoMin} min)
              </button>
            </div>
          )}

          {/* Ações durante foco ou espera */}
          {(state.fase === "foco" ||
            state.fase === "aguardando_gatilho" ||
            state.fase === "aguardando_confirmacao_teoria") && (
            <div className="mt-3 space-y-2">
              {(state.fase === "aguardando_gatilho" ||
                state.fase === "aguardando_confirmacao_teoria") && (
                <button
                  type="button"
                  onClick={handleConfirmarDescanso}
                  className="w-full rounded-lg bg-[#1e8e3e] py-2 text-xs font-medium text-white transition hover:bg-[#137333]"
                >
                  Iniciar descanso agora ({POMODORO_DESCANSO_MIN} min)
                </button>
              )}

              {state.fase === "aguardando_confirmacao_teoria" && (
                <button
                  type="button"
                  onClick={handleAdiar}
                  className="w-full rounded-lg border border-[#dadce0] py-1.5 text-xs font-medium text-[#5f6368] hover:bg-[#f1f3f4]"
                >
                  Adiar alerta (+5 min)
                </button>
              )}

              <button
                type="button"
                onClick={handleResetar}
                className="w-full rounded-lg border border-[#f6aea9] py-1.5 text-xs font-medium text-[#c5221f] hover:bg-[#fce8e6]"
              >
                Encerrar / Reiniciar
              </button>
            </div>
          )}

          {state.fase === "descanso" && (
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={handleIniciar}
                className="flex-1 rounded-lg bg-[#1a73e8] py-2 text-xs font-medium text-white hover:bg-[#1557b0]"
              >
                Novo foco agora
              </button>
              <button
                type="button"
                onClick={handleResetar}
                className="rounded-lg border border-[#dadce0] px-3 py-2 text-xs font-medium text-[#5f6368] hover:bg-[#f1f3f4]"
              >
                Parar
              </button>
            </div>
          )}

          {notifPerm !== "granted" && (
            <button
              type="button"
              onClick={solicitarPermissaoNotificacao}
              className="mt-3 w-full text-center text-[11px] text-[#1a73e8] hover:underline"
            >
              Ativar notificações do navegador
            </button>
          )}
        </div>
      )}

      {/* Notificação interativa fixa na tela quando aguarda resposta do usuário (modo Teoria ou teto 50 min) */}
      {state.fase === "aguardando_confirmacao_teoria" && (
        <div
          role="alertdialog"
          aria-label="Confirmação de início do descanso Pomodoro"
          className="fixed bottom-5 right-5 z-50 w-96 max-w-[calc(100vw-2rem)] rounded-2xl border-2 border-[#1a73e8] bg-white p-4 shadow-2xl"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-[#1a73e8]">
            🔔 Tempo de foco concluído ({tempoFormatado})
          </p>
          <p className="mt-1 text-sm font-medium text-[#202124]">
            Nenhuma questão concluída após os {state.focoMin} min. Está vendo
            teoria?
          </p>
          <p className="mt-0.5 text-xs text-[#5f6368]">
            Responda abaixo para iniciar seu descanso de{" "}
            <strong>{POMODORO_DESCANSO_MIN} minutos</strong> (ou o descanso
            começa automaticamente se você concluir uma questão).
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleConfirmarDescanso}
              className="flex-1 rounded-lg bg-[#1e8e3e] px-3 py-2 text-xs font-medium text-white transition hover:bg-[#137333]"
            >
              Iniciar descanso ({POMODORO_DESCANSO_MIN} min)
            </button>
            <button
              type="button"
              onClick={handleAdiar}
              className="rounded-lg border border-[#dadce0] px-3 py-2 text-xs font-medium text-[#5f6368] hover:bg-[#f1f3f4]"
            >
              +5 min
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
