import { describe, expect, it } from "vitest";
import type { CatalogoDbRow } from "@/lib/catalogo-service";
import { montarResumoHoje, type RespostaHojeRow } from "@/lib/hoje-service";

const CAT: CatalogoDbRow[] = [
  {
    id: "s1",
    slug: "cardio-has",
    grande_area: "Clínica Médica",
    especialidade: "Cardiologia",
    bloco_tema: "CARDIOLOGIA",
    subtema: "Hipertensão Arterial",
    subtema_secundario: null,
    nivel_complexidade: 1,
    ordem_pedagogica: 1,
    aliases: [],
    ativo: true,
  },
];

function mkResp(id: string, data: string, acertou: boolean): RespostaHojeRow {
  return {
    id_questao: id,
    data_resposta: data,
    acertou,
    motivo: acertou ? "acerto_consciente" : "nao_sei",
    dificuldade: "media",
    subtema_id: "s1",
    grande_area: "Clínica Médica",
    especialidade: "Cardiologia",
    tema_central: "CARDIOLOGIA",
    tema: "Hipertensão Arterial",
  };
}

describe("P04 — Meta diária de questões ao vivo em Hoje (/)", () => {
  it("conta exclusivamente respostas consolidadas na data de hoje e calcula percentual frente à meta diária", () => {
    const respostas: RespostaHojeRow[] = [
      // 10 questões de dias anteriores (não entram no contador de hoje)
      ...Array.from({ length: 10 }, (_, i) => mkResp(`old-${i}`, "2026-12-26", true)),
      // 34 questões hoje (25 acertos, 9 erros)
      ...Array.from({ length: 25 }, (_, i) => mkResp(`ok-${i}`, "2026-12-27", true)),
      ...Array.from({ length: 9 }, (_, i) => mkResp(`err-${i}`, "2026-12-27", false)),
    ];

    const resumo = montarResumoHoje({
      hojeIso: "2026-12-27",
      respostas,
      catalogo: CAT,
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config: {
        provasAlvo: [],
        modoTrilha: "hibrido",
        pctRevisao: 50,
        agendaFixa: { dom: 180 },
        metaQuestoesDia: 50,
      },
      concluidosHojeSlugs: new Set(),
    });

    expect(resumo.metricas.questoesHoje).toBe(34);
    expect(resumo.metricas.acertosHoje).toBe(25);
    expect(resumo.metricas.taxaAcertoHoje).toBe(74); // Math.round(25/34 * 100)
    expect(resumo.metricas.pctMetaQuestoesHoje).toBe(68); // 34/50 = 68%
    expect(resumo.metricas.totalRespostas).toBe(44);
  });

  it("retorna 0% e taxaAcertoHoje null quando nenhuma questão foi consolidada hoje", () => {
    const resumo = montarResumoHoje({
      hojeIso: "2026-12-27",
      respostas: [mkResp("old-1", "2026-12-20", true)],
      catalogo: CAT,
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config: {
        provasAlvo: [],
        modoTrilha: "hibrido",
        pctRevisao: 50,
        agendaFixa: { dom: 180 },
        metaQuestoesDia: 50,
      },
      concluidosHojeSlugs: new Set(),
    });

    expect(resumo.metricas.questoesHoje).toBe(0);
    expect(resumo.metricas.acertosHoje).toBe(0);
    expect(resumo.metricas.taxaAcertoHoje).toBeNull();
    expect(resumo.metricas.pctMetaQuestoesHoje).toBe(0);
  });

  it("limita o percentual da barra em 100% quando o usuário ultrapassa a meta diária", () => {
    const respostas = Array.from({ length: 65 }, (_, i) =>
      mkResp(`h-${i}`, "2026-12-27", true),
    );

    const resumo = montarResumoHoje({
      hojeIso: "2026-12-27",
      respostas,
      catalogo: CAT,
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config: {
        provasAlvo: [],
        modoTrilha: "hibrido",
        pctRevisao: 50,
        agendaFixa: { dom: 180 },
        metaQuestoesDia: 50,
      },
      concluidosHojeSlugs: new Set(),
    });

    expect(resumo.metricas.questoesHoje).toBe(65);
    expect(resumo.metricas.pctMetaQuestoesHoje).toBe(100);
  });
});
