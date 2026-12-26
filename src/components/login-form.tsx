"use client";

import { useActionState, useState } from "react";
import {
  loginAction,
  requestPasswordResetAction,
  type ActionFeedback,
} from "@/app/auth/actions";

const initialState: ActionFeedback = {};

interface LoginFormProps {
  initialError?: string;
}

export function LoginForm({ initialError }: LoginFormProps) {
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [loginState, loginDispatch, loginPending] = useActionState(
    loginAction,
    initialState,
  );
  const [resetState, resetDispatch, resetPending] = useActionState(
    requestPasswordResetAction,
    initialState,
  );

  if (mode === "reset") {
    return (
      <form action={resetDispatch} className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-medium text-[#202124]">
            Redefinir senha
          </h2>
          <p className="text-sm text-[#5f6368]">
            Informe seu e-mail cadastrado para receber o link de redefinição.
          </p>
        </div>

        <div>
          <label
            htmlFor="reset-email"
            className="mb-1 block text-xs font-medium text-[#5f6368]"
          >
            E-mail
          </label>
          <input
            id="reset-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="voce@exemplo.com"
            className="w-full rounded-lg border border-[#dadce0] bg-white px-3.5 py-2.5 text-sm text-[#202124] outline-none transition focus:border-[#1a73e8] focus:ring-2 focus:ring-[#e8f0fe]"
          />
        </div>

        {resetState.error && (
          <p className="rounded-lg bg-[#fce8e6] px-3 py-2 text-xs text-[#d93025]">
            {resetState.error}
          </p>
        )}

        {resetState.success && (
          <p className="rounded-lg bg-[#e6f4ea] px-3 py-2 text-xs text-[#1e8e3e]">
            {resetState.success}
          </p>
        )}

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => setMode("login")}
            className="text-sm font-medium text-[#1a73e8] hover:underline"
          >
            Voltar ao login
          </button>
          <button
            type="submit"
            disabled={resetPending}
            className="rounded-lg bg-[#1a73e8] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#1557b0] disabled:opacity-60"
          >
            {resetPending ? "Enviando..." : "Enviar link"}
          </button>
        </div>
      </form>
    );
  }

  const errorMsg = loginState.error || initialError;

  return (
    <form action={loginDispatch} className="space-y-4">
      <div>
        <label
          htmlFor="email"
          className="mb-1 block text-xs font-medium text-[#5f6368]"
        >
          E-mail
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="voce@exemplo.com"
          className="w-full rounded-lg border border-[#dadce0] bg-white px-3.5 py-2.5 text-sm text-[#202124] outline-none transition focus:border-[#1a73e8] focus:ring-2 focus:ring-[#e8f0fe]"
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="mb-1 block text-xs font-medium text-[#5f6368]"
        >
          Senha
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="••••••••"
          className="w-full rounded-lg border border-[#dadce0] bg-white px-3.5 py-2.5 text-sm text-[#202124] outline-none transition focus:border-[#1a73e8] focus:ring-2 focus:ring-[#e8f0fe]"
        />
      </div>

      {errorMsg && (
        <p className="rounded-lg bg-[#fce8e6] px-3 py-2 text-xs text-[#d93025]">
          {errorMsg}
        </p>
      )}

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={() => setMode("reset")}
          className="text-sm font-medium text-[#1a73e8] hover:underline"
        >
          Esqueci minha senha
        </button>
        <button
          type="submit"
          disabled={loginPending}
          className="rounded-lg bg-[#1a73e8] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#1557b0] disabled:opacity-60"
        >
          {loginPending ? "Entrando..." : "Entrar"}
        </button>
      </div>
    </form>
  );
}
