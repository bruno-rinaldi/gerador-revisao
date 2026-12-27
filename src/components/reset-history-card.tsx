"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resetMyHistoryAction } from "@/app/(workspace)/importar/actions";

export function ResetHistoryCard({
  totalRespostas,
}: {
  totalRespostas: number;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await resetMyHistoryAction(confirmText);
      if (!res.ok) {
        setFeedback({
          ok: false,
          text: res.error ?? "Não foi possível resetar o histórico.",
        });
        return;
      }
      setConfirmText("");
      setAberto(false);
      setFeedback({
        ok: true,
        text: res.success ?? "Histórico resetado com sucesso.",
      });
      router.refresh();
    });
  }

  return (
    <section className="rounded-2xl border border-[#f6aea9] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-medium text-[#a50e0e]">
            Resetar Meu Histórico de Estudos
          </h2>
          <p className="mt-1 text-xs text-[#5f6368]">
            Apaga apenas os seus dados individuais de treino (respostas, fila,
            progresso de revisões, blocos concluídos e snapshots de evolução).
            Preserva provas compartilhadas, catálogo oficial, sua agenda, regras
            de bolso e token do coletor.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setAberto((v) => !v);
            setFeedback(null);
          }}
          className="rounded-lg border border-[#f6aea9] bg-[#fce8e6] px-3.5 py-2 text-xs font-medium text-[#c5221f] transition hover:bg-[#fad2cf]"
        >
          {aberto ? "Cancelar" : `Resetar histórico (${totalRespostas}q)`}
        </button>
      </div>

      {aberto && (
        <form
          onSubmit={handleReset}
          className="mt-4 rounded-xl border border-[#f6aea9] bg-[#fce8e6]/40 p-4"
        >
          <p className="text-xs font-medium text-[#a50e0e]">
            Ação irreversível para a sua conta. Digite{" "}
            <code className="rounded bg-white px-1.5 py-0.5 font-bold">
              RESETAR
            </code>{" "}
            para confirmar:
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Digite RESETAR"
              className="w-48 rounded-lg border border-[#dadce0] bg-white px-3 py-1.5 text-xs text-[#202124] outline-none focus:border-[#d93025]"
            />
            <button
              type="submit"
              disabled={pending || confirmText.trim().toUpperCase() !== "RESETAR"}
              className="rounded-lg bg-[#d93025] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#b31412] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Resetando..." : "Confirmar limpeza total"}
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <p
          className={`mt-3 rounded-xl px-3 py-2 text-xs ${
            feedback.ok
              ? "border border-[#a8dab5] bg-[#e6f4ea] text-[#137333]"
              : "border border-[#f6aea9] bg-[#fce8e6] text-[#c5221f]"
          }`}
        >
          {feedback.text}
        </p>
      )}
    </section>
  );
}
