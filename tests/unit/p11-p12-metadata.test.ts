import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { config as middlewareConfig } from "@/middleware";

const ROOT = process.cwd();

describe("P11 + P12 — Identidade visual (Favicon, Thumbnails OG/E-mail) e remoção indicador Next/Vercel", () => {
  it("possui favicon SVG, apple-icon, opengraph-image, twitter-image e email-thumbnail.png válido", () => {
    expect(fs.existsSync(path.join(ROOT, "src/app/icon.svg"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "src/app/apple-icon.tsx"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "src/app/opengraph-image.tsx"))).toBe(
      true,
    );
    expect(fs.existsSync(path.join(ROOT, "src/app/twitter-image.tsx"))).toBe(
      true,
    );

    const emailThumbPath = path.join(ROOT, "public/email-thumbnail.png");
    expect(fs.existsSync(emailThumbPath)).toBe(true);
    const bytes = fs.readFileSync(emailThumbPath);
    // Assinatura PNG mágica (89 50 4E 47 0D 0A 1A 0A)
    expect(bytes.subarray(0, 4).toString("hex")).toBe("89504e47");
    expect(bytes.length).toBeGreaterThan(2000);
  });

  it("inclui o thumbnail específico de e-mail nos templates invite.html e recovery.html sem expor *.supabase.co", () => {
    for (const file of ["invite.html", "recovery.html"]) {
      const html = fs.readFileSync(
        path.join(ROOT, "supabase/templates", file),
        "utf8",
      );
      expect(html).toContain("{{ .SiteURL }}/email-thumbnail.png");
      expect(html).toContain("{{ .SiteURL }}/auth/confirm");
      expect(html).not.toContain("supabase.co");
    }
  });

  it("libera rotas de ícones e previews Open Graph no middleware sem redirecionar para /login", () => {
    const matcher = middlewareConfig.matcher[0];
    expect(matcher).toContain("opengraph-image");
    expect(matcher).toContain("twitter-image");
    expect(matcher).toContain("apple-icon");
    expect(matcher).toContain("icon");
  });

  it("desativa devIndicators no next.config.ts (P12)", () => {
    expect(nextConfig.devIndicators).toBe(false);
  });
});
