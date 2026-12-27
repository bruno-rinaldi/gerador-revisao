"use client";

import { useState, useTransition } from "react";
import {
  confirmCatalogoAction,
  previewCatalogoAction,
} from "@/app/(workspace)/importar/actions";
import type { PreviewCatalogoAdminResult } from "@/lib/catalogo-service";

interface CatalogoTrilhaCardProps {
  isAdmin: boolean;
  ativosCount: number;
  inativosCount: number;
}

const GRANDE_AREA_BADGE: Record<string, string> = {
  "Clínica Médica": "bg-[#e8f0fe] text-[#174ea6] border-[#aecbfa]",
  Cirurgia: "bg-[#fce8e6] text-[#a50e0e] border-[#f6aea9]",
  "Ginecologia e Obstetrícia": "bg-[#fce4ec] text-[#ad1457] border-[#f48fb1]",
  Pediatria: "bg-[#e6f4ea] text-[#137333] border-[#a8dab5]",
  "Medicina Preventiva": "bg-[#fef7e0] text-[#b06000] border-[#fdd663]",
  Outros: "bg-[#f3e8fd] text-[#6a1b9a] border-[#d7aefb]",
};

export function CatalogoTrilhaCard({
  isAdmin,
  ativosCount,
  inativosCount,
}: CatalogoTrilhaCardProps) {
  const [fileName, setFileName] = useState<string | null>(null);
  const [rawContent, setRawContent] = useState("");
  const [preview, setPreview] = useState<PreviewCatalogoAdminResult | null>(
    null,
  );
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setPreview(null);
    setMessage(null);
    if (!file) {
      setFileName(null);
      setRawContent("");
      return;
    }
    const text = await file.text();
    setFileName(file.name);
    setRawContent(text);
  }

  function handlePreview() {
    if (!rawContent.trim()) return;
    setMessage(null);
    startTransition(async () => {
      const res = await previewCatalogoAction(rawContent);
      if (res.error) {
        setPreview(null);
        setMessage({ type: "err", text: res.error });
        return;
      }
      setPreview(res.preview ?? null);
    });
  }

  function handleConfirm() {
    if (!rawContent.trim()) return;
    setMessage(null);
    startTransition(async () => {
      const res = await confirmCatalogoAction(rawContent);
      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setPreview(null);
      setRawContent("");
      setFileName(null);
      setMessage({
        type: "ok",
        text: res.success ?? "Catálogo sincronizado com sucesso.",
      });
    });
  }

  return (
    <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-medium text-[#202124]">
              Catálogo Oficial da Trilha (Contrato SPEC-009)
            </h2>
            <span className="rounded-full bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-medium text-[#1a73e8]">
              Universal
            </span>
          </div>
          <p className="mt-1 text-sm text-[#5f6368]">
            Arquivo único que define os subtemas válidos para todos os usuários
            e serve de vocabulário controlado na classificação das provas CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[#e6f4ea] px-3 py-1 text-xs font-medium text-[#137333] tabular-nums">
            {ativosCount} ativos
          </span>
          {inativosCount > 0 && (
            <span className="rounded-full bg-[#f1f3f4] px-3 py-1 text-xs font-medium text-[#5f6368] tabular-nums">
              {inativosCount} preservados (inativos)
            </span>
          )}
        </div>
      </div>

      {/* Exportação oficial (disponível para todos usuários autenticados) */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <a
          href="/api/catalogo/export?format=csv"
          className="rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-3.5 py-2 text-xs font-medium text-[#202124] transition hover:bg-[#f1f3f4]"
        >
          Exportar Catálogo (.CSV)
        </a>
        <a
          href="/api/catalogo/export?format=json"
          className="rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-3.5 py-2 text-xs font-medium text-[#202124] transition hover:bg-[#f1f3f4]"
        >
          Exportar Catálogo (.JSON)
        </a>
        <span className="text-xs text-[#5f6368]">
          Use na classificação externa de provas (<code>SPEC-006</code>) para
          garantir match 100% exato por <code>codigo</code>.
        </span>
      </div>

      {/* Carga / sincronização do arquivo único (Somente Admin) */}
      {isAdmin && (
        <div className="mt-5 border-t border-[#dadce0] pt-5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium text-[#202124]">
              Atualizar Arquivo Único do Catálogo
            </h3>
            <span className="rounded-full bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-medium text-[#1a73e8]">
              Somente Admin
            </span>
          </div>
          <p className="mt-1 text-xs text-[#5f6368]">
            Termos separados por <code>+</code> em <code>subtema_principal</code>{" "}
            viram tarefas independentes; numerais finais em{" "}
            <code>tema_central</code> são removidos automaticamente; itens
            ausentes são marcados como <code>ativo = false</code> sem perder
            histórico.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="cursor-pointer rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-4 py-2 text-sm font-medium text-[#202124] transition hover:bg-[#f1f3f4]">
              Selecionar .csv ou .json
              <input
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {fileName && (
              <span className="text-sm text-[#202124]">{fileName}</span>
            )}
            <button
              type="button"
              disabled={!rawContent || pending}
              onClick={handlePreview}
              className="rounded-lg bg-[#1a73e8] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#1557b0] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Analisando..." : "Analisar prévia"}
            </button>
          </div>

          {message && (
            <div
              className={`mt-4 rounded-xl border p-3 text-sm ${
                message.type === "ok"
                  ? "border-[#1e8e3e]/30 bg-[#e6f4ea] text-[#137333]"
                  : "border-[#d93025]/30 bg-[#fce8e6] text-[#c5221f]"
              }`}
            >
              {message.text}
            </div>
          )}

          {preview && (
            <div className="mt-4 rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[#202124]">
                  Prévia SPEC-009 ({preview.format.toUpperCase()} ·{" "}
                  {preview.totalValidas} tarefas válidas)
                </p>
                <button
                  type="button"
                  disabled={pending || preview.totalValidas === 0}
                  onClick={handleConfirm}
                  className="rounded-lg bg-[#1e8e3e] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#137333] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {pending ? "Sincronizando..." : "Confirmar catálogo oficial"}
                </button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-[#e6f4ea] px-3 py-2.5 text-[#137333]">
                  <p className="text-[11px] font-medium opacity-80">Novos</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">
                    {preview.novos}
                  </p>
                </div>
                <div className="rounded-xl bg-[#e8f0fe] px-3 py-2.5 text-[#1967d2]">
                  <p className="text-[11px] font-medium opacity-80">
                    Atualizados
                  </p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">
                    {preview.atualizados}
                  </p>
                </div>
                <div className="rounded-xl bg-[#fef7e0] px-3 py-2.5 text-[#b06000]">
                  <p className="text-[11px] font-medium opacity-80">
                    Desativados (ativo=false)
                  </p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">
                    {preview.desativados}
                  </p>
                </div>
                <div className="rounded-xl border border-[#dadce0] bg-white px-3 py-2.5 text-[#5f6368]">
                  <p className="text-[11px] font-medium opacity-80">Inválidos</p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">
                    {preview.invalidos.length}
                  </p>
                </div>
              </div>

              {preview.amostra.length > 0 && (
                <div className="mt-4 overflow-x-auto rounded-lg border border-[#dadce0] bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#dadce0] bg-[#f8f9fa] text-[#5f6368]">
                      <tr>
                        <th className="px-3 py-2">Grande Área</th>
                        <th className="px-3 py-2">Subtema Principal (Título)</th>
                        <th className="px-3 py-2">Tema Central (Subtítulo)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#dadce0]">
                      {preview.amostra.map((row) => (
                        <tr key={row.codigo}>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${GRANDE_AREA_BADGE[row.grande_area] ?? ""}`}
                            >
                              {row.grande_area}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-medium text-[#202124]">
                            {row.subtema_principal}
                          </td>
                          <td className="px-3 py-2 text-[#5f6368]">
                            {row.tema_central}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {preview.invalidos.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-[#c5221f]">
                  {preview.invalidos.slice(0, 5).map((inv) => (
                    <li key={`${inv.line}-${inv.motivo}`}>
                      Linha {inv.line}: {inv.motivo}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
