import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { getAdminEnv, getServerEnv } from "@/lib/env";

function listSourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe("env (server-only Supabase guard — ADR-0004)", () => {
  it("valida e retorna as variáveis de servidor quando preenchidas", () => {
    const env = getServerEnv({
      SUPABASE_URL: "https://exemplo.supabase.co",
      SUPABASE_ANON_KEY: "anon-key-valida",
      APP_URL: "https://app.vercel.app/",
    });

    expect(env).toEqual({
      supabaseUrl: "https://exemplo.supabase.co",
      supabaseAnonKey: "anon-key-valida",
      appUrl: "https://app.vercel.app",
    });
  });

  it("falha com erro claro quando SUPABASE_URL está ausente ou inválida", () => {
    expect(() =>
      getServerEnv({
        SUPABASE_URL: "nao-e-url",
        SUPABASE_ANON_KEY: "anon-key",
        APP_URL: "http://localhost:3000",
      }),
    ).toThrow(/SUPABASE_URL/i);
  });

  it("exige SUPABASE_SERVICE_ROLE_KEY em getAdminEnv", () => {
    expect(() =>
      getAdminEnv({
        SUPABASE_URL: "https://exemplo.supabase.co",
        SUPABASE_ANON_KEY: "anon-key",
        APP_URL: "http://localhost:3000",
      }),
    ).toThrow(/SUPABASE_SERVICE_ROLE_KEY/i);
  });

  it("garante que nenhum arquivo em src/ referencia NEXT_PUBLIC_SUPABASE", () => {
    const srcDir = path.resolve(process.cwd(), "src");
    const files = listSourceFiles(srcDir);

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      expect(content, `Proibido NEXT_PUBLIC_SUPABASE em ${file}`).not.toMatch(
        /NEXT_PUBLIC_SUPABASE/,
      );
    }
  });
});
