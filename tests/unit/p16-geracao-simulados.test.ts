import { describe, expect, it } from "vitest";
import { montarProjecao28DiasDeBase } from "@/lib/agenda-projection";
import {
  gerarSimuladoSugerido,
  type QuestaoPoolSimulado,
} from "@/lib/simulado-generator";

function mkPool(): QuestaoPoolSimulado[] {
  const areas = [
    "Clínica Médica",
    "Cirurgia",
    "Ginecologia e Obstetrícia",
    "Pediatria",
    "Medicina Preventiva",
  ] as const;

  const out: QuestaoPoolSimulado[] = [];
  let seq = 1;

  // 40 questões ENARE (peso alto) e 40 questões FELUMA (peso baixo)
  for (const banca of ["ENARE", "FELUMA"]) {
    for (let i = 0; i < 40; i++) {
      const area = areas[i % areas.length];
      const subId = `sub-${(i % 10) + 1}`;
      out.push({
        id_questao: `${banca}-${seq++}`,
        instituicao: banca,
        ano: i % 2 === 0 ? 2025 : 2024,
        grande_area: area,
        subtema_id: subId,
        anulada: false,
      });
    }
  }

  // 2 questões anuladas que devem ser sempre ignoradas
  out.push({
    id_questao: "ANULADA-1",
    instituicao: "ENARE",
    ano: 2026,
    grande_area: "Clínica Médica",
    subtema_id: "sub-1",
    anulada: true,
  });

  return out;
}

describe("P16 — Geração de Simulados (Balizamento & Bimestral) + Badge SIMULADO", () => {
  it("gera Simulado de Balizamento respeitando ordem de preferência/pesos das bancas, equilibrando áreas e ignorando anuladas", () => {
    const pool = mkPool();
    const res = gerarSimuladoSugerido({
      modo: "balizamento",
      quantidade: 20,
      provasAlvo: [
        { instituicao: "ENARE", peso: 5 },
        { instituicao: "FELUMA", peso: 1 },
      ],
      poolQuestoes: pool,
      subtemasEstudadosIds: new Set(),
      questoesRespondidasIds: new Set(),
      questoesErradasIds: new Set(),
    });

    expect(res.idsQuestoes).toHaveLength(20);
    expect(res.idsQuestoes).not.toContain("ANULADA-1");

    const qtdEnare = res.distribuicaoBancas.find((b) => b.banca === "ENARE")?.quantidade ?? 0;
    const qtdFeluma = res.distribuicaoBancas.find((b) => b.banca === "FELUMA")?.quantidade ?? 0;
    // Peso 5 vs 1 deve concentrar bem mais questões em ENARE do que em FELUMA
    expect(qtdEnare).toBeGreaterThan(qtdFeluma * 2);

    // Deve cobrir todas as 5 áreas principais presentes no pool
    expect(res.distribuicaoAreas.length).toBeGreaterThanOrEqual(5);
  });

  it("gera Simulado Bimestral filtrando estritamente pelos subtemas já estudados pelo usuário e priorizando inéditas", () => {
    const pool = mkPool();
    const estudados = new Set(["sub-1", "sub-2"]);
    const jaRespondidas = new Set(["ENARE-1", "ENARE-2"]);

    const res = gerarSimuladoSugerido({
      modo: "bimestral",
      quantidade: 10,
      provasAlvo: [{ instituicao: "ENARE", peso: 4 }],
      poolQuestoes: pool,
      subtemasEstudadosIds: estudados,
      questoesRespondidasIds: jaRespondidas,
      questoesErradasIds: new Set(["ENARE-1"]),
    });

    expect(res.idsQuestoes).toHaveLength(10);
    expect(res.totalSubtemasEstudados).toBe(2);

    // Todas as questões selecionadas devem pertencer aos subtemas já estudados
    const byId = new Map(pool.map((q) => [q.id_questao, q]));
    for (const id of res.idsQuestoes) {
      expect(estudados.has(byId.get(id)!.subtema_id!)).toBe(true);
    }

    // Como há mais de 10 questões inéditas em sub-1 e sub-2, não precisa reutilizar já respondidas
    expect(res.qtdIneditas).toBe(10);
    expect(res.idsQuestoes).not.toContain("ENARE-1");
    expect(res.idsQuestoes).not.toContain("ENARE-2");
  });

  it("marca blocos de simulado com grandeArea 'Simulado' e identifica marco Bimestral a cada ~60 dias na Agenda", () => {
    // 2027-02-21 é domingo, 56 dias após 2026-12-27 (~2 meses -> marco bimestral!)
    const dias = montarProjecao28DiasDeBase({
      base: {
        inicioIso: "2027-02-21",
        revisoes: [],
        novos: [],
      },
      agendaFixa: { dom: 180, seg: 180, ter: 180, qua: 180, qui: 180, sex: 180, sab: 0 },
      pctRevisao: 50,
      minutosPorBloco: 45,
      dataInicioPreparacao: "2026-12-27",
      dataLimiteMateriaNova: "2027-09-18",
    });

    const domingo = dias[0];
    expect(domingo.blocos).toHaveLength(1);
    expect(domingo.blocos[0].tipo).toBe("simulado");
    expect(domingo.blocos[0].grandeArea).toBe("Simulado");
    expect(domingo.blocos[0].subtemaNome).toContain("Bimestral");
  });
});
