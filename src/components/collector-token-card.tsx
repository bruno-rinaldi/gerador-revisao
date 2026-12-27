"use client";

import { useActionState, useState } from "react";
import {
  generateCollectorTokenAction,
  revokeCollectorTokenAction,
  type CollectorTokenActionState,
} from "@/app/(workspace)/importar/actions";

interface CollectorTokenCardProps {
  endpointUrl: string;
  hasActiveToken: boolean;
  updatedAt: string | null;
}

const initialState: CollectorTokenActionState = {};

export function CollectorTokenCard({
  endpointUrl,
  hasActiveToken,
  updatedAt,
}: CollectorTokenCardProps) {
  const [genState, genDispatch, genPending] = useActionState(
    generateCollectorTokenAction,
    initialState,
  );
  const [revState, revDispatch, revPending] = useActionState(
    revokeCollectorTokenAction,
    initialState,
  );
  const [copiedField, setCopiedField] = useState<"url" | "token" | null>(null);

  function copyText(text: string, field: "url" | "token") {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    });
  }

  const tokenAtivo =
    Boolean(genState.plainToken) ||
    (hasActiveToken && !revState.success);

  return (
    <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-medium text-[#202124]">
            Conectar Coletor Tampermonkey (Envio Automático)
          </h2>
          <p className="mt-1 text-sm text-[#5f6368]">
            Use sua URL e Token Pessoal na janela <strong>⚙ Config</strong> do
            botão <strong>MT</strong>. Você pode usar o mesmo token em vários
            dispositivos — seus dados ficam sempre isolados na sua conta.
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            tokenAtivo
              ? "bg-[#e6f4ea] text-[#1e8e3e]"
              : "bg-[#f1f3f4] text-[#5f6368]"
          }`}
        >
          {tokenAtivo ? "Token ativo" : "Sem token ativo"}
        </span>
      </div>

      <div className="mt-4 space-y-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#5f6368]">
            Endpoint da API
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={endpointUrl}
              className="flex-1 rounded-lg border border-[#dadce0] bg-[#f8f9fa] px-3 py-2 font-mono text-xs text-[#202124]"
            />
            <button
              type="button"
              onClick={() => copyText(endpointUrl, "url")}
              className="rounded-lg border border-[#dadce0] px-3 py-2 text-xs font-medium text-[#202124] transition hover:bg-[#f1f3f4]"
            >
              {copiedField === "url" ? "Copiado!" : "Copiar URL"}
            </button>
          </div>
        </div>

        {genState.plainToken && (
          <div className="rounded-xl border border-[#1e8e3e]/30 bg-[#e6f4ea] p-4">
            <p className="text-xs font-medium text-[#1e8e3e]">
              {genState.success}
            </p>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                readOnly
                value={genState.plainToken}
                className="flex-1 rounded-lg border border-[#1e8e3e]/40 bg-white px-3 py-2 font-mono text-xs text-[#202124]"
              />
              <button
                type="button"
                onClick={() => copyText(genState.plainToken!, "token")}
                className="rounded-lg bg-[#1e8e3e] px-3.5 py-2 text-xs font-medium text-white transition hover:opacity-90"
              >
                {copiedField === "token" ? "Copiado!" : "Copiar Token"}
              </button>
            </div>
          </div>
        )}

        {(genState.error || revState.error) && (
          <p className="rounded-lg bg-[#fce8e6] px-3 py-2 text-xs text-[#d93025]">
            {genState.error || revState.error}
          </p>
        )}

        {revState.success && !genState.plainToken && (
          <p className="rounded-lg bg-[#fef7e0] px-3 py-2 text-xs text-[#b06000]">
            {revState.success}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <form action={genDispatch}>
            <button
              type="submit"
              disabled={genPending}
              className="rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1557b0] disabled:opacity-60"
            >
              {genPending
                ? "Gerando..."
                : tokenAtivo
                  ? "Renovar Token Pessoal"
                  : "Gerar Token Pessoal"}
            </button>
          </form>

          {tokenAtivo && (
            <form action={revDispatch}>
              <button
                type="submit"
                disabled={revPending}
                className="rounded-lg border border-[#d93025]/40 px-4 py-2 text-xs font-medium text-[#d93025] transition hover:bg-[#fce8e6] disabled:opacity-60"
              >
                {revPending ? "Revogando..." : "Revogar token"}
              </button>
            </form>
          )}

          {updatedAt && (
            <span className="text-xs text-[#5f6368]">
              Atualizado em {new Date(updatedAt).toLocaleString("pt-BR")}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
