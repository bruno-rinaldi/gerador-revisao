import { describe, it, expect } from "vitest";
import { calcularEstatisticasPainel } from "@/lib/estatisticas-service";
import {
  construirBaseProjecao28Dias,
  gerarProjecao28Dias,
  gerarCalendarioIcs,
  configEstudoInputSchema,
} from "@/lib/agenda-service";
import { montarProjecao28DiasDeBase } from "@/lib/agenda-projection";
import { regraBolsoSchema } from "@/lib/regras-service";
import type { CatalogoDbRow } from "@/lib/catalogo-service";

const CATALOGO_MOCK: CatalogoDbRow[] = [
  {
    id: "u-1",
    slug: "cardiologia-has",
    grande_area: "Clínica Médica",
    especialidade: "Cardiologia",
    bloco_tema: "CARDIOLOGIA",
    subtema: "Hipertensão Arterial Sistêmica",
    subtema_secundario: null,
    nivel_complexidade: 1,
    ordem_pedagogica: 1,
    aliases: ["HAS"],
    ativo: true,
  },
  {
    id: "u-2",
    slug: "abdome-agudo-apendicite",
    grande_area: "Cirurgia",
    especialidade: "Cirurgia",
    bloco_tema: "ABDOME AGUDO",
    subtema: "Abdome Agudo Inflamatório",
    subtema_secundario: "Apendicite Aguda",
    nivel_complexidade: 1,
    ordem_pedagogica: 2,
    aliases: ["Apendicite"],
    ativo: true,
  },
];

describe("Bloco 5B — Estatísticas & Provas (Matriz de Quadrantes 65%/500q)", () => {
  it("classifica corretamente os quadrantes, motivos de erro, evolução e incidência por banca", () => {
    const respostas = [
      // 520 questões de Clínica Médica com 80% de acerto -> Q1 (Consolidado)
      ...Array.from({ length: 520 }, (_, i) => ({
        id_questao: `clm-${i}`,
        data_resposta: i < 260 ? "2026-12-10" : "2026-12-20",
        acertou: i % 5 !== 0,
        motivo: (i % 5 !== 0 ? "acerto_consciente" : "confundi") as
          | "acerto_consciente"
          | "confundi",
        dificuldade: "media" as const,
        grande_area: "Clínica Médica",
        especialidade: "Cardiologia",
        tema_central: "CARDIOLOGIA",
        subtema_id: "u-1",
      })),
      // 20 questões de Cirurgia com 40% de acerto -> Q4 (Prioridade Máxima)
      ...Array.from({ length: 20 }, (_, i) => ({
        id_questao: `cir-${i}`,
        data_resposta: "2026-12-22",
        acertou: i < 8,
        motivo: (i < 8 ? "acerto_consciente" : "nao_sei") as
          | "acerto_consciente"
          | "nao_sei",
        dificuldade: "dificil" as const,
        grande_area: "Cirurgia",
        especialidade: "Cirurgia",
        tema_central: "ABDOME AGUDO",
        subtema_id: "u-2",
      })),
    ];

    const provas = [
      {
        instituicao: "IPSEMG",
        ano: 2026,
        grande_area: "Cirurgia",
        subtema_id: "u-2",
      },
      {
        instituicao: "IPSEMG",
        ano: 2026,
        grande_area: "Clínica Médica",
        subtema_id: "u-1",
      },
      {
        instituicao: "PSU-MG",
        ano: 2025,
        grande_area: "Cirurgia",
        subtema_id: "u-2",
      },
    ];

    const stats = calcularEstatisticasPainel({
      respostas,
      provas,
      catalogo: CATALOGO_MOCK,
    });

    expect(stats.totalRespostas).toBe(540);
    expect(stats.totalProvasQuestoes).toBe(3);
    expect(stats.bancas).toHaveLength(2);

    const clm = stats.quadrantes.find((q) => q.grandeArea === "Clínica Médica");
    const cir = stats.quadrantes.find((q) => q.grandeArea === "Cirurgia");
    expect(clm?.quadrante).toBe("consolidado");
    expect(cir?.quadrante).toBe("prioridade_maxima");

    expect(stats.motivosErro.confundi).toBe(104);
    expect(stats.motivosErro.nao_sei).toBe(12);
    expect(stats.evolucaoSemanal.length).toBeGreaterThanOrEqual(2);
    expect(stats.topIncidencia[0].subtemaNome).toBe("Abdome Agudo Inflamatório");
  });
});

describe("Bloco 5B — Agenda 28 dias, Config e Exportação .ICS", () => {
  it("valida configuração de agenda fixa e provas-alvo via Zod", () => {
    const parsed = configEstudoInputSchema.safeParse({
      modo_trilha: "hibrido",
      pct_revisao: 55,
      provas_alvo: [{ instituicao: "PSU-MG", peso: 3, dataProva: "2026-11-15" }],
      agenda_fixa: { dom: 60, seg: 120, ter: 120, qua: 90, qui: 120, sex: 90, sab: 180 },
      cadernos_ignorados: ["mel"],
    });
    expect(parsed.success).toBe(true);

    const bad = configEstudoInputSchema.safeParse({
      modo_trilha: "invalido",
      pct_revisao: 99,
      provas_alvo: [],
      agenda_fixa: {},
      cadernos_ignorados: [],
    });
    expect(bad.success).toBe(false);
  });

  it("gera projeção de 28 dias respeitando dias de descanso (0 min) e gera .ICS RFC-5545 válido", () => {
    const dias = gerarProjecao28Dias({
      inicioIso: "2026-12-27", // domingo
      catalogo: CATALOGO_MOCK,
      respostas: [],
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config: {
        provasAlvo: [],
        modoTrilha: "hibrido",
        pctRevisao: 40,
        agendaFixa: { dom: 0, seg: 60, ter: 60, qua: 0, qui: 60, sex: 60, sab: 0 },
      },
    });

    expect(dias).toHaveLength(28);
    expect(dias[0].minutosDisponiveis).toBe(0);
    expect(dias[0].blocos).toHaveLength(0);
    expect(dias[1].minutosDisponiveis).toBe(60);
    expect(dias[1].blocos.length).toBeGreaterThan(0);

    const ics = gerarCalendarioIcs(dias);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("SUMMARY:");
  });

  it("reprojeta imediatamente os blocos de cada dia ao trocar tipo de semana (Padrão -> Leve -> Sprint)", () => {
    const catalogoGrande: CatalogoDbRow[] = Array.from({ length: 30 }, (_, i) => ({
      id: `u-${i}`,
      slug: `subtema-${i}`,
      grande_area: "Clínica Médica",
      especialidade: "Cardiologia",
      bloco_tema: "CARDIOLOGIA",
      subtema: `Subtema ${i + 1}`,
      subtema_secundario: null,
      nivel_complexidade: 1,
      ordem_pedagogica: i + 1,
      aliases: [],
      ativo: true,
    }));

    const base = construirBaseProjecao28Dias({
      inicioIso: "2026-12-27", // dom
      catalogo: catalogoGrande,
      respostas: [],
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config: {
        provasAlvo: [],
        modoTrilha: "hibrido",
        pctRevisao: 40,
        agendaFixa: { dom: 180, seg: 180, ter: 180, qua: 180, qui: 180, sex: 180, sab: 0 },
      },
    });

    const semanaLeve = montarProjecao28DiasDeBase({
      base,
      agendaFixa: { dom: 180, seg: 135, ter: 0, qua: 135, qui: 0, sex: 135, sab: 135 },
      pctRevisao: 40,
      minutosPorBloco: 45,
    });
    // seg=135m -> 3 blocos, ter=0m -> descanso, sab=135m -> 3 blocos
    expect(semanaLeve[1].blocos).toHaveLength(3);
    expect(semanaLeve[2].blocos).toHaveLength(0);
    expect(semanaLeve[6].blocos).toHaveLength(3);

    const semanaSprint = montarProjecao28DiasDeBase({
      base,
      agendaFixa: { dom: 180, seg: 270, ter: 270, qua: 270, qui: 270, sex: 270, sab: 270 },
      pctRevisao: 40,
      minutosPorBloco: 45,
    });
    // seg=270m -> 6 blocos, ter=270m -> 6 blocos
    expect(semanaSprint[1].blocos).toHaveLength(6);
    expect(semanaSprint[2].blocos).toHaveLength(6);
  });
});

describe("Bloco 5B — Regras de Bolso (Validação)", () => {
  it("valida criação de nota rápida estilo Google Keep", () => {
    expect(
      regraBolsoSchema.safeParse({
        titulo: "Critérios de Ranson",
        conteudo: "Na admissão: idade > 55, leucócitos > 16.000, glicose > 200...",
        grande_area: "Cirurgia",
        motivo_erro: "confundi",
        subtema_id: null,
        id_questao: "4000297231",
      }).success,
    ).toBe(true);

    expect(
      regraBolsoSchema.safeParse({
        titulo: "",
        conteudo: "",
      }).success,
    ).toBe(false);
  });
});
