"use client";

import { useState, useTransition } from "react";
import {
  confirmManualJsonAction,
  confirmProvasCsvAction,
  previewManualJsonAction,
  previewProvasCsvAction,
} from "@/app/(workspace)/importar/actions";
import type {
  ImportProvasCsvSummary,
  PreviewProvasCsvResult,
} from "@/lib/importar-provas-service";
import type { ImportRespostasSummary } from "@/lib/importar-respostas-service";

interface ManualImportCardsProps {
  isAdmin: boolean;
  totalRespostas: number;
  totalProvas: number;
}

export function ManualImportCards({
  isAdmin,
  totalRespostas,
  totalProvas,
}: ManualImportCardsProps) {
  // Estado JSON individual (SPEC-005)
  const [jsonFileName, setJsonFileName] = useState<string | null>(null);
  const [jsonContent, setJsonContent] = useState<string>("");
  const [jsonPreview, setJsonPreview] = useState<ImportRespostasSummary | null>(
    null,
  );
  const [jsonMessage, setJsonMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [jsonPending, startJsonTransition] = useTransition();

  // Estado CSV compartilhado de provas (SPEC-006 — somente Admin)
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [csvContent, setCsvContent] = useState<string>("");
  const [csvPreview, setCsvPreview] = useState<PreviewProvasCsvResult | null>(
    null,
  );
  const [csvResult, setCsvResult] = useState<ImportProvasCsvSummary | null>(
    null,
  );
  const [csvMessage, setCsvMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [csvPending, startCsvTransition] = useTransition();

  async function handleJsonFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setJsonPreview(null);
    setJsonMessage(null);
    if (!file) {
      setJsonFileName(null);
      setJsonContent("");
      return;
    }
    const text = await file.text();
    setJsonFileName(file.name);
    setJsonContent(text);
  }

  function handleJsonPreview() {
    if (!jsonContent.trim()) return;
    setJsonMessage(null);
    startJsonTransition(async () => {
      const res = await previewManualJsonAction(jsonContent);
      if (res.error) {
        setJsonPreview(null);
        setJsonMessage({ type: "err", text: res.error });
        return;
      }
      setJsonPreview(res.summary ?? null);
    });
  }

  function handleJsonConfirm() {
    if (!jsonContent.trim()) return;
    setJsonMessage(null);
    startJsonTransition(async () => {
      const res = await confirmManualJsonAction(jsonContent);
      if (res.error) {
        setJsonMessage({ type: "err", text: res.error });
        return;
      }
      setJsonPreview(null);
      setJsonContent("");
      setJsonFileName(null);
      setJsonMessage({
        type: "ok",
        text: res.success ?? "Respostas importadas com sucesso.",
      });
    });
  }

  async function handleCsvFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setCsvPreview(null);
    setCsvResult(null);
    setCsvMessage(null);
    if (!file) {
      setCsvFileName(null);
      setCsvContent("");
      return;
    }
    const text = await file.text();
    setCsvFileName(file.name);
    setCsvContent(text);
  }

  function handleCsvPreview() {
    if (!csvContent.trim()) return;
    setCsvMessage(null);
    setCsvResult(null);
    startCsvTransition(async () => {
      const res = await previewProvasCsvAction(csvContent);
      if (res.error) {
        setCsvPreview(null);
        setCsvMessage({ type: "err", text: res.error });
        return;
      }
      setCsvPreview(res.preview ?? null);
    });
  }

  function handleCsvConfirm() {
    if (!csvContent.trim()) return;
    setCsvMessage(null);
    startCsvTransition(async () => {
      const res = await confirmProvasCsvAction(csvContent);
      if (res.error) {
        setCsvMessage({ type: "err", text: res.error });
        return;
      }
      setCsvPreview(null);
      setCsvResult(res.summary ?? null);
      setCsvContent("");
      setCsvFileName(null);
      setCsvMessage({
        type: "ok",
        text: res.success ?? "Base de provas atualizada com sucesso.",
      });
    });
  }

  return (
    <div className="space-y-6">
      {/* 1. Upload manual JSON individual (SPEC-005) */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-[#202124]">
              Importar JSON de Respostas (Backup Manual)
            </h2>
            <p className="mt-1 text-sm text-[#5f6368]">
              Aceita formato canônico <code>SPEC-005 v1.0</code> e legado (array
              JSON). Idempotente — reimportar não duplica questões.
            </p>
          </div>
          <span className="rounded-full bg-[#f1f3f4] px-3 py-1 text-xs font-medium text-[#5f6368] tabular-nums">
            {totalRespostas} questões na sua base
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="cursor-pointer rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-4 py-2 text-sm font-medium text-[#202124] transition hover:bg-[#f1f3f4]">
            Selecionar .json
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleJsonFileChange}
              className="hidden"
            />
          </label>
          {jsonFileName && (
            <span className="text-sm text-[#202124]">{jsonFileName}</span>
          )}
          <button
            type="button"
            disabled={!jsonContent || jsonPending}
            onClick={handleJsonPreview}
            className="rounded-lg bg-[#1a73e8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1557b0] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {jsonPending ? "Analisando..." : "Analisar prévia"}
          </button>
        </div>

        {jsonMessage && (
          <div
            className={`mt-4 rounded-xl border p-3 text-sm ${
              jsonMessage.type === "ok"
                ? "border-[#1e8e3e]/30 bg-[#e6f4ea] text-[#137333]"
                : "border-[#d93025]/30 bg-[#fce8e6] text-[#c5221f]"
            }`}
          >
            {jsonMessage.text}
          </div>
        )}

        {jsonPreview && (
          <div className="mt-4 rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-[#202124]">
                Prévia da importação (contrato {jsonPreview.schemaVersion})
              </p>
              <button
                type="button"
                disabled={
                  jsonPending ||
                  (jsonPreview.novos === 0 && jsonPreview.atualizados === 0)
                }
                onClick={handleJsonConfirm}
                className="rounded-lg bg-[#1e8e3e] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#137333] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {jsonPending ? "Gravando..." : "Confirmar importação"}
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <MetricChip label="Novas" value={jsonPreview.novos} tone="green" />
              <MetricChip
                label="Atualizáveis"
                value={jsonPreview.atualizados}
                tone="blue"
              />
              <MetricChip
                label="Já existentes"
                value={jsonPreview.ignorados}
                tone="neutral"
              />
              <MetricChip
                label="Ignoradas (lista)"
                value={jsonPreview.bloqueados}
                tone="amber"
              />
              <MetricChip
                label="Inválidas"
                value={jsonPreview.invalidos.length}
                tone={jsonPreview.invalidos.length > 0 ? "red" : "neutral"}
              />
            </div>

            {jsonPreview.invalidos.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs text-[#c5221f]">
                {jsonPreview.invalidos.slice(0, 5).map((inv) => (
                  <li key={`${inv.index}-${inv.motivo}`}>
                    Item #{inv.index + 1}: {inv.motivo}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* 2. Upload CSV compartilhado de provas antigas (SPEC-006 — somente Admin) */}
      {isAdmin && (
        <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-medium text-[#202124]">
                  Importar CSV de Provas Antigas (Base Compartilhada)
                </h2>
                <span className="rounded-full bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-medium text-[#1a73e8]">
                  Somente Admin
                </span>
              </div>
              <p className="mt-1 text-sm text-[#5f6368]">
                Arquivo <code>.csv</code> gerado por <code>pdf-extractor/</code>{" "}
                e classificado (<code>SPEC-006</code>). Disponibilizado em
                leitura para todos os usuários.
              </p>
            </div>
            <span className="rounded-full bg-[#f1f3f4] px-3 py-1 text-xs font-medium text-[#5f6368] tabular-nums">
              {totalProvas} questões de provas na base
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="cursor-pointer rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-4 py-2 text-sm font-medium text-[#202124] transition hover:bg-[#f1f3f4]">
              Selecionar .csv
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileChange}
                className="hidden"
              />
            </label>
            {csvFileName && (
              <span className="text-sm text-[#202124]">{csvFileName}</span>
            )}
            <button
              type="button"
              disabled={!csvContent || csvPending}
              onClick={handleCsvPreview}
              className="rounded-lg bg-[#1a73e8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1557b0] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {csvPending ? "Analisando..." : "Analisar prévia"}
            </button>
          </div>

          {csvMessage && (
            <div
              className={`mt-4 rounded-xl border p-3 text-sm ${
                csvMessage.type === "ok"
                  ? "border-[#1e8e3e]/30 bg-[#e6f4ea] text-[#137333]"
                  : "border-[#d93025]/30 bg-[#fce8e6] text-[#c5221f]"
              }`}
            >
              {csvMessage.text}
            </div>
          )}

          {csvResult && (
            <div className="mt-3 text-xs text-[#5f6368] tabular-nums">
              Última gravação: {csvResult.novos} novas ·{" "}
              {csvResult.atualizaveis} atualizadas ·{" "}
              {csvResult.semClassificacao} sem classificação final.
            </div>
          )}

          {csvPreview && (
            <div className="mt-4 rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[#202124]">
                  Prévia CSV (delimitador <code>{csvPreview.delimiter}</code>)
                </p>
                <button
                  type="button"
                  disabled={csvPending || csvPreview.totalValidas === 0}
                  onClick={handleCsvConfirm}
                  className="rounded-lg bg-[#1e8e3e] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#137333] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {csvPending
                    ? "Gravando..."
                    : "Confirmar na base compartilhada"}
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <MetricChip
                  label="Novas"
                  value={csvPreview.novos}
                  tone="green"
                />
                <MetricChip
                  label="Atualizáveis"
                  value={csvPreview.atualizaveis}
                  tone="blue"
                />
                <MetricChip
                  label="Sem classificação"
                  value={csvPreview.semClassificacao}
                  tone="amber"
                />
                <MetricChip
                  label="Inválidas"
                  value={csvPreview.invalidos.length}
                  tone={csvPreview.invalidos.length > 0 ? "red" : "neutral"}
                />
              </div>

              {csvPreview.amostra.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-lg border border-[#dadce0] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#dadce0] bg-[#f8f9fa] text-[#5f6368]">
                      <tr>
                        <th className="px-3 py-2">Instituição</th>
                        <th className="px-3 py-2">Ano</th>
                        <th className="px-3 py-2">Q#</th>
                        <th className="px-3 py-2">Grande Área</th>
                        <th className="px-3 py-2">Subtema / Tema</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#dadce0]">
                      {csvPreview.amostra.map((row) => (
                        <tr
                          key={`${row.instituicao}-${row.ano}-${row.questao_num}`}
                        >
                          <td className="px-3 py-2 font-medium text-[#202124]">
                            {row.instituicao}
                          </td>
                          <td className="px-3 py-2 tabular-nums">{row.ano}</td>
                          <td className="px-3 py-2 tabular-nums">
                            {row.questao_num}
                          </td>
                          <td className="px-3 py-2 text-[#5f6368]">
                            {row.grande_area ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-[#5f6368]">
                            {row.subtema ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {csvPreview.invalidos.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-[#c5221f]">
                  {csvPreview.invalidos.slice(0, 5).map((inv) => (
                    <li key={`${inv.line}-${inv.motivo}`}>
                      Linha {inv.line}: {inv.motivo}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function MetricChip({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "green" | "blue" | "amber" | "red" | "neutral";
}) {
  const styles: Record<typeof tone, string> = {
    green: "bg-[#e6f4ea] text-[#137333]",
    blue: "bg-[#e8f0fe] text-[#1967d2]",
    amber: "bg-[#fef7e0] text-[#b06000]",
    red: "bg-[#fce8e6] text-[#c5221f]",
    neutral: "bg-white text-[#5f6368] border border-[#dadce0]",
  };

  return (
    <div className={`rounded-xl px-3 py-2.5 ${styles[tone]}`}>
      <p className="text-[11px] font-medium opacity-80">{label}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}
