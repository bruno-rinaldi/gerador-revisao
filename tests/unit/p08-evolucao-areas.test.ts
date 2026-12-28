import { describe, expect, it } from "vitest";
import {
  calcularEvolucaoPorGrandeArea,
  calcularRetornoPorHoraAreas,
  extrairSimuladosPorArea,
} from "@/lib/evolucao-areas";
import type { SimuladoUsuarioItem } from "@/lib/simulados-service";

describe("P08 — Evolução por Grande Área + Alerta Maior Retorno por Hora", () => {
  it("calcula evolução semanal acumulada e da semana por Grande Área em ordem cronológica", () => {
    const res = calcularEvolucaoPorGrandeArea([
      // Semana 2026-12-14 (segunda)
      { data_resposta: "2026-12-15", acertou: true, grande_area: "Cirurgia" },
      { data_resposta: "2026-12-16", acertou: false, grande_area: "Cirurgia" },
      // Semana 2026-12-21 (segunda)
      { data_resposta: "2026-12-22", acertou: true, grande_area: "Cirurgia" },
      { data_resposta: "2026-12-23", acertou: true, grande_area: "Cirurgia" },
      // Outra área
      {
        data_resposta: "2026-12-22",
        acertou: true,
        grande_area: "Clínica Médica",
      },
    ]);

    const cir = res["Cirurgia"];
    expect(cir).toBeDefined();
    expect(cir?.totalQuestoes).toBe(4);
    expect(cir?.acertoAtualPct).toBe(75);
    expect(cir?.pontos).toHaveLength(2);
    expect(cir?.pontos[0]).toEqual({
      dataSemana: "2026-12-14",
      questoesSemana: 2,
      acertoSemanaPct: 50,
      questoesAcumuladas: 2,
      acertoAcumuladoPct: 50,
    });
    expect(cir?.pontos[1]).toEqual({
      dataSemana: "2026-12-21",
      questoesSemana: 2,
      acertoSemanaPct: 100,
      questoesAcumuladas: 4,
      acertoAcumuladoPct: 75,
    });
    expect(cir?.tendenciaPp).toBe(25);
  });

  it("ranqueia as 5 Grandes Áreas de Acesso Direto por maior déficit frente ao corte (#1 ROI)", () => {
    const roi = calcularRetornoPorHoraAreas({
      areas: [
        { grandeArea: "Clínica Médica", acertos: 82, total: 100 },
        { grandeArea: "Cirurgia", acertos: 58, total: 100 },
        { grandeArea: "Ginecologia e Obstetrícia", acertos: 73, total: 100 },
        { grandeArea: "Pediatria", acertos: 78, total: 100 },
        { grandeArea: "Medicina Preventiva", acertos: 68, total: 100 },
        // "Outros" não entra no ranking das 5 Grandes Áreas de peso igual (20%)
        { grandeArea: "Outros", acertos: 40, total: 100 },
      ],
      corteReferenciaPct: 76,
    });

    expect(roi.corteReferenciaPct).toBe(76);
    expect(roi.ranking).toHaveLength(5);
    expect(roi.ranking[0].grandeArea).toBe("Cirurgia");
    expect(roi.ranking[0].deficitPp).toBe(18);
    expect(roi.ranking[1].grandeArea).toBe("Medicina Preventiva");
    expect(roi.destaque?.grandeArea).toBe("Cirurgia");
  });

  it("retorna destaque nulo quando nenhuma das 5 Grandes Áreas possui questões suficientes", () => {
    const roi = calcularRetornoPorHoraAreas({
      areas: [{ grandeArea: "Cirurgia", acertos: 1, total: 2 }],
      corteReferenciaPct: 75,
      minQuestoesParaDestaque: 5,
    });

    expect(roi.destaque).toBeNull();
    expect(roi.ranking[0].total).toBe(2);
  });

  it("extrai corretamente os pontos de simulados que possuem detalhamento da Grande Área", () => {
    const simulados: SimuladoUsuarioItem[] = [
      {
        id: "sim-1",
        data_realizacao: "2026-12-21",
        banca: "USP-SP",
        ano: 2025,
        titulo: null,
        total_questoes: 100,
        total_acertos: 72,
        nota_pct: 72,
        tempo_minutos: 240,
        acertos_por_area: {
          Cirurgia: { acertos: 12, total: 20 },
          "Clínica Médica": { acertos: 16, total: 20 },
        },
        observacoes: null,
      },
      {
        id: "sim-2",
        data_realizacao: "2026-12-28",
        banca: "ENARE",
        ano: 2025,
        titulo: null,
        total_questoes: 100,
        total_acertos: 75,
        nota_pct: 75,
        tempo_minutos: 230,
        acertos_por_area: {},
        observacoes: null,
      },
    ];

    const pontosCir = extrairSimuladosPorArea(simulados, "Cirurgia");
    expect(pontosCir).toEqual([
      {
        id: "sim-1",
        data_realizacao: "2026-12-21",
        banca: "USP-SP",
        ano: 2025,
        acertos: 12,
        total: 20,
        nota_pct: 60,
      },
    ]);
  });
});
