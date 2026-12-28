"use client";

import { useState } from "react";
import type { FormatoBackupPessoal } from "@/lib/user-backup";

interface UserBackupCardProps {
  totalRespostas: number;
  totalRegras: number;
  totalSimulados: number;
  totalPomodoro: number;
}

export function UserBackupCard({
  totalRespostas,
  totalRegras,
  totalSimulados,
  totalPomodoro,
}: UserBackupCardProps) {
  const [downloading, setDownloading] = useState<FormatoBackupPessoal | null>(
    null,
  );
  const [feedback, setFeedback] = useState<{
    tipo: "ok" | "erro";
    texto: string;
  } | null>(null);

  async function handleDownload(formato: FormatoBackupPessoal) {
    setFeedback(null);
    setDownloading(formato);
    try {
      const res = await fetch(`/api/meu-backup?formato=${formato}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || `Falha no download (HTTP ${res.status}).`);
      }

      const disp = res.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(disp);
      const fileName =
        match?.[1] ??
        (formato === "json"
          ? "meu_backup.json"
          : formato === "csv_respostas"
            ? "minhas_respostas.csv"
            : "minhas_regras_bolso.csv");

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setFeedback({
        tipo: "ok",
        texto: `Backup baixado com sucesso: ${fileName}`,
      });
    } catch (err) {
      setFeedback({
        tipo: "erro",
        texto:
          err instanceof Error
            ? err.message
            : "Erro ao baixar seu backup pessoal.",
      });
    } finally {
      setDownloading(null);
    }
  }

  return (
    <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#202124]">
            Meu Backup Pessoal
          </h2>
          <p className="mt-1 text-xs text-[#5f6368]">
            Baixe uma cópia completa dos seus próprios dados de estudo a
            qualquer momento (isolado na sua conta por RLS, compatível com Excel
            em UTF-8).
          </p>
        </div>
        <span className="rounded-full border border-[#aecbfa] bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-semibold text-[#174ea6]">
          Somente seus dados
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-xs text-[#3c4043] tabular-nums">
        <span className="rounded-full border border-[#dadce0] bg-[#f8f9fa] px-3 py-1">
          <strong className="text-[#202124]">{totalRespostas}</strong>{" "}
          respostas
        </span>
        <span className="rounded-full border border-[#dadce0] bg-[#f8f9fa] px-3 py-1">
          <strong className="text-[#202124]">{totalRegras}</strong> regras de
          bolso
        </span>
        <span className="rounded-full border border-[#dadce0] bg-[#f8f9fa] px-3 py-1">
          <strong className="text-[#202124]">{totalSimulados}</strong> simulados
        </span>
        <span className="rounded-full border border-[#dadce0] bg-[#f8f9fa] px-3 py-1">
          <strong className="text-[#202124]">{totalPomodoro}</strong> ciclos
          Pomodoro
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2.5">
        <button
          type="button"
          disabled={downloading !== null}
          onClick={() => handleDownload("json")}
          className="rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1557b0] disabled:opacity-50"
        >
          {downloading === "json"
            ? "Gerando JSON..."
            : "⬇ Baixar Backup Completo (.JSON)"}
        </button>

        <button
          type="button"
          disabled={downloading !== null}
          onClick={() => handleDownload("csv_respostas")}
          className="rounded-lg border border-[#dadce0] bg-white px-3.5 py-2 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4] disabled:opacity-50"
        >
          {downloading === "csv_respostas"
            ? "Gerando CSV..."
            : "⬇ Exportar Respostas (.CSV)"}
        </button>

        <button
          type="button"
          disabled={downloading !== null}
          onClick={() => handleDownload("csv_regras")}
          className="rounded-lg border border-[#dadce0] bg-white px-3.5 py-2 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4] disabled:opacity-50"
        >
          {downloading === "csv_regras"
            ? "Gerando CSV..."
            : "⬇ Exportar Regras de Bolso (.CSV)"}
        </button>
      </div>

      <p className="mt-3 text-[11px] text-[#5f6368]">
        O arquivo <code>.JSON</code> reúne respostas, regras de bolso,
        simulados, histórico do Pomodoro e configurações da sua agenda (com
        checksum SHA-256 e sem tokens). Os <code>.CSV</code> incluem BOM UTF-8
        para abrir direto no Excel.
      </p>

      {feedback && (
        <div
          className={`mt-3 rounded-xl border p-2.5 text-xs font-medium ${
            feedback.tipo === "ok"
              ? "border-[#a8dab5] bg-[#e6f4ea] text-[#137333]"
              : "border-[#f6aea9] bg-[#fce8e6] text-[#c5221f]"
          }`}
        >
          {feedback.texto}
        </div>
      )}
    </section>
  );
}
