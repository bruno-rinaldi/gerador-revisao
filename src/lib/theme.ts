export type ThemeMode = "light" | "dark";

export const THEME_STORAGE_KEY = "gr_theme";

export function normalizarTema(raw: string | null | undefined): ThemeMode {
  return raw === "dark" ? "dark" : "light";
}

export function alternarTema(atual: ThemeMode): ThemeMode {
  return atual === "dark" ? "light" : "dark";
}
