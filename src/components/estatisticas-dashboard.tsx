"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { registrarSnapshotHojeAction } from "@/app/(workspace)/estatisticas/actions";
import type { ArvoreAreaNode } from "@/lib/areas";
import {
  filtrarIdsErrosCopiaveis,
  listarDiasComErros,
  listarTopicosComErros,
} from "@/lib/erros-filter";
import { SimuladoGeneratorCard } from "@/components/simulado-generator-card";
import {
  SimuladosHistoricoList,
  SimuladosModalButton,
} from "@/components/simulados-modal-section";
import type { AnaliseDesempenhoData } from "@/lib/estatisticas-service";
import {
  ESPECIALIDADES_ACESSO_DIRETO,
  obterNotaCorteBanca,
  type EspecialidadeAcessoDireto,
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
}: {
  data: AnaliseDesempenhoData;
}) {
  // Bloco 1: Relatório expansível
  const [perfMode, setPerfMode] = useState<"pct" | "tot">("pct");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  // Bloco 2: Matriz de Quadrantes
  const [quadGroup, setQuadGroup] = useState<"areas" | "temas">("areas");
  const [hoveredIdx, setHoveredIdx] = useState<number>(-1);

  // Bloco 3: Snapshots
  const [snapMsg, setSnapMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [snapPending, startSnapTransition] = useTransition();

  // Bloco 4: Filtro de tier das provas + Especialidade prestada (notas de corte)
  const [tierFilter, setTierFilter] = useState<"todas" | "Q1" | "Q2" | "Q3">(
    "todas",
  );
  const [especialidadeAlvo, setEspecialidadeAlvo] =
    useState<EspecialidadeAcessoDireto>("Psiquiatria");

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

      {/* BLOCO 3: Histórico de Evolução (Acerto Geral × Nota Média Q1 × Simulados) */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-[#202124]">
              Histórico de Evolução (Acerto Geral × Nota Média Q1 × Simulados)
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6368]">
              Snapshot salvo automaticamente a cada importação/processamento de
              questões, manualmente ou ao registrar simulados/provas em papel.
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

        {data.evolucaoSnapshots.length === 0 && data.simulados.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-8 text-center text-sm text-[#5f6368]">
            Importe questões, clique em <strong>Registrar Snapshot Hoje</strong>{" "}
            ou use <strong>+ Registrar Simulado</strong> para iniciar sua curva
            de evolução.
          </div>
        ) : (
          <>
            <div className="mt-4 overflow-x-auto rounded-xl border border-[#dadce0] bg-white p-3">
              <EvolucaoSvg
                snapshots={data.evolucaoSnapshots}
                simulados={data.simulados}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap gap-5 text-xs text-[#5f6368]">
              <span>
                <strong className="text-[#1a73e8]">━━●━━</strong> Acerto Geral
                (%)
              </span>
              <span>
                <strong className="text-[#137333]">━━●━━</strong> Nota Média Q1
                (%)
              </span>
              <span>
                <strong className="text-[#7627bb]">◆</strong> Simulado / Prova
                na Íntegra (%)
              </span>
            </div>
            <SimuladosHistoricoList simulados={data.simulados} />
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
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {examsVisiveis.map((p) => {
              const corte = obterNotaCorteBanca(
                p.instituicao,
                especialidadeAlvo,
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

              return (
              <article
                key={p.instituicao}
                className="flex flex-col gap-3 rounded-xl border border-[#dadce0] bg-white p-4 transition hover:border-[#aecbfa]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#202124]">
                      {p.instituicao}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-[#5f6368]">
                      <span className="rounded-full bg-[#e8f0fe] px-2 py-0.5 font-semibold text-[#1a73e8]">
                        {p.tier} (Peso {p.peso})
                      </span>{" "}
                      · {p.perfilDificuldade} · {p.totalQuestoesBase}q
                    </p>
                  </div>

                  <div
                    className={`text-2xl font-bold tabular-nums ${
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

                {/* Média histórica de corte (1ª fase + nota final c/ currículo/prática) */}
                {corte && (
                  <div className="rounded-lg border border-[#d2e3fc] bg-[#f8fbff] px-3 py-2 text-[11px] tabular-nums">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-semibold text-[#174ea6]">
                        Corte médio · {corte.especialidade} ({corte.periodo})
                      </span>
                      {corte.tipoDado === "estimado" && (
                        <span className="rounded bg-[#fef7e0] px-1.5 py-0.5 text-[10px] font-medium text-[#b06000]">
                          Ref. estimada
                        </span>
                      )}
                    </div>

                    {corte.tipoDado === "nao_ofertada" ? (
                      <p className="mt-1 text-[#5f6368]">
                        {corte.observacao ??
                          "Sem oferta regular em Acesso Direto nesta banca."}
                      </p>
                    ) : (
                      <>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[#202124]">
                          <span>
                            1ª fase (Obj):{" "}
                            <strong>
                              {corte.cortePrimeiraFasePct?.toFixed(1)}%
                            </strong>
                          </span>
                          {corte.corteFinalPct !== null && (
                            <span>
                              Nota final:{" "}
                              <strong>
                                {corte.corteFinalPct.toFixed(1)}%
                              </strong>
                            </span>
                          )}
                          {deltaPrimeiraFase !== null && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                deltaPrimeiraFase >= 0
                                  ? "bg-[#e6f4ea] text-[#137333]"
                                  : "bg-[#fce8e6] text-[#c5221f]"
                              }`}
                            >
                              {deltaPrimeiraFase >= 0
                                ? `+${deltaPrimeiraFase.toFixed(1)} pts`
                                : `${deltaPrimeiraFase.toFixed(1)} pts`}{" "}
                              vs 1ª fase
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[10px] text-[#5f6368]">
                          {corte.composicaoFases}
                          {corte.observacao ? ` · ${corte.observacao}` : ""}
                        </p>
                      </>
                    )}
                  </div>
                )}

                <div className="rounded-lg border border-[#eceff1] bg-[#f8f9fa] px-3 py-2 text-[11px] text-[#5f6368] tabular-nums">
                  <div>
                    Margem:{" "}
                    <strong className="text-[#202124]">
                      {data.totalRespostas > 0 ? `±${p.margemPct}%` : "—"}
                    </strong>{" "}
                    · Cobertura:{" "}
                    <strong className="text-[#202124]">
                      {p.coberturaPct}%
                    </strong>{" "}
                    · Confiança:{" "}
                    <strong className="text-[#202124]">{p.confianca}</strong>
                  </div>
                  <div className="mt-1">
                    Na própria banca:{" "}
                    <strong className="text-[#202124]">
                      {p.naPropriaBanca.pct !== null
                        ? `${p.naPropriaBanca.pct}% (${p.naPropriaBanca.acertos}/${p.naPropriaBanca.total}q)`
                        : "0 questões resolvidas"}
                    </strong>
                  </div>
                </div>

                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-wide text-[#5f6368]">
                    Principais gargalos nesta banca
                  </p>
                  {p.gargalos.length === 0 ? (
                    <p className="mt-1 text-xs text-[#5f6368]">
                      Resolva questões vinculadas para identificar gargalos.
                    </p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 text-xs tabular-nums">
                      {p.gargalos.map((g) => (
                        <li
                          key={`${p.instituicao}-${g.tema}`}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate font-medium text-[#202124]">
                            • {g.tema}
                          </span>
                          <span
                            className={`shrink-0 font-semibold ${scoreColorClass(g.acertoPct)}`}
                          >
                            {g.acertoPct}%{" "}
                            <span className="font-normal text-[#5f6368]">
                              ({g.minhasQuestoes}q · inc {g.incidenciaPct}%)
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </article>
              );
            })}
          </div>
        )}
      </section>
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
}: {
  snapshots: AnaliseDesempenhoData["evolucaoSnapshots"];
  simulados: AnaliseDesempenhoData["simulados"];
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
      {[0, 25, 50, 65, 75, 100].map((v) => (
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
