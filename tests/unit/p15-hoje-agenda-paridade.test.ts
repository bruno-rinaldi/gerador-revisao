import { describe, expect, it } from "vitest";
import { gerarProjecao28Dias } from "@/lib/agenda-service";
import type { CatalogoDbRow } from "@/lib/catalogo-service";
import { montarResumoHoje } from "@/lib/hoje-service";

const CATALOGO_BASE: CatalogoDbRow[] = [
  {
    id: "sub-1",
    slug: "pneumo-tep",
    grande_area: "Clínica Médica",
    especialidade: "Pneumologia",
    bloco_tema: "PNEUMOLOGIA 1",
    subtema: "Tromboembolismo Pulmonar",
    subtema_secundario: null,
    nivel_complexidade: 2,
    ordem_pedagogica: 1,
    aliases: [],
    ativo: true,
  },
  {
    id: "sub-2",
    slug: "cardio-has",
    grande_area: "Clínica Médica",
    especialidade: "Cardiologia",
    bloco_tema: "CARDIOLOGIA",
    subtema: "Hipertensão Arterial",
    subtema_secundario: null,
    nivel_complexidade: 1,
    ordem_pedagogica: 2,
    aliases: [],
    ativo: true,
  },
  {
    id: "sub-3",
    slug: "go-pre-eclampsia",
    grande_area: "Ginecologia e Obstetrícia",
    especialidade: "Obstetrícia",
    bloco_tema: "OBSTETRÍCIA",
    subtema: "Pré-eclâmpsia",
    subtema_secundario: null,
    nivel_complexidade: 2,
    ordem_pedagogica: 3,
    aliases: [],
    ativo: true,
  },
  {
    id: "sub-4",
    slug: "ped-bronquiolite",
    grande_area: "Pediatria",
    especialidade: "Pediatria",
    bloco_tema: "PEDIATRIA",
    subtema: "Bronquiolite Viral Aguda",
    subtema_secundario: null,
    nivel_complexidade: 1,
    ordem_pedagogica: 4,
    aliases: [],
    ativo: true,
  },
];

describe("P15 — Paridade entre Fila Prioritária de Hoje (/) e Projeção Adaptativa (/agenda)", () => {
  it("exibe em dia útil exatamente os mesmos blocos (revisões + novos, ordem e minutos) do Dia 0 da Projeção Adaptativa", () => {
    const hojeIso = "2026-12-28"; // Segunda-feira
    const respostas = [
      {
        id_questao: "q-1",
        data_resposta: "2026-12-10",
        acertou: false,
        motivo: "nao_sei" as const,
        dificuldade: "media" as const,
        subtema_id: "sub-1",
        grande_area: "Clínica Médica",
        especialidade: "Pneumologia",
        tema_central: "PNEUMOLOGIA",
        tema: "Tromboembolismo Pulmonar",
      },
      {
        id_questao: "q-2",
        data_resposta: "2026-12-10",
        acertou: false,
        motivo: "confundi" as const,
        dificuldade: "media" as const,
        subtema_id: "sub-1",
        grande_area: "Clínica Médica",
        especialidade: "Pneumologia",
        tema_central: "PNEUMOLOGIA",
        tema: "Tromboembolismo Pulmonar",
      },
    ];

    const config = {
      provasAlvo: [{ instituicao: "ENARE", peso: 3, dataProva: "2027-10-15" }],
      modoTrilha: "hibrido" as const,
      pctRevisao: 50,
      agendaFixa: {
        dom: 180,
        seg: 135, // 3 blocos de 45 min
        ter: 135,
        qua: 135,
        qui: 135,
        sex: 135,
        sab: 0,
      },
      minutosPorBloco: 45 as const,
    };

    const resumoHoje = montarResumoHoje({
      hojeIso,
      respostas,
      catalogo: CATALOGO_BASE,
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config,
      concluidosHojeSlugs: new Set(),
    });

    const dias28 = gerarProjecao28Dias({
      inicioIso: hojeIso,
      catalogo: CATALOGO_BASE,
      respostas,
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config,
    });

    const dia0 = dias28[0];
    expect(resumoHoje.filaHoje.map((b) => ({
      slug: b.subtemaSlug,
      tipo: b.tipo,
      minutos: b.minutosEstimados,
    }))).toEqual(
      dia0.blocos.map((b) => ({
        slug: b.subtemaSlug,
        tipo: b.tipo,
        minutos: b.minutos,
      })),
    );
  });

  it("exibe no Domingo apenas o bloco de Simulado / Prova na Íntegra, espelhando o Dia 0 da Projeção Adaptativa", () => {
    const domingoIso = "2026-12-27"; // Domingo
    const config = {
      provasAlvo: [],
      modoTrilha: "hibrido" as const,
      pctRevisao: 50,
      agendaFixa: {
        dom: 180,
        seg: 180,
        ter: 180,
        qua: 180,
        qui: 180,
        sex: 180,
        sab: 0,
      },
      minutosPorBloco: 45 as const,
    };

    const resumoHoje = montarResumoHoje({
      hojeIso: domingoIso,
      respostas: [],
      catalogo: CATALOGO_BASE,
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config,
      concluidosHojeSlugs: new Set(),
    });

    const dias28 = gerarProjecao28Dias({
      inicioIso: domingoIso,
      catalogo: CATALOGO_BASE,
      respostas: [],
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config,
    });

    expect(resumoHoje.filaHoje).toHaveLength(1);
    expect(resumoHoje.filaHoje[0].tipo).toBe("simulado");
    expect(resumoHoje.filaHoje[0].subtemaNome).toBe(dias28[0].blocos[0].subtemaNome);
    expect(resumoHoje.filaHoje[0].minutosEstimados).toBe(180);
  });

  it("exibe Simulado de Balizamento quando hoje coincide com dataInicioPreparacao", () => {
    const hojeIso = "2026-12-28"; // Segunda-feira, mas marcada como Dia 1
    const config = {
      provasAlvo: [],
      modoTrilha: "hibrido" as const,
      pctRevisao: 50,
      agendaFixa: { seg: 180, ter: 180, qua: 180, qui: 180, sex: 180, sab: 0, dom: 180 },
      minutosPorBloco: 45 as const,
      dataInicioPreparacao: hojeIso,
    };

    const resumoHoje = montarResumoHoje({
      hojeIso,
      respostas: [],
      catalogo: CATALOGO_BASE,
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config,
      concluidosHojeSlugs: new Set(),
    });

    expect(resumoHoje.filaHoje).toHaveLength(1);
    expect(resumoHoje.filaHoje[0].tipo).toBe("simulado");
    expect(resumoHoje.filaHoje[0].subtemaNome).toContain("Simulado de Balizamento");
  });
});
