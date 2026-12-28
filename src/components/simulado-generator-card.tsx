"use client";

import { useState } from "react";
import { getHojeIso } from "@/lib/date-br";
import type {
  ModoGeracaoSimulado,
  ResultadoSimuladoGerado,
} from "@/lib/simulado-generator";

export function SimuladoGeneratorCard() {
  const [modo, setModo] = useState<ModoGeracaoSimulado>("balizamento");
  const [quantidade, setQuantidade] = useState<number>(100);
  const [apenasIneditas, setApenasIneditas] = useState<boolean>(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoSimuladoGerado | null>(
    null,
  );
  const [copiado, setCopiado] = useState(false);

  async function handleGerar() {
    setErro(null);
    setCopiado(false);
    setLoading(true);
    try {
      const res = await fetch("/api/simulados/gerar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modo, quantidade, apenasIneditas }),
      });
      const data = (await res.json()) as ResultadoSimuladoGerado & {
        error?: string;
      };
      if (!res.ok) {
        setErro(data.error ?? "Não foi possível gerar o simulado agora.");
        return;
      }
      setResultado(data);
    } catch {
      setErro("Erro de rede ao gerar simulado.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCopiarIds() {
    if (!resultado || resultado.idsQuestoes.length === 0) return;
    await navigator.clipboard.writeText(resultado.idsQuestoes.join(", "));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  }

  function handleBaixarTxt() {
    if (!resultado || resultado.idsQuestoes.length === 0) return;
    const hoje = getHojeIso();
    const nome = `${hoje}_simulado_${resultado.modo}_${resultado.idsQuestoes.length}q.txt`;
    const linhas = [
      `Simulado ${resultado.modo === "balizamento" ? "de Balizamento (Geral)" : "Bimestral (Conteúdo Estudado)"}`,
      `Data: ${hoje}`,
      `Total: ${resultado.idsQuestoes.length} questões (${resultado.qtdIneditas} inéditas, ${resultado.qtdRevisao} revisões)`,
      "",
      "Distribuição por Banca:",
      ...resultado.distribuicaoBancas.map((b) => `- ${b.banca}: ${b.quantidade}q`),
      "",
      "Distribuição por Grande Área:",
      ...resultado.distribuicaoAreas.map(
        (a) => `- ${a.grandeArea}: ${a.quantidade}q`,
      ),
      "",
      "IDs das questões (prontos para colar no Banco de Questões):",
      resultado.idsQuestoes.join(", "),
      "",
    ];
    const blob = new Blob([linhas.join("\n")], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section
      id="gerador-simulado"
      className="rounded-2xl border border-[#dadce0] bg-white p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium text-[#202124]">
            Gerador de Simulados (IDs Prontos para o Banco de Questões)
          </h2>
          <p className="mt-0.5 text-xs text-[#5f6368]">
            Sugere questões reais da base compartilhada ponderadas pela ordem de
            preferência das suas <strong>Provas-Alvo</strong> (em{" "}
            <code>/agenda</code>), ignorando anuladas e priorizando inéditas.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex overflow-hidden rounded-full border border-[#dadce0] bg-[#f8f9fa]">
          <button
            type="button"
            onClick={() => setModo("balizamento")}
            className={`px-3.5 py-1.5 text-xs font-medium transition ${
              modo === "balizamento"
                ? "bg-[#f3e8fd] text-[#6a1b9a]"
                : "text-[#5f6368] hover:text-[#202124]"
            }`}
          >
            Balizamento (Geral · Bancas-alvo)
          </button>
          <button
            type="button"
            onClick={() => setModo("bimestral")}
            className={`px-3.5 py-1.5 text-xs font-medium transition ${
              modo === "bimestral"
                ? "bg-[#f3e8fd] text-[#6a1b9a]"
                : "text-[#5f6368] hover:text-[#202124]"
            }`}
          >
            Bimestral (Só conteúdo já estudado)
          </button>
        </div>

        <label className="flex items-center gap-1.5 text-xs text-[#5f6368]">
          <span>Questões:</span>
          <select
            aria-label="Quantidade de questões do simulado"
            value={quantidade}
            onChange={(e) => setQuantidade(Number(e.target.value))}
            className="rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#202124]"
          >
            <option value={50}>50 q</option>
            <option value={75}>75 q</option>
            <option value={100}>100 q</option>
            <option value={120}>120 q</option>
          </select>
        </label>

        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[#5f6368]">
          <input
            type="checkbox"
            checked={apenasIneditas}
            onChange={(e) => setApenasIneditas(e.target.checked)}
            className="rounded border-[#dadce0]"
          />
          <span>Somente inéditas</span>
        </label>

        <button
          type="button"
          disabled={loading}
          onClick={handleGerar}
          className="rounded-lg bg-[#6a1b9a] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#581582] disabled:opacity-50"
        >
          {loading ? "Montando simulado..." : "Gerar Lista de Questões"}
        </button>
      </div>

      {erro && (
        <div className="mt-3 rounded-xl border border-[#d93025]/30 bg-[#fce8e6] p-3 text-xs text-[#c5221f]">
          {erro}
        </div>
      )}

      {resultado && (
        <div className="mt-4 space-y-3 rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#3c4043] tabular-nums">
              <strong className="text-sm text-[#202124]">
                {resultado.idsQuestoes.length} questões selecionadas
              </strong>{" "}
              · {resultado.qtdIneditas} inéditas · {resultado.qtdRevisao}{" "}
              revisões{" "}
              {resultado.modo === "bimestral" && (
                <span>
                  · {resultado.totalSubtemasEstudados} subtema(s) já estudados
                </span>
              )}
            </div>

            {resultado.idsQuestoes.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCopiarIds}
                  className="rounded-lg bg-[#1a73e8] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#1557b0]"
                >
                  {copiado
                    ? "✓ IDs copiados!"
                    : `Copiar IDs (${resultado.idsQuestoes.length})`}
                </button>
                <button
                  type="button"
                  onClick={handleBaixarTxt}
                  className="rounded-lg border border-[#dadce0] bg-white px-3 py-1.5 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4]"
                >
                  Baixar .TXT
                </button>
              </div>
            )}
          </div>

          {resultado.aviso && (
            <p className="rounded-lg border border-[#f9ab00]/40 bg-[#fef7e0] px-3 py-2 text-xs text-[#b06000]">
              {resultado.aviso}
            </p>
          )}

          {resultado.idsQuestoes.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-[#dadce0] bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5f6368]">
                  Por Banca (Ordem de Preferência)
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {resultado.distribuicaoBancas.map((b) => (
                    <span
                      key={b.banca}
                      className="rounded-full bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-medium text-[#174ea6] tabular-nums"
                    >
                      {b.banca}: {b.quantidade}q
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-[#dadce0] bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5f6368]">
                  Por Grande Área
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {resultado.distribuicaoAreas.map((a) => (
                    <span
                      key={a.grandeArea}
                      className="rounded-full bg-[#f1f3f4] px-2.5 py-0.5 text-[11px] font-medium text-[#3c4043] tabular-nums"
                    >
                      {a.grandeArea}: {a.quantidade}q
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
