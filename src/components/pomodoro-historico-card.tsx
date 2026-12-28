"use client";

import { useMemo, useState, useTransition } from "react";
import { excluirSessaoPomodoroAction } from "@/app/(workspace)/estatisticas/actions";
import { APP_TIMEZONE } from "@/lib/date-br";
import {
  calcularResumoPomodoro,
  formatarMinutosEmHoras,
  type PomodoroSessaoItem,
} from "@/lib/pomodoro-historico";

function formatarHoraBr(iso: string): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(dt);
}

function formatarDataBr(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function PomodoroHistoricoCard({
  sessoesIniciais,
  hojeIso,
}: {
  sessoesIniciais: PomodoroSessaoItem[];
  hojeIso: string;
}) {
  const [sessoes, setSessoes] = useState<PomodoroSessaoItem[]>(sessoesIniciais);
  const [janela, setJanela] = useState<7 | 14>(7);
  const [aberto, setAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const resumo = useMemo(
    () => calcularResumoPomodoro(sessoes, hojeIso, janela),
    [sessoes, hojeIso, janela],
  );

  const maxMinDia = useMemo(
    () => Math.max(60, ...resumo.dias.map((d) => d.minutosTotal)),
    [resumo.dias],
  );

  function handleExcluir(id: string) {
    setErro(null);
    setPendingId(id);
    startTransition(async () => {
      const res = await excluirSessaoPomodoroAction(id);
      setPendingId(null);
      if (!res.ok) {
        setErro(res.message);
        return;
      }
      setSessoes((prev) => prev.filter((s) => s.id !== id));
    });
  }

  return (
    <section
      id="pomodoro-historico"
      className="rounded-2xl border border-[#dadce0] bg-white p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium text-[#202124]">
            Consistência &amp; Horas Líquidas (Pomodoro 45–50/18)
          </h2>
          <p className="mt-0.5 text-xs text-[#5f6368]">
            Ciclos de foco concluídos gravados automaticamente pelo Pomodoro —
            separados entre <strong className="text-[#202124]">Questões</strong>{" "}
            e <strong className="text-[#202124]">Teoria</strong>.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Janela do histórico Pomodoro"
          className="inline-flex rounded-full border border-[#dadce0] bg-[#f8f9fa] p-0.5"
        >
          {([7, 14] as const).map((dias) => (
            <button
              key={dias}
              type="button"
              role="tab"
              aria-selected={janela === dias}
              onClick={() => setJanela(dias)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                janela === dias
                  ? "bg-white text-[#1a73e8] shadow-xs"
                  : "text-[#5f6368] hover:text-[#202124]"
              }`}
            >
              {dias} dias
            </button>
          ))}
        </div>
      </div>

      {/* 4 KPIs enxutos */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3.5">
          <p className="text-xs font-medium text-[#5f6368]">
            Horas líquidas ({janela}d)
          </p>
          <p className="mt-1 text-2xl font-bold text-[#202124] tabular-nums">
            {formatarMinutosEmHoras(resumo.totalMinutos)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#5f6368] tabular-nums">
            {resumo.totalCiclos} ciclo(s) concluído(s)
          </p>
        </div>

        <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3.5">
          <p className="text-xs font-medium text-[#5f6368]">
            Média por dia ativo
          </p>
          <p className="mt-1 text-2xl font-bold text-[#202124] tabular-nums">
            {formatarMinutosEmHoras(resumo.mediaPorDiaAtivoMin)}
          </p>
          <p className="mt-0.5 text-[11px] text-[#5f6368] tabular-nums">
            Média geral: {formatarMinutosEmHoras(resumo.mediaGeralDiariaMin)}/dia
          </p>
        </div>

        <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3.5">
          <p className="text-xs font-medium text-[#5f6368]">
            Questões × Teoria
          </p>
          <p className="mt-1 text-lg font-bold text-[#202124] tabular-nums">
            {resumo.totalMinutos > 0
              ? `${resumo.pctQuestoes}% Q · ${resumo.pctTeoria}% T`
              : "Sem ciclos"}
          </p>
          <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-[#e8eaed]">
            <div
              className="h-full bg-[#1a73e8] transition-all"
              style={{ width: `${resumo.pctQuestoes}%` }}
            />
            <div
              className="h-full bg-[#7627bb] transition-all"
              style={{ width: `${resumo.pctTeoria}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3.5">
          <p className="text-xs font-medium text-[#5f6368]">Consistência</p>
          <p className="mt-1 text-2xl font-bold text-[#202124] tabular-nums">
            {resumo.diasAtivos}/{janela} dias
          </p>
          <p className="mt-0.5 text-[11px] text-[#5f6368] tabular-nums">
            Sequência atual: {resumo.streakDias} dia(s)
          </p>
        </div>
      </div>

      {/* Gráfico de barras empilhadas */}
      <div className="mt-5 rounded-xl border border-[#dadce0] bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <strong className="text-[#202124]">
            Minutos líquidos focados por dia
          </strong>
          <div className="flex items-center gap-3 text-[11px] text-[#5f6368]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#1a73e8]" />
              Questões
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#7627bb]" />
              Teoria
            </span>
          </div>
        </div>

        <div
          className="grid h-40 items-end gap-2 border-b border-[#dadce0] pt-4"
          style={{
            gridTemplateColumns: `repeat(${janela}, minmax(0, 1fr))`,
          }}
        >
          {resumo.dias.map((d) => {
            const hTotal =
              d.minutosTotal > 0
                ? Math.max(8, Math.round((d.minutosTotal / maxMinDia) * 112))
                : 4;
            const hQ =
              d.minutosTotal > 0
                ? Math.round((d.minutosQuestoes / d.minutosTotal) * hTotal)
                : 0;
            const hT = d.minutosTotal > 0 ? hTotal - hQ : 0;

            return (
              <div
                key={d.dataIso}
                title={`${formatarDataBr(d.dataIso)}: ${formatarMinutosEmHoras(d.minutosTotal)} (${d.minutosQuestoes}m Questões · ${d.minutosTeoria}m Teoria)`}
                className="flex h-full flex-col items-center justify-end"
              >
                <span className="mb-1 min-h-[14px] text-[10px] font-semibold text-[#3c4043] tabular-nums">
                  {d.minutosTotal > 0
                    ? formatarMinutosEmHoras(d.minutosTotal)
                    : ""}
                </span>
                <div
                  className="flex w-full max-w-[34px] flex-col-reverse overflow-hidden rounded-t-md bg-[#f1f3f4] transition-all"
                  style={{ height: `${hTotal}px` }}
                >
                  {hQ > 0 && (
                    <div
                      className="w-full bg-[#1a73e8]"
                      style={{ height: `${hQ}px` }}
                    />
                  )}
                  {hT > 0 && (
                    <div
                      className="w-full bg-[#7627bb]"
                      style={{ height: `${hT}px` }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div
          className="mt-1.5 grid gap-2"
          style={{
            gridTemplateColumns: `repeat(${janela}, minmax(0, 1fr))`,
          }}
        >
          {resumo.dias.map((d) => (
            <div
              key={`lbl-${d.dataIso}`}
              className={`text-center text-[10px] leading-tight tabular-nums ${
                d.dataIso === hojeIso
                  ? "font-bold text-[#174ea6]"
                  : "text-[#5f6368]"
              }`}
            >
              <div>{d.labelCurto}</div>
              <div>{d.labelData}</div>
            </div>
          ))}
        </div>
      </div>

      {erro && (
        <p className="mt-3 text-xs font-medium text-[#c5221f]">{erro}</p>
      )}

      {/* Acordeão colapsado de sessões recentes */}
      <div className="mt-4 overflow-hidden rounded-xl border border-[#dadce0]">
        <button
          type="button"
          onClick={() => setAberto((v) => !v)}
          className="flex w-full items-center justify-between bg-[#f8f9fa] px-4 py-2.5 text-xs font-semibold text-[#3c4043] transition hover:bg-[#f1f3f4]"
        >
          <span>Ver sessões recentes ({sessoes.length})</span>
          <span>{aberto ? "▴" : "▾"}</span>
        </button>

        {aberto && (
          sessoes.length === 0 ? (
            <p className="px-4 py-4 text-center text-xs text-[#5f6368]">
              Nenhum ciclo concluído registrado ainda. Inicie o Pomodoro no topo
              da tela — ao finalizar os 45–50 min de foco, o registro aparece
              automaticamente aqui.
            </p>
          ) : (
            <ul className="divide-y divide-[#f1f3f4]">
              {sessoes.slice(0, 20).map((s) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-[#202124] tabular-nums">
                      {formatarDataBr(s.data_referencia)} ·{" "}
                      {formatarHoraBr(s.finalizada_em)}
                    </strong>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        s.modo === "teoria"
                          ? "bg-[#f3e8fd] text-[#6a1b9a]"
                          : "bg-[#e8f0fe] text-[#174ea6]"
                      }`}
                    >
                      {s.modo === "teoria" ? "Teoria" : "Questões"}
                    </span>
                    <span className="rounded-full bg-[#f1f3f4] px-2 py-0.5 text-[10px] text-[#5f6368]">
                      {s.gatilho_fim === "questao"
                        ? "Gatilho: 1ª questão"
                        : "Confirmado"}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <strong className="text-[#202124] tabular-nums">
                      {s.minutos_foco} min
                    </strong>
                    <button
                      type="button"
                      disabled={pendingId === s.id}
                      onClick={() => handleExcluir(s.id)}
                      className="text-[11px] font-medium text-[#c5221f] hover:underline disabled:opacity-50"
                    >
                      {pendingId === s.id ? "..." : "Excluir"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )
        )}
      </div>
    </section>
  );
}
