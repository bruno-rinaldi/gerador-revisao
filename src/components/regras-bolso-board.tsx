"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  atualizarRegraAction,
  criarRegraAction,
  excluirRegraAction,
} from "@/app/(workspace)/regras/actions";
import {
  AREAS_REGRAS_BOLSO,
  envolverSelecaoEmCloze,
  limparMarcacoesCloze,
  MOLDE_REGRA_CONTRASTIVA,
  parsearClozeRegra,
  type PrefillNovaRegra,
} from "@/lib/regras-cloze";
import type { RegraBolsoItem } from "@/lib/regras-service";

const AREAS = AREAS_REGRAS_BOLSO;

const GA_STYLE: Record<string, string> = {
  "Clínica Médica": "bg-[#e8f0fe] text-[#174ea6] border-[#aecbfa]",
  Cirurgia: "bg-[#fce8e6] text-[#a50e0e] border-[#f6aea9]",
  "Ginecologia e Obstetrícia": "bg-[#fce4ec] text-[#ad1457] border-[#f48fb1]",
  Pediatria: "bg-[#e6f4ea] text-[#137333] border-[#a8dab5]",
  "Medicina Preventiva": "bg-[#fef7e0] text-[#b06000] border-[#fdd663]",
  Outros: "bg-[#f3e8fd] text-[#6a1b9a] border-[#d7aefb]",
};

const MOTIVOS = [
  { value: "", label: "Sem motivo específico" },
  { value: "nao_sei", label: "[1] Não sei" },
  { value: "confundi", label: "[2] Confundi" },
  { value: "interpretacao", label: "[3] Interpretação" },
  { value: "atencao", label: "[4] Atenção" },
  { value: "chute", label: "[5] Chute" },
] as const;

export function RegrasBolsoBoard({
  regrasIniciais,
  modoAtivoInicial = false,
  areaInicial = "Todas",
  prefillInicial = null,
}: {
  regrasIniciais: RegraBolsoItem[];
  modoAtivoInicial?: boolean;
  areaInicial?: string;
  prefillInicial?: PrefillNovaRegra | null;
}) {
  const [titulo, setTitulo] = useState(prefillInicial?.titulo ?? "");
  const [conteudo, setConteudo] = useState("");
  const [grandeArea, setGrandeArea] = useState<string>(
    prefillInicial?.grandeArea ?? "",
  );
  const [motivoErro, setMotivoErro] = useState<string>(
    prefillInicial?.motivoErro ?? "",
  );
  const [subtemaId, setSubtemaId] = useState<string | null>(
    prefillInicial?.subtemaId ?? null,
  );
  const [prefillAtivo, setPrefillAtivo] = useState<boolean>(
    Boolean(prefillInicial),
  );
  const [idQuestao, setIdQuestao] = useState("");

  const [busca, setBusca] = useState("");
  const [filtroArea, setFiltroArea] = useState<string>(areaInicial);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitulo, setEditTitulo] = useState("");
  const [editConteudo, setEditConteudo] = useState("");
  const [editArea, setEditArea] = useState("");
  const [editMotivo, setEditMotivo] = useState("");

  // Estado local e reversível do Modo Revisão Ativa (P25)
  const [revisaoAtiva, setRevisaoAtiva] = useState<boolean>(modoAtivoInicial);
  const [somenteComLacunas, setSomenteComLacunas] = useState(false);
  const [lacunasReveladas, setLacunasReveladas] = useState<Set<string>>(
    () => new Set(),
  );
  const [cardsRevelados, setCardsRevelados] = useState<Set<string>>(
    () => new Set(),
  );
  const [cardsRevisados, setCardsRevisados] = useState<Set<string>>(
    () => new Set(),
  );

  const createTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (prefillInicial && createTextareaRef.current) {
      createTextareaRef.current.focus();
    }
  }, [prefillInicial]);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const parsedById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof parsearClozeRegra>>();
    for (const r of regrasIniciais) {
      map.set(r.id, parsearClozeRegra(r.conteudo));
    }
    return map;
  }, [regrasIniciais]);

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return regrasIniciais.filter((r) => {
      if (filtroArea !== "Todas" && r.grande_area !== filtroArea) return false;
      const parsed = parsedById.get(r.id);
      if (revisaoAtiva && somenteComLacunas && (parsed?.totalLacunas ?? 0) === 0) {
        return false;
      }
      if (!q) return true;
      const conteudoLimpo = limparMarcacoesCloze(r.conteudo).toLowerCase();
      return (
        r.titulo.toLowerCase().includes(q) ||
        r.conteudo.toLowerCase().includes(q) ||
        conteudoLimpo.includes(q) ||
        (r.id_questao ?? "").toLowerCase().includes(q)
      );
    });
  }, [regrasIniciais, parsedById, busca, filtroArea, revisaoAtiva, somenteComLacunas]);

  const totalRevisadasNaVisao = useMemo(
    () => filtradas.filter((r) => cardsRevisados.has(r.id)).length,
    [filtradas, cardsRevisados],
  );

  function toggleModoRevisaoAtiva() {
    setRevisaoAtiva((prev) => {
      const next = !prev;
      if (!next) {
        setSomenteComLacunas(false);
        setLacunasReveladas(new Set());
        setCardsRevelados(new Set());
        setCardsRevisados(new Set());
      } else {
        setEditingId(null);
      }
      return next;
    });
  }

  function revelarOuOcultarTudo(revelar: boolean) {
    if (!revelar) {
      setLacunasReveladas(new Set());
      setCardsRevelados(new Set());
      return;
    }
    const nextLacunas = new Set<string>();
    const nextCards = new Set<string>();
    for (const item of filtradas) {
      const parsed = parsedById.get(item.id);
      if (parsed && parsed.totalLacunas > 0) {
        for (let i = 0; i < parsed.totalLacunas; i++) {
          nextLacunas.add(`${item.id}:${i}`);
        }
      } else {
        nextCards.add(item.id);
      }
    }
    setLacunasReveladas(nextLacunas);
    setCardsRevelados(nextCards);
  }

  function toggleLacuna(ruleId: string, idx: number) {
    const key = `${ruleId}:${idx}`;
    setLacunasReveladas((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleCardRevelado(ruleId: string) {
    setCardsRevelados((prev) => {
      const next = new Set(prev);
      if (next.has(ruleId)) next.delete(ruleId);
      else next.add(ruleId);
      return next;
    });
  }

  function toggleCardRevisado(ruleId: string) {
    setCardsRevisados((prev) => {
      const next = new Set(prev);
      if (next.has(ruleId)) next.delete(ruleId);
      else next.add(ruleId);
      return next;
    });
  }

  function aplicarClozeNoTextarea(
    ref: React.RefObject<HTMLTextAreaElement | null>,
    valorAtual: string,
    setValor: (v: string) => void,
  ) {
    const el = ref.current;
    const inicio = el ? el.selectionStart : valorAtual.length;
    const fim = el ? el.selectionEnd : valorAtual.length;
    const res = envolverSelecaoEmCloze(valorAtual, inicio, fim);
    setValor(res.texto);
    if (el) {
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(res.selecaoInicio, res.selecaoFim);
      });
    }
  }

  function aplicarMoldeContrastivoNoTextarea(
    ref: React.RefObject<HTMLTextAreaElement | null>,
    valorAtual: string,
    setValor: (v: string) => void,
  ) {
    const trimmed = valorAtual.trim();
    const novoTexto = trimmed
      ? `${trimmed}\n${MOLDE_REGRA_CONTRASTIVA}`
      : MOLDE_REGRA_CONTRASTIVA;
    setValor(novoTexto);
    const el = ref.current;
    if (el) {
      requestAnimationFrame(() => {
        el.focus();
        const alvo = "achado/cenário";
        const idx = novoTexto.lastIndexOf(alvo);
        if (idx >= 0) {
          el.setSelectionRange(idx, idx + alvo.length);
        }
      });
    }
  }

  function limparPrefill() {
    setTitulo("");
    setGrandeArea("");
    setMotivoErro("");
    setSubtemaId(null);
    setPrefillAtivo(false);
  }

  function handleCriar(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await criarRegraAction({
        titulo,
        conteudo,
        grande_area: grandeArea || null,
        motivo_erro: motivoErro || null,
        subtema_id: subtemaId || null,
        id_questao: idQuestao.trim() || null,
      });
      if (!res.ok) {
        setFeedback(res.error ?? "Erro ao criar nota.");
        return;
      }
      setTitulo("");
      setConteudo("");
      setGrandeArea("");
      setMotivoErro("");
      setSubtemaId(null);
      setPrefillAtivo(false);
      setIdQuestao("");
    });
  }

  function startEdit(item: RegraBolsoItem) {
    setEditingId(item.id);
    setEditTitulo(item.titulo);
    setEditConteudo(item.conteudo);
    setEditArea(item.grande_area ?? "");
    setEditMotivo(item.motivo_erro ?? "");
  }

  function handleSalvarEdicao(id: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await atualizarRegraAction(id, {
        titulo: editTitulo,
        conteudo: editConteudo,
        grande_area: editArea || null,
        motivo_erro: editMotivo || null,
      });
      if (!res.ok) {
        setFeedback(res.error ?? "Erro ao atualizar nota.");
        return;
      }
      setEditingId(null);
    });
  }

  function handleExcluir(id: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await excluirRegraAction(id);
      if (!res.ok) setFeedback(res.error ?? "Erro ao excluir nota.");
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium text-[#202124]">
            Regras de Bolso
          </h1>
          <p className="mt-1 text-sm text-[#5f6368]">
            Caderno rápido estilo Google Keep para registrar pegadinhas,
            mnemônicos e lições dos seus erros.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={revisaoAtiva}
            onClick={toggleModoRevisaoAtiva}
            title="Oculta trechos {{...}} (ou o corpo de regras sem marcação) para testar sua memória antes de revelar"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              revisaoAtiva
                ? "border-[#aecbfa] bg-[#e8f0fe] text-[#174ea6]"
                : "border-[#dadce0] bg-white text-[#3c4043] hover:bg-[#f1f3f4]"
            }`}
          >
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition ${
                revisaoAtiva ? "bg-[#1a73e8]" : "bg-[#bdc1c6]"
              }`}
            >
              <span
                className={`inline-block h-3 w-3 rounded-full bg-white transition-transform ${
                  revisaoAtiva ? "translate-x-3.5" : "translate-x-0.5"
                }`}
              />
            </span>
            <span>Revisão ativa</span>
          </button>

          <span className="rounded-full border border-[#dadce0] bg-white px-3 py-1 text-xs font-medium text-[#5f6368] tabular-nums">
            {regrasIniciais.length} regra(s)
          </span>
        </div>
      </div>

      {/* Barra enxuta do Modo Revisão Ativa (P25 — só aparece quando ligado) */}
      {revisaoAtiva && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#aecbfa] bg-[#e8f0fe] px-4 py-3 text-xs text-[#174ea6]">
          <div className="flex flex-wrap items-center gap-2.5">
            <strong>Modo Revisão Ativa</strong>
            <span className="text-[#3c4043]">
              Clique nas lacunas{" "}
              <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px]">
                [ ••• ]
              </code>{" "}
              para revelar.
            </span>
            <span className="font-semibold tabular-nums">
              {totalRevisadasNaVisao}/{filtradas.length} revisadas
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSomenteComLacunas((v) => !v)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                somenteComLacunas
                  ? "border-[#1a73e8] bg-white text-[#1a73e8]"
                  : "border-[#aecbfa] bg-white/70 text-[#3c4043] hover:bg-white"
              }`}
            >
              Só com {"{{lacunas}}"}
            </button>
            <button
              type="button"
              onClick={() => revelarOuOcultarTudo(true)}
              className="rounded-lg border border-[#aecbfa] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3c4043] transition hover:bg-[#f8f9fa]"
            >
              Revelar tudo
            </button>
            <button
              type="button"
              onClick={() => revelarOuOcultarTudo(false)}
              className="rounded-lg border border-[#aecbfa] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3c4043] transition hover:bg-[#f8f9fa]"
            >
              Ocultar tudo
            </button>
          </div>
        </section>
      )}

      {/* Criação rápida estilo Google Keep (oculta durante Revisão Ativa) */}
      {!revisaoAtiva && (
        <form
          onSubmit={handleCriar}
          className="space-y-3 rounded-2xl border border-[#dadce0] bg-white p-5"
        >
          {prefillAtivo && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#aecbfa] bg-[#e8f0fe] px-3 py-2 text-xs text-[#174ea6]">
              <span>
                Pré-preenchido a partir de{" "}
                <strong>
                  {[grandeArea, titulo].filter(Boolean).join(" · ") ||
                    "atalho rápido"}
                </strong>
              </span>
              <button
                type="button"
                onClick={limparPrefill}
                className="rounded-md border border-[#aecbfa] bg-white px-2 py-0.5 text-[11px] font-medium text-[#174ea6] hover:bg-[#f8f9fa]"
              >
                Limpar vínculo ×
              </button>
            </div>
          )}

          <input
            type="text"
            required
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Título da regra (ex.: Critério de indicação cirúrgica na diverticulite)..."
            className="w-full rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-3 py-2 text-sm font-medium text-[#202124] outline-none focus:border-[#1a73e8] focus:bg-white"
          />

          <div className="space-y-1.5">
            <textarea
              ref={createTextareaRef}
              required
              rows={3}
              value={conteudo}
              onChange={(e) => setConteudo(e.target.value)}
              placeholder="Ex. contrastivo: Se {{achado}} → {{conduta}}, e NÃO {{distrator}} porque {{critério}}..."
              className="w-full rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1a73e8] focus:bg-white"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5f6368]">
              <span>
                Dica: use <strong>Molde contrastivo</strong> (Illness Script) ou
                selecione um termo para marcar como lacuna.
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    aplicarMoldeContrastivoNoTextarea(
                      createTextareaRef,
                      conteudo,
                      setConteudo,
                    )
                  }
                  className="rounded-md border border-dashed border-[#a8dab5] bg-[#e6f4ea] px-2.5 py-0.5 text-[11px] font-semibold text-[#137333] transition hover:bg-[#ceead6]"
                >
                  ⚡ Molde contrastivo
                </button>
                <button
                  type="button"
                  onClick={() =>
                    aplicarClozeNoTextarea(
                      createTextareaRef,
                      conteudo,
                      setConteudo,
                    )
                  }
                  className="rounded-md border border-dashed border-[#aecbfa] bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-semibold text-[#174ea6] transition hover:bg-[#d2e3fc]"
                >
                  {"{{ Marcar lacuna }}"}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <select
                value={grandeArea}
                onChange={(e) => setGrandeArea(e.target.value)}
                className="rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs text-[#202124]"
              >
                <option value="">Grande Área (opcional)</option>
                {AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>

              <select
                value={motivoErro}
                onChange={(e) => setMotivoErro(e.target.value)}
                className="rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs text-[#202124]"
              >
                {MOTIVOS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={idQuestao}
                onChange={(e) => setIdQuestao(e.target.value)}
                placeholder="ID questão (opcional)"
                className="w-40 rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-xs outline-none focus:border-[#1a73e8]"
              />
            </div>

            <button
              type="submit"
              disabled={pending}
              className="rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1557b0] disabled:opacity-50"
            >
              {pending ? "Salvando..." : "+ Salvar regra"}
            </button>
          </div>

          {feedback && (
            <p className="text-xs font-medium text-[#c5221f]">{feedback}</p>
          )}
        </form>
      )}

      {/* Busca e chips de filtro */}
      <section className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar nas suas regras de bolso..."
          className="min-w-[240px] flex-1 rounded-xl border border-[#dadce0] bg-white px-3.5 py-2 text-sm outline-none focus:border-[#1a73e8]"
        />

        <div className="flex flex-wrap gap-1.5">
          {["Todas", ...AREAS].map((area) => (
            <button
              key={area}
              type="button"
              onClick={() => setFiltroArea(area)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                filtroArea === area
                  ? "bg-[#e8f0fe] text-[#1a73e8]"
                  : "border border-[#dadce0] bg-white text-[#5f6368] hover:bg-[#f1f3f4]"
              }`}
            >
              {area}
            </button>
          ))}
        </div>
      </section>

      {/* Grid de Cards (Google Keep) */}
      {filtradas.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#dadce0] bg-white p-8 text-center text-sm text-[#5f6368]">
          {regrasIniciais.length === 0
            ? "Nenhuma regra de bolso cadastrada ainda. Crie sua primeira anotação acima."
            : "Nenhuma regra encontrada para esse filtro."}
        </section>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtradas.map((item) => {
            const isEditing = !revisaoAtiva && editingId === item.id;
            const motivoLabel = MOTIVOS.find(
              (m) => m.value === (item.motivo_erro ?? ""),
            )?.label;
            const parsed =
              parsedById.get(item.id) ?? parsearClozeRegra(item.conteudo);
            const isRevisada = revisaoAtiva && cardsRevisados.has(item.id);
            const isCardRevelado = cardsRevelados.has(item.id);

            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 transition ${
                  isRevisada
                    ? "border-[#a8dab5] bg-[#fafdfb]"
                    : "border-[#dadce0] bg-white hover:border-[#1a73e8]/50"
                }`}
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={editTitulo}
                      onChange={(e) => setEditTitulo(e.target.value)}
                      className="w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-sm font-medium outline-none focus:border-[#1a73e8]"
                    />
                    <div className="space-y-1">
                      <textarea
                        ref={editTextareaRef}
                        rows={4}
                        value={editConteudo}
                        onChange={(e) => setEditConteudo(e.target.value)}
                        className="w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-xs outline-none focus:border-[#1a73e8]"
                      />
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            aplicarMoldeContrastivoNoTextarea(
                              editTextareaRef,
                              editConteudo,
                              setEditConteudo,
                            )
                          }
                          className="rounded-md border border-dashed border-[#a8dab5] bg-[#e6f4ea] px-2 py-0.5 text-[10px] font-semibold text-[#137333] transition hover:bg-[#ceead6]"
                        >
                          ⚡ Molde contrastivo
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            aplicarClozeNoTextarea(
                              editTextareaRef,
                              editConteudo,
                              setEditConteudo,
                            )
                          }
                          className="rounded-md border border-dashed border-[#aecbfa] bg-[#e8f0fe] px-2 py-0.5 text-[10px] font-semibold text-[#174ea6] transition hover:bg-[#d2e3fc]"
                        >
                          {"{{ Marcar lacuna }}"}
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={editArea}
                        onChange={(e) => setEditArea(e.target.value)}
                        className="rounded-lg border border-[#dadce0] px-2 py-1 text-xs"
                      >
                        <option value="">Sem área</option>
                        {AREAS.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                      <select
                        value={editMotivo}
                        onChange={(e) => setEditMotivo(e.target.value)}
                        className="rounded-lg border border-[#dadce0] px-2 py-1 text-xs"
                      >
                        {MOTIVOS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-[#dadce0] px-3 py-1 text-xs text-[#5f6368]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => handleSalvarEdicao(item.id)}
                        className="rounded-lg bg-[#1a73e8] px-3 py-1 text-xs font-medium text-white"
                      >
                        Salvar
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.grande_area && (
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${GA_STYLE[item.grande_area] ?? ""}`}
                          >
                            {item.grande_area}
                          </span>
                        )}
                        {item.motivo_erro && motivoLabel && (
                          <span className="rounded-full bg-[#f1f3f4] px-2 py-0.5 text-[10px] font-medium text-[#5f6368]">
                            {motivoLabel}
                          </span>
                        )}
                        {parsed.totalLacunas > 0 && (
                          <span className="rounded-full bg-[#e8f0fe] px-2 py-0.5 text-[10px] font-semibold text-[#174ea6] tabular-nums">
                            {parsed.totalLacunas}{" "}
                            {parsed.totalLacunas === 1 ? "lacuna" : "lacunas"}
                          </span>
                        )}
                        {item.id_questao && (
                          <span className="text-[10px] text-[#5f6368] tabular-nums">
                            #{item.id_questao}
                          </span>
                        )}
                      </div>

                      <h2 className="mt-2.5 text-sm font-semibold text-[#202124]">
                        {item.titulo}
                      </h2>

                      {!revisaoAtiva ? (
                        <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#3c4043]">
                          {parsed.segmentos.map((seg, idx) =>
                            seg.tipo === "lacuna" ? (
                              <span
                                key={idx}
                                title="Lacuna de revisão ativa"
                                className="rounded bg-[#e8f0fe] px-1 font-semibold text-[#202124]"
                              >
                                {seg.valor}
                              </span>
                            ) : (
                              <span key={idx}>{seg.valor}</span>
                            ),
                          )}
                        </p>
                      ) : parsed.totalLacunas > 0 ? (
                        <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#3c4043]">
                          {parsed.segmentos.map((seg, idx) => {
                            if (seg.tipo === "texto") {
                              return <span key={idx}>{seg.valor}</span>;
                            }
                            const revelada = lacunasReveladas.has(
                              `${item.id}:${seg.indice}`,
                            );
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() =>
                                  toggleLacuna(item.id, seg.indice)
                                }
                                title={
                                  revelada
                                    ? "Clique para ocultar novamente"
                                    : "Clique para revelar esta lacuna"
                                }
                                className={`mx-0.5 inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold transition ${
                                  revelada
                                    ? "border-[#81c995] bg-[#e6f4ea] text-[#137333]"
                                    : "border-dashed border-[#8ab4f8] bg-[#e8f0fe] text-[#174ea6] hover:bg-[#d2e3fc]"
                                }`}
                              >
                                {revelada ? seg.valor : "•••"}
                              </button>
                            );
                          })}
                        </p>
                      ) : isCardRevelado ? (
                        <div className="mt-1.5 space-y-2">
                          <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#3c4043]">
                            {item.conteudo}
                          </p>
                          <button
                            type="button"
                            onClick={() => toggleCardRevelado(item.id)}
                            className="text-[11px] font-medium text-[#5f6368] hover:underline"
                          >
                            Ocultar regra
                          </button>
                        </div>
                      ) : (
                        <div className="mt-2.5 rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-3 text-center">
                          <p className="text-[11px] text-[#5f6368]">
                            Tente lembrar a regra mentalmente antes de abrir.
                          </p>
                          <button
                            type="button"
                            onClick={() => toggleCardRevelado(item.id)}
                            className="mt-2 rounded-lg border border-[#1a73e8] bg-white px-3 py-1 text-[11px] font-medium text-[#1a73e8] transition hover:bg-[#e8f0fe]"
                          >
                            Revelar regra
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#f1f3f4] pt-2.5 text-[11px] text-[#5f6368]">
                      <span className="tabular-nums">
                        {item.updated_at.slice(0, 10)}
                      </span>
                      {revisaoAtiva ? (
                        <button
                          type="button"
                          onClick={() => toggleCardRevisado(item.id)}
                          className={`font-medium hover:underline ${
                            isRevisada ? "text-[#137333]" : "text-[#1a73e8]"
                          }`}
                        >
                          {isRevisada ? "✓ Revisada" : "Marcar revisada"}
                        </button>
                      ) : (
                        <div className="flex gap-3">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            className="font-medium text-[#1a73e8] hover:underline"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => handleExcluir(item.id)}
                            className="font-medium text-[#c5221f] hover:underline"
                          >
                            Excluir
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
