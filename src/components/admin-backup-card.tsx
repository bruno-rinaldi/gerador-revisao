"use client";

import { useState } from "react";
import { getHojeIso } from "@/lib/date-br";

type BackupScope = "completo" | "compartilhado";

interface BackupFeedback {
  tipo: "sucesso" | "erro";
  texto: string;
  detalhe?: string;
}

export function AdminBackupCard() {
  const [loadingScope, setLoadingScope] = useState<BackupScope | null>(null);
  const [feedback, setFeedback] = useState<BackupFeedback | null>(null);

  async function handleDownload(scope: BackupScope) {
    setFeedback(null);
    setLoadingScope(scope);

    try {
      const response = await fetch(`/api/admin/backup?scope=${scope}`, {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        let msg = `Falha ao gerar backup (HTTP ${response.status}).`;
        try {
          const data = (await response.json()) as { error?: string };
          if (data.error) msg = data.error;
        } catch {
          // resposta não-JSON
        }
        setFeedback({ tipo: "erro", texto: msg });
        return;
      }

      const blob = await response.blob();
      const fileName =
        response.headers.get("X-Backup-FileName") ??
        `${getHojeIso()}_backup_gerador_revisao.json.gz`;
      const sha256 = response.headers.get("X-Backup-Sha256") ?? "";
      const totalRows = response.headers.get("X-Backup-Total-Rows") ?? "";

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      const kb = (blob.size / 1024).toFixed(1);
      setFeedback({
        tipo: "sucesso",
        texto: `Backup salvo localmente: ${fileName} (${kb} KB compactado)`,
        detalhe: [
          totalRows ? `${totalRows} registros exportados` : null,
          sha256 ? `SHA-256: ${sha256.slice(0, 16)}…` : null,
        ]
          .filter(Boolean)
          .join(" · "),
      });
    } catch {
      setFeedback({
        tipo: "erro",
        texto:
          "Erro de rede ao baixar o backup. Se a base estiver muito grande, use o comando local `npm run admin:backup` no terminal.",
      });
    } finally {
      setLoadingScope(null);
    }
  }

  const busy = loadingScope !== null;

  return (
    <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-base font-medium text-[#202124]">
            Backup da Base de Dados (schema <code>gerador_revisao</code>)
          </h2>
          <p className="mt-1 text-sm text-[#5f6368]">
            Gera um snapshot íntegro (com checksum <strong>SHA-256</strong> e
            compactação <code>.json.gz</code> para respeitar os limites da
            Vercel e do Supabase) diretamente para o seu computador. O campo{" "}
            <code>collector_token_hash</code> é omitido por segurança.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDownload("completo")}
            className="rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1557b0] disabled:opacity-50"
          >
            {loadingScope === "completo"
              ? "Gerando backup completo..."
              : "Baixar backup completo (.json.gz)"}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => handleDownload("compartilhado")}
            className="rounded-lg border border-[#dadce0] bg-white px-3.5 py-2 text-xs font-medium text-[#3c4043] transition hover:bg-[#f1f3f4] disabled:opacity-50"
          >
            {loadingScope === "compartilhado"
              ? "Gerando..."
              : "Somente base compartilhada"}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`mt-4 rounded-xl border p-3 text-xs ${
            feedback.tipo === "sucesso"
              ? "border-[#1e8e3e]/30 bg-[#e6f4ea] text-[#137333]"
              : "border-[#d93025]/30 bg-[#fce8e6] text-[#c5221f]"
          }`}
        >
          <p className="font-medium">{feedback.texto}</p>
          {feedback.detalhe && (
            <p className="mt-0.5 opacity-90">{feedback.detalhe}</p>
          )}
        </div>
      )}

      <div className="mt-4 rounded-xl border border-[#dadce0] bg-[#f8f9fa] px-3.5 py-2.5 text-xs text-[#5f6368]">
        <strong className="text-[#202124]">Dica (sem limite da Vercel):</strong>{" "}
        você também pode gerar o backup direto do console local para a pasta{" "}
        <code>backups/</code> (ignorada no Git) rodando{" "}
        <code className="rounded bg-white px-1.5 py-0.5 text-[#202124]">
          npm run admin:backup
        </code>{" "}
        (ou{" "}
        <code className="rounded bg-white px-1.5 py-0.5 text-[#202124]">
          npm run admin:backup -- --gzip
        </code>
        ). Nunca versionar arquivos de backup no Git.
      </div>
    </section>
  );
}
