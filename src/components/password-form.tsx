"use client";

import { useActionState } from "react";
import { updatePasswordAction, type ActionFeedback } from "@/app/auth/actions";

const initialState: ActionFeedback = {};

export function PasswordForm() {
  const [state, dispatch, pending] = useActionState(
    updatePasswordAction,
    initialState,
  );

  return (
    <form action={dispatch} className="space-y-4">
      <div>
        <label
          htmlFor="password"
          className="mb-1 block text-xs font-medium text-[#5f6368]"
        >
          Nova senha (mínimo 8 caracteres)
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="••••••••"
          className="w-full rounded-lg border border-[#dadce0] bg-white px-3.5 py-2.5 text-sm text-[#202124] outline-none transition focus:border-[#1a73e8] focus:ring-2 focus:ring-[#e8f0fe]"
        />
      </div>

      <div>
        <label
          htmlFor="confirmPassword"
          className="mb-1 block text-xs font-medium text-[#5f6368]"
        >
          Confirmar nova senha
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="••••••••"
          className="w-full rounded-lg border border-[#dadce0] bg-white px-3.5 py-2.5 text-sm text-[#202124] outline-none transition focus:border-[#1a73e8] focus:ring-2 focus:ring-[#e8f0fe]"
        />
      </div>

      {state.error && (
        <p className="rounded-lg bg-[#fce8e6] px-3 py-2 text-xs text-[#d93025]">
          {state.error}
        </p>
      )}

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-[#1a73e8] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#1557b0] disabled:opacity-60"
        >
          {pending ? "Salvando..." : "Salvar senha"}
        </button>
      </div>
    </form>
  );
}
