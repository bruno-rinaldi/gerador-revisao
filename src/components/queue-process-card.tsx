"use client";

import { useActionState } from "react";
import {
  processMyQueueAction,
  type ProcessQueueActionState,
} from "@/app/(workspace)/importar/actions";
import type { ResumoFilaUsuario } from "@/lib/fila-ingestao-service";

const initialState: ProcessQueueActionState = {};

export function QueueProcessCard({ resumo }: { resumo: ResumoFilaUsuario }) {
  const [state, dispatch, pending] = useActionState(
    processMyQueueAction,
    initialState,
  );

  const pendentesAtual = state.summary ? 0 : resumo.lotesPendentes;
  const itensAtual = state.summary ? 0 : resumo.itensPendentes;

  return (
    <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-medium text-[#202124]">
              Fila de Respostas Recebidas
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                pendentesAtual > 0
                  ? "bg-[#fef7e0] text-[#b06000]"
                  : "bg-[#e6f4ea] text-[#1e8e3e]"
              }`}
            >
              {pendentesAtual > 0
                ? `${pendentesAtual} lote(s) · ${itensAtual} questão(ões) pendente(s)`
                : "Automático ativo · Em dia"}
            </span>
          </div>
          <p className="text-sm text-[#5f6368]">
            As respostas enviadas pela extensão são processadas automaticamente
            em segundos (com varredura diária de segurança). Use o botão ao lado
            apenas se quiser forçar a consolidação de pendências agora.
          </p>
          {resumo.ultimoProcessadoEm && (
            <p className="text-xs text-[#5f6368]">
              Último processamento:{" "}
              {new Date(resumo.ultimoProcessadoEm).toLocaleString("pt-BR")}
            </p>
          )}
        </div>

        <form action={dispatch}>
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-[#1a73e8] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#1557b0] disabled:opacity-60"
          >
            {pending
              ? "Processando fila..."
              : pendentesAtual > 0
                ? `Processar pendências (${itensAtual})`
                : "Verificar fila agora"}
          </button>
        </form>
      </div>

      {state.error && (
        <p className="mt-4 rounded-lg bg-[#fce8e6] px-3 py-2 text-xs text-[#d93025]">
          {state.error}
        </p>
      )}

      {state.success && (
        <p className="mt-4 rounded-lg bg-[#e6f4ea] px-3 py-2 text-xs text-[#1e8e3e]">
          {state.success}
        </p>
      )}

      {resumo.lotesComErro > 0 && !state.error && (
        <p className="mt-3 rounded-lg bg-[#fef7e0] px-3 py-2 text-xs text-[#b06000]">
          Há {resumo.lotesComErro} lote(s) anterior(es) com erro de leitura na
          sua fila.
        </p>
      )}
    </section>
  );
}
