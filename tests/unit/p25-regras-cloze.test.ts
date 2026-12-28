import { describe, expect, it } from "vitest";
import {
  deveExibirLembretePosTeoria,
  envolverSelecaoEmCloze,
  limparMarcacoesCloze,
  MOLDE_REGRA_CONTRASTIVA,
  montarUrlNovaRegra,
  montarUrlRevisaoAtivaRegras,
  parsearClozeRegra,
  parsearPrefillNovaRegra,
} from "@/lib/regras-cloze";

describe("P25 — Parser e helpers de Revisão Ativa Cloze {{...}} em /regras", () => {
  it("parseia múltiplas lacunas {{...}} preservando texto ao redor e índices sequenciais", () => {
    const res = parsearClozeRegra(
      "PA ≥ {{160 x 110 mmHg}} exige {{sulfato de magnésio}}.",
    );

    expect(res.totalLacunas).toBe(2);
    expect(res.segmentos).toEqual([
      { tipo: "texto", valor: "PA ≥ " },
      { tipo: "lacuna", valor: "160 x 110 mmHg", indice: 0 },
      { tipo: "texto", valor: " exige " },
      { tipo: "lacuna", valor: "sulfato de magnésio", indice: 1 },
      { tipo: "texto", valor: "." },
    ]);
  });

  it("retorna totalLacunas = 0 para regras antigas sem marcação {{...}}", () => {
    const res = parsearClozeRegra(
      "Na CAD, iniciar insulina regular apenas se K+ ≥ 3,3 mEq/L.",
    );

    expect(res.totalLacunas).toBe(0);
    expect(res.segmentos).toEqual([
      {
        tipo: "texto",
        valor: "Na CAD, iniciar insulina regular apenas se K+ ≥ 3,3 mEq/L.",
      },
    ]);
  });

  it("ignora lacunas vazias ou apenas espaços mantendo robustez contra digitação incompleta", () => {
    const res = parsearClozeRegra("Teste {{   }} e {{dose única}}.");

    expect(res.totalLacunas).toBe(1);
    expect(res.segmentos).toEqual([
      { tipo: "texto", valor: "Teste {{   }} e " },
      { tipo: "lacuna", valor: "dose única", indice: 0 },
      { tipo: "texto", valor: "." },
    ]);
  });

  it("limpa marcações {{...}} preservando o conteúdo limpo para busca e leitura reversível", () => {
    expect(
      limparMarcacoesCloze("Antídoto: {{gluconato de cálcio 10%}} EV."),
    ).toBe("Antídoto: gluconato de cálcio 10% EV.");
  });

  it("envolve seleção com {{...}}, insere placeholder sem seleção e desfaz se já estiver marcado", () => {
    const comSelecao = envolverSelecaoEmCloze("Usar sulfato de magnésio", 5, 24);
    expect(comSelecao.texto).toBe("Usar {{sulfato de magnésio}}");
    expect(
      comSelecao.texto.slice(comSelecao.selecaoInicio, comSelecao.selecaoFim),
    ).toBe("sulfato de magnésio");

    const semSelecao = envolverSelecaoEmCloze("Corte: ", 7, 7);
    expect(semSelecao.texto).toBe("Corte: {{termo-chave}}");
    expect(
      semSelecao.texto.slice(semSelecao.selecaoInicio, semSelecao.selecaoFim),
    ).toBe("termo-chave");

    const desfaz = envolverSelecaoEmCloze("Usar {{sulfato}}", 5, 16);
    expect(desfaz.texto).toBe("Usar sulfato");
  });

  it("exibe lembrete pós-teoria para estudo_novo e revisao, mas nunca para simulado", () => {
    expect(deveExibirLembretePosTeoria("estudo_novo")).toBe(true);
    expect(deveExibirLembretePosTeoria("revisao")).toBe(true);
    expect(deveExibirLembretePosTeoria("simulado")).toBe(false);
  });

  it("monta URL de revisão ativa em /regras com área válida e ignora área inválida", () => {
    expect(montarUrlRevisaoAtivaRegras("Ginecologia e Obstetrícia")).toBe(
      "/regras?ativo=1&area=Ginecologia%20e%20Obstetr%C3%ADcia",
    );
    expect(montarUrlRevisaoAtivaRegras("Simulado")).toBe("/regras?ativo=1");
    expect(montarUrlRevisaoAtivaRegras(null)).toBe("/regras?ativo=1");
  });

  it("P07 — monta e parseia URL de atalho + Regra pré-preenchida validando área, motivo e UUID", () => {
    const uuid = "123e4567-e89b-12d3-a456-426614174000";
    const url = montarUrlNovaRegra({
      grandeArea: "Ginecologia e Obstetrícia",
      titulo: "Pré-eclâmpsia grave",
      subtemaId: uuid,
      motivo: "confundi",
    });

    expect(url).toContain("/regras?");
    expect(url).toContain("nova=1");
    expect(url).toContain("motivo=confundi");
    expect(url).toContain(`subtemaId=${uuid}`);

    const query = Object.fromEntries(new URLSearchParams(url.split("?")[1]));
    const prefill = parsearPrefillNovaRegra(query);
    expect(prefill).toEqual({
      titulo: "Pré-eclâmpsia grave",
      grandeArea: "Ginecologia e Obstetrícia",
      subtemaId: uuid,
      motivoErro: "confundi",
    });

    // Ignora campos inválidos ou quando nova !== "1"
    expect(parsearPrefillNovaRegra({ titulo: "X" })).toBeNull();
    expect(
      parsearPrefillNovaRegra({
        nova: "1",
        area: "Simulado",
        motivo: "invalido",
        subtemaId: "nao-e-uuid",
        titulo: "  Cetoacidose  ",
      }),
    ).toEqual({
      titulo: "Cetoacidose",
      grandeArea: "",
      subtemaId: null,
      motivoErro: "",
    });
  });

  it("P07 — fornece molde contrastivo (Illness Script) já compatível com lacunas {{...}}", () => {
    const parsed = parsearClozeRegra(MOLDE_REGRA_CONTRASTIVA);
    expect(parsed.totalLacunas).toBeGreaterThanOrEqual(3);
    expect(MOLDE_REGRA_CONTRASTIVA).toContain("Se ");
    expect(MOLDE_REGRA_CONTRASTIVA).toContain("NÃO ");
  });
});
