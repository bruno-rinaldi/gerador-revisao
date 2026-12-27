import { describe, expect, it } from "vitest";
import {
  agregarResultadosFila,
  validarAutorizacaoCron,
  validarPayloadParaFila,
} from "@/lib/fila-ingestao-service";

describe("fila-ingestao-service (ADR-0005 — fila por usuário)", () => {
  it("valida envelope v1.0 e array legado contando totalItens", () => {
    const env = validarPayloadParaFila(
      JSON.stringify({
        schema_version: "1.0",
        source: "estrategia-med",
        items: [{ id_questao: "40001", data: "2026-12-26", acertou: true }],
      }),
    );
    expect(env.ok).toBe(true);
    if (env.ok) expect(env.totalItens).toBe(1);

    const legacy = validarPayloadParaFila(
      JSON.stringify([
        { id_questao: "40001", data: "2026-12-26", acertou: true },
        { id_questao: "40002", data: "2026-12-26", acertou: false },
      ]),
    );
    expect(legacy.ok).toBe(true);
    if (legacy.ok) expect(legacy.totalItens).toBe(2);
  });

  it("rejeita JSON malformado ou lista vazia antes de enfileirar", () => {
    expect(validarPayloadParaFila("{invalido").ok).toBe(false);
    expect(validarPayloadParaFila("[]").ok).toBe(false);
    expect(
      validarPayloadParaFila(JSON.stringify({ schema_version: "1.0", items: [] }))
        .ok,
    ).toBe(false);
  });

  it("agrega corretamente o consolidado de múltiplos lotes processados", () => {
    const resumo = agregarResultadosFila([
      {
        ok: true,
        novos: 5,
        atualizados: 1,
        ignorados: 2,
        bloqueados: 1,
        invalidos: 0,
      },
      {
        ok: true,
        novos: 3,
        atualizados: 2,
        ignorados: 0,
        bloqueados: 0,
        invalidos: 1,
      },
      { ok: false, erro: "Falha transitória" },
    ]);

    expect(resumo).toEqual({
      lotesProcessados: 2,
      lotesComErro: 1,
      novos: 8,
      atualizados: 3,
      ignorados: 2,
      bloqueados: 1,
      invalidos: 1,
    });
  });

  it("valida Authorization Bearer do Vercel Cron em tempo constante", () => {
    expect(validarAutorizacaoCron("Bearer segredo-cron-123", "segredo-cron-123")).toBe(
      true,
    );
    expect(validarAutorizacaoCron("Bearer errado", "segredo-cron-123")).toBe(
      false,
    );
    expect(validarAutorizacaoCron(null, "segredo-cron-123")).toBe(false);
    expect(validarAutorizacaoCron("Bearer segredo-cron-123", undefined)).toBe(
      false,
    );
  });
});
