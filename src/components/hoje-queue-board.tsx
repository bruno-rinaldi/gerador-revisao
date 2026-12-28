"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { concluirBlocoHojeAction } from "@/app/(workspace)/actions";
import type { ResumoPainelHoje } from "@/lib/hoje-service";
import {
  PreceptorSocraticoDrawer,
  type PreceptorSessionTarget,
} from "@/components/preceptor-socratico-drawer";
import {
  calcularDistribuicaoListaBloco,
  selecionarQuestoesListaBloco,
} from "@/lib/lista-bloco-sugestao";
import {
  desvincularPastaPromptsLocal,
  garantirPermissaoPastaVinculada,
  obterNomePastaPromptsVinculada,
  salvarPromptSocraticoLocal,
  suportaPastaLocal,
  vincularPastaPromptsLocal,
} from "@/lib/local-folder-export";
import {
  gerarArquivoPromptSocratico,
  gerarPromptSocratico,
} from "@/lib/prompt-socratico";
import {
  deveExibirLembretePosTeoria,
  montarUrlNovaRegra,
  montarUrlRevisaoAtivaRegras,
} from "@/lib/regras-cloze";

type FiltroHoje = "todos" | "revisao" | "estudo_novo" | "pendentes";

/** Cores exclusivas das 6 Grandes Áreas em CAIXA ALTA (SPEC-009). */
const GRANDE_AREA_STYLES: Record<string, string> = {
  "Clínica Médica": "bg-[#e8f0fe] text-[#174ea6] border-[#aecbfa]",
  Cirurgia: "bg-[#fce8e6] text-[#a50e0e] border-[#f6aea9]",
  "Ginecologia e Obstetrícia": "bg-[#fce4ec] text-[#ad1457] border-[#f48fb1]",
  Pediatria: "bg-[#e6f4ea] text-[#137333] border-[#a8dab5]",
  "Medicina Preventiva": "bg-[#fef7e0] text-[#b06000] border-[#fdd663]",
  Outros: "bg-[#f3e8fd] text-[#6a1b9a] border-[#d7aefb]",
  Simulado: "bg-[#f3e8fd] text-[#6a1b9a] border-[#d7aefb]",
};

function getGrandeAreaStyle(grandeArea: string): string {
  return (
    GRANDE_AREA_STYLES[grandeArea] ??
    "bg-[#f1f3f4] text-[#3c4043] border-[#dadce0]"
  );
}

interface HojeQueueBoardProps {
  resumo: ResumoPainelHoje;
  userEmail: string;
  canUseSocraticPrompt?: boolean;
}

export function HojeQueueBoard({
  resumo,
  userEmail,
  canUseSocraticPrompt = false,
}: HojeQueueBoardProps) {
  const [filtro, setFiltro] = useState<FiltroHoje>("todos");
  const [showEmDia, setShowEmDia] = useState(false);
  const [concluidosLocais, setConcluidosLocais] = useState<Set<string>>(
    () =>
      new Set(
        resumo.filaHoje
          .filter((b) => b.concluidoHoje)
          .map((b) => b.subtemaSlug),
      ),
  );
  const [feedback, setFeedback] = useState<{
    tipo: "erro" | "sucesso";
    texto: string;
  } | null>(null);
  const [pastaPrompts, setPastaPrompts] = useState<string | null>(null);
  const [temSuportePasta, setTemSuportePasta] = useState(false);
  const [copiadoKey, setCopiadoKey] = useState<string | null>(null);
  const [listaAbertaSlug, setListaAbertaSlug] = useState<string | null>(null);
  const [tamanhoListaPorSlug, setTamanhoListaPorSlug] = useState<
    Record<string, number>
  >({});
  const [tamanhoDraftPorSlug, setTamanhoDraftPorSlug] = useState<
    Record<string, string>
  >({});
  const [codigosAbertosPorSlug, setCodigosAbertosPorSlug] = useState<
    Record<string, boolean>
  >({});
  const [preceptorTarget, setPreceptorTarget] =
    useState<PreceptorSessionTarget | null>(null);
  const [lembretePosTeoria, setLembretePosTeoria] = useState<
    ResumoPainelHoje["filaHoje"][number] | null
  >(null);
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (!canUseSocraticPrompt) return;
    setTemSuportePasta(suportaPastaLocal());
    void obterNomePastaPromptsVinculada().then(setPastaPrompts);
  }, [canUseSocraticPrompt]);

  async function handleVincularPasta() {
    setFeedback(null);
    try {
      const label = await vincularPastaPromptsLocal();
      if (label) {
        setPastaPrompts(label);
        setFeedback({
          tipo: "sucesso",
          texto: `Pasta vinculada: ${label}. Ao concluir blocos com erro teórico, o prompt será salvo direto lá.`,
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setFeedback({
        tipo: "erro",
        texto: "Não foi possível vincular a pasta local. O navegador fará download automático do .md.",
      });
    }
  }

  async function handleDesvincularPasta() {
    await desvincularPastaPromptsLocal();
    setPastaPrompts(null);
  }

  async function copiarTexto(chave: string, texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiadoKey(chave);
      setTimeout(() => {
        setCopiadoKey((cur) => (cur === chave ? null : cur));
      }, 2000);
    } catch {
      setFeedback({
        tipo: "erro",
        texto: "Não foi possível copiar para a área de transferência.",
      });
    }
  }

  const blocosComEstado = resumo.filaHoje.map((b) => ({
    ...b,
    concluidoHoje: b.concluidoHoje || concluidosLocais.has(b.subtemaSlug),
  }));

  const filtrados = blocosComEstado.filter((b) => {
    if (filtro === "revisao") return b.tipo === "revisao";
    if (filtro === "estudo_novo") return b.tipo === "estudo_novo";
    if (filtro === "pendentes") return !b.concluidoHoje;
    return true;
  });

  const totalBlocos = blocosComEstado.length;
  const totalConcluidos = blocosComEstado.filter((b) => b.concluidoHoje).length;
  const pctProgresso =
    totalBlocos > 0 ? Math.round((totalConcluidos / totalBlocos) * 100) : 0;

  function handleConcluir(bloco: (typeof blocosComEstado)[number]) {
    setFeedback(null);
    setPendingSlug(bloco.subtemaSlug);
    const deveExportarPrompt = canUseSocraticPrompt && bloco.temErroTeorico;

    startTransition(async () => {
      // Solicita/confirma permissão de gravação ainda no gesto do clique
      const authorizedHandle = deveExportarPrompt
        ? await garantirPermissaoPastaVinculada()
        : null;

      const res = await concluirBlocoHojeAction({
        subtemaId: bloco.subtemaId,
        tipo: bloco.tipo,
        minutosEstimados: bloco.minutosEstimados,
      });
      setPendingSlug(null);
      if (!res.ok) {
        setFeedback({
          tipo: "erro",
          texto: res.error ?? "Erro ao concluir bloco.",
        });
        return;
      }
      setConcluidosLocais((prev) => new Set([...prev, bloco.subtemaSlug]));
      if (deveExibirLembretePosTeoria(bloco.tipo)) {
        setLembretePosTeoria(bloco);
      }

      if (deveExportarPrompt) {
        const arquivo = gerarArquivoPromptSocratico({
          dataIso: resumo.hojeIso,
          subtemaSlug: bloco.subtemaSlug,
          subtemaNome: bloco.subtemaNome,
          temaCentral: bloco.blocoTema,
          grandeArea: bloco.grandeArea,
          caminhosQuestoes: bloco.caminhosErrosTeoricos,
          errosIds: bloco.errosIds,
          motivo: bloco.motivoDominante,
        });

        const saved = await salvarPromptSocraticoLocal({
          fileName: arquivo.fileName,
          content: arquivo.content,
          authorizedHandle,
        });

        setFeedback({
          tipo: "sucesso",
          texto:
            saved.destino === "pasta"
              ? `Bloco concluído! Prompt salvo diretamente em ${saved.label}`
              : `Bloco concluído! Prompt baixado (${saved.label}). Dica: vincule sessoes-socraticas/prompts para salvar direto na pasta.`,
        });
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho e KPIs do dia */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-medium text-[#202124]">
                Plano de Hoje ({formatDateBr(resumo.hojeIso)})
              </h1>
              {resumo.metricas.emRetaFinal && (
                <span className="rounded-full bg-[#fce8e6] px-2.5 py-0.5 text-xs font-medium text-[#c5221f]">
                  Reta Final · 100% Revisão
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[#5f6368]">
              {resumo.metricas.justificativaDivisao} · Conta{" "}
              <strong className="font-medium text-[#202124]">{userEmail}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canUseSocraticPrompt && temSuportePasta && (
              pastaPrompts ? (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#d7aefb] bg-[#f3e8fd] px-2.5 py-1.5 text-xs font-medium text-[#6a1b9a]">
                  <button
                    type="button"
                    onClick={handleVincularPasta}
                    title="Trocar pasta vinculada para salvar prompts socráticos"
                    className="hover:underline"
                  >
                    Pasta: {pastaPrompts}
                  </button>
                  <button
                    type="button"
                    onClick={handleDesvincularPasta}
                    aria-label="Desvincular pasta local"
                    title="Desvincular pasta"
                    className="ml-0.5 rounded px-1 text-[11px] hover:bg-[#e9d5ff]"
                  >
                    ×
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleVincularPasta}
                  className="rounded-lg border border-[#d7aefb] bg-[#f3e8fd] px-3 py-1.5 text-xs font-medium text-[#6a1b9a] transition hover:bg-[#e9d5ff]"
                >
                  Vincular pasta prompts/
                </button>
              )
            )}
            <Link
              href="/agenda"
              className="rounded-lg border border-[#dadce0] px-3 py-1.5 text-xs font-medium text-[#1a73e8] transition hover:bg-[#e8f0fe]"
            >
              Ajustar agenda e provas
            </Link>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
            <p className="text-xs font-medium text-[#5f6368]">Meta de hoje</p>
            <p className="mt-1 text-2xl font-semibold text-[#202124] tabular-nums">
              {totalConcluidos}/{totalBlocos}
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#dadce0]">
              <div
                className="h-full rounded-full bg-[#1a73e8] transition-all"
                style={{ width: `${pctProgresso}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-[#5f6368] tabular-nums">
              {resumo.metricas.minutosHoje} min · blocos de{" "}
              {resumo.metricas.minutosPorBloco} min · meta{" "}
              {resumo.metricas.metaQuestoesDia} q/dia
            </p>
          </div>

          <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#5f6368]">
                Meta diária de questões
              </p>
              {resumo.metricas.pctMetaQuestoesHoje >= 100 && (
                <span className="rounded-full bg-[#e6f4ea] px-2 py-0.5 text-[10px] font-semibold text-[#137333]">
                  ✓ Meta batida
                </span>
              )}
            </div>
            <p className="mt-1 text-2xl font-semibold text-[#202124] tabular-nums">
              {resumo.metricas.questoesHoje} / {resumo.metricas.metaQuestoesDia}{" "}
              <span className="text-sm font-medium text-[#5f6368]">q hoje</span>
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#dadce0]">
              <div
                className={`h-full rounded-full transition-all ${
                  resumo.metricas.pctMetaQuestoesHoje >= 100
                    ? "bg-[#1e8e3e]"
                    : "bg-[#1a73e8]"
                }`}
                style={{ width: `${resumo.metricas.pctMetaQuestoesHoje}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-[#5f6368] tabular-nums">
              {resumo.metricas.taxaAcertoHoje !== null ? (
                <>
                  Hoje:{" "}
                  <strong className="text-[#202124]">
                    {resumo.metricas.taxaAcertoHoje}%
                  </strong>{" "}
                  ·{" "}
                </>
              ) : null}
              Total:{" "}
              <strong className="text-[#202124]">
                {resumo.metricas.totalRespostas} q
              </strong>{" "}
              ({resumo.metricas.taxaAcertoGeral}%)
            </p>
          </div>

          <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
            <p className="text-xs font-medium text-[#5f6368]">
              Cobertura do catálogo
            </p>
            <p className="mt-1 text-2xl font-semibold text-[#202124] tabular-nums">
              {resumo.metricas.subtemasEstudados}/
              {resumo.metricas.totalCatalogo}
            </p>
            <p className="mt-1 text-xs text-[#5f6368]">
              Subtemas iniciados (Catálogo oficial)
            </p>
          </div>

          <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
            <p className="text-xs font-medium text-[#5f6368]">
              Protegidos (Em dia)
            </p>
            <p className="mt-1 text-2xl font-semibold text-[#1e8e3e] tabular-nums">
              {resumo.revisoesEmDia.length}
            </p>
            <p className="mt-1 text-xs text-[#5f6368]">
              Subtemas dominados sem furar fila
            </p>
          </div>
        </div>
      </section>

      {/* Fila executável estilo Google Tasks */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-[#202124]">
              Fila Prioritária de Hoje
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6368]">
              Espelha exatamente os blocos do dia atual na Projeção Adaptativa
              da Agenda (revisões marcadas, estudos novos e simulados).
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["todos", "Todos"],
                ["pendentes", "Pendentes"],
                ["revisao", "Revisões"],
                ["estudo_novo", "Estudo novo"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFiltro(key)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  filtro === key
                    ? "bg-[#e8f0fe] text-[#1a73e8]"
                    : "border border-[#dadce0] bg-white text-[#5f6368] hover:bg-[#f1f3f4]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {resumo.metricas.totalRespostas === 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#aecbfa] bg-[#e8f0fe] px-4 py-3 text-sm font-medium text-[#174ea6]">
            <span>Tarefas iniciais. Resolva questões para atualizar.</span>
            <Link
              href="/importar"
              className="rounded-lg bg-white px-3 py-1 text-xs font-medium text-[#1a73e8] transition hover:bg-[#f8f9fa]"
            >
              Importar / Conectar coletor →
            </Link>
          </div>
        )}

        {feedback && (
          <div
            className={`mt-4 rounded-xl border p-3 text-sm ${
              feedback.tipo === "sucesso"
                ? "border-[#1e8e3e]/30 bg-[#e6f4ea] text-[#137333]"
                : "border-[#d93025]/30 bg-[#fce8e6] text-[#c5221f]"
            }`}
          >
            {feedback.texto}
          </div>
        )}

        {lembretePosTeoria && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#a8dab5] bg-[#e6f4ea] px-4 py-3 text-xs text-[#137333]">
            <div>
              <strong>✓ Bloco concluído!</strong>{" "}
              <span>
                Consolidar &ldquo;{lembretePosTeoria.subtemaNome}&rdquo; de
                memória (2 min)?
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canUseSocraticPrompt && (
                <button
                  type="button"
                  onClick={() => {
                    const alvo = lembretePosTeoria;
                    setLembretePosTeoria(null);
                    setPreceptorTarget({
                      subtemaId: alvo.subtemaId,
                      subtemaSlug: alvo.subtemaSlug,
                      subtemaNome: alvo.subtemaNome,
                      grandeArea: alvo.grandeArea,
                      temaCentral: alvo.blocoTema,
                      caminhosErros: alvo.caminhosErrosTeoricos,
                      errosIds: alvo.errosIds,
                      motivoDominante: alvo.motivoDominante,
                      modoInicial: "feynman",
                    });
                  }}
                  className="rounded-lg bg-[#6a1b9a] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#53157a]"
                >
                  Feynman no Preceptor →
                </button>
              )}
              <Link
                href={montarUrlRevisaoAtivaRegras(lembretePosTeoria.grandeArea)}
                className="rounded-lg border border-[#1a73e8] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1a73e8] transition hover:bg-[#e8f0fe]"
              >
                Revisão ativa em /regras →
              </Link>
              <button
                type="button"
                aria-label="Dispensar lembrete pós-teoria"
                title="Dispensar"
                onClick={() => setLembretePosTeoria(null)}
                className="rounded px-1.5 py-0.5 text-sm font-semibold text-[#137333] hover:bg-[#ceead6]"
              >
                ×
              </button>
            </div>
          </div>
        )}

        {filtrados.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-6 text-center">
            <p className="text-sm font-medium text-[#202124]">
              {resumo.metricas.minutosHoje === 0
                ? "Hoje está configurado como dia de descanso (0 min na Agenda Fixa)."
                : "Nenhum bloco neste filtro."}
            </p>
            <p className="mt-1 text-xs text-[#5f6368]">
              Você pode importar novas questões em{" "}
              <Link href="/importar" className="text-[#1a73e8] hover:underline">
                Importar
              </Link>{" "}
              ou ajustar sua carga em{" "}
              <Link href="/agenda" className="text-[#1a73e8] hover:underline">
                Agenda
              </Link>
              .
            </p>
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-[#dadce0] rounded-xl border border-[#dadce0]">
            {filtrados.map((bloco) => {
              const isBusy = pendingSlug === bloco.subtemaSlug;
              const listaAberta = listaAbertaSlug === bloco.subtemaSlug;
              const tamanhoLista =
                tamanhoListaPorSlug[bloco.subtemaSlug] ??
                bloco.sugestaoLista?.tamanhoPadrao ??
                15;
              const distribuicaoLista =
                bloco.tipo !== "simulado" && bloco.sugestaoLista
                  ? calcularDistribuicaoListaBloco({
                      tipo: bloco.tipo,
                      quantidadeTotal: tamanhoLista,
                      dEffBlocoPct: bloco.sugestaoLista.dEffBlocoPct,
                      subdivisoes: bloco.sugestaoLista.subdivisoes,
                      bancas: bloco.sugestaoLista.bancas,
                    })
                  : null;
              const selecaoLista =
                bloco.tipo !== "simulado" && bloco.sugestaoLista
                  ? selecionarQuestoesListaBloco({
                      tipo: bloco.tipo,
                      quantidadeTotal: tamanhoLista,
                      dEffBlocoPct: bloco.sugestaoLista.dEffBlocoPct,
                      isAdmin: canUseSocraticPrompt,
                      candidatas: bloco.sugestaoLista.candidatas ?? [],
                    })
                  : null;
              const codigosAbertos = Boolean(
                codigosAbertosPorSlug[bloco.subtemaSlug],
              );

              return (
                <li
                  key={`${bloco.tipo}-${bloco.subtemaSlug}`}
                  className={`p-4 transition ${
                    bloco.concluidoHoje ? "bg-[#f8f9fa]/80" : "bg-white hover:bg-[#f8f9fa]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${getGrandeAreaStyle(bloco.grandeArea)}`}
                      >
                        {bloco.grandeArea}
                      </span>

                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          bloco.tipo === "revisao"
                            ? "bg-[#fce8e6] text-[#c5221f]"
                            : bloco.tipo === "simulado"
                              ? "bg-[#f3e8fd] text-[#6a1b9a]"
                              : "bg-[#e8f0fe] text-[#1a73e8]"
                        }`}
                      >
                        {bloco.tipo === "revisao"
                          ? "Revisão"
                          : bloco.tipo === "simulado"
                            ? "Simulado"
                            : "Estudo novo"}
                      </span>

                      {bloco.score !== null && (
                        <span className="rounded-full bg-[#fef7e0] px-2.5 py-0.5 text-[11px] font-semibold text-[#b06000] tabular-nums">
                          Score {bloco.score}
                        </span>
                      )}

                      <span className="text-[11px] text-[#5f6368] tabular-nums">
                        {bloco.minutosEstimados} min
                      </span>

                      {bloco.alertaExecucao && (
                        <span
                          title="2+ erros recentes de interpretação ou atenção (não derrubam sua Estabilidade FSRS)"
                          className="rounded-full bg-[#fef7e0] px-2 py-0.5 text-[10px] font-medium text-[#b06000]"
                        >
                          ⚠ Execução
                        </span>
                      )}

                      {bloco.alertaTeoria && (
                        <span
                          title="3+ erros recentes de base teórica (não sei) — considere micro-sessão socrática"
                          className="rounded-full bg-[#fce8e6] px-2 py-0.5 text-[10px] font-medium text-[#c5221f]"
                        >
                          ⚠ Base teórica
                        </span>
                      )}
                    </div>

                    <p
                      className={`text-sm font-semibold ${
                        bloco.concluidoHoje
                          ? "text-[#5f6368] line-through"
                          : "text-[#202124]"
                      }`}
                    >
                      {bloco.subtemaNome}
                    </p>
                    <p className="text-xs text-[#5f6368]">
                      <strong className="font-semibold text-[#3c4043]">
                        {bloco.blocoTema}
                      </strong>{" "}
                      · {bloco.justificativa}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {bloco.tipo === "simulado" && (
                      <>
                        <Link
                          href="/estatisticas#gerador-simulado"
                          className="rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4]"
                        >
                          Gerar IDs →
                        </Link>
                        <Link
                          href="/estatisticas#simulados"
                          className="rounded-lg border border-[#d7aefb] bg-[#f3e8fd] px-2.5 py-1.5 text-xs font-medium text-[#6a1b9a] transition hover:bg-[#e9d5ff]"
                        >
                          Registrar Simulado →
                        </Link>
                      </>
                    )}

                    {distribuicaoLista && (
                      <button
                        type="button"
                        onClick={() =>
                          setListaAbertaSlug((cur) =>
                            cur === bloco.subtemaSlug ? null : bloco.subtemaSlug,
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                          listaAberta
                            ? "border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8]"
                            : "border-[#dadce0] bg-white text-[#3c4043] hover:bg-[#f1f3f4]"
                        }`}
                      >
                        Lista ({tamanhoLista}q) {listaAberta ? "▴" : "▾"}
                      </button>
                    )}

                    {bloco.tipo !== "simulado" && (
                      <Link
                        href={montarUrlNovaRegra({
                          grandeArea: bloco.grandeArea,
                          titulo: bloco.subtemaNome,
                          subtemaId: bloco.subtemaId,
                          motivo: bloco.motivoDominante,
                        })}
                        title="Abrir /regras pré-preenchida com este subtema"
                        className="rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4]"
                      >
                        + Regra
                      </Link>
                    )}

                    {bloco.errosIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          copiarTexto(
                            `ids-${bloco.subtemaSlug}`,
                            bloco.errosIds.join(", "),
                          )
                        }
                        className="rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4]"
                      >
                        {copiadoKey === `ids-${bloco.subtemaSlug}`
                          ? "✓ IDs copiados"
                          : `Copiar IDs (${bloco.errosIds.length})`}
                      </button>
                    )}

                    {canUseSocraticPrompt && bloco.tipo !== "simulado" && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreceptorTarget({
                            subtemaId: bloco.subtemaId,
                            subtemaSlug: bloco.subtemaSlug,
                            subtemaNome: bloco.subtemaNome,
                            grandeArea: bloco.grandeArea,
                            temaCentral: bloco.blocoTema,
                            caminhosErros: bloco.caminhosErrosTeoricos,
                            errosIds: bloco.errosIds,
                            motivoDominante: bloco.motivoDominante,
                          })
                        }
                        className="rounded-lg bg-[#6a1b9a] px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#53157a]"
                      >
                        Preceptor IA
                      </button>
                    )}

                    {canUseSocraticPrompt && bloco.temErroTeorico && (
                      <button
                        type="button"
                        onClick={() =>
                          copiarTexto(
                            `prompt-${bloco.subtemaSlug}`,
                            gerarPromptSocratico({
                              subtemaNome: bloco.subtemaNome,
                              temaCentral: bloco.blocoTema,
                              grandeArea: bloco.grandeArea,
                              caminhosQuestoes: bloco.caminhosErrosTeoricos,
                              motivo: bloco.motivoDominante,
                            }),
                          )
                        }
                        className="rounded-lg border border-[#d7aefb] bg-[#f3e8fd] px-2.5 py-1.5 text-xs font-medium text-[#6a1b9a] transition hover:bg-[#e9d5ff]"
                      >
                        {copiadoKey === `prompt-${bloco.subtemaSlug}`
                          ? "✓ Prompt copiado"
                          : "Prompt Socrático"}
                      </button>
                    )}

                    {bloco.concluidoHoje ? (
                      <span className="inline-flex items-center rounded-lg bg-[#e6f4ea] px-3 py-1.5 text-xs font-medium text-[#137333]">
                        ✓ Concluído hoje
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleConcluir(bloco)}
                        className="rounded-lg border border-[#1a73e8] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1a73e8] transition hover:bg-[#e8f0fe] disabled:opacity-50"
                      >
                        {isBusy ? "Salvando..." : "Concluir bloco"}
                      </button>
                    )}
                  </div>
                  </div>

                  {listaAberta && distribuicaoLista && selecaoLista && (
                    <div className="mt-3 space-y-2.5 rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3.5 text-xs">
                      {/* Linha compacta: input digitável + Ver códigos + Copiar IDs */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 font-medium text-[#5f6368]">
                          <span>Questões:</span>
                          <input
                            type="number"
                            min={5}
                            max={50}
                            value={
                              tamanhoDraftPorSlug[bloco.subtemaSlug] ??
                              String(tamanhoLista)
                            }
                            onChange={(e) => {
                              const raw = e.target.value;
                              setTamanhoDraftPorSlug((prev) => ({
                                ...prev,
                                [bloco.subtemaSlug]: raw,
                              }));
                              const parsed = Number(raw);
                              if (
                                raw.trim() !== "" &&
                                Number.isFinite(parsed) &&
                                parsed >= 5 &&
                                parsed <= 50
                              ) {
                                setTamanhoListaPorSlug((prev) => ({
                                  ...prev,
                                  [bloco.subtemaSlug]: Math.round(parsed),
                                }));
                              }
                            }}
                            onBlur={() => {
                              const raw =
                                tamanhoDraftPorSlug[bloco.subtemaSlug];
                              const parsed = Number(raw);
                              const clamped = Number.isFinite(parsed)
                                ? Math.max(5, Math.min(50, Math.round(parsed)))
                                : tamanhoLista;
                              setTamanhoListaPorSlug((prev) => ({
                                ...prev,
                                [bloco.subtemaSlug]: clamped,
                              }));
                              setTamanhoDraftPorSlug((prev) => ({
                                ...prev,
                                [bloco.subtemaSlug]: String(clamped),
                              }));
                            }}
                            className="w-16 rounded-lg border border-[#dadce0] bg-white px-2 py-1 text-center text-xs font-bold text-[#202124] tabular-nums outline-none focus:border-[#1a73e8]"
                          />
                        </label>

                        {selecaoLista.todosIds.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setCodigosAbertosPorSlug((prev) => ({
                                  ...prev,
                                  [bloco.subtemaSlug]: !prev[bloco.subtemaSlug],
                                }))
                              }
                              className="px-1.5 py-1 text-[11px] font-semibold text-[#1a73e8] hover:underline"
                            >
                              {codigosAbertos
                                ? "Ocultar códigos ▲"
                                : `Ver códigos (${selecaoLista.todosIds.length}) ▾`}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                copiarTexto(
                                  `lista-all-${bloco.subtemaSlug}`,
                                  selecaoLista.todosIds
                                    .map((q) => q.idQuestao)
                                    .join(", "),
                                )
                              }
                              className="rounded-lg bg-[#1a73e8] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#1557b0]"
                            >
                              {copiadoKey === `lista-all-${bloco.subtemaSlug}`
                                ? "✓ IDs copiados"
                                : `Copiar ${selecaoLista.todosIds.length} IDs`}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Visão Admin: Pré-teste (5–8q) + Fixação */}
                      {canUseSocraticPrompt ? (
                        <>
                          {selecaoLista.preTeste.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d7aefb] bg-[#f3e8fd] px-3 py-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <strong className="text-[#6a1b9a]">
                                  Pré-teste ({selecaoLista.preTeste.length}q)
                                </strong>
                                <span className="text-[11px] text-[#5f6368]">
                                  · inéditas recentes · pilares distintos
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    copiarTexto(
                                      `lista-pre-${bloco.subtemaSlug}`,
                                      selecaoLista.preTeste
                                        .map((q) => q.idQuestao)
                                        .join(", "),
                                    )
                                  }
                                  className="rounded-lg border border-[#d7aefb] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#6a1b9a] transition hover:bg-[#f3e8fd]"
                                >
                                  {copiadoKey === `lista-pre-${bloco.subtemaSlug}`
                                    ? "✓ Copiado"
                                    : `Copiar ${selecaoLista.preTeste.length} IDs`}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const pilares = [
                                      ...new Set(
                                        selecaoLista.preTeste
                                          .map((q) => q.subdivisao?.trim() ?? "")
                                          .filter(Boolean),
                                      ),
                                    ];
                                    setPreceptorTarget({
                                      subtemaId: bloco.subtemaId,
                                      subtemaSlug: bloco.subtemaSlug,
                                      subtemaNome: bloco.subtemaNome,
                                      grandeArea: bloco.grandeArea,
                                      temaCentral: bloco.blocoTema,
                                      caminhosErros: bloco.caminhosErrosTeoricos,
                                      errosIds: bloco.errosIds,
                                      motivoDominante: bloco.motivoDominante,
                                      pilaresPreTeste: pilares,
                                      modoInicial: "vinheta",
                                    });
                                  }}
                                  className="rounded-lg bg-[#6a1b9a] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#53157a]"
                                >
                                  Preceptor pós-pré-teste →
                                </button>
                              </div>
                            </div>
                          )}

                          {selecaoLista.fixacao.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#aecbfa] bg-[#e8f0fe] px-3 py-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <strong className="text-[#174ea6]">
                                  Fixação ({selecaoLista.fixacao.length}q)
                                </strong>
                                <span className="text-[11px] text-[#5f6368]">
                                  · {selecaoLista.qtdProvasAlvo} provas-alvo ·{" "}
                                  {selecaoLista.qtdOutrasBancas} outras bancas
                                  {selecaoLista.qtdRPlus > 0
                                    ? ` · ${selecaoLista.qtdRPlus} R+`
                                    : ""}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  copiarTexto(
                                    `lista-fix-${bloco.subtemaSlug}`,
                                    selecaoLista.fixacao
                                      .map((q) => q.idQuestao)
                                      .join(", "),
                                  )
                                }
                                className="rounded-lg border border-[#aecbfa] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1a73e8] transition hover:bg-[#e8f0fe]"
                              >
                                {copiadoKey === `lista-fix-${bloco.subtemaSlug}`
                                  ? "✓ Copiado"
                                  : `Copiar ${selecaoLista.fixacao.length} IDs`}
                              </button>
                            </div>
                          )}

                          {codigosAbertos && selecaoLista.todosIds.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 rounded-lg border border-[#dadce0] bg-white p-2.5">
                              {selecaoLista.preTeste.map((q) => (
                                <span
                                  key={`pre-${q.idQuestao}`}
                                  className="rounded-md border border-[#d7aefb] bg-[#f3e8fd] px-2 py-0.5 font-mono text-[11px] text-[#202124]"
                                >
                                  Pré #{q.idQuestao}{" "}
                                  <span className="font-sans text-[#5f6368]">
                                    {q.subdivisao ? `${q.subdivisao} · ` : ""}
                                    {q.banca} {q.ano || ""}
                                  </span>
                                </span>
                              ))}
                              {selecaoLista.fixacao.map((q) => (
                                <span
                                  key={`fix-${q.idQuestao}`}
                                  className="rounded-md border border-[#dadce0] bg-[#f8f9fa] px-2 py-0.5 font-mono text-[11px] text-[#202124]"
                                >
                                  #{q.idQuestao}{" "}
                                  <span className="font-sans text-[#5f6368]">
                                    {q.banca} {q.ano || ""}
                                    {q.isRPlus ? " · R+" : ""}
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                        </>
                      ) : (
                        /* Visão Usuário Padrão: enxuta em 1 faixa de IDs + 1 faixa de Cota Livre */
                        selecaoLista.todosIds.length > 0 && (
                          <div className="rounded-lg border border-[#aecbfa] bg-[#e8f0fe] px-3 py-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <strong className="text-[#174ea6]">
                                {selecaoLista.todosIds.length} IDs prontos
                              </strong>
                              <span className="text-[11px] text-[#5f6368]">
                                · {selecaoLista.qtdProvasAlvo} das suas bancas ·{" "}
                                {selecaoLista.qtdOutrasBancas} de outras bancas
                                {selecaoLista.qtdRPlus > 0
                                  ? ` · ${selecaoLista.qtdRPlus} R+`
                                  : ""}
                              </span>
                            </div>
                            {codigosAbertos && (
                              <div className="mt-2 flex flex-wrap gap-1.5 border-t border-[#aecbfa]/60 pt-2">
                                {selecaoLista.todosIds.map((q) => (
                                  <span
                                    key={q.idQuestao}
                                    className="rounded-md border border-[#dadce0] bg-white px-2 py-0.5 font-mono text-[11px] text-[#202124]"
                                  >
                                    #{q.idQuestao}{" "}
                                    <span className="font-sans text-[#5f6368]">
                                      {q.banca} {q.ano || ""}
                                      {q.isRPlus ? " · R+" : ""}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        )
                      )}

                      {/* Faixa de Cota Livre */}
                      {selecaoLista.cotaLivre > 0 && (
                        <div className="rounded-lg border border-[#fdd663] bg-[#fef7e0] px-3 py-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <strong className="text-[#b06000]">
                              +{selecaoLista.cotaLivre}{" "}
                              {selecaoLista.cotaLivre === 1
                                ? "questão livre"
                                : "questões livres"}
                            </strong>
                            <span className="text-[11px] text-[#5f6368]">
                              · escolha a banca no Estratégia
                            </span>
                          </div>
                          {distribuicaoLista.itensSubdivisao.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {distribuicaoLista.itensSubdivisao
                                .slice(0, 4)
                                .map((it) => (
                                  <span
                                    key={it.nome}
                                    className="rounded-full border border-[#dadce0] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#202124]"
                                  >
                                    {it.nome}
                                  </span>
                                ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Trava Em dia (transparência do algoritmo) */}
      {resumo.revisoesEmDia.length > 0 && (
        <section className="rounded-2xl border border-[#dadce0] bg-white p-5">
          <button
            type="button"
            onClick={() => setShowEmDia((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <div>
              <h3 className="text-sm font-medium text-[#202124]">
                Subtemas protegidos pela trava &ldquo;Em dia&rdquo; (
                {resumo.revisoesEmDia.length})
              </h3>
              <p className="text-xs text-[#5f6368]">
                Desempenho efetivo ≥ 80% dentro da janela segura — não furam a
                fila de hoje.
              </p>
            </div>
            <span className="text-xs font-medium text-[#1a73e8]">
              {showEmDia ? "Ocultar" : "Ver lista"}
            </span>
          </button>

          {showEmDia && (
            <ul className="mt-4 divide-y divide-[#dadce0] rounded-xl border border-[#dadce0]">
              {resumo.revisoesEmDia.slice(0, 15).map((item) => (
                <li
                  key={item.subtemaSlug}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <span className="font-medium text-[#202124]">
                    {item.subtemaNome}
                  </span>
                  <span className="text-[#137333] tabular-nums">
                    {item.justificativa}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {canUseSocraticPrompt && (
        <PreceptorSocraticoDrawer
          target={preceptorTarget}
          onClose={() => setPreceptorTarget(null)}
          onSaved={(msg) => setFeedback({ tipo: "sucesso", texto: msg })}
        />
      )}
    </div>
  );
}

function formatDateBr(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}
