import { describe, expect, it } from "vitest";
import { alternarTema, normalizarTema, THEME_STORAGE_KEY } from "@/lib/theme";

describe("Preferência de tema claro/escuro", () => {
  it("normaliza valores salvos usando 'light' como padrão seguro", () => {
    expect(THEME_STORAGE_KEY).toBe("gr_theme");
    expect(normalizarTema("dark")).toBe("dark");
    expect(normalizarTema("light")).toBe("light");
    expect(normalizarTema(null)).toBe("light");
    expect(normalizarTema("invalido")).toBe("light");
  });

  it("alterna corretamente entre tema claro e escuro", () => {
    expect(alternarTema("light")).toBe("dark");
    expect(alternarTema("dark")).toBe("light");
  });
});
