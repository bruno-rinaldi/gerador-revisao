"use client";

import { useEffect, useRef, useState } from "react";
import type {
  FonteVerificadaSocratica,
  MensagemSocratica,
} from "@/lib/gemini-socratico";

export interface PreceptorSessionTarget {
  subtemaId?: string | null;
  subtemaSlug: string;
  subtemaNome: string;
  grandeArea: string;
  temaCentral?: string | null;
  caminhosErros: string[];
  errosIds: string[];
  motivoDominante: "nao_sei" | "confundi" | null;
}

interface PreceptorSocraticoDrawerProps {
  target: PreceptorSessionTarget | null;
  onClose: () => void;
  onSaved?: (message: string) => void;
}

export function PreceptorSocraticoDrawer({
  target,
  onClose,
  onSaved,
}: PreceptorSocraticoDrawerProps) {
  const [mensagens, setMensagens] = useState<MensagemSocratica[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [usarBuscaWeb, setUsarBuscaWeb] = useState(false);
  const [groundingFallback, setGroundingFallback] = useState(false);
  const [ctxAberto, setCtxAberto] = useState(false);

  // Fechamento & Salvar Regra de Bolso
  const [fechando, setFechando] = useState(false);
  const [gerandoResumo, setGerandoResumo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [tituloRegra, setTituloRegra] = useState("");
  const [regraDeBolso, setRegraDeBolso] = useState("");
  const [resumoPontosCegos, setResumoPontosCegos] = useState("");
  const [divergenciasBrasilIntl, setDivergenciasBrasilIntl] = useState("");
  const [teveTravamento, setTeveTravamento] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const initiatedKeyRef = useRef<string | null>(null);

  const turnosUsuario = mensagens.filter((m) => m.role === "user").length;
  const turnoAtual = Math.min(6, Math.max(1, turnosUsuario + 1));

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensagens, streaming]);

  useEffect(() => {
    if (!target) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [target, onClose]);

  async function dispararTurnGemini(
    currentTarget: PreceptorSessionTarget,
    historicoEnvio: Array<{ role: "user" | "model"; content: string }>,
    buscaWeb: boolean,
  ) {
    setStreaming(true);
    setErro(null);

    // Adiciona placeholder da resposta do modelo para ir preenchendo em streaming
    setMensagens((prev) => [...prev, { role: "model", content: "", sources: [] }]);

    try {
      const res = await fetch("/api/admin/socratico/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contexto: {
            subtemaId: currentTarget.subtemaId ?? null,
            subtemaSlug: currentTarget.subtemaSlug,
            subtemaNome: currentTarget.subtemaNome,
            grandeArea: currentTarget.grandeArea,
            temaCentral: currentTarget.temaCentral ?? null,
            caminhosErros: currentTarget.caminhosErros,
            errosIds: currentTarget.errosIds,
            motivoDominante: currentTarget.motivoDominante,
            usarBuscaWeb: buscaWeb,
          },
          mensagens: historicoEnvio,
        }),
      });

      if (!res.ok || !res.body) {
        const errJson = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          errJson?.error ?? `Falha ao consultar Preceptor IA (HTTP ${res.status}).`,
        );
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as {
            type: "meta" | "delta" | "sources" | "done" | "error";
            text?: string;
            sources?: FonteVerificadaSocratica[];
            groundingFallback?: boolean;
            message?: string;
          };

          if (ev.type === "meta" && ev.groundingFallback) {
            setGroundingFallback(true);
          } else if (ev.type === "delta" && ev.text) {
            setMensagens((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last && last.role === "model") {
                next[next.length - 1] = {
                  ...last,
                  content: last.content + ev.text,
                };
              }
              return next;
            });
          } else if (ev.type === "sources" && ev.sources) {
            setMensagens((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last && last.role === "model") {
                next[next.length - 1] = {
                  ...last,
                  sources: ev.sources,
                };
              }
              return next;
            });
          } else if (ev.type === "error") {
            throw new Error(ev.message ?? "Erro durante resposta da IA.");
          }
        }
      }
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : "Não foi possível obter resposta do Preceptor IA.",
      );
      setMensagens((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.role === "model" && !last.content) {
          return prev.slice(0, -1);
        }
        return prev;
      });
    } finally {
      setStreaming(false);
    }
  }

  // Inicia sessão automaticamente ao abrir para um novo alvo
  useEffect(() => {
    if (!target) {
      initiatedKeyRef.current = null;
      return;
    }
    const key = `${target.subtemaSlug}::${target.caminhosErros.join("|")}`;
    if (initiatedKeyRef.current === key) return;
    initiatedKeyRef.current = key;

    setMensagens([]);
    setInput("");
    setErro(null);
    setGroundingFallback(false);
    setFechando(false);
    setCtxAberto(false);
    setTituloRegra(target.subtemaNome.slice(0, 140));
    setRegraDeBolso("");
    setResumoPontosCegos("");
    setDivergenciasBrasilIntl("");
    setTeveTravamento(false);

    void dispararTurnGemini(
      target,
      [
        {
          role: "user",
          content:
            "Inicie a sessão socrática apresentando 1 vinheta clínica curta no cenário brasileiro (SUS) e apenas 1 pergunta direta.",
        },
      ],
      usarBuscaWeb,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  if (!target) return null;

  function handleEnviarMensagem(e?: React.FormEvent, textoOverride?: string) {
    e?.preventDefault();
    if (!target || streaming) return;
    const texto = (textoOverride ?? input).trim();
    if (!texto) return;

    if (
      texto.toLowerCase().includes("não sei") ||
      texto.toLowerCase().includes("nao sei")
    ) {
      setTeveTravamento(true);
    }

    const novasVisiveis: MensagemSocratica[] = [
      ...mensagens,
      { role: "user", content: texto },
    ];
    setMensagens(novasVisiveis);
    setInput("");

    // Mantém o prompt inicial de abertura no histórico enviado ao Gemini para coerência de roles
    const historicoEnvio: Array<{ role: "user" | "model"; content: string }> = [
      {
        role: "user",
        content:
          "Inicie a sessão socrática apresentando 1 vinheta clínica curta no cenário brasileiro (SUS) e apenas 1 pergunta direta.",
      },
      ...novasVisiveis.map((m) => ({ role: m.role, content: m.content })),
    ];

    void dispararTurnGemini(target, historicoEnvio, usarBuscaWeb);
  }

  async function handleAbrirFechamento() {
    if (!target) return;
    setFechando(true);
    setErro(null);
    if (mensagens.length === 0 || regraDeBolso.trim()) return;

    setGerandoResumo(true);
    try {
      const res = await fetch("/api/admin/socratico/resumo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subtemaNome: target.subtemaNome,
          grandeArea: target.grandeArea,
          mensagens: mensagens.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        resumo?: {
          tituloRegra: string;
          regraDeBolso: string;
          resumoPontosCegos: string;
          divergenciasBrasilIntl: string;
          teveTravamento: boolean;
        };
      } | null;

      if (res.ok && json?.resumo) {
        setTituloRegra(json.resumo.tituloRegra);
        setRegraDeBolso(json.resumo.regraDeBolso);
        setResumoPontosCegos(json.resumo.resumoPontosCegos);
        setDivergenciasBrasilIntl(json.resumo.divergenciasBrasilIntl);
        if (json.resumo.teveTravamento) setTeveTravamento(true);
      }
    } catch {
      // Usuário pode editar manualmente mesmo se o resumo automático falhar
    } finally {
      setGerandoResumo(false);
    }
  }

  async function handleSalvarSessao(salvarEmRegras: boolean) {
    if (!target || salvando) return;
    setSalvando(true);
    setErro(null);

    const todasFontes: FonteVerificadaSocratica[] = [];
    const seen = new Set<string>();
    for (const m of mensagens) {
      for (const s of m.sources ?? []) {
        if (!seen.has(s.url)) {
          seen.add(s.url);
          todasFontes.push(s);
        }
      }
    }

    try {
      const res = await fetch("/api/admin/socratico/salvar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subtemaId: target.subtemaId ?? null,
          subtemaSlug: target.subtemaSlug,
          subtemaNome: target.subtemaNome,
          grandeArea: target.grandeArea,
          temaCentral: target.temaCentral ?? null,
          caminhosErros: target.caminhosErros,
          motivoDominante: target.motivoDominante,
          teveTravamento,
          turnosRealizados: Math.max(1, turnosUsuario),
          tituloRegra: tituloRegra.trim() || target.subtemaNome.slice(0, 140),
          regraDeBolso: regraDeBolso.trim(),
          resumoPontosCegos: resumoPontosCegos.trim(),
          divergenciasBrasilIntl: divergenciasBrasilIntl.trim(),
          fontesVerificadas: todasFontes,
          mensagens: mensagens.map((m) => ({ role: m.role, content: m.content })),
          salvarEmRegras,
          idQuestaoReferencia: target.errosIds[0] ?? null,
        }),
      });

      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
      } | null;

      if (!res.ok || !json?.ok) {
        throw new Error(json?.error ?? "Falha ao salvar sessão.");
      }

      onSaved?.(json.message ?? "Sessão socrática salva.");
      onClose();
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : "Erro ao salvar sessão socrática.",
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35"
      role="dialog"
      aria-modal="true"
      aria-label={`Preceptor Socrático — ${target.subtemaNome}`}
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-lg flex-col border-l border-[#dadce0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho enxuto */}
        <div className="border-b border-[#dadce0] px-4 py-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[#202124]">
                  Preceptor Socrático
                </h2>
                <span className="rounded-full border border-[#d7aefb] bg-[#f3e8fd] px-2 py-0.5 text-[10.5px] font-semibold text-[#6a1b9a] tabular-nums">
                  Turno {turnoAtual}/6
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-[#5f6368]">
                {target.subtemaNome} · {target.grandeArea}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={streaming || mensagens.length === 0}
                onClick={handleAbrirFechamento}
                className="rounded-lg border border-[#d7aefb] bg-[#f3e8fd] px-2.5 py-1 text-[11px] font-semibold text-[#6a1b9a] transition hover:bg-[#e9d5ff] disabled:opacity-50"
              >
                Encerrar &amp; Salvar
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar Preceptor"
                className="rounded-lg px-2 py-1 text-sm text-[#5f6368] hover:bg-[#f1f3f4]"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setCtxAberto((v) => !v)}
              className="font-semibold text-[#1a73e8] hover:underline"
            >
              {ctxAberto
                ? "Ocultar contexto ▲"
                : `Ver contexto (${target.caminhosErros.length} caminhos · ${target.errosIds.length} IDs) ▾`}
            </button>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#5f6368]">
              <input
                type="checkbox"
                checked={usarBuscaWeb}
                onChange={(e) => {
                  setUsarBuscaWeb(e.target.checked);
                  setGroundingFallback(false);
                }}
              />
              <span>Diretrizes web (Google)</span>
            </label>
          </div>

          {groundingFallback && (
            <p className="mt-1.5 rounded-lg border border-[#fdd663] bg-[#fef7e0] px-2.5 py-1 text-[11px] text-[#b06000]">
              Busca web indisponível na cota atual do Gemini — respondendo via
              modelo base.
            </p>
          )}

          {ctxAberto && (
            <div className="mt-2 space-y-1 rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-2.5 text-[11px] text-[#5f6368]">
              <div>
                <strong className="text-[#202124]">Motivo:</strong>{" "}
                {target.motivoDominante === "confundi"
                  ? "[2] Confundi"
                  : "[1] Não sei"}
              </div>
              {target.caminhosErros.length > 0 && (
                <div>
                  <strong className="text-[#202124]">Caminhos:</strong>
                  <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
                    {target.caminhosErros.slice(0, 5).map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
              {target.errosIds.length > 0 && (
                <div>
                  <strong className="text-[#202124]">IDs errados:</strong>{" "}
                  {target.errosIds.slice(0, 10).join(", ")}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Histórico de mensagens */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {mensagens.map((m, idx) => (
            <div
              key={idx}
              className={`max-w-[92%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                m.role === "user"
                  ? "ml-auto bg-[#1a73e8] text-white"
                  : "mr-auto border border-[#dadce0] bg-[#f8f9fa] text-[#202124]"
              }`}
            >
              <div>{m.content || (streaming ? "Elaborando vinheta..." : "")}</div>

              {m.sources && m.sources.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#dadce0] pt-2">
                  {m.sources.map((s) => (
                    <a
                      key={s.url}
                      href={s.url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-full border border-[#aecbfa] bg-white px-2 py-0.5 text-[10px] font-medium text-[#1a73e8] hover:underline"
                    >
                      ↗ {s.title}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}

          {erro && (
            <div className="rounded-xl border border-[#f6aea9] bg-[#fce8e6] px-3 py-2 text-xs text-[#c5221f]">
              {erro}
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Painel de Fechamento & Salvar Regra de Bolso */}
        {fechando && (
          <div className="space-y-2.5 border-t border-[#d7aefb] bg-[#f3e8fd] px-4 py-3 text-xs">
            <div className="flex items-center justify-between">
              <strong className="text-[#6a1b9a]">
                Fechar Sessão &amp; Regra de Bolso
              </strong>
              <button
                type="button"
                onClick={() => setFechando(false)}
                className="text-xs text-[#5f6368] hover:text-[#202124]"
              >
                ✕
              </button>
            </div>

            {gerandoResumo ? (
              <p className="text-[11px] text-[#6a1b9a]">
                Sintetizando pontos cegos e regra de bolso com Gemini...
              </p>
            ) : (
              <>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-[#6a1b9a]">
                    Título da Regra (/regras)
                  </span>
                  <input
                    type="text"
                    maxLength={140}
                    value={tituloRegra}
                    onChange={(e) => setTituloRegra(e.target.value)}
                    className="rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1a73e8]"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-[#6a1b9a]">
                    Regra de Bolso (editável)
                  </span>
                  <textarea
                    rows={4}
                    value={regraDeBolso}
                    onChange={(e) => setRegraDeBolso(e.target.value)}
                    placeholder="Critérios-chave, pontos de corte e divergências Brasil × Intl..."
                    className="rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1a73e8]"
                  />
                </label>

                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#202124]">
                  <input
                    type="checkbox"
                    checked={teveTravamento}
                    onChange={(e) => setTeveTravamento(e.target.checked)}
                  />
                  <span>
                    Houve travamento / 2 erros seguidos (registra para reforço
                    P13)
                  </span>
                </label>

                <div className="flex flex-wrap justify-end gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={salvando}
                    onClick={() => handleSalvarSessao(false)}
                    className="rounded-lg border border-[#dadce0] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#202124] hover:bg-[#f1f3f4] disabled:opacity-50"
                  >
                    Só Arquivar
                  </button>
                  <button
                    type="button"
                    disabled={salvando}
                    onClick={() => handleSalvarSessao(true)}
                    className="rounded-lg bg-[#137333] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0f5c28] disabled:opacity-50"
                  >
                    {salvando
                      ? "Salvando..."
                      : "✓ Salvar em /regras + Arquivar"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleEnviarMensagem}
          className="space-y-2 border-t border-[#dadce0] bg-white px-4 py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={streaming}
              onClick={() => handleEnviarMensagem(undefined, "Não sei")}
              className="rounded-full border border-[#dadce0] bg-[#f8f9fa] px-2.5 py-0.5 text-[11px] font-medium text-[#5f6368] hover:border-[#1a73e8] hover:text-[#1a73e8] disabled:opacity-50"
            >
              Responder &ldquo;Não sei&rdquo; (síntese 8 linhas)
            </button>
            <span className="text-[10.5px] text-[#5f6368]">
              Enter envia · Shift+Enter quebra linha
            </span>
          </div>

          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              disabled={streaming}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleEnviarMensagem();
                }
              }}
              placeholder="Digite seu raciocínio clínico..."
              className="flex-1 resize-none rounded-xl border border-[#dadce0] bg-[#f8f9fa] px-3 py-2 text-xs text-[#202124] outline-none focus:border-[#1a73e8] focus:bg-white disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="h-10 rounded-xl bg-[#1a73e8] px-4 text-xs font-semibold text-white transition hover:bg-[#1557b0] disabled:opacity-50"
            >
              {streaming ? "..." : "Enviar"}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
