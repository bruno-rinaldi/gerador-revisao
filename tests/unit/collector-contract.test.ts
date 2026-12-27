import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { parseRespostasJson } from "@/lib/parsers/respostas-json";

const require = createRequire(import.meta.url);
const collectorPath = path.resolve(
  process.cwd(),
  "collector/medtracker-collector.user.js",
);

describe("collector/ contrato Tampermonkey v4.0.0 -> API Vercel (SPEC-005 / ADR-0005)", () => {
  it("não referencia 127.0.0.1 nem Supabase, restringe @connect e usa exclusivamente GM_xmlhttpRequest", () => {
    const src = fs.readFileSync(collectorPath, "utf8");
    expect(src).not.toMatch(/127\.0\.0\.1/);
    expect(src).not.toMatch(/supabase\.co/i);
    expect(src).not.toMatch(/@connect\s+\*/);
    expect(src).toMatch(/@connect\s+localhost/);
    expect(src).toMatch(/@connect\s+gerador-revisao\.vercel\.app/);
    expect(src).toMatch(/@grant\s+GM_xmlhttpRequest/);
    expect(src).toMatch(/@grant\s+GM_getValue/);
    expect(src).toMatch(/@grant\s+GM_setValue/);

    // Garante que a função de envio não faz fallback via window.fetch (proteção CSP)
    const envioBlock = src.slice(
      src.indexOf("function enviarLoteParaApp"),
      src.indexOf("function reenviarPendentes"),
    );
    expect(envioBlock).toContain("GM_xmlhttpRequest");
    expect(envioBlock).not.toMatch(/\bfetch\s*\(/);
  });

  it("isola a fila transitória de retry por prefixo do token (multi-usuário seguro)", () => {
    const collector = require(collectorPath) as {
      chaveFilaRetry: (token: string) => string;
    };

    const kA = collector.chaveFilaRetry("gr_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    const kB = collector.chaveFilaRetry("gr_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
    expect(kA).not.toBe(kB);
  });

  it("gera envelope v1.0 100% compatível com parseRespostasJson do App Web", () => {
    const collector = require(collectorPath) as {
      extrairTopicosInfo: (topics: unknown[]) => {
        grande_area: string;
        especialidade: string;
        tema_central: string;
        tema: string;
        tema_path: string | null;
        topicos: unknown[];
      };
      montarEnvelopeExportacao: (
        registros: unknown[],
        agora?: Date,
      ) => {
        schema_version: string;
        source: string;
        collector_version: string;
        exported_at: string;
        items: unknown[];
      };
    };

    const top = collector.extrairTopicosInfo([
      {
        id: "t1",
        name: "Depressão",
        path: "Outros [$$]Psiquiatria [$$]Transtornos do Humor[$$]Depressão",
        is_main_classification: true,
      },
    ]);

    expect(top.tema_path).toBe(
      "Outros[$$]Psiquiatria[$$]Transtornos do Humor[$$]Depressão",
    );

    const envelope = collector.montarEnvelopeExportacao(
      [
        {
          id_questao: "4000164433",
          caderno_id: "dea8a723-aecc-4044-a8de-cf14fe794717",
          caderno_nome: "Psiquiatria",
          data: "0-12-31",
          data_origem: "fallback_hoje",
          origem: "QUESTOES",
          ...top,
          ano_prova: 2022,
          acertou: true,
          dificuldade: "media",
          dificuldade_raw: "MEDIUM",
          motivo: "chute",
        },
      ],
      new Date("2026-12-26T18:00:00Z"),
    );

    expect(envelope.schema_version).toBe("1.0");
    expect(envelope.collector_version).toBe("4.0.1");

    const parsed = parseRespostasJson(JSON.stringify(envelope));
    expect(parsed.schemaVersion).toBe("1.0");
    expect(parsed.invalidos).toHaveLength(0);
    expect(parsed.validos).toHaveLength(1);
    expect(parsed.validos[0]).toMatchObject({
      id_questao: "4000164433",
      data: "2026-12-26",
      acertou: true,
      motivo: "chute",
    });
  });
});
