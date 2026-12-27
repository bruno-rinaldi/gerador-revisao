"use client";

import { useEffect, useState } from "react";
import {
  alternarTema,
  normalizarTema,
  THEME_STORAGE_KEY,
  type ThemeMode,
} from "@/lib/theme";

export function ThemeToggle() {
  const [theme, setTheme] = useState<ThemeMode>("light");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      const resolved = normalizarTema(saved);
      setTheme(resolved);
      document.documentElement.classList.toggle("dark", resolved === "dark");
      document.documentElement.style.colorScheme = resolved;
    } catch {
      // ignora indisponibilidade de storage
    }
  }, []);

  function handleToggle() {
    const next = alternarTema(theme);
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    document.documentElement.style.colorScheme = next;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignora indisponibilidade de storage
    }
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={
        theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"
      }
      title={
        theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"
      }
      className="inline-flex items-center gap-1.5 rounded-lg border border-[#dadce0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5f6368] transition hover:bg-[#f1f3f4] hover:text-[#202124]"
    >
      <span aria-hidden="true">{theme === "dark" ? "☀" : "🌙"}</span>
      <span className="hidden sm:inline">
        {theme === "dark" ? "Claro" : "Escuro"}
      </span>
    </button>
  );
}
