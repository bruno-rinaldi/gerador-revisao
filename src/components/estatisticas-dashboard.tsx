"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  registrarSnapshotHojeAction,
  salvarNotaCorteCustomAction,
} from "@/app/(workspace)/estatisticas/actions";
import type { ArvoreAreaNode } from "@/lib/areas";
import type { GrandeAreaCanon } from "@/lib/catalogo-subtemas";
import {
  calcularRetornoPorHoraAreas,
  extrairSimuladosPorArea,
  type PontoSimuladoArea,
  type SerieEvolucaoArea,
} from "@/lib/evolucao-areas";
import {
  filtrarIdsErrosCopiaveis,
  listarDiasComErros,
  listarTopicosComErros,
} from "@/lib/erros-filter";
import { SimuladoGeneratorCard } from "@/components/simulado-generator-card";
import { PomodoroHistoricoCard } from "@/components/pomodoro-historico-card";
import {
  SimuladosHistoricoList,
  SimuladosModalButton,
} from "@/components/simulados-modal-section";
import { getHojeIso } from "@/lib/date-br";
import type { AnaliseDesempenhoData } from "@/lib/estatisticas-service";
import type { PomodoroSessaoItem } from "@/lib/pomodoro-historico";
import {
  ESPECIALIDADES_ACESSO_DIRETO,
  obterNotaCorteComCustom,
  type EspecialidadeAcessoDireto,
  type NotasCorteCustomMap,
} from "@/lib/notas-corte-bancas";

const GA_STYLE: Record<string, string> = {
  "Clínica Médica": "bg-[#e8f0fe] text-[#174ea6] border-[#aecbfa]",
  Cirurgia: "bg-[#fce8e6] text-[#a50e0e] border-[#f6aea9]",
  "Ginecologia e Obstetrícia": "bg-[#fce4ec] text-[#ad1457] border-[#f48fb1]",
  Pediatria: "bg-[#e6f4ea] text-[#137333] border-[#a8dab5]",
  "Medicina Preventiva": "bg-[#fef7e0] text-[#b06000] border-[#fdd663]",
  Outros: "bg-[#f3e8fd] text-[#6a1b9a] border-[#d7aefb]",
};

const GA_HEX: Record<string, string> = {
  "Clínica Médica": "#1a73e8",
  Cirurgia: "#d93025",
  "Ginecologia e Obstetrícia": "#c2185b",
  Pediatria: "#1e8e3e",
  "Medicina Preventiva": "#e37400",
  Outros: "#7627bb",
};

const GA_SHORT: Record<GrandeAreaCanon, string> = {
  "Clínica Médica": "Clínica Médica",
  Cirurgia: "Cirurgia",
  "Ginecologia e Obstetrícia": "GO",
  Pediatria: "Pediatria",
  "Medicina Preventiva": "Preventiva",
  Outros: "Outros",
};

function barColor(pct: number): string {
  if (pct >= 75) return "#1e8e3e";
  if (pct >= 65) return "#f9ab00";
  return "#d93025";
}

function scoreColorClass(v: number): string {
  if (v >= 70) return "text-[#137333]";
  if (v >= 65) return "text-[#b06000]";
  return "text-[#c5221f]";
}

function collectExpandablePaths(
  nodes: ArvoreAreaNode[],
  parent = "",
  out: string[] = [],
): string[] {
  for (const n of nodes) {
    const path = parent ? `${parent} > ${n.nome}` : n.nome;
    if (n.filhos.length > 0) {
      out.push(path);
      collectExpandablePaths(n.filhos, path, out);
    }
  }
  return out;
}

export function EstatisticasDashboard({
  data,
  pomodoroSessoes = [],
  hojeIso = getHojeIso(),
}: {
  data: AnaliseDesempenhoData;
  pomodoroSessoes?: PomodoroSessaoItem[];
  hojeIso?: string;
}) {
  // Bloco 1: Relatório expansível
  const [perfMode, setPerfMode] = useState<"pct" | "tot">("pct");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  // Bloco 2: Matriz de Quadrantes
  const [quadGroup, setQuadGroup] = useState<"areas" | "temas">("areas");
  const [hoveredIdx, setHoveredIdx] = useState<number>(-1);

  // Bloco 3: Snapshots + filtro por Grande Área (P08)
  const [evolucaoAreaFiltro, setEvolucaoAreaFiltro] = useState<
    "Geral" | GrandeAreaCanon
  >("Geral");
  const [snapMsg, setSnapMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [snapPending, startSnapTransition] = useTransition();

  // Bloco 4: Filtro de tier das provas + Especialidade prestada + Drawer lateral (P23) + Corte editável (P05)
  const [tierFilter, setTierFilter] = useState<"todas" | "Q1" | "Q2" | "Q3">(
    "todas",
  );
  const [selectedBanca, setSelectedBanca] = useState<string | null>(null);
  const [especialidadeAlvo, setEspecialidadeAlvo] =
    useState<EspecialidadeAcessoDireto>("Psiquiatria");
  const [notasCorteCustom, setNotasCorteCustom] = useState<NotasCorteCustomMap>(
    () => data.notasCorteCustom ?? {},
  );
  const [editandoCorte, setEditandoCorte] = useState(false);
  const [corteF1Draft, setCorteF1Draft] = useState("");
  const [corteFinalDraft, setCorteFinalDraft] = useState("");
  const [corteObsDraft, setCorteObsDraft] = useState("");
  const [corteFeedback, setCorteFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [cortePending, startCorteTransition] = useTransition();

  // Corte médio de 1ª fase das provas-alvo para referência de ROI no Bloco 3 (P08)
  const corteReferenciaPct = useMemo(() => {
    const cortes = data.predicoesProvas
      .map((p) =>
        obterNotaCorteComCustom(
          p.instituicao,
          especialidadeAlvo,
          notasCorteCustom,
        )?.cortePrimeiraFasePct,
      )
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (cortes.length === 0) return 75;
    return Number(
      (cortes.reduce((acc, v) => acc + v, 0) / cortes.length).toFixed(1),
    );
  }, [data.predicoesProvas, especialidadeAlvo, notasCorteCustom]);

  const retornoPorHora = useMemo(
    () =>
      calcularRetornoPorHoraAreas({
        areas: data.pontosQuadranteAreas.map((p) => ({
          grandeArea: p.grandeArea,
          acertos: p.acertos,
          total: p.total,
        })),
        corteReferenciaPct,
      }),
    [data.pontosQuadranteAreas, corteReferenciaPct],
  );

  const serieAreaAtiva =
    evolucaoAreaFiltro !== "Geral"
      ? (data.evolucaoPorArea?.[evolucaoAreaFiltro] ?? null)
      : null;

  const simuladosAreaAtiva = useMemo(
    () =>
      evolucaoAreaFiltro !== "Geral"
        ? extrairSimuladosPorArea(data.simulados, evolucaoAreaFiltro)
        : [],
    [data.simulados, evolucaoAreaFiltro],
  );

  const chipsEvolucaoAreas = useMemo(() => {
    const base: Array<"Geral" | GrandeAreaCanon> = [
      "Geral",
      ...retornoPorHora.ranking.map((r) => r.grandeArea),
    ];
    if (data.evolucaoPorArea?.["Outros"]) {
      base.push("Outros");
    }
    return base;
  }, [retornoPorHora.ranking, data.evolucaoPorArea]);

  useEffect(() => {
    setNotasCorteCustom(data.notasCorteCustom ?? {});
  }, [data.notasCorteCustom]);

  useEffect(() => {
    if (!selectedBanca) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSelectedBanca(null);
        setEditandoCorte(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedBanca]);

  const bancaAtiva = useMemo(
    () =>
      selectedBanca
        ? (data.predicoesProvas.find((p) => p.instituicao === selectedBanca) ??
          null)
        : null,
    [data.predicoesProvas, selectedBanca],
  );
  const corteAtivo = bancaAtiva
    ? obterNotaCorteComCustom(
        bancaAtiva.instituicao,
        especialidadeAlvo,
        notasCorteCustom,
      )
    : null;
  const deltaAtivo =
    bancaAtiva &&
    data.totalRespostas > 0 &&
    corteAtivo &&
    corteAtivo.cortePrimeiraFasePct !== null
      ? Number(
          (
            bancaAtiva.notaEstimadaPct - corteAtivo.cortePrimeiraFasePct
          ).toFixed(1),
        )
      : null;

  function abrirEdicaoCorte() {
    setCorteFeedback(null);
    setCorteF1Draft(
      corteAtivo?.cortePrimeiraFasePct !== null &&
        corteAtivo?.cortePrimeiraFasePct !== undefined
        ? String(corteAtivo.cortePrimeiraFasePct)
        : "75",
    );
    setCorteFinalDraft(
      corteAtivo?.corteFinalPct !== null &&
        corteAtivo?.corteFinalPct !== undefined
        ? String(corteAtivo.corteFinalPct)
        : "",
    );
    setCorteObsDraft(corteAtivo?.observacao ?? "");
    setEditandoCorte(true);
  }

  function handleSalvarCorte(e: React.FormEvent) {
    e.preventDefault();
    if (!bancaAtiva) return;
    const f1 = Number(corteF1Draft.replace(",", "."));
    if (!Number.isFinite(f1) || f1 < 0 || f1 > 100) {
      setCorteFeedback({
        ok: false,
        text: "Informe um valor entre 0 e 100 para a 1ª fase.",
      });
      return;
    }
    const rawFinal = corteFinalDraft.trim().replace(",", ".");
    let notaFinalPct: number | null = null;
    if (rawFinal !== "") {
      const nf = Number(rawFinal);
      if (!Number.isFinite(nf) || nf < 0 || nf > 100) {
        setCorteFeedback({
          ok: false,
          text: "Informe um valor entre 0 e 100 para a nota final.",
        });
        return;
      }
      notaFinalPct = nf;
    }

    setCorteFeedback(null);
    startCorteTransition(async () => {
      const res = await salvarNotaCorteCustomAction({
        banca: bancaAtiva.instituicao,
        especialidade: especialidadeAlvo,
        primeiraFasePct: f1,
        notaFinalPct,
        observacao: corteObsDraft.trim(),
      });
      if (!res.ok) {
        setCorteFeedback({ ok: false, text: res.message });
        return;
      }
      if (res.notasCorteCustom) {
        setNotasCorteCustom(res.notasCorteCustom);
      }
      setEditandoCorte(false);
      setCorteFeedback({ ok: true, text: res.message });
    });
  }

  function handleRestaurarCorte() {
    if (!bancaAtiva) return;
    setCorteFeedback(null);
    startCorteTransition(async () => {
      const res = await salvarNotaCorteCustomAction({
        banca: bancaAtiva.instituicao,
        especialidade: especialidadeAlvo,
        restaurar: true,
      });
      if (!res.ok) {
        setCorteFeedback({ ok: false, text: res.message });
        return;
      }
      if (res.notasCorteCustom) {
        setNotasCorteCustom(res.notasCorteCustom);
      }
      setEditandoCorte(false);
      setCorteFeedback({ ok: true, text: res.message });
    });
  }

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("gr_especialidade_alvo");
      if (
        saved &&
        (ESPECIALIDADES_ACESSO_DIRETO as readonly string[]).includes(saved)
      ) {
        setEspecialidadeAlvo(saved as EspecialidadeAcessoDireto);
      }
    } catch {
      // ignora indisponibilidade de storage
    }
  }, []);

  function handleChangeEspecialidade(nova: EspecialidadeAcessoDireto) {
    setEspecialidadeAlvo(nova);
    setEditandoCorte(false);
    setCorteFeedback(null);
    try {
      window.localStorage.setItem("gr_especialidade_alvo", nova);
    } catch {
      // ignora indisponibilidade de storage
    }
  }

  // Copiar IDs de Erros com filtro por Dia e Tópico
  const [mostrarFiltroErros, setMostrarFiltroErros] = useState(false);
  const [erroDiaFiltro, setErroDiaFiltro] = useState<string>("");
  const [erroTopicoFiltro, setErroTopicoFiltro] = useState<string>("");
  const [erroBuscaFiltro, setErroBuscaFiltro] = useState<string>("");
  const [copiedIds, setCopiedIds] = useState(false);

  const diasComErros = useMemo(
    () => listarDiasComErros(data.errosCopiaveisDetalhados, erroTopicoFiltro),
    [data.errosCopiaveisDetalhados, erroTopicoFiltro],
  );
  const topicosComErros = useMemo(
    () => listarTopicosComErros(data.errosCopiaveisDetalhados, erroDiaFiltro),
    [data.errosCopiaveisDetalhados, erroDiaFiltro],
  );
  const idsErrosFiltrados = useMemo(
    () =>
      filtrarIdsErrosCopiaveis(data.errosCopiaveisDetalhados, {
        dataIso: erroDiaFiltro,
        topico: erroTopicoFiltro,
        busca: erroBuscaFiltro,
      }),
    [
      data.errosCopiaveisDetalhados,
      erroDiaFiltro,
      erroTopicoFiltro,
      erroBuscaFiltro,
    ],
  );

  const maxTotalTree = Math.max(
    ...data.arvoreDesempenho.map((n) => n.total),
    10,
  );

  const points =
    quadGroup === "areas"
      ? data.pontosQuadranteAreas
      : data.pontosQuadranteTemas;

  const examsVisiveis =
    tierFilter === "todas"
      ? data.predicoesProvas
      : data.predicoesProvas.filter((p) => p.tier === tierFilter);

  function toggleNode(path: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function handleExpandAll() {
    setExpanded(new Set(collectExpandablePaths(data.arvoreDesempenho)));
  }

  function handleCollapseAll() {
    setExpanded(new Set());
  }

  function handleRegistrarSnapshot() {
    setSnapMsg(null);
    startSnapTransition(async () => {
      const res = await registrarSnapshotHojeAction();
      setSnapMsg({ ok: res.ok, text: res.message });
    });
  }

  async function handleCopiarIdsErros(lista?: string[]) {
    const alvo = lista ?? idsErrosFiltrados;
    if (alvo.length === 0) return;
    try {
      await navigator.clipboard.writeText(alvo.join(", "));
      setCopiedIds(true);
      setTimeout(() => setCopiedIds(false), 2500);
    } catch {
      setCopiedIds(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium text-[#202124]">
            Análise de Desempenho &amp; Predição
          </h1>
          <p className="mt-1 text-sm text-[#5f6368]">
            Todos os gráficos refletem exclusivamente suas questões consolidadas
            e os CSVs de provas já importados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={data.idsErrosCopiaveis.length === 0}
            onClick={() => setMostrarFiltroErros((v) => !v)}
            className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
              mostrarFiltroErros
                ? "border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8]"
                : "border-[#dadce0] bg-white text-[#202124] hover:bg-[#f1f3f4]"
            }`}
          >
            {`Copiar IDs de Erros (${data.idsErrosCopiaveis.length})`}
          </button>
          <Link
            href="/importar"
            className="rounded-lg bg-[#1a73e8] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#1557b0]"
          >
            + Importar questões / provas
          </Link>
        </div>
      </div>

      {/* Painel de Filtro de IDs de Erros (por Dia e por Tópico) */}
      {mostrarFiltroErros && data.idsErrosCopiaveis.length > 0 && (
        <section className="rounded-2xl border border-[#aecbfa] bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-[#202124]">
                Filtrar IDs de Erros &amp; Chutes para Copiar
              </h2>
              <p className="text-xs text-[#5f6368]">
                Filtre por dia e/ou tópico para montar listas diretas no banco
                de questões.
              </p>
            </div>
            {(erroDiaFiltro || erroTopicoFiltro || erroBuscaFiltro) && (
              <button
                type="button"
                onClick={() => {
                  setErroDiaFiltro("");
                  setErroTopicoFiltro("");
                  setErroBuscaFiltro("");
                }}
                className="text-xs font-medium text-[#1a73e8] hover:underline"
              >
                Limpar filtros
              </button>
            )}
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col text-xs">
              <span className="font-medium text-[#5f6368]">Dia</span>
              <select
                value={erroDiaFiltro}
                onChange={(e) => setErroDiaFiltro(e.target.value)}
                className="mt-1 rounded-lg border border-[#dadce0] bg-white px-2.5 py-2 text-xs text-[#202124] outline-none focus:border-[#1a73e8]"
              >
                <option value="">Todos os dias</option>
                {diasComErros.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col text-xs">
              <span className="font-medium text-[#5f6368]">Tópico</span>
              <select
                value={erroTopicoFiltro}
                onChange={(e) => setErroTopicoFiltro(e.target.value)}
                className="mt-1 rounded-lg border border-[#dadce0] bg-white px-2.5 py-2 text-xs text-[#202124] outline-none focus:border-[#1a73e8]"
              >
                <option value="">Todos os tópicos</option>
                {topicosComErros.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col text-xs">
              <span className="font-medium text-[#5f6368]">
                Busca rápida (tópico ou ID)
              </span>
              <input
                type="text"
                value={erroBuscaFiltro}
                onChange={(e) => setErroBuscaFiltro(e.target.value)}
                placeholder="Ex.: Cardiologia, Trauma..."
                className="mt-1 rounded-lg border border-[#dadce0] bg-white px-2.5 py-2 text-xs text-[#202124] outline-none focus:border-[#1a73e8]"
              />
            </label>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#f1f3f4] pt-3">
            <p className="truncate text-xs text-[#5f6368] tabular-nums">
              {idsErrosFiltrados.length > 0 ? (
                <>
                  <strong className="text-[#202124]">
                    {idsErrosFiltrados.length}
                  </strong>{" "}
                  ID(s) selecionado(s):{" "}
                  <code>
                    {idsErrosFiltrados.slice(0, 6).join(", ")}
                    {idsErrosFiltrados.length > 6 ? ", ..." : ""}
                  </code>
                </>
              ) : (
                "Nenhum erro encontrado para essa combinação de filtros."
              )}
            </p>

            <button
              type="button"
              disabled={idsErrosFiltrados.length === 0}
              onClick={() => handleCopiarIdsErros(idsErrosFiltrados)}
              className="rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1557b0] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {copiedIds
                ? "✓ IDs copiados!"
                : `Copiar ${idsErrosFiltrados.length} ID(s)`}
            </button>
          </div>
        </section>
      )}

      {/* Resumo compacto + Erros de Execução */}
      <section className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#dadce0] bg-white p-4">
          <p className="text-xs font-medium text-[#5f6368]">
            Questões consolidadas
          </p>
          <p className="mt-1 text-2xl font-semibold text-[#202124] tabular-nums">
            {data.totalRespostas}
          </p>
          <p className="mt-1 text-[11px] text-[#5f6368] tabular-nums">
            Acerto geral:{" "}
            <strong className="text-[#202124]">
              {data.totalRespostas > 0 ? `${data.taxaAcertoGeral}%` : "—"}
            </strong>
          </p>
        </div>

        <div className="rounded-2xl border border-[#dadce0] bg-white p-4">
          <p className="text-xs font-medium text-[#5f6368]">
            Desempenho efetivo (Deff)
          </p>
          <p className="mt-1 text-2xl font-semibold text-[#1a73e8] tabular-nums">
            {data.totalRespostas > 0 ? `${data.dEffGeralPct}%` : "—"}
          </p>
          <p className="mt-1 text-[11px] text-[#5f6368]">
            Ponderado por dificuldade e chutes
          </p>
        </div>

        <div className="rounded-2xl border border-[#dadce0] bg-white p-4">
          <p className="text-xs font-medium text-[#5f6368]">
            Erros de Execução ([3] + [4])
          </p>
          <p className="mt-1 text-2xl font-semibold text-[#b06000] tabular-nums">
            {data.errosExecucao.total}
          </p>
          <p className="mt-1 text-[11px] text-[#5f6368] tabular-nums">
            Interpretação: {data.errosExecucao.interpretacao} · Atenção:{" "}
            {data.errosExecucao.atencao}
          </p>
        </div>

        <div className="rounded-2xl border border-[#dadce0] bg-white p-4">
          <p className="text-xs font-medium text-[#5f6368]">
            Base de Provas (CSVs)
          </p>
          <p className="mt-1 text-2xl font-semibold text-[#202124] tabular-nums">
            {data.totalProvasQuestoes}
          </p>
          <p className="mt-1 text-[11px] text-[#5f6368] tabular-nums">
            {data.predicoesProvas.length} banca(s) carregada(s)
          </p>
        </div>
      </section>

      {/* BLOCO 1: Relatório de Desempenho por Matéria e Subdivisões */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-[#202124]">
              Relatório de Desempenho por Matéria e Subdivisões
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6368]">
              Clique no botão <strong>+</strong> de qualquer matéria ou subtema
              para abrir todas as subdivisões do caminho da questão.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex overflow-hidden rounded-full border border-[#dadce0] bg-[#f8f9fa]">
              <button
                type="button"
                onClick={() => setPerfMode("pct")}
                className={`px-3.5 py-1.5 text-xs font-medium transition ${
                  perfMode === "pct"
                    ? "bg-[#e8f0fe] text-[#1a73e8]"
                    : "text-[#5f6368] hover:text-[#202124]"
                }`}
              >
                Percentual de acertos
              </button>
              <button
                type="button"
                onClick={() => setPerfMode("tot")}
                className={`px-3.5 py-1.5 text-xs font-medium transition ${
                  perfMode === "tot"
                    ? "bg-[#e8f0fe] text-[#1a73e8]"
                    : "text-[#5f6368] hover:text-[#202124]"
                }`}
              >
                Total de questões
              </button>
            </div>

            <button
              type="button"
              disabled={data.arvoreDesempenho.length === 0}
              onClick={handleExpandAll}
              className="rounded-lg border border-[#dadce0] bg-white px-3 py-1.5 text-xs font-medium text-[#202124] hover:bg-[#f1f3f4] disabled:opacity-50"
            >
              Expandir Tudo
            </button>
            <button
              type="button"
              disabled={data.arvoreDesempenho.length === 0}
              onClick={handleCollapseAll}
              className="rounded-lg border border-[#dadce0] bg-white px-3 py-1.5 text-xs font-medium text-[#202124] hover:bg-[#f1f3f4] disabled:opacity-50"
            >
              Recolher Tudo
            </button>
          </div>
        </div>

        {data.arvoreDesempenho.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-8 text-center text-sm text-[#5f6368]">
            Nenhuma questão consolidada ainda. Resolva questões com o coletor ou
            importe seu JSON em{" "}
            <Link href="/importar" className="text-[#1a73e8] hover:underline">
              Importar
            </Link>{" "}
            para gerar este relatório.
          </div>
        ) : (
          <div className="mt-4">
            <ScaleRow mode={perfMode} maxTotal={maxTotalTree} position="top" />
            <div className="divide-y divide-[#f1f3f4]">
              {data.arvoreDesempenho.map((node) => (
                <PerfNodeRows
                  key={node.nome}
                  node={node}
                  path={node.nome}
                  depth={0}
                  mode={perfMode}
                  maxTotal={maxTotalTree}
                  expanded={expanded}
                  onToggle={toggleNode}
                />
              ))}
            </div>
            <ScaleRow
              mode={perfMode}
              maxTotal={maxTotalTree}
              position="bottom"
            />
          </div>
        )}
      </section>

      {/* BLOCO 2: Matriz de Quadrantes — Desempenho × Volume (Corte em 65% e 500q) */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-[#202124]">
              Matriz de Quadrantes — Desempenho × Volume (Corte em 65%)
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6368]">
              Eixo horizontal de acertos cortado em <strong>65%</strong> e eixo
              vertical em <strong>500 questões</strong> (Q1 a Q4).
            </p>
          </div>

          <div className="inline-flex overflow-hidden rounded-full border border-[#dadce0] bg-[#f8f9fa]">
            <button
              type="button"
              onClick={() => {
                setQuadGroup("areas");
                setHoveredIdx(-1);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium transition ${
                quadGroup === "areas"
                  ? "bg-[#e8f0fe] text-[#1a73e8]"
                  : "text-[#5f6368] hover:text-[#202124]"
              }`}
            >
              Agrupar por Grandes Áreas
            </button>
            <button
              type="button"
              onClick={() => {
                setQuadGroup("temas");
                setHoveredIdx(-1);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium transition ${
                quadGroup === "temas"
                  ? "bg-[#e8f0fe] text-[#1a73e8]"
                  : "text-[#5f6368] hover:text-[#202124]"
              }`}
            >
              Agrupar por Temas Centrais (com questões)
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_280px]">
          <div className="overflow-x-auto rounded-xl border border-[#dadce0] bg-white p-3">
            <QuadrantesSvg
              points={points}
              hoveredIdx={hoveredIdx}
              onHover={setHoveredIdx}
            />
          </div>

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#5f6368]">
              Legenda ({points.length})
            </p>
            {points.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-5 text-center text-xs text-[#5f6368]">
                Resolva questões para posicionar suas áreas e temas nos
                quadrantes Q1–Q4.
              </div>
            ) : (
              <ul className="max-h-[360px] space-y-1.5 overflow-y-auto pr-1">
                {points.map((p, idx) => {
                  const letter = String.fromCharCode(65 + (idx % 26));
                  const color = GA_HEX[p.grandeArea] ?? "#1a73e8";
                  const active = hoveredIdx === idx;
                  return (
                    <li
                      key={`${p.grandeArea}-${p.nome}`}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(-1)}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-xs transition ${
                        active
                          ? "border-[#1a73e8] bg-[#e8f0fe]"
                          : "border-[#dadce0] bg-[#f8f9fa]"
                      }`}
                    >
                      <span
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                        style={{ backgroundColor: color }}
                      >
                        {letter}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-[#202124]">
                          {p.nome}
                        </p>
                        <p className="text-[11px] text-[#5f6368] tabular-nums">
                          {p.pctAcerto}% • {p.total}q ({p.quadrante})
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* BLOCO 3: Histórico de Evolução (Geral × por Grande Área + Maior Retorno por Hora — P08) */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-[#202124]">
              Histórico de Evolução (Geral × Grandes Áreas × Simulados)
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6368]">
              Compare sua curva geral ou filtre por Grande Área sobre suas
              respostas reais e simulados (corte ref. 1ª fase:{" "}
              <strong className="text-[#202124] tabular-nums">
                {corteReferenciaPct.toFixed(1)}%
              </strong>
              ).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SimuladosModalButton
              bancasSugeridas={data.predicoesProvas.map((p) => p.instituicao)}
              onSaved={(msg) => setSnapMsg({ ok: true, text: msg })}
            />
            <button
              type="button"
              disabled={snapPending || data.totalRespostas === 0}
              onClick={handleRegistrarSnapshot}
              className="rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1557b0] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {snapPending ? "Registrando..." : "Registrar Snapshot Hoje"}
            </button>
          </div>
        </div>

        {/* Alerta "Maior Retorno por Hora" entre as 5 Grandes Áreas (P08 · PMID 41689547) */}
        {retornoPorHora.destaque && (
          <div className="mt-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#fdd663] bg-[#fef7e0] px-3.5 py-2.5 text-xs text-[#5c3400]">
              <div>
                <strong className="text-[#202124]">
                  ⚡ Maior retorno por hora:{" "}
                  {retornoPorHora.destaque.grandeArea} (
                  {retornoPorHora.destaque.acertoPct.toFixed(1)}% ·{" "}
                  {retornoPorHora.destaque.deltaCortePp >= 0 ? "+" : ""}
                  {retornoPorHora.destaque.deltaCortePp.toFixed(1)} pp do corte)
                </strong>{" "}
                — nas provas de Acesso Direto as 5 Grandes Áreas valem ~20%
                cada; elevar esta área gera o maior ganho marginal na nota.
              </div>
              <button
                type="button"
                onClick={() =>
                  setEvolucaoAreaFiltro(retornoPorHora.destaque!.grandeArea)
                }
                className="shrink-0 rounded-lg border border-[#fdd663] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#b06000] transition hover:bg-[#fff8e1]"
              >
                Ver curva →
              </button>
            </div>

            <div className="grid gap-2 sm:grid-cols-5">
              {retornoPorHora.ranking.map((item, idx) => {
                const selected = evolucaoAreaFiltro === item.grandeArea;
                const isTop = idx === 0 && item.total > 0;
                return (
                  <button
                    key={item.grandeArea}
                    type="button"
                    onClick={() => setEvolucaoAreaFiltro(item.grandeArea)}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      selected
                        ? "border-[#1a73e8] bg-[#e8f0fe]/40 ring-1 ring-[#1a73e8]/30"
                        : isTop
                          ? "border-[#fdd663] bg-[#fffdf5] hover:border-[#1a73e8]"
                          : "border-[#dadce0] bg-white hover:border-[#1a73e8]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase text-[#5f6368]">
                      <span className="truncate">
                        {GA_SHORT[item.grandeArea]}
                      </span>
                      {isTop && (
                        <span className="shrink-0 text-[#b06000]">#1 ROI</span>
                      )}
                    </div>
                    <p
                      className={`mt-1 text-base font-bold tabular-nums ${
                        item.total === 0
                          ? "text-[#5f6368]"
                          : item.acertoPct >= corteReferenciaPct
                            ? "text-[#137333]"
                            : item.acertoPct >= 65
                              ? "text-[#b06000]"
                              : "text-[#c5221f]"
                      }`}
                    >
                      {item.total > 0 ? `${item.acertoPct.toFixed(1)}%` : "—"}
                    </p>
                    <p className="text-[10px] text-[#5f6368] tabular-nums">
                      {item.total > 0
                        ? `${item.deltaCortePp >= 0 ? "+" : ""}${item.deltaCortePp.toFixed(1)} pp · ${item.total}q`
                        : "Sem questões"}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Chips de filtro da curva de evolução */}
        {data.totalRespostas > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {chipsEvolucaoAreas.map((opt) => {
              const active = evolucaoAreaFiltro === opt;
              const dotColor =
                opt === "Geral" ? "#1a73e8" : (GA_HEX[opt] ?? "#1a73e8");
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setEvolucaoAreaFiltro(opt)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-[#e8f0fe] text-[#174ea6] font-semibold"
                      : "border border-[#dadce0] bg-white text-[#5f6368] hover:bg-[#f1f3f4]"
                  }`}
                >
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: dotColor }}
                  />
                  {opt === "Geral" ? "Geral (Todas)" : GA_SHORT[opt]}
                </button>
              );
            })}
          </div>
        )}

        {snapMsg && (
          <div
            className={`mt-3 rounded-xl border p-3 text-xs font-medium ${
              snapMsg.ok
                ? "border-[#1e8e3e]/30 bg-[#e6f4ea] text-[#137333]"
                : "border-[#d93025]/30 bg-[#fce8e6] text-[#c5221f]"
            }`}
          >
            {snapMsg.text}
          </div>
        )}

        {evolucaoAreaFiltro === "Geral" ? (
          data.evolucaoSnapshots.length === 0 && data.simulados.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-8 text-center text-sm text-[#5f6368]">
              Importe questões, clique em{" "}
              <strong>Registrar Snapshot Hoje</strong> ou use{" "}
              <strong>+ Registrar Simulado</strong> para iniciar sua curva de
              evolução.
            </div>
          ) : (
            <>
              <div className="mt-4 overflow-x-auto rounded-xl border border-[#dadce0] bg-white p-3">
                <EvolucaoSvg
                  snapshots={data.evolucaoSnapshots}
                  simulados={data.simulados}
                  corteReferenciaPct={corteReferenciaPct}
                />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-5 text-xs text-[#5f6368]">
                <span>
                  <strong className="text-[#1a73e8]">━━●━━</strong> Acerto Geral
                  (%)
                </span>
                <span>
                  <strong className="text-[#137333]">━━●━━</strong> Nota Média
                  Q1 (%)
                </span>
                <span>
                  <strong className="text-[#7627bb]">◆</strong> Simulado / Prova
                  na Íntegra (%)
                </span>
                <span>
                  <strong className="text-[#174ea6]">- - -</strong> Corte médio
                  1ª fase ({corteReferenciaPct.toFixed(1)}%)
                </span>
              </div>
              <SimuladosHistoricoList simulados={data.simulados} />
            </>
          )
        ) : !serieAreaAtiva && simuladosAreaAtiva.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-8 text-center text-sm text-[#5f6368]">
            Nenhuma questão consolidada em{" "}
            <strong>{evolucaoAreaFiltro}</strong> ainda. Resolva questões desta
            área para visualizar sua curva semanal.
          </div>
        ) : (
          <>
            {serieAreaAtiva && (
              <div className="mt-3 flex flex-wrap gap-4 rounded-xl border border-[#dadce0] bg-[#f8f9fa] px-3.5 py-2 text-xs text-[#5f6368] tabular-nums">
                <span>
                  Área:{" "}
                  <strong style={{ color: GA_HEX[evolucaoAreaFiltro] }}>
                    {evolucaoAreaFiltro}
                  </strong>
                </span>
                <span>
                  Acerto acumulado:{" "}
                  <strong className="text-[#202124]">
                    {serieAreaAtiva.acertoAtualPct.toFixed(1)}%
                  </strong>{" "}
                  ({serieAreaAtiva.totalQuestoes}q)
                </span>
                <span>
                  Tendência no período:{" "}
                  <strong
                    className={
                      serieAreaAtiva.tendenciaPp >= 0
                        ? "text-[#137333]"
                        : "text-[#c5221f]"
                    }
                  >
                    {serieAreaAtiva.tendenciaPp >= 0 ? "+" : ""}
                    {serieAreaAtiva.tendenciaPp.toFixed(1)} pp
                  </strong>
                </span>
                <span>
                  Frente ao corte ({corteReferenciaPct.toFixed(1)}%):{" "}
                  <strong className="text-[#202124]">
                    {serieAreaAtiva.acertoAtualPct - corteReferenciaPct >= 0
                      ? "+"
                      : ""}
                    {(
                      serieAreaAtiva.acertoAtualPct - corteReferenciaPct
                    ).toFixed(1)}{" "}
                    pp
                  </strong>
                </span>
              </div>
            )}

            <div className="mt-3 overflow-x-auto rounded-xl border border-[#dadce0] bg-white p-3">
              <EvolucaoAreaSvg
                area={evolucaoAreaFiltro}
                serie={serieAreaAtiva}
                simuladosArea={simuladosAreaAtiva}
                corteReferenciaPct={corteReferenciaPct}
              />
            </div>

            <div className="mt-2.5 flex flex-wrap gap-5 text-xs text-[#5f6368]">
              <span>
                <strong style={{ color: GA_HEX[evolucaoAreaFiltro] }}>
                  ━━●━━
                </strong>{" "}
                Acerto Acumulado — {evolucaoAreaFiltro} (%)
              </span>
              <span>
                <strong
                  style={{ color: GA_HEX[evolucaoAreaFiltro], opacity: 0.65 }}
                >
                  - - -
                </strong>{" "}
                Acerto da Semana (%)
              </span>
              {simuladosAreaAtiva.length > 0 && (
                <span>
                  <strong className="text-[#7627bb]">◆</strong> Simulado nesta
                  área (%)
                </span>
              )}
              <span>
                <strong className="text-[#174ea6]">- - -</strong> Corte médio 1ª
                fase ({corteReferenciaPct.toFixed(1)}%)
              </span>
            </div>
          </>
        )}
      </section>

      {/* P16: Gerador de Simulados (Balizamento & Bimestral) */}
      <SimuladoGeneratorCard />

      {/* BLOCO 4: Predição de Desempenho nas Provas */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-[#202124]">
              Predição de Desempenho nas Provas
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6368]">
              Cruza seu desempenho real por tema com a incidência específica de
              cada banca importada na base compartilhada de CSVs.
            </p>
          </div>

          {data.predicoesProvas.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex items-center gap-2 text-xs text-[#5f6368]">
                <span className="font-medium text-[#202124]">
                  Especialidade:
                </span>
                <select
                  aria-label="Selecionar especialidade prestada"
                  value={especialidadeAlvo}
                  onChange={(e) =>
                    handleChangeEspecialidade(
                      e.target.value as EspecialidadeAcessoDireto,
                    )
                  }
                  className="rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#202124] outline-none focus:border-[#1a73e8]"
                >
                  {ESPECIALIDADES_ACESSO_DIRETO.map((esp) => (
                    <option key={esp} value={esp}>
                      {esp}
                    </option>
                  ))}
                </select>
              </label>

              <div className="inline-flex overflow-hidden rounded-full border border-[#dadce0] bg-[#f8f9fa]">
                {(
                  [
                    ["todas", `Todas (${data.predicoesProvas.length})`],
                    ["Q1", "Q1"],
                    ["Q2", "Q2"],
                    ["Q3", "Q3"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTierFilter(key)}
                    className={`px-3 py-1.5 text-xs font-medium transition ${
                      tierFilter === key
                        ? "bg-[#e8f0fe] text-[#1a73e8]"
                        : "text-[#5f6368] hover:text-[#202124]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {data.predicoesProvas.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-8 text-center text-sm text-[#5f6368]">
            Nenhum CSV de prova importado ainda. Assim que o Admin importar os
            CSVs das provas em{" "}
            <Link href="/importar" className="text-[#1a73e8] hover:underline">
              Importar
            </Link>
            , os cards de predição por banca aparecerão aqui automaticamente.
          </div>
        ) : (
          <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {examsVisiveis.map((p) => {
              const corte = obterNotaCorteComCustom(
                p.instituicao,
                especialidadeAlvo,
                notasCorteCustom,
              );
              const deltaPrimeiraFase =
                data.totalRespostas > 0 &&
                corte &&
                corte.cortePrimeiraFasePct !== null
                  ? Number(
                      (p.notaEstimadaPct - corte.cortePrimeiraFasePct).toFixed(
                        1,
                      ),
                    )
                  : null;
              const isSelected = selectedBanca === p.instituicao;

              return (
                <button
                  key={p.instituicao}
                  type="button"
                  onClick={() => {
                    setSelectedBanca(p.instituicao);
                    setEditandoCorte(false);
                    setCorteFeedback(null);
                  }}
                  className={`flex flex-col justify-between gap-3 rounded-xl border bg-white p-4 text-left transition ${
                    isSelected
                      ? "border-[#1a73e8] ring-2 ring-[#1a73e8]/20"
                      : "border-[#dadce0] hover:border-[#aecbfa] hover:bg-[#f8fbff]/40"
                  }`}
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate text-sm font-bold text-[#202124]">
                          {p.instituicao}
                        </h3>
                        <span className="shrink-0 rounded-full bg-[#e8f0fe] px-2 py-0.5 text-[10px] font-semibold text-[#1a73e8]">
                          {p.tier}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#5f6368]">
                        Peso {p.peso} · {p.totalQuestoesBase}q na base
                      </p>
                    </div>

                    <div
                      className={`shrink-0 text-2xl font-bold tabular-nums ${
                        data.totalRespostas > 0
                          ? scoreColorClass(p.notaEstimadaPct)
                          : "text-[#5f6368]"
                      }`}
                    >
                      {data.totalRespostas > 0
                        ? `${p.notaEstimadaPct.toFixed(1)}%`
                        : "—"}
                    </div>
                  </div>

                  {/* Card enxuto de Corte Médio */}
                  {corte && (
                    <div className="w-full rounded-lg border border-[#d2e3fc] bg-[#f8fbff] px-3 py-2 text-[11px] tabular-nums">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-semibold text-[#174ea6]">
                          Corte · {corte.especialidade}
                          {corte.personalizado ? (
                            <span className="ml-1.5 rounded-full bg-[#e8f0fe] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#1a73e8]">
                              Editado
                            </span>
                          ) : null}
                        </span>
                        {deltaPrimeiraFase !== null && (
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              deltaPrimeiraFase >= 0
                                ? "bg-[#e6f4ea] text-[#137333]"
                                : "bg-[#fce8e6] text-[#c5221f]"
                            }`}
                          >
                            {deltaPrimeiraFase >= 0
                              ? `+${deltaPrimeiraFase.toFixed(1)}`
                              : deltaPrimeiraFase.toFixed(1)}{" "}
                            pts
                          </span>
                        )}
                      </div>

                      {corte.tipoDado === "nao_ofertada" ? (
                        <p className="mt-1 text-[10.5px] text-[#5f6368]">
                          Sem oferta regular em Acesso Direto.
                        </p>
                      ) : (
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[#202124]">
                          <span>
                            1ª fase:{" "}
                            <strong>
                              {corte.cortePrimeiraFasePct?.toFixed(1)}%
                            </strong>
                          </span>
                          {corte.corteFinalPct !== null && (
                            <span>
                              Final:{" "}
                              <strong>{corte.corteFinalPct.toFixed(1)}%</strong>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex w-full items-center justify-between text-[11px] text-[#5f6368]">
                    <span>
                      {p.gargalos.length > 0
                        ? `${p.gargalos.length} gargalo(s) mapeado(s)`
                        : "Clique para ver detalhes"}
                    </span>
                    <span className="font-medium text-[#1a73e8]">
                      Detalhes →
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Bloco 5: Consistência e Horas Líquidas do Pomodoro (P06) */}
      <PomodoroHistoricoCard
        sessoesIniciais={pomodoroSessoes}
        hojeIso={hojeIso}
      />

      {/* Drawer Lateral Direito de Detalhamento da Banca (P23 — Opção 2) */}
      {bancaAtiva && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/30 lg:bg-black/15"
          role="dialog"
          aria-modal="true"
          aria-label={`Detalhes da banca ${bancaAtiva.instituicao}`}
          onClick={() => setSelectedBanca(null)}
        >
          <aside
            className="flex h-full w-full max-w-md flex-col border-l border-[#dadce0] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabeçalho do Drawer */}
            <div className="border-b border-[#dadce0] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold text-[#202124]">
                      {bancaAtiva.instituicao}
                    </h3>
                    <span className="rounded-full bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-semibold text-[#1a73e8]">
                      {bancaAtiva.tier} (Peso {bancaAtiva.peso})
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#5f6368]">
                    {bancaAtiva.perfilDificuldade} ·{" "}
                    {bancaAtiva.totalQuestoesBase} questões na base
                    {bancaAtiva.anos.length > 0
                      ? ` (${bancaAtiva.anos[bancaAtiva.anos.length - 1]}–${bancaAtiva.anos[0]})`
                      : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedBanca(null)}
                  aria-label="Fechar painel lateral"
                  className="rounded-lg px-2 py-1 text-sm text-[#5f6368] hover:bg-[#f1f3f4]"
                >
                  ✕
                </button>
              </div>

              {/* Troca rápida de banca em 1 clique */}
              {examsVisiveis.length > 1 && (
                <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
                  {examsVisiveis.map((ex) => (
                    <button
                      key={`sw-${ex.instituicao}`}
                      type="button"
                      onClick={() => {
                        setSelectedBanca(ex.instituicao);
                        setEditandoCorte(false);
                        setCorteFeedback(null);
                      }}
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                        ex.instituicao === bancaAtiva.instituicao
                          ? "bg-[#1a73e8] text-white"
                          : "border border-[#dadce0] bg-[#f8f9fa] text-[#5f6368] hover:bg-[#f1f3f4]"
                      }`}
                    >
                      {ex.instituicao}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Corpo rolável do Drawer */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Nota estimada + métricas de confiabilidade */}
              <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3">
                  <p className="text-[11px] text-[#5f6368]">Nota Estimada</p>
                  <p
                    className={`mt-0.5 text-2xl font-bold ${
                      data.totalRespostas > 0
                        ? scoreColorClass(bancaAtiva.notaEstimadaPct)
                        : "text-[#5f6368]"
                    }`}
                  >
                    {data.totalRespostas > 0
                      ? `${bancaAtiva.notaEstimadaPct.toFixed(1)}%`
                      : "—"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5f6368]">
                    Margem:{" "}
                    <strong className="text-[#202124]">
                      {data.totalRespostas > 0
                        ? `±${bancaAtiva.margemPct}%`
                        : "—"}
                    </strong>
                  </p>
                </div>

                <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3">
                  <p className="text-[11px] text-[#5f6368]">
                    Cobertura & Confiança
                  </p>
                  <p className="mt-0.5 text-2xl font-bold text-[#202124]">
                    {bancaAtiva.coberturaPct}%
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5f6368]">
                    Confiança:{" "}
                    <strong className="text-[#202124]">
                      {bancaAtiva.confianca}
                    </strong>
                  </p>
                </div>

                <div className="col-span-2 rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3">
                  <p className="text-[11px] text-[#5f6368]">
                    Desempenho real na própria banca (questões + simulados)
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[#202124]">
                    {bancaAtiva.naPropriaBanca.pct !== null
                      ? `${bancaAtiva.naPropriaBanca.pct}% (${bancaAtiva.naPropriaBanca.acertos}/${bancaAtiva.naPropriaBanca.total}q)`
                      : "0 questões resolvidas nesta banca"}
                  </p>
                </div>
              </div>

              {/* Detalhamento completo e edição inline do Corte (P05) */}
              <div className="rounded-xl border border-[#d2e3fc] bg-[#f8fbff] p-3.5 text-xs tabular-nums">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[#174ea6]">
                      Corte · {especialidadeAlvo}
                      {corteAtivo && !corteAtivo.personalizado
                        ? ` (${corteAtivo.periodo})`
                        : ""}
                    </span>
                    {corteAtivo?.personalizado && (
                      <span className="rounded-full bg-[#e8f0fe] px-2 py-0.5 text-[10px] font-semibold text-[#1a73e8]">
                        Personalizado
                      </span>
                    )}
                    {corteAtivo?.tipoDado === "estimado" &&
                      !corteAtivo.personalizado && (
                        <span className="rounded bg-[#fef7e0] px-1.5 py-0.5 text-[10px] font-medium text-[#b06000]">
                          Ref. estimada
                        </span>
                      )}
                  </div>

                  {!editandoCorte && (
                    <button
                      type="button"
                      onClick={abrirEdicaoCorte}
                      className="text-[11px] font-semibold text-[#1a73e8] hover:underline"
                    >
                      {corteAtivo ? "✎ Editar" : "+ Definir corte"}
                    </button>
                  )}
                </div>

                {!editandoCorte ? (
                  !corteAtivo ? (
                    <p className="mt-1.5 text-[#5f6368]">
                      Sem corte padrão cadastrado para esta banca. Clique em{" "}
                      <strong>+ Definir corte</strong> para informar seu alvo.
                    </p>
                  ) : corteAtivo.tipoDado === "nao_ofertada" ? (
                    <p className="mt-1.5 text-[#5f6368]">
                      {corteAtivo.observacao ??
                        "Sem oferta regular em Acesso Direto nesta banca."}
                    </p>
                  ) : (
                    <>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[#202124]">
                        <span>
                          1ª fase (Obj):{" "}
                          <strong>
                            {corteAtivo.cortePrimeiraFasePct?.toFixed(1)}%
                          </strong>
                        </span>
                        {corteAtivo.corteFinalPct !== null && (
                          <span>
                            Nota final:{" "}
                            <strong>
                              {corteAtivo.corteFinalPct.toFixed(1)}%
                            </strong>
                          </span>
                        )}
                        {deltaAtivo !== null && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                              deltaAtivo >= 0
                                ? "bg-[#e6f4ea] text-[#137333]"
                                : "bg-[#fce8e6] text-[#c5221f]"
                            }`}
                          >
                            {deltaAtivo >= 0
                              ? `+${deltaAtivo.toFixed(1)} pts`
                              : `${deltaAtivo.toFixed(1)} pts`}{" "}
                            vs 1ª fase
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 text-[11px] text-[#5f6368]">
                        {corteAtivo.composicaoFases}
                        {corteAtivo.observacao
                          ? ` · ${corteAtivo.observacao}`
                          : ""}
                      </p>
                    </>
                  )
                ) : (
                  <form
                    onSubmit={handleSalvarCorte}
                    className="mt-2.5 space-y-2.5 border-t border-[#d2e3fc] pt-2.5"
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-semibold text-[#5f6368]">
                          1ª fase (%) *
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          required
                          value={corteF1Draft}
                          onChange={(e) => setCorteF1Draft(e.target.value)}
                          className="w-full rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#202124] outline-none focus:border-[#1a73e8]"
                        />
                      </label>

                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-semibold text-[#5f6368]">
                          Nota final (%)
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          placeholder="Fase única"
                          value={corteFinalDraft}
                          onChange={(e) => setCorteFinalDraft(e.target.value)}
                          className="w-full rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#202124] outline-none focus:border-[#1a73e8]"
                        />
                      </label>
                    </div>

                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-[#5f6368]">
                        Hospital / observação (opcional)
                      </span>
                      <input
                        type="text"
                        maxLength={140}
                        placeholder="Ex.: HC-UFMG · Edital 2026"
                        value={corteObsDraft}
                        onChange={(e) => setCorteObsDraft(e.target.value)}
                        className="w-full rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs text-[#202124] outline-none focus:border-[#1a73e8]"
                      />
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div>
                        {corteAtivo?.personalizado && (
                          <button
                            type="button"
                            disabled={cortePending}
                            onClick={handleRestaurarCorte}
                            className="text-[11px] font-semibold text-[#c5221f] hover:underline disabled:opacity-50"
                          >
                            Restaurar padrão
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={cortePending}
                          onClick={() => {
                            setEditandoCorte(false);
                            setCorteFeedback(null);
                          }}
                          className="rounded-lg border border-[#dadce0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5f6368] hover:bg-[#f1f3f4]"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={cortePending}
                          className="rounded-lg bg-[#1a73e8] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#1557b0] disabled:opacity-50"
                        >
                          {cortePending ? "Salvando..." : "Salvar corte"}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {corteFeedback && (
                  <p
                    className={`mt-2 text-[11px] font-medium ${
                      corteFeedback.ok ? "text-[#137333]" : "text-[#c5221f]"
                    }`}
                  >
                    {corteFeedback.text}
                  </p>
                )}
              </div>

              {/* Lista ampliada de Principais Gargalos (Top 10) */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-[#5f6368]">
                    Principais Gargalos nesta Banca (Top{" "}
                    {bancaAtiva.gargalos.length})
                  </h4>
                  <span className="text-[10.5px] text-[#5f6368]">
                    Ordenado por impacto na nota
                  </span>
                </div>

                {bancaAtiva.gargalos.length === 0 ? (
                  <p className="mt-2 rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-4 text-xs text-[#5f6368]">
                    Resolva questões vinculadas aos temas desta banca para
                    mapear os principais gargalos de perda de pontos.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-2 text-xs tabular-nums">
                    {bancaAtiva.gargalos.map((g, idx) => (
                      <li
                        key={`${bancaAtiva.instituicao}-${g.tema}`}
                        className="rounded-xl border border-[#dadce0] bg-white p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-[#202124]">
                            <span className="mr-1.5 text-[11px] font-normal text-[#5f6368]">
                              #{idx + 1}
                            </span>
                            {g.tema}
                          </span>
                          <span
                            className={`shrink-0 font-bold ${scoreColorClass(g.acertoPct)}`}
                          >
                            {g.acertoPct}%
                          </span>
                        </div>

                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e8eaed]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, Math.min(100, g.acertoPct))}%`,
                              backgroundColor:
                                g.acertoPct >= 75
                                  ? "#1e8e3e"
                                  : g.acertoPct >= 65
                                    ? "#f9ab00"
                                    : "#d93025",
                            }}
                          />
                        </div>

                        <p className="mt-1 text-[11px] text-[#5f6368]">
                          Suas questões:{" "}
                          <strong className="text-[#202124]">
                            {g.minhasQuestoes}q
                          </strong>{" "}
                          · Incidência na banca:{" "}
                          <strong className="text-[#202124]">
                            {g.incidenciaPct}%
                          </strong>
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function ScaleRow({
  mode,
  maxTotal,
  position,
}: {
  mode: "pct" | "tot";
  maxTotal: number;
  position: "top" | "bottom";
}) {
  const ticks =
    mode === "pct"
      ? ["0%", "20%", "40%", "60%", "80%", "100%"]
      : Array.from({ length: 6 }, (_, i) =>
          String(Math.round((maxTotal / 5) * i)),
        );

  return (
    <div className="grid grid-cols-[180px_1fr_110px] items-center gap-3 px-2 py-1 text-[10px] text-[#5f6368] tabular-nums sm:grid-cols-[260px_1fr_130px]">
      <div />
      <div
        className={`flex justify-between ${
          position === "top"
            ? "border-b border-[#dadce0] pb-1"
            : "border-t border-[#dadce0] pt-1"
        }`}
      >
        {ticks.map((t) => (
          <span key={`${position}-${t}`}>{t}</span>
        ))}
      </div>
      <div />
    </div>
  );
}

function PerfNodeRows({
  node,
  path,
  depth,
  mode,
  maxTotal,
  expanded,
  onToggle,
}: {
  node: ArvoreAreaNode;
  path: string;
  depth: number;
  mode: "pct" | "tot";
  maxTotal: number;
  expanded: Set<string>;
  onToggle: (path: string) => void;
}) {
  const hasKids = node.filhos.length > 0;
  const isOpen = expanded.has(path);
  const pct = node.total > 0 ? (node.acertos / node.total) * 100 : 0;
  const widthPct =
    mode === "pct" ? pct : Math.min(100, (node.total / maxTotal) * 100);

  return (
    <>
      <div className="grid grid-cols-[180px_1fr_110px] items-center gap-3 px-2 py-2 hover:bg-[#f8f9fa] sm:grid-cols-[260px_1fr_130px]">
        <div
          className="flex min-w-0 items-center gap-2"
          style={{ paddingLeft: `${depth * 16}px` }}
        >
          {hasKids ? (
            <button
              type="button"
              onClick={() => onToggle(path)}
              aria-label={isOpen ? "Recolher" : "Expandir"}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[#dadce0] bg-white text-xs font-bold text-[#5f6368] hover:border-[#aecbfa] hover:bg-[#e8f0fe] hover:text-[#1a73e8]"
            >
              {isOpen ? "−" : "+"}
            </button>
          ) : (
            <span className="inline-block h-5 w-5 shrink-0" />
          )}

          {depth === 0 ? (
            <span
              className={`truncate rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${GA_STYLE[node.nome] ?? ""}`}
            >
              {node.nome}
            </span>
          ) : (
            <span
              title={node.nome}
              className="truncate text-xs font-medium text-[#202124]"
            >
              {node.nome}
            </span>
          )}
        </div>

        <div className="relative h-4 overflow-hidden rounded bg-[#f1f3f4]">
          {mode === "pct" && (
            <div
              className="absolute bottom-0 top-0 z-10 w-[1.5px] bg-[#202124]/25"
              style={{ left: "65%" }}
              title="Corte 65%"
            />
          )}
          <div
            className="h-full rounded transition-all"
            style={{
              width: `${widthPct.toFixed(1)}%`,
              backgroundColor: mode === "pct" ? barColor(pct) : "#1a73e8",
            }}
          />
        </div>

        <div
          className="text-right text-xs font-semibold tabular-nums"
          style={{ color: mode === "pct" ? barColor(pct) : "#202124" }}
        >
          {mode === "pct"
            ? `${pct.toFixed(1)}% (${node.acertos}/${node.total})`
            : `${node.total} q (${pct.toFixed(0)}%)`}
        </div>
      </div>

      {hasKids &&
        isOpen &&
        node.filhos.map((child) => (
          <PerfNodeRows
            key={`${path} > ${child.nome}`}
            node={child}
            path={`${path} > ${child.nome}`}
            depth={depth + 1}
            mode={mode}
            maxTotal={maxTotal}
            expanded={expanded}
            onToggle={onToggle}
          />
        ))}
    </>
  );
}

function QuadrantesSvg({
  points,
  hoveredIdx,
  onHover,
}: {
  points: AnaliseDesempenhoData["pontosQuadranteAreas"];
  hoveredIdx: number;
  onHover: (idx: number) => void;
}) {
  const W = 680;
  const H = 380;
  const padL = 62;
  const padR = 20;
  const padT = 18;
  const padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (pct: number) =>
    padL + (Math.min(100, Math.max(0, pct)) / 100) * plotW;
  const yOf = (q: number) =>
    padT + plotH - (Math.min(1000, Math.max(0, q)) / 1000) * plotH;

  const cutX = xOf(65);
  const cutY = yOf(500);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full min-w-[480px]"
      role="img"
      aria-label="Matriz de Quadrantes Desempenho por Volume"
    >
      {/* Fundos suaves dos 4 quadrantes */}
      <rect
        x={padL}
        y={padT}
        width={cutX - padL}
        height={cutY - padT}
        fill="#fef7e0"
        opacity="0.55"
      />
      <rect
        x={cutX}
        y={padT}
        width={padL + plotW - cutX}
        height={cutY - padT}
        fill="#e6f4ea"
        opacity="0.6"
      />
      <rect
        x={padL}
        y={cutY}
        width={cutX - padL}
        height={padT + plotH - cutY}
        fill="#fce8e6"
        opacity="0.55"
      />
      <rect
        x={cutX}
        y={cutY}
        width={padL + plotW - cutX}
        height={padT + plotH - cutY}
        fill="#e8f0fe"
        opacity="0.5"
      />

      {/* Grade */}
      {[0, 20, 40, 60, 80, 100].map((v) => (
        <g key={`x-${v}`}>
          <line
            x1={xOf(v)}
            y1={padT}
            x2={xOf(v)}
            y2={padT + plotH}
            stroke="#dadce0"
            strokeWidth="1"
          />
          <text
            x={xOf(v)}
            y={padT + plotH + 17}
            textAnchor="middle"
            fontSize="10.5"
            fill="#5f6368"
          >
            {v}%
          </text>
        </g>
      ))}
      {[0, 250, 500, 750, 1000].map((v) => (
        <g key={`y-${v}`}>
          <line
            x1={padL}
            y1={yOf(v)}
            x2={padL + plotW}
            y2={yOf(v)}
            stroke="#dadce0"
            strokeWidth="1"
          />
          <text
            x={padL - 8}
            y={yOf(v) + 4}
            textAnchor="end"
            fontSize="10.5"
            fill="#5f6368"
          >
            {v === 1000 ? "1000+" : v}
          </text>
        </g>
      ))}

      {/* Linhas de corte 65% e 500q */}
      <line
        x1={cutX}
        y1={padT}
        x2={cutX}
        y2={padT + plotH}
        stroke="#d93025"
        strokeWidth="1.8"
        strokeDasharray="5 4"
      />
      <line
        x1={padL}
        y1={cutY}
        x2={padL + plotW}
        y2={cutY}
        stroke="#1a73e8"
        strokeWidth="1.8"
        strokeDasharray="5 4"
      />

      {/* Rótulos Q1-Q4 */}
      <text
        x={padL + 8}
        y={padT + 16}
        fontSize="11"
        fontWeight="700"
        fill="#b06000"
      >
        Q2 · +500q e &lt;65%
      </text>
      <text
        x={padL + plotW - 8}
        y={padT + 16}
        textAnchor="end"
        fontSize="11"
        fontWeight="700"
        fill="#137333"
      >
        Q3 · +500q e ≥65%
      </text>
      <text
        x={padL + 8}
        y={padT + plotH - 8}
        fontSize="11"
        fontWeight="700"
        fill="#c5221f"
      >
        Q1 · &lt;500q e &lt;65%
      </text>
      <text
        x={padL + plotW - 8}
        y={padT + plotH - 8}
        textAnchor="end"
        fontSize="11"
        fontWeight="700"
        fill="#174ea6"
      >
        Q4 · &lt;500q e ≥65%
      </text>

      {/* Títulos dos eixos */}
      <text
        x={padL + plotW / 2}
        y={H - 8}
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fill="#3c4043"
      >
        PERCENTUAL DE ACERTOS (corte 65%)
      </text>
      <text
        x={16}
        y={padT + plotH / 2}
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fill="#3c4043"
        transform={`rotate(-90 16 ${padT + plotH / 2})`}
      >
        NÚMERO DE QUESTÕES (corte 500)
      </text>

      {/* Pontos reais */}
      {points.map((p, idx) => {
        const letter = String.fromCharCode(65 + (idx % 26));
        const cx = xOf(p.pctAcerto);
        const cy = yOf(p.total);
        const color = GA_HEX[p.grandeArea] ?? "#1a73e8";
        const isActive = hoveredIdx === idx;
        return (
          <g
            key={`${p.grandeArea}-${p.nome}`}
            className="cursor-pointer"
            onMouseEnter={() => onHover(idx)}
            onMouseLeave={() => onHover(-1)}
          >
            <circle
              cx={cx}
              cy={cy}
              r={isActive ? 15 : 12}
              fill={color}
              stroke="#ffffff"
              strokeWidth="2.5"
              opacity={hoveredIdx === -1 || isActive ? 1 : 0.45}
            >
              <title>{`${p.nome}: ${p.pctAcerto}% (${p.acertos}/${p.total}q)`}</title>
            </circle>
            <text
              x={cx}
              y={cy + 4}
              textAnchor="middle"
              fontSize="11"
              fontWeight="700"
              fill="#ffffff"
              pointerEvents="none"
            >
              {letter}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function EvolucaoSvg({
  snapshots,
  simulados,
  corteReferenciaPct = 75,
}: {
  snapshots: AnaliseDesempenhoData["evolucaoSnapshots"];
  simulados: AnaliseDesempenhoData["simulados"];
  corteReferenciaPct?: number;
}) {
  const W = 900;
  const H = 250;
  const padL = 50;
  const padR = 28;
  const padT = 22;
  const padB = 36;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const datasUnicas = [
    ...new Set([
      ...snapshots.map((s) => s.data_snapshot),
      ...simulados.map((s) => s.data_realizacao),
    ]),
  ].sort();

  const indexPorData = new Map(datasUnicas.map((d, i) => [d, i]));
  const xOfDate = (dateIso: string) => {
    const idx = indexPorData.get(dateIso) ?? 0;
    return (
      padL +
      (datasUnicas.length <= 1
        ? plotW / 2
        : (idx / (datasUnicas.length - 1)) * plotW)
    );
  };
  const yOf = (v: number) => padT + plotH - (v / 100) * plotH;

  const ptsAcerto = snapshots
    .map((s) => `${xOfDate(s.data_snapshot)},${yOf(s.acerto_geral_pct)}`)
    .join(" ");

  const q1Points = snapshots
    .map((s) =>
      s.nota_media_q1_pct !== null
        ? {
            x: xOfDate(s.data_snapshot),
            y: yOf(s.nota_media_q1_pct),
            val: s.nota_media_q1_pct,
            data: s.data_snapshot,
          }
        : null,
    )
    .filter((p): p is NonNullable<typeof p> => p !== null);

  const simPoints = simulados.map((s) => ({
    ...s,
    x: xOfDate(s.data_realizacao),
    y: yOf(s.nota_pct),
  }));

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full min-w-[520px]"
      role="img"
      aria-label="Histórico de Evolução"
    >
      {[0, 25, 50, 65, 100].map((v) => (
        <g key={`ev-${v}`}>
          <line
            x1={padL}
            y1={yOf(v)}
            x2={padL + plotW}
            y2={yOf(v)}
            stroke={v === 65 ? "#f9ab00" : "#e8eaed"}
            strokeWidth={v === 65 ? 1.5 : 1}
            strokeDasharray={v === 65 ? "4 4" : undefined}
          />
          <text
            x={padL - 8}
            y={yOf(v) + 4}
            textAnchor="end"
            fontSize="10.5"
            fill={v === 65 ? "#b06000" : "#5f6368"}
          >
            {v}%
          </text>
        </g>
      ))}
      <g>
        <line
          x1={padL}
          y1={yOf(corteReferenciaPct)}
          x2={padL + plotW}
          y2={yOf(corteReferenciaPct)}
          stroke="#174ea6"
          strokeWidth={1.3}
          strokeDasharray="4 4"
        />
        <text
          x={padL - 8}
          y={yOf(corteReferenciaPct) + 4}
          textAnchor="end"
          fontSize="10"
          fontWeight="600"
          fill="#174ea6"
        >
          {Math.round(corteReferenciaPct)}%
        </text>
      </g>

      {snapshots.length > 1 && (
        <polyline
          fill="none"
          stroke="#1a73e8"
          strokeWidth="2.6"
          points={ptsAcerto}
        />
      )}

      {q1Points.length > 1 && (
        <polyline
          fill="none"
          stroke="#137333"
          strokeWidth="2.6"
          points={q1Points.map((p) => `${p.x},${p.y}`).join(" ")}
        />
      )}

      {simPoints.length > 1 && (
        <polyline
          fill="none"
          stroke="#7627bb"
          strokeWidth="1.8"
          strokeDasharray="4 3"
          points={simPoints.map((p) => `${p.x},${p.y}`).join(" ")}
        />
      )}

      {datasUnicas.map((dt) => {
        const dtLabel = `${dt.slice(8, 10)}/${dt.slice(5, 7)}`;
        return (
          <text
            key={`dt-${dt}`}
            x={xOfDate(dt)}
            y={H - 10}
            textAnchor="middle"
            fontSize="10.5"
            fill="#5f6368"
          >
            {dtLabel}
          </text>
        );
      })}

      {snapshots.map((s) => {
        const x = xOfDate(s.data_snapshot);
        const y = yOf(s.acerto_geral_pct);
        return (
          <g key={s.data_snapshot}>
            <circle
              cx={x}
              cy={y}
              r="5"
              fill="#1a73e8"
              stroke="#fff"
              strokeWidth="2"
            >
              <title>{`${s.data_snapshot} — Acerto Geral: ${s.acerto_geral_pct.toFixed(1)}% (${s.total_respostas}q)`}</title>
            </circle>
            <text
              x={x}
              y={y - 9}
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="#1a73e8"
            >
              {s.acerto_geral_pct.toFixed(1)}%
            </text>
          </g>
        );
      })}

      {q1Points.map((p) => (
        <g key={`q1-${p.data}`}>
          <circle
            cx={p.x}
            cy={p.y}
            r="5"
            fill="#137333"
            stroke="#fff"
            strokeWidth="2"
          >
            <title>{`${p.data} — Nota Média Q1: ${p.val.toFixed(1)}%`}</title>
          </circle>
          <text
            x={p.x}
            y={p.y + 16}
            textAnchor="middle"
            fontSize="10"
            fontWeight="600"
            fill="#137333"
          >
            {p.val.toFixed(1)}%
          </text>
        </g>
      ))}

      {simPoints.map((s) => (
        <g key={`sim-${s.id}`}>
          <polygon
            points={`${s.x},${s.y - 6.5} ${s.x + 6.5},${s.y} ${s.x},${s.y + 6.5} ${s.x - 6.5},${s.y}`}
            fill="#7627bb"
            stroke="#fff"
            strokeWidth="1.8"
          >
            <title>{`${s.data_realizacao} — Simulado ${s.banca}${s.ano ? ` ${s.ano}` : ""}: ${s.nota_pct.toFixed(1)}% (${s.total_acertos}/${s.total_questoes})`}</title>
          </polygon>
          <text
            x={s.x}
            y={s.y - 10}
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fill="#7627bb"
          >
            {s.nota_pct.toFixed(1)}%
          </text>
        </g>
      ))}
    </svg>
  );
}

function EvolucaoAreaSvg({
  area,
  serie,
  simuladosArea,
  corteReferenciaPct,
}: {
  area: GrandeAreaCanon;
  serie: SerieEvolucaoArea | null;
  simuladosArea: PontoSimuladoArea[];
  corteReferenciaPct: number;
}) {
  const W = 900;
  const H = 250;
  const padL = 50;
  const padR = 28;
  const padT = 22;
  const padB = 36;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const color = GA_HEX[area] ?? "#1a73e8";

  const pontos = serie?.pontos ?? [];
  const datasUnicas = [
    ...new Set([
      ...pontos.map((p) => p.dataSemana),
      ...simuladosArea.map((s) => s.data_realizacao),
    ]),
  ].sort();

  const indexPorData = new Map(datasUnicas.map((d, i) => [d, i]));
  const xOfDate = (dateIso: string) => {
    const idx = indexPorData.get(dateIso) ?? 0;
    return (
      padL +
      (datasUnicas.length <= 1
        ? plotW / 2
        : (idx / (datasUnicas.length - 1)) * plotW)
    );
  };
  const yOf = (v: number) => padT + plotH - (v / 100) * plotH;

  const ptsAcum = pontos
    .map((p) => `${xOfDate(p.dataSemana)},${yOf(p.acertoAcumuladoPct)}`)
    .join(" ");
  const ptsSemana = pontos
    .map((p) => `${xOfDate(p.dataSemana)},${yOf(p.acertoSemanaPct)}`)
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full min-w-[520px]"
      role="img"
      aria-label={`Evolução em ${area}`}
    >
      {[0, 25, 50, 65, 100].map((v) => (
        <g key={`ea-${v}`}>
          <line
            x1={padL}
            y1={yOf(v)}
            x2={padL + plotW}
            y2={yOf(v)}
            stroke={v === 65 ? "#f9ab00" : "#e8eaed"}
            strokeWidth={v === 65 ? 1.4 : 1}
            strokeDasharray={v === 65 ? "4 4" : undefined}
          />
          <text
            x={padL - 8}
            y={yOf(v) + 4}
            textAnchor="end"
            fontSize="10.5"
            fill={v === 65 ? "#b06000" : "#5f6368"}
          >
            {v}%
          </text>
        </g>
      ))}

      <g>
        <line
          x1={padL}
          y1={yOf(corteReferenciaPct)}
          x2={padL + plotW}
          y2={yOf(corteReferenciaPct)}
          stroke="#174ea6"
          strokeWidth={1.3}
          strokeDasharray="4 4"
        />
        <text
          x={padL - 8}
          y={yOf(corteReferenciaPct) + 4}
          textAnchor="end"
          fontSize="10"
          fontWeight="600"
          fill="#174ea6"
        >
          {Math.round(corteReferenciaPct)}%
        </text>
      </g>

      {pontos.length > 1 && (
        <polyline
          fill="none"
          stroke={color}
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeDasharray="5 4"
          points={ptsSemana}
        />
      )}

      {pontos.length > 1 && (
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2.8"
          points={ptsAcum}
        />
      )}

      {datasUnicas.map((dt) => (
        <text
          key={`ea-dt-${dt}`}
          x={xOfDate(dt)}
          y={H - 12}
          textAnchor="middle"
          fontSize="10"
          fill="#5f6368"
        >
          {`${dt.slice(8, 10)}/${dt.slice(5, 7)}`}
        </text>
      ))}

      {pontos.map((p) => {
        const x = xOfDate(p.dataSemana);
        const y = yOf(p.acertoAcumuladoPct);
        return (
          <g key={`ea-pt-${p.dataSemana}`}>
            <circle cx={x} cy={y} r="4.8" fill={color} stroke="#fff" strokeWidth="2">
              <title>{`Semana ${p.dataSemana} — Acumulado: ${p.acertoAcumuladoPct.toFixed(1)}% (${p.questoesAcumuladas}q) · Semana: ${p.acertoSemanaPct.toFixed(1)}% (${p.questoesSemana}q)`}</title>
            </circle>
            <text
              x={x}
              y={y - 9}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill={color}
            >
              {p.acertoAcumuladoPct.toFixed(1)}%
            </text>
          </g>
        );
      })}

      {simuladosArea.map((s) => {
        const x = xOfDate(s.data_realizacao);
        const y = yOf(s.nota_pct);
        return (
          <g key={`ea-sim-${s.id}`}>
            <polygon
              points={`${x},${y - 6.5} ${x + 6.5},${y} ${x},${y + 6.5} ${x - 6.5},${y}`}
              fill="#7627bb"
              stroke="#fff"
              strokeWidth="1.8"
            >
              <title>{`${s.data_realizacao} — Simulado ${s.banca}${s.ano ? ` ${s.ano}` : ""} (${area}): ${s.nota_pct.toFixed(1)}% (${s.acertos}/${s.total})`}</title>
            </polygon>
            <text
              x={x}
              y={y + 16}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#7627bb"
            >
              {s.nota_pct.toFixed(1)}%
            </text>
          </g>
        );
      })}
    </svg>
  );
}
