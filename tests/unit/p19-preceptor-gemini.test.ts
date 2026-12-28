import { describe, expect, it } from "vitest";
import {
  DEFAULT_GEMINI_MODEL,
  construirPayloadGeminiSocratico,
  construirSystemInstructionSocratica,
  extrairDeltaSseGemini,
  extrairJsonFechamentoSocratico,
  getGeminiConfig,
} from "@/lib/gemini-socratico";

describe("P19 — Motor Preceptor Socrático Gemini (server-only / exclusivo Admin)", () => {
  it("lê GEMINI_API_KEY e usa gemini-3.5-flash como modelo padrão", () => {
    expect(DEFAULT_GEMINI_MODEL).toBe("gemini-3.5-flash");
    const cfg = getGeminiConfig({ GEMINI_API_KEY: "test-key-123" });
    expect(cfg.apiKey).toBe("test-key-123");
    expect(cfg.model).toBe("gemini-3.5-flash");

    const custom = getGeminiConfig({
      GEMINI_API_KEY: "test-key-123",
      GEMINI_MODEL: "gemini-3.5-flash-lite",
    });
    expect(custom.model).toBe("gemini-3.5-flash-lite");

    expect(() => getGeminiConfig({})).toThrow(/GEMINI_API_KEY/i);
  });

  it("monta system instruction socrática com caminhos completos, regra de 6 turnos e hierarquia Brasil x Intl", () => {
    const sys = construirSystemInstructionSocratica({
      subtemaNome: "Embriologia do trato genital feminino",
      grandeArea: "Ginecologia e Obstetrícia",
      temaCentral: "Ginecologia básica",
      caminhosErros: [
        "Ginecologia e Obstetrícia > Ginecologia > Embriologia > Desenvolvimento dos ductos genitais",
      ],
      errosIds: ["400123", "400456"],
      motivoDominante: "nao_sei",
      usarBuscaWeb: false,
    });

    expect(sys).toContain("Embriologia do trato genital feminino");
    expect(sys).toContain("Desenvolvimento dos ductos genitais");
    expect(sys).toContain("400123");
    expect(sys).toContain("6 turnos");
    expect(sys).toContain("MS/CONITEC");
    expect(sys).toContain("8 linhas");
  });

  it("gera payload válido com ou sem ferramenta google_search", () => {
    const semBusca = construirPayloadGeminiSocratico({
      contexto: {
        subtemaNome: "Rastreamento CA Colo",
        grandeArea: "Ginecologia e Obstetrícia",
        caminhosErros: [],
        errosIds: [],
        motivoDominante: "confundi",
        usarBuscaWeb: false,
      },
      mensagens: [
        { role: "user", content: "Inicie a sessão com a vinheta clínica." },
      ],
    });
    expect(semBusca.tools).toBeUndefined();
    expect(semBusca.contents).toHaveLength(1);
    expect(semBusca.contents[0].role).toBe("user");

    const comBusca = construirPayloadGeminiSocratico({
      contexto: {
        subtemaNome: "Rastreamento CA Colo",
        grandeArea: "Ginecologia e Obstetrícia",
        caminhosErros: [],
        errosIds: [],
        motivoDominante: "nao_sei",
        usarBuscaWeb: true,
      },
      mensagens: [
        { role: "model", content: "Vinheta..." },
        { role: "user", content: "Repito em 12 meses." },
      ],
    });
    expect(comBusca.tools).toEqual([{ google_search: {} }]);
    expect(comBusca.contents[0].role).toBe("model");
    expect(comBusca.contents[1].role).toBe("user");
  });

  it("extrai delta de texto e links reais de grounding de eventos SSE do Gemini", () => {
    const rawLine =
      'data: {"candidates":[{"content":{"parts":[{"text":"Boa resposta! "}]},"groundingMetadata":{"groundingChunks":[{"web":{"uri":"https://www.gov.br/inca/pt-br","title":"INCA MS"}}]}}]}';

    const parsed = extrairDeltaSseGemini(rawLine);
    expect(parsed.text).toBe("Boa resposta! ");
    expect(parsed.sources).toEqual([
      { title: "INCA MS", url: "https://www.gov.br/inca/pt-br" },
    ]);
  });

  it("extrai JSON estruturado de fechamento da sessão mesmo envolto em bloco markdown", () => {
    const raw = [
      "```json",
      JSON.stringify({
        titulo_regra: "CA Colo — ASC-US por faixa etária",
        regra_de_bolso: "25–29a: repetir em 12m; >=30a: repetir em 6m.",
        resumo_pontos_cegos: "Confusão no corte etário 25–29 vs >=30 anos.",
        divergencias_brasil_intl: "SUS usa citologia/DNA-HPV em transição; ASCCP usa HPV reflexo.",
        teve_travamento: true,
      }),
      "```",
    ].join("\n");

    const parsed = extrairJsonFechamentoSocratico(raw, "Rastreamento CA Colo");
    expect(parsed.tituloRegra).toBe("CA Colo — ASC-US por faixa etária");
    expect(parsed.regraDeBolso).toContain("12m");
    expect(parsed.teveTravamento).toBe(true);
    expect(parsed.divergenciasBrasilIntl).toContain("ASCCP");
  });
});
