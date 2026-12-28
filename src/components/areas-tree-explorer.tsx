"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  PreceptorSocraticoDrawer,
  type PreceptorSessionTarget,
} from "@/components/preceptor-socratico-drawer";
import type { ArvoreAreaNode } from "@/lib/areas";
import type { DetalheNoArea } from "@/lib/areas-view-service";
import type { MotivoResposta } from "@/lib/parsers/respostas-json";
import { gerarPromptSocratico } from "@/lib/prompt-socratico";
import { montarUrlNovaRegra } from "@/lib/regras-cloze";

interface AreasTreeExplorerProps {
  arvore: ArvoreAreaNode[];
  detalhesPorCaminho: Record<string, DetalheNoArea>;
  totalRespostas: number;
  canUseSocraticPrompt?: boolean;
}

type ZonaDesempenho = "todas" | "critico" | "atencao" | "forte";

const MOTIVO_LABELS: Record<MotivoResposta, { label: string; badge: string }> = {
  acerto_consciente: {
    label: "Acerto consciente",
    badge: "bg-[#e6f4ea] text-[#137333]",
  },
  nao_sei: { label: "[1] Não sei", badge: "bg-[#fce8e6] text-[#c5221f]" },
  confundi: { label: "[2] Confundi", badge: "bg-[#fef7e0] text-[#b06000]" },
  interpretacao: {
    label: "[3] Interpretação",
    badge: "bg-[#fef7e0] text-[#b06000]",
  },
  atencao: { label: "[4] Atenção", badge: "bg-[#e8f0fe] text-[#1a73e8]" },
  chute: { label: "[5] Chute", badge: "bg-[#f3e8fd] text-[#7627bb]" },
  nao_classificado: {
    label: "Não classificado",
    badge: "bg-[#f1f3f4] text-[#5f6368]",
  },
};

function badgeDesempenho(pct: number, total: number): string {
  if (total === 0) return "bg-[#f1f3f4] text-[#5f6368]";
  if (pct >= 75) return "bg-[#e6f4ea] text-[#137333]";
  if (pct >= 65) return "bg-[#fef7e0] text-[#b06000]";
  return "bg-[#fce8e6] text-[#c5221f]";
}

function barColor(pct: number): string {
  if (pct >= 75) return "bg-[#1e8e3e]";
  if (pct >= 65) return "bg-[#f9ab00]";
  return "bg-[#d93025]";
}

function matchesZona(node: ArvoreAreaNode, zona: ZonaDesempenho): boolean {
  if (zona === "todas") return true;
  if (node.total === 0) return false;
  if (zona === "forte") return node.pctAcerto >= 75;
  if (zona === "atencao") return node.pctAcerto >= 65 && node.pctAcerto < 75;
  return node.pctAcerto < 65;
}

function filterTree(
  nodes: ArvoreAreaNode[],
  query: string,
  zona: ZonaDesempenho,
  parentPath = "",
): Array<{ node: ArvoreAreaNode; path: string; filteredChildren: ReturnType<typeof filterTree> }> {
  const q = query.trim().toLowerCase();
  const out: Array<{
    node: ArvoreAreaNode;
    path: string;
    filteredChildren: ReturnType<typeof filterTree>;
  }> = [];

  for (const node of nodes) {
    const path = parentPath ? `${parentPath} > ${node.nome}` : node.nome;
    const filteredChildren = filterTree(node.filhos, query, zona, path);
    const nameMatch = !q || node.nome.toLowerCase().includes(q);
    const zonaMatch = matchesZona(node, zona);

    if ((nameMatch && zonaMatch) || filteredChildren.length > 0) {
      out.push({ node, path, filteredChildren });
    }
  }

  return out;
}

export function AreasTreeExplorer({
  arvore,
  detalhesPorCaminho,
  totalRespostas,
  canUseSocraticPrompt = false,
}: AreasTreeExplorerProps) {
  const [areaSelecionada, setAreaSelecionada] = useState<string>("Todas");
  const [zona, setZona] = useState<ZonaDesempenho>("todas");
  const [busca, setBusca] = useState("");
  const [expandidos, setExpandidos] = useState<Set<string>>(
    () => new Set(arvore.filter((a) => a.total > 0).map((a) => a.nome)),
  );
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const [drawerCopied, setDrawerCopied] = useState<"ids" | "prompt" | null>(
    null,
  );
  const [preceptorTarget, setPreceptorTarget] =
    useState<PreceptorSessionTarget | null>(null);
  const [preceptorSavedMsg, setPreceptorSavedMsg] = useState<string | null>(
    null,
  );

  const raizesVisiveis = useMemo(() => {
    const base =
      areaSelecionada === "Todas"
        ? arvore
        : arvore.filter((a) => a.nome === areaSelecionada);
    return filterTree(base, busca, zona);
  }, [arvore, areaSelecionada, busca, zona]);

  const detalheAtivo = drawerPath ? (detalhesPorCaminho[drawerPath] ?? null) : null;

  function toggleExpand(path: string) {
    setExpandidos((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium text-[#202124]">
            6 Grandes Áreas
          </h1>
          <p className="mt-1 text-sm text-[#5f6368]">
            Árvore construída dinamicamente pelo <code>tema_path</code> real das
            suas questões. Clique em qualquer tópico para abrir os detalhes.
          </p>
        </div>
        <span className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-[#5f6368] border border-[#dadce0] tabular-nums">
          {totalRespostas} questões mapeadas
        </span>
      </div>

      {/* Chips de filtro das 6 Grandes Áreas + Busca + Zona */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {["Todas", ...arvore.map((a) => a.nome)].map((areaNome) => {
            const areaNode = arvore.find((a) => a.nome === areaNome);
            const active = areaSelecionada === areaNome;
            return (
              <button
                key={areaNome}
                type="button"
                onClick={() => setAreaSelecionada(areaNome)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-[#e8f0fe] text-[#1a73e8]"
                    : "border border-[#dadce0] bg-white text-[#5f6368] hover:bg-[#f1f3f4]"
                }`}
              >
                {areaNome}
                {areaNode && (
                  <span className="ml-1.5 opacity-75 tabular-nums">
                    ({areaNode.total})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar especialidade, tema ou subtema..."
            className="min-w-[240px] flex-1 rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1a73e8] focus:bg-white"
          />

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["todas", "Todas zonas"],
                ["critico", "Crítico (<65%)"],
                ["atencao", "Atenção (65-74%)"],
                ["forte", "Forte (≥75%)"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setZona(key)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  zona === key
                    ? "bg-[#202124] text-white"
                    : "border border-[#dadce0] bg-white text-[#5f6368] hover:bg-[#f1f3f4]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Estado vazio ou Árvore interativa */}
      {totalRespostas === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#dadce0] bg-white p-8 text-center">
          <p className="text-base font-medium text-[#202124]">
            Nenhuma questão consolidada ainda
          </p>
          <p className="mt-1 text-sm text-[#5f6368]">
            Processe sua fila do coletor ou importe um arquivo <code>.json</code>{" "}
            em{" "}
            <Link href="/importar" className="text-[#1a73e8] hover:underline">
              Importar
            </Link>{" "}
            para ver a árvore das 6 Grandes Áreas ganhar vida.
          </p>
        </section>
      ) : (
        <section className="rounded-2xl border border-[#dadce0] bg-white p-4">
          {raizesVisiveis.length === 0 ? (
            <p className="p-6 text-center text-sm text-[#5f6368]">
              Nenhum tópico encontrado com os filtros atuais.
            </p>
          ) : (
            <div className="divide-y divide-[#dadce0]">
              {raizesVisiveis.map((entry) => (
                <TreeNodeRow
                  key={entry.path}
                  entry={entry}
                  depth={0}
                  expandidos={expandidos}
                  autoExpand={busca.trim().length > 0}
                  selectedPath={drawerPath}
                  onToggle={toggleExpand}
                  onSelect={setDrawerPath}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Drawer lateral direito */}
      {detalheAtivo && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/25"
          onClick={() => setDrawerPath(null)}
        >
          <aside
            className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-[#dadce0] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#dadce0] pb-4">
              <div>
                <p className="text-[11px] text-[#5f6368]">
                  {detalheAtivo.caminho}
                </p>
                <h2 className="mt-1 text-lg font-medium text-[#202124]">
                  {detalheAtivo.nome}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerPath(null)}
                aria-label="Fechar detalhes"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#5f6368] hover:bg-[#f1f3f4]"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3">
                <p className="text-[11px] text-[#5f6368]">Questões</p>
                <p className="mt-0.5 text-lg font-semibold text-[#202124] tabular-nums">
                  {detalheAtivo.total}
                </p>
              </div>
              <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3">
                <p className="text-[11px] text-[#5f6368]">Acerto bruto</p>
                <p className="mt-0.5 text-lg font-semibold text-[#202124] tabular-nums">
                  {detalheAtivo.pctAcerto}%
                </p>
              </div>
              <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3">
                <p className="text-[11px] text-[#5f6368]">Efetivo (Deff)</p>
                <p className="mt-0.5 text-lg font-semibold text-[#1a73e8] tabular-nums">
                  {detalheAtivo.dEffPct}%
                </p>
              </div>
            </div>

            {detalheAtivo.ultimaData && (
              <p className="mt-3 text-xs text-[#5f6368] tabular-nums">
                Última resolução registrada:{" "}
                <strong className="text-[#202124]">
                  {detalheAtivo.ultimaData}
                </strong>
              </p>
            )}

            {/* Ações rápidas: Copiar IDs de Erros + + Regra + Preceptor IA + Prompt Socrático (exclusivo Admin) */}
            <div className="mt-4 flex flex-wrap gap-2">
              {detalheAtivo.idsErros.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(
                      detalheAtivo.idsErros.join(", "),
                    );
                    setDrawerCopied("ids");
                    setTimeout(() => setDrawerCopied(null), 2000);
                  }}
                  className="rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-3 py-1.5 text-xs font-medium text-[#202124] hover:bg-[#f1f3f4]"
                >
                  {drawerCopied === "ids"
                    ? "✓ IDs copiados!"
                    : `Copiar IDs de Erros (${detalheAtivo.idsErros.length})`}
                </button>
              )}

              <Link
                href={montarUrlNovaRegra({
                  grandeArea: detalheAtivo.caminho.split(" > ")[0],
                  titulo: detalheAtivo.nome,
                  motivo:
                    detalheAtivo.motivos.confundi > 0 &&
                    detalheAtivo.motivos.confundi >=
                      detalheAtivo.motivos.nao_sei
                      ? "confundi"
                      : detalheAtivo.motivos.nao_sei > 0
                        ? "nao_sei"
                        : null,
                })}
                className="rounded-lg border border-[#1a73e8] bg-white px-3 py-1.5 text-xs font-medium text-[#1a73e8] transition hover:bg-[#e8f0fe]"
              >
                + Regra
              </Link>

              {canUseSocraticPrompt && (
                <button
                  type="button"
                  onClick={() => {
                    const slug = detalheAtivo.caminho
                      .normalize("NFD")
                      .replace(/[\u0300-\u036f]/g, "")
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/^-+|-+$/g, "")
                      .slice(0, 100);
                    setPreceptorTarget({
                      subtemaId: null,
                      subtemaSlug: slug || "topico-areas",
                      subtemaNome: detalheAtivo.nome,
                      grandeArea:
                        detalheAtivo.caminho.split(" > ")[0] ||
                        "Clínica Médica",
                      temaCentral: detalheAtivo.caminho,
                      caminhosErros:
                        detalheAtivo.caminhosErrosTeoricos.length > 0
                          ? detalheAtivo.caminhosErrosTeoricos
                          : [detalheAtivo.caminho],
                      errosIds: detalheAtivo.idsErros,
                      motivoDominante:
                        detalheAtivo.motivos.confundi >=
                        detalheAtivo.motivos.nao_sei
                          ? "confundi"
                          : "nao_sei",
                    });
                  }}
                  className="rounded-lg bg-[#6a1b9a] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#53157a]"
                >
                  Preceptor IA
                </button>
              )}

              {canUseSocraticPrompt &&
                (detalheAtivo.motivos.nao_sei > 0 ||
                  detalheAtivo.motivos.confundi > 0) && (
                <button
                  type="button"
                  onClick={async () => {
                    const prompt = gerarPromptSocratico({
                      subtemaNome: detalheAtivo.nome,
                      caminhoNo: detalheAtivo.caminho,
                      caminhosQuestoes: detalheAtivo.caminhosErrosTeoricos,
                      grandeArea: detalheAtivo.caminho.split(" > ")[0],
                      motivo:
                        detalheAtivo.motivos.confundi >=
                        detalheAtivo.motivos.nao_sei
                          ? "confundi"
                          : "nao_sei",
                    });
                    await navigator.clipboard.writeText(prompt);
                    setDrawerCopied("prompt");
                    setTimeout(() => setDrawerCopied(null), 2000);
                  }}
                  className="rounded-lg border border-[#1a73e8] bg-[#e8f0fe] px-3 py-1.5 text-xs font-medium text-[#1a73e8] hover:bg-[#d2e3fc]"
                >
                  {drawerCopied === "prompt"
                    ? "✓ Prompt copiado!"
                    : "Copiar Prompt Socrático"}
                </button>
              )}
            </div>

            {/* Distribuição de motivos */}
            <div className="mt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5f6368]">
                Distribuição de motivos
              </h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(Object.keys(MOTIVO_LABELS) as MotivoResposta[])
                  .filter((k) => detalheAtivo.motivos[k] > 0)
                  .map((k) => (
                    <span
                      key={k}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${MOTIVO_LABELS[k].badge}`}
                    >
                      {MOTIVO_LABELS[k].label}: {detalheAtivo.motivos[k]}
                    </span>
                  ))}
              </div>
            </div>

            {/* Histórico recente */}
            <div className="mt-6">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5f6368]">
                Últimas questões ({detalheAtivo.recentes.length})
              </h3>
              <ul className="mt-2 divide-y divide-[#dadce0] rounded-xl border border-[#dadce0]">
                {detalheAtivo.recentes.map((q) => (
                  <li
                    key={`${q.id_questao}-${q.data}`}
                    className="space-y-1 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#202124] tabular-nums">
                        #{q.id_questao} · {q.data}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          q.acertou
                            ? "bg-[#e6f4ea] text-[#137333]"
                            : "bg-[#fce8e6] text-[#c5221f]"
                        }`}
                      >
                        {q.acertou ? "Acertou" : "Errou"} ·{" "}
                        {MOTIVO_LABELS[q.motivo]?.label ?? q.motivo}
                      </span>
                    </div>
                    <p className="text-[#5f6368]">
                      {q.tema}
                      {q.caderno_nome ? ` · ${q.caderno_nome}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      )}

      {preceptorSavedMsg && (
        <div className="fixed bottom-4 right-4 z-40 rounded-xl border border-[#a8dab5] bg-[#e6f4ea] px-4 py-2.5 text-xs font-medium text-[#137333] shadow-lg">
          {preceptorSavedMsg}
        </div>
      )}

      {canUseSocraticPrompt && (
        <PreceptorSocraticoDrawer
          target={preceptorTarget}
          onClose={() => setPreceptorTarget(null)}
          onSaved={(msg) => {
            setPreceptorSavedMsg(msg);
            setTimeout(() => setPreceptorSavedMsg(null), 4000);
          }}
        />
      )}
    </div>
  );
}

function TreeNodeRow({
  entry,
  depth,
  expandidos,
  autoExpand,
  selectedPath,
  onToggle,
  onSelect,
}: {
  entry: {
    node: ArvoreAreaNode;
    path: string;
    filteredChildren: Array<{
      node: ArvoreAreaNode;
      path: string;
      filteredChildren: unknown[];
    }>;
  };
  depth: number;
  expandidos: Set<string>;
  autoExpand: boolean;
  selectedPath: string | null;
  onToggle: (path: string) => void;
  onSelect: (path: string) => void;
}) {
  const { node, path, filteredChildren } = entry;
  const hasChildren = filteredChildren.length > 0;
  const isExpanded = autoExpand || expandidos.has(path);
  const isSelected = selectedPath === path;

  return (
    <div>
      <div
        className={`flex items-center justify-between gap-3 py-2.5 pr-2 transition ${
          isSelected ? "bg-[#e8f0fe]/60" : "hover:bg-[#f8f9fa]"
        }`}
        style={{ paddingLeft: `${depth * 20 + 8}px` }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggle(path)}
              aria-label={isExpanded ? "Recolher" : "Expandir"}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs text-[#5f6368] hover:bg-[#f1f3f4]"
            >
              {isExpanded ? "▾" : "▸"}
            </button>
          ) : (
            <span className="inline-block h-6 w-6 shrink-0" />
          )}

          <button
            type="button"
            disabled={node.total === 0}
            onClick={() => onSelect(path)}
            className="truncate text-left text-sm font-medium text-[#202124] hover:text-[#1a73e8] disabled:cursor-default disabled:text-[#5f6368]"
          >
            {node.nome}
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {node.total > 0 && (
            <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-[#dadce0] sm:block">
              <div
                className={`h-full rounded-full ${barColor(node.pctAcerto)}`}
                style={{ width: `${node.pctAcerto}%` }}
              />
            </div>
          )}

          <span className="w-16 text-right text-xs text-[#5f6368] tabular-nums">
            {node.acertos}/{node.total}
          </span>

          <span
            className={`w-14 rounded-full px-2 py-0.5 text-center text-xs font-medium tabular-nums ${badgeDesempenho(node.pctAcerto, node.total)}`}
          >
            {node.total > 0 ? `${node.pctAcerto}%` : "—"}
          </span>
        </div>
      </div>

      {hasChildren && isExpanded && (
        <div className="border-t border-[#f1f3f4]">
          {(
            filteredChildren as Array<{
              node: ArvoreAreaNode;
              path: string;
              filteredChildren: Array<{
                node: ArvoreAreaNode;
                path: string;
                filteredChildren: unknown[];
              }>;
            }>
          ).map((child) => (
            <TreeNodeRow
              key={child.path}
              entry={child}
              depth={depth + 1}
              expandidos={expandidos}
              autoExpand={autoExpand}
              selectedPath={selectedPath}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}
