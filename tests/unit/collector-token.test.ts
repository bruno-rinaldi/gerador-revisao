import { describe, expect, it } from "vitest";
import {
  extractBearerToken,
  generateCollectorToken,
  hashCollectorToken,
} from "@/lib/collector-token";

describe("collector-token (ADR-0005 — isolamento multi-usuário por token pessoal)", () => {
  it("gera tokens únicos no formato gr_<48 hex> com hash SHA-256 determinístico", () => {
    const t1 = generateCollectorToken();
    const t2 = generateCollectorToken();

    expect(t1).toMatch(/^gr_[a-f0-9]{48}$/);
    expect(t2).toMatch(/^gr_[a-f0-9]{48}$/);
    expect(t1).not.toBe(t2);

    const h1a = hashCollectorToken(t1);
    const h1b = hashCollectorToken(t1);
    expect(h1a).toMatch(/^[a-f0-9]{64}$/);
    expect(h1a).toBe(h1b);
    expect(h1a).not.toBe(hashCollectorToken(t2));
  });

  it("extrai Bearer token válido e rejeita headers ausentes ou malformados", () => {
    const valid = generateCollectorToken();
    expect(extractBearerToken(`Bearer ${valid}`)).toBe(valid);
    expect(extractBearerToken(`bearer ${valid}`)).toBe(valid);

    expect(extractBearerToken(null)).toBeNull();
    expect(extractBearerToken("")).toBeNull();
    expect(extractBearerToken("Basic abc123")).toBeNull();
    expect(extractBearerToken("Bearer curto")).toBeNull();
    expect(extractBearerToken("Bearer token_sem_prefixo_valido_1234567890")).toBeNull();
  });
});
