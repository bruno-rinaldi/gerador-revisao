"use client";

import { useMemo, useState, useTransition } from "react";
import {
  atualizarRegraAction,
  criarRegraAction,
  excluirRegraAction,
} from "@/app/(workspace)/regras/actions";
import type { RegraBolsoItem } from "@/lib/regras-service";

const AREAS = [
  "Clínica Médica",
  "Cirurgia",
  "Ginecologia e Obstetrícia",
  "Pediatria",
  "Medicina Preventiva",
  "Outros",
] as const;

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
}: {
  regrasIniciais: RegraBolsoItem[];
}) {
  const [titulo, setTitulo] = useState("");
  const [conteudo, setConteudo] = useState("");
  const [grandeArea, setGrandeArea] = useState<string>("");
  const [motivoErro, setMotivoErro] = useState<string>("");
  const [idQuestao, setIdQuestao] = useState("");

  const [busca, setBusca] = useState("");
  const [filtroArea, setFiltroArea] = useState<string>("Todas");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitulo, setEditTitulo] = useState("");
  const [editConteudo, setEditConteudo] = useState("");
  const [editArea, setEditArea] = useState("");
  const [editMotivo, setEditMotivo] = useState("");

  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return regrasIniciais.filter((r) => {
      if (filtroArea !== "Todas" && r.grande_area !== filtroArea) return false;
      if (!q) return true;
      return (
        r.titulo.toLowerCase().includes(q) ||
        r.conteudo.toLowerCase().includes(q) ||
        (r.id_questao ?? "").toLowerCase().includes(q)
      );
    });
  }, [regrasIniciais, busca, filtroArea]);

  function handleCriar(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await criarRegraAction({
        titulo,
        conteudo,
        grande_area: grandeArea || null,
        motivo_erro: motivoErro || null,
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
        <span className="rounded-full border border-[#dadce0] bg-white px-3 py-1 text-xs font-medium text-[#5f6368] tabular-nums">
          {regrasIniciais.length} regra(s)
        </span>
      </div>

      {/* Criação rápida estilo Google Keep */}
      <form
        onSubmit={handleCriar}
        className="space-y-3 rounded-2xl border border-[#dadce0] bg-white p-5"
      >
        <input
          type="text"
          required
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder="Título da regra (ex.: Critério de indicação cirúrgica na diverticulite)..."
          className="w-full rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-3 py-2 text-sm font-medium text-[#202124] outline-none focus:border-[#1a73e8] focus:bg-white"
        />

        <textarea
          required
          rows={3}
          value={conteudo}
          onChange={(e) => setConteudo(e.target.value)}
          placeholder="Escreva a regra direta para revisar em 10 segundos antes da prova..."
          className="w-full rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-3 py-2 text-sm text-[#202124] outline-none focus:border-[#1a73e8] focus:bg-white"
        />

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
            const isEditing = editingId === item.id;
            const motivoLabel = MOTIVOS.find(
              (m) => m.value === (item.motivo_erro ?? ""),
            )?.label;

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-[#dadce0] bg-white p-5 transition hover:border-[#1a73e8]/50"
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={editTitulo}
                      onChange={(e) => setEditTitulo(e.target.value)}
                      className="w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-sm font-medium outline-none focus:border-[#1a73e8]"
                    />
                    <textarea
                      rows={4}
                      value={editConteudo}
                      onChange={(e) => setEditConteudo(e.target.value)}
                      className="w-full rounded-lg border border-[#dadce0] px-2.5 py-1.5 text-xs outline-none focus:border-[#1a73e8]"
                    />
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
                        {item.id_questao && (
                          <span className="text-[10px] text-[#5f6368] tabular-nums">
                            #{item.id_questao}
                          </span>
                        )}
                      </div>

                      <h2 className="mt-2.5 text-sm font-semibold text-[#202124]">
                        {item.titulo}
                      </h2>
                      <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#3c4043]">
                        {item.conteudo}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#f1f3f4] pt-2.5 text-[11px] text-[#5f6368]">
                      <span className="tabular-nums">
                        {item.updated_at.slice(0, 10)}
                      </span>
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
