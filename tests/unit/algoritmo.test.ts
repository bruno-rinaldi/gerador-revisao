import { describe, expect, it } from "vitest";
import {
  avaliarPrioridadeSubtema,
  calcularDesempenhoEfetivo,
  calcularIncidenciaPonderada,
  calcularIntervaloAlvo,
  montarFilaHoje,
  ordenarAgendaBase,
  sugerirDivisaoRevisao,
  type TentativaAlgoritmo,
} from "@/lib/algoritmo";

describe("algoritmo de revisão e agenda (SPEC-007)", () => {
  it("penaliza erros em questões fáceis mais do que em difíceis com mesmo % bruto", () => {
    const baseAcertos: TentativaAlgoritmo[] = Array.from({ length: 6 }, () => ({
      data: "2026-12-20",
      acertou: true,
      motivo: "acerto_consciente",
      dificuldade: "media",
    }));

    const errouFaceis: TentativaAlgoritmo[] = [
      ...baseAcertos,
      ...Array.from({ length: 4 }, () => ({
        data: "2026-12-21",
        acertou: false,
        motivo: "nao_sei" as const,
        dificuldade: "facil" as const,
      })),
    ];

    const errouDificeis: TentativaAlgoritmo[] = [
      ...baseAcertos,
      ...Array.from({ length: 4 }, () => ({
        data: "2026-12-21",
        acertou: false,
        motivo: "confundi" as const,
        dificuldade: "dificil" as const,
      })),
    ];

    const dFaceis = calcularDesempenhoEfetivo(errouFaceis);
    const dDificeis = calcularDesempenhoEfetivo(errouDificeis);

    expect(dFaceis).toBeLessThan(dDificeis);
  });

  it("reduz desempenho efetivo quando há acertos por chute (falso domínio)", () => {
    const conscientes: TentativaAlgoritmo[] = Array.from({ length: 10 }, () => ({
      data: "2026-12-20",
      acertou: true,
      motivo: "acerto_consciente",
      dificuldade: "media",
    }));

    const comChutes: TentativaAlgoritmo[] = [
      ...conscientes.slice(0, 6),
      ...Array.from({ length: 4 }, () => ({
        data: "2026-12-21",
        acertou: true,
        motivo: "chute" as const,
        dificuldade: "media" as const,
      })),
    ];

    expect(calcularDesempenhoEfetivo(comChutes)).toBeLessThan(
      calcularDesempenhoEfetivo(conscientes),
    );
    expect(calcularDesempenhoEfetivo(comChutes)).toBeLessThan(0.8);
  });

  it("respeita hierarquia 45% Incidência > 35% Fraqueza > 20% Atraso e trava 'em_dia'", () => {
    const altaIncidencia = avaliarPrioridadeSubtema({
      subtemaSlug: "apendicite-aguda",
      subtemaNome: "Apendicite Aguda",
      dEff: 0.65,
      totalQuestoes: 15,
      incidenciaUser: 0.95,
      diasSemVer: 10,
      ciclosBons: 0,
    });

    const baixaIncidencia = avaliarPrioridadeSubtema({
      subtemaSlug: "fios-de-sutura",
      subtemaNome: "Temas Gerais em Cirurgia",
      dEff: 0.65,
      totalQuestoes: 15,
      incidenciaUser: 0.15,
      diasSemVer: 10,
      ciclosBons: 0,
    });

    expect(altaIncidencia.estado).toBe("elegivel");
    expect(altaIncidencia.score).toBeGreaterThan(baixaIncidencia.score);

    // Trava "em_dia": tema dominado (>=80%) com <50% do intervalo não fura fila
    const dominadoEmDia = avaliarPrioridadeSubtema({
      subtemaSlug: "pre-natal",
      subtemaNome: "Pré-Natal",
      dEff: 0.92,
      totalQuestoes: 30,
      incidenciaUser: 0.98,
      diasSemVer: 10,
      ciclosBons: 1,
    });

    expect(dominadoEmDia.estado).toBe("em_dia");
    expect(dominadoEmDia.score).toBe(0);
  });

  it("aplica teto de 45 dias e modulador de incidência no intervalo alvo", () => {
    const altaInc = calcularIntervaloAlvo(0.7, 15, 1.0, 0);
    const baixaInc = calcularIntervaloAlvo(0.7, 15, 0.0, 0);
    expect(altaInc).toBeLessThan(baixaInc);

    const teto = calcularIntervaloAlvo(0.95, 30, 0.0, 5);
    expect(teto).toBeLessThanOrEqual(45);
  });

  it("retorna fallback neutro 0.5 quando não há CSVs ou provas-alvo", () => {
    const inc = calcularIncidenciaPonderada([], []);
    expect(inc.get("qualquer-slug") ?? 0.5).toBe(0.5);

    const incComProvas = calcularIncidenciaPonderada(
      [
        { instituicao: "IPSEMG", subtemaSlug: "apendicite-aguda" },
        { instituicao: "IPSEMG", subtemaSlug: "apendicite-aguda" },
        { instituicao: "IPSEMG", subtemaSlug: "pre-natal" },
        { instituicao: "ENARE", subtemaSlug: "pre-natal" },
      ],
      [
        { instituicao: "IPSEMG", peso: 80 },
        { instituicao: "ENARE", peso: 20 },
      ],
    );

    expect(incComProvas.get("apendicite-aguda")).toBeGreaterThan(
      incComProvas.get("pre-natal")!,
    );
  });

  it("calcula sugestão de divisão Revisão x Estudo Novo com limites [20, 85]", () => {
    // Base (>6m = 30) + desempenho <65 (+10) + carga <10h (+5) = 45%
    const s1 = sugerirDivisaoRevisao(8, 0.6, 8);
    expect(s1.pctRevisao).toBe(45);
    expect(s1.pctNovo).toBe(55);

    // Reta final (<3m = 75) + desempenho <65 (+10) + carga <10h (+5) = 90 -> teto 85%
    const s2 = sugerirDivisaoRevisao(1.5, 0.55, 6);
    expect(s2.pctRevisao).toBe(85);
    expect(s2.pctNovo).toBe(15);

    // Base (>6m = 30) + desempenho >=80 (-10) + carga >=20h (-5) = 15 -> piso 20%
    const s3 = sugerirDivisaoRevisao(10, 0.86, 24);
    expect(s3.pctRevisao).toBe(20);
  });

  it("respeita limite de tempo da Agenda Fixa na fila de Hoje (anti-bola de neve)", () => {
    const revisoes = [
      avaliarPrioridadeSubtema({
        subtemaSlug: "s1",
        subtemaNome: "Subtema 1",
        dEff: 0.5,
        totalQuestoes: 20,
        incidenciaUser: 0.9,
        diasSemVer: 10,
        ciclosBons: 0,
      }),
      avaliarPrioridadeSubtema({
        subtemaSlug: "s2",
        subtemaNome: "Subtema 2",
        dEff: 0.6,
        totalQuestoes: 20,
        incidenciaUser: 0.8,
        diasSemVer: 10,
        ciclosBons: 0,
      }),
      avaliarPrioridadeSubtema({
        subtemaSlug: "s3",
        subtemaNome: "Subtema 3",
        dEff: 0.65,
        totalQuestoes: 20,
        incidenciaUser: 0.7,
        diasSemVer: 10,
        ciclosBons: 0,
      }),
    ];

    const novosOrdenados = ordenarAgendaBase(
      [
        {
          slug: "n1",
          subtema: "Novo Nível 2 Alta",
          nivel_complexidade: 2,
          ordem_pedagogica: 10,
        },
        {
          slug: "n2",
          subtema: "Novo Nível 1 Baixa",
          nivel_complexidade: 1,
          ordem_pedagogica: 2,
        },
        {
          slug: "n3",
          subtema: "Novo Nível 1 Alta",
          nivel_complexidade: 1,
          ordem_pedagogica: 5,
        },
      ],
      new Map([
        ["n1", 0.95],
        ["n2", 0.2],
        ["n3", 0.85],
      ]),
      "hibrido",
    );

    // Híbrido: nível 1 primeiro, ordenado por incidência decrescente
    expect(novosOrdenados.map((x) => x.slug)).toEqual(["n3", "n2", "n1"]);

    // 90 minutos no dia, 50% revisão (45m -> 1 bloco de 30m) + resto para novo (2 blocos de 30m)
    const fila = montarFilaHoje({
      revisoesAvaliadas: revisoes,
      agendaBaseOrdenada: novosOrdenados,
      minutosDisponiveisHoje: 90,
      pctRevisao: 50,
      minutosPorBloco: 30,
    });

    const totalMin = fila.reduce((acc, item) => acc + item.minutosEstimados, 0);
    expect(totalMin).toBeLessThanOrEqual(90);
    expect(fila.filter((i) => i.tipo === "revisao").length).toBeLessThanOrEqual(2);
  });
});
