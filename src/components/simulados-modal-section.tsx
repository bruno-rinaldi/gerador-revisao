"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  criarSimuladoAction,
  excluirSimuladoAction,
} from "@/app/(workspace)/estatisticas/actions";
import { GRANDES_AREAS } from "@/lib/areas";
import {
  calcularNotaSimuladoPct,
  type AcertoAreaSimulado,
  type SimuladoUsuarioItem,
} from "@/lib/simulados-service";

interface SimuladosSectionProps {
  simulados: SimuladoUsuarioItem[];
  bancasSugeridas: string[];
}

function getHojeIsoClient(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateBr(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

export function SimuladosModalButton({
  bancasSugeridas,
  onSaved,
}: {
  bancasSugeridas: string[];
  onSaved?: (msg: string) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  const [dataRealizacao, setDataRealizacao] = useState(getHojeIsoClient);
  const [banca, setBanca] = useState(bancasSugeridas[0] ?? "ENARE");
  const [ano, setAno] = useState("2025");
  const [titulo, setTitulo] = useState("");
  const [totalQuestoes, setTotalQuestoes] = useState("100");
  const [totalAcertos, setTotalAcertos] = useState("");
  const [tempoMinutos, setTempoMinutos] = useState("240");
  const [observacoes, setObservacoes] = useState("");
  const [mostrarAreas, setMostrarAreas] = useState(false);
  const [areas, setAreas] = useState<
    Record<string, { acertos: string; total: string }>
  >(() =>
    Object.fromEntries(
      GRANDES_AREAS.map((a) => [a, { acertos: "", total: "" }]),
    ),
  );

  const totalNum = Number(totalQuestoes);
  const acertosNum = Number(totalAcertos);
  const previewNota =
    Number.isFinite(totalNum) &&
    totalNum > 0 &&
    totalAcertos.trim() !== "" &&
    Number.isFinite(acertosNum)
      ? calcularNotaSimuladoPct(acertosNum, totalNum)
      : null;

  function resetForm() {
    setDataRealizacao(getHojeIsoClient());
    setTitulo("");
    setTotalAcertos("");
    setObservacoes("");
    setErro(null);
    setMostrarAreas(false);
    setAreas(
      Object.fromEntries(
        GRANDES_AREAS.map((a) => [a, { acertos: "", total: "" }]),
      ),
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    const acertosPorArea: Record<string, AcertoAreaSimulado> = {};
    for (const area of GRANDES_AREAS) {
      const entry = areas[area];
      if (!entry) continue;
      const t = Number(entry.total);
      const a = Number(entry.acertos);
      if (entry.total.trim() !== "" && Number.isFinite(t) && t > 0) {
        acertosPorArea[area] = {
          acertos: Number.isFinite(a) ? Math.max(0, Math.round(a)) : 0,
          total: Math.round(t),
        };
      }
    }

    startTransition(async () => {
      const res = await criarSimuladoAction({
        data_realizacao: dataRealizacao,
        banca: banca.trim(),
        ano: ano.trim() ? Number(ano) : null,
        titulo: titulo.trim() || null,
        total_questoes: Number(totalQuestoes),
        total_acertos: Number(totalAcertos),
        tempo_minutos: tempoMinutos.trim() ? Number(tempoMinutos) : null,
        acertos_por_area: acertosPorArea,
        observacoes: observacoes.trim() || null,
      });

      if (!res.ok) {
        setErro(res.message);
        return;
      }

      resetForm();
      setOpen(false);
      onSaved?.(res.message);
      router.refresh();
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setErro(null);
          setOpen(true);
        }}
        className="rounded-lg border border-[#d7aefb] bg-[#f3e8fd] px-3.5 py-2 text-xs font-medium text-[#6a1b9a] transition hover:bg-[#e9d5ff]"
      >
        + Registrar Simulado
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar Simulado ou Prova na Íntegra"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#dadce0] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#202124]">
                  Registrar Simulado / Prova na Íntegra
                </h3>
                <p className="mt-0.5 text-xs text-[#5f6368]">
                  Integra automaticamente à curva de Evolução e ao indicador{" "}
                  <strong>Na própria banca</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar modal"
                className="rounded-lg px-2 py-1 text-sm text-[#5f6368] hover:bg-[#f1f3f4]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs text-[#5f6368]">
                  <span className="font-medium text-[#202124]">Data *</span>
                  <input
                    type="date"
                    required
                    value={dataRealizacao}
                    onChange={(e) => setDataRealizacao(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-xs text-[#202124]"
                  />
                </label>

                <label className="text-xs text-[#5f6368]">
                  <span className="font-medium text-[#202124]">Banca *</span>
                  <input
                    type="text"
                    required
                    list="bancas-simulado-list"
                    placeholder="Ex.: PSU MG, ENARE..."
                    value={banca}
                    onChange={(e) => setBanca(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-xs text-[#202124]"
                  />
                  <datalist id="bancas-simulado-list">
                    {[
                      ...new Set([
                        ...bancasSugeridas,
                        "ENARE",
                        "PSU MG",
                        "SUS SP",
                        "USP RP",
                        "UNIFESP",
                        "UNICAMP",
                        "UNESP",
                        "IAMSPE",
                        "IPSEMG",
                        "FELUMA",
                        "Simulado Geral",
                      ]),
                    ].map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </label>

                <label className="text-xs text-[#5f6368]">
                  <span className="font-medium text-[#202124]">Ano</span>
                  <input
                    type="number"
                    min={1990}
                    max={2035}
                    placeholder="2025"
                    value={ano}
                    onChange={(e) => setAno(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-xs text-[#202124] tabular-nums"
                  />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs text-[#5f6368]">
                  <span className="font-medium text-[#202124]">Acertos *</span>
                  <input
                    type="number"
                    required
                    min={0}
                    max={300}
                    placeholder="Ex.: 74"
                    value={totalAcertos}
                    onChange={(e) => setTotalAcertos(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-xs text-[#202124] tabular-nums"
                  />
                </label>

                <label className="text-xs text-[#5f6368]">
                  <span className="font-medium text-[#202124]">
                    Total de questões *
                  </span>
                  <input
                    type="number"
                    required
                    min={1}
                    max={300}
                    value={totalQuestoes}
                    onChange={(e) => setTotalQuestoes(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-xs text-[#202124] tabular-nums"
                  />
                </label>

                <label className="text-xs text-[#5f6368]">
                  <span className="font-medium text-[#202124]">
                    Tempo (min)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={900}
                    placeholder="240"
                    value={tempoMinutos}
                    onChange={(e) => setTempoMinutos(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-xs text-[#202124] tabular-nums"
                  />
                </label>
              </div>

              {previewNota !== null && (
                <div className="rounded-xl border border-[#d7aefb] bg-[#f3e8fd] px-3 py-2 text-xs font-medium text-[#6a1b9a] tabular-nums">
                  Nota calculada:{" "}
                  <strong>
                    {previewNota.toFixed(1)}% ({acertosNum}/{totalNum})
                  </strong>
                </div>
              )}

              <label className="block text-xs text-[#5f6368]">
                <span className="font-medium text-[#202124]">
                  Título / edição (opcional)
                </span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="Ex.: Simulado de Domingo — Prova R1 em papel"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-xs text-[#202124]"
                />
              </label>

              <div>
                <button
                  type="button"
                  onClick={() => setMostrarAreas((v) => !v)}
                  className="text-xs font-medium text-[#1a73e8] hover:underline"
                >
                  {mostrarAreas
                    ? "▾ Ocultar detalhamento por Grande Área"
                    : "▸ Adicionar acertos por Grande Área (opcional)"}
                </button>

                {mostrarAreas && (
                  <div className="mt-2 grid gap-2 rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3 sm:grid-cols-2">
                    {GRANDES_AREAS.map((area) => (
                      <div
                        key={area}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="truncate font-medium text-[#202124]">
                          {area}
                        </span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            placeholder="Ac."
                            aria-label={`Acertos em ${area}`}
                            value={areas[area]?.acertos ?? ""}
                            onChange={(e) =>
                              setAreas((prev) => ({
                                ...prev,
                                [area]: {
                                  ...(prev[area] ?? { acertos: "", total: "" }),
                                  acertos: e.target.value,
                                },
                              }))
                            }
                            className="w-14 rounded border border-[#dadce0] bg-white px-1.5 py-1 text-center text-xs tabular-nums"
                          />
                          <span className="text-[#5f6368]">/</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            placeholder="Tot."
                            aria-label={`Total em ${area}`}
                            value={areas[area]?.total ?? ""}
                            onChange={(e) =>
                              setAreas((prev) => ({
                                ...prev,
                                [area]: {
                                  ...(prev[area] ?? { acertos: "", total: "" }),
                                  total: e.target.value,
                                },
                              }))
                            }
                            className="w-14 rounded border border-[#dadce0] bg-white px-1.5 py-1 text-center text-xs tabular-nums"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <label className="block text-xs text-[#5f6368]">
                <span className="font-medium text-[#202124]">
                  Observações (opcional)
                </span>
                <textarea
                  rows={2}
                  maxLength={500}
                  placeholder="Ex.: Falta de tempo nas últimas 10 questões; revisar Preventiva."
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-xs text-[#202124]"
                />
              </label>

              {erro && (
                <div className="rounded-xl border border-[#d93025]/30 bg-[#fce8e6] p-2.5 text-xs text-[#c5221f]">
                  {erro}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg border border-[#dadce0] px-3.5 py-2 text-xs font-medium text-[#5f6368] hover:bg-[#f1f3f4]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557b0] disabled:opacity-50"
                >
                  {isPending ? "Salvando..." : "Salvar Simulado"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

export function SimuladosHistoricoList({
  simulados,
}: Pick<SimuladosSectionProps, "simulados">) {
  const router = useRouter();
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  if (simulados.length === 0) return null;

  const ordenados = [...simulados].sort((a, b) =>
    b.data_realizacao.localeCompare(a.data_realizacao),
  );

  function handleExcluir(id: string) {
    setRemovingId(id);
    startTransition(async () => {
      await excluirSimuladoAction(id);
      setRemovingId(null);
      router.refresh();
    });
  }

  return (
    <div id="simulados" className="mt-5 border-t border-[#e8eaed] pt-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5f6368]">
        Simulados e Provas na Íntegra Registrados ({ordenados.length})
      </h3>
      <ul className="mt-2.5 divide-y divide-[#e8eaed] rounded-xl border border-[#dadce0]">
        {ordenados.map((s) => {
          const areasEntries = Object.entries(s.acertos_por_area);
          return (
            <li
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-[#f3e8fd] px-2 py-0.5 font-semibold text-[#6a1b9a]">
                    {s.banca}
                    {s.ano ? ` ${s.ano}` : ""}
                  </span>
                  <span className="font-semibold text-[#202124] tabular-nums">
                    {s.nota_pct.toFixed(1)}% ({s.total_acertos}/{s.total_questoes})
                  </span>
                  <span className="text-[#5f6368] tabular-nums">
                    {formatDateBr(s.data_realizacao)}
                  </span>
                  {s.tempo_minutos && (
                    <span className="text-[#5f6368] tabular-nums">
                      · {Math.floor(s.tempo_minutos / 60)}h
                      {String(s.tempo_minutos % 60).padStart(2, "0")}
                    </span>
                  )}
                </div>

                {(s.titulo || s.observacoes) && (
                  <p className="text-[11px] text-[#5f6368]">
                    {[s.titulo, s.observacoes].filter(Boolean).join(" — ")}
                  </p>
                )}

                {areasEntries.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {areasEntries.map(([area, st]) => (
                      <span
                        key={area}
                        className="rounded bg-[#f1f3f4] px-1.5 py-0.5 text-[10px] text-[#3c4043] tabular-nums"
                      >
                        {area}: {st.acertos}/{st.total} (
                        {calcularNotaSimuladoPct(st.acertos, st.total)}%)
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={removingId === s.id}
                onClick={() => handleExcluir(s.id)}
                className="rounded-lg border border-[#dadce0] px-2.5 py-1 text-[11px] font-medium text-[#c5221f] hover:bg-[#fce8e6] disabled:opacity-50"
              >
                {removingId === s.id ? "Removendo..." : "Excluir"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
