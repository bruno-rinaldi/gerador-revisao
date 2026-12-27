import { describe, it, expect } from "vitest";
import { CATALOGO_SUBTEMAS } from "@/lib/catalogo-subtemas";
import { parseProvasCsv } from "@/lib/parsers/provas-csv";
import { parseRespostasJson } from "@/lib/parsers/respostas-json";
import { montarResumoHoje, extrairMinutosDia } from "@/lib/hoje-service";
import { construirDetalhesPorNo } from "@/lib/areas-view-service";
import { prepararLinhasProvasUpsert } from "@/lib/importar-provas-service";

describe("Bloco 5A — Serviço puro de Hoje (fila real)", () => {
  it("extrai minutos do dia da semana da agenda_fixa e usa DEFAULT_AGENDA_FIXA (180 min) quando ausente", () => {
    // 2026-12-28 é segunda-feira
    expect(extrairMinutosDia({ seg: 90, ter: 60 }, "2026-12-28")).toBe(90);
    expect(extrairMinutosDia({}, "2026-12-28")).toBe(180);
    expect(extrairMinutosDia({ seg: 0 }, "2026-12-28")).toBe(0);
  });

  it("gera fila executável apenas com estudo novo quando o usuário ainda não tem respostas", () => {
    const resumo = montarResumoHoje({
      hojeIso: "2026-12-26",
      respostas: [],
      catalogo: CATALOGO_SUBTEMAS.slice(0, 10).map((s, idx) => ({
        id: `uuid-${idx}`,
        ...s,
      })),
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config: {
        provasAlvo: [],
        modoTrilha: "hibrido",
        pctRevisao: null,
        agendaFixa: { sab: 90 },
        minutosPorBloco: 30,
      },
      concluidosHojeSlugs: new Set(),
    });

    expect(resumo.metricas.totalRespostas).toBe(0);
    expect(resumo.metricas.minutosHoje).toBe(90);
    expect(resumo.filaHoje).toHaveLength(3); // 90 min / 30 min
    expect(resumo.filaHoje.every((b) => b.tipo === "estudo_novo")).toBe(true);
  });

  it("combina revisões priorizadas e estudo novo, respeita trava em_dia e marca concluídos hoje", () => {
    const cat = CATALOGO_SUBTEMAS.slice(0, 6).map((s, idx) => ({
      id: `uuid-${idx}`,
      ...s,
    }));

    const subFraco = cat[0];
    const subDominado = cat[1];

    const respostas = [
      // Subtema fraco: 5 erros há 10 dias -> deve entrar como revisão prioritária
      ...Array.from({ length: 5 }, (_, i) => ({
        id_questao: `q-fraco-${i}`,
        data_resposta: "2026-12-16",
        acertou: false,
        motivo: "nao_sei" as const,
        dificuldade: "media" as const,
        subtema_id: subFraco.id,
        grande_area: subFraco.grande_area,
        especialidade: subFraco.especialidade,
        tema_central: subFraco.bloco_tema,
        tema: subFraco.subtema,
      })),
      // Subtema dominado: 15 acertos conscientes ontem -> trava em_dia
      ...Array.from({ length: 15 }, (_, i) => ({
        id_questao: `q-dom-${i}`,
        data_resposta: "2026-12-25",
        acertou: true,
        motivo: "acerto_consciente" as const,
        dificuldade: "media" as const,
        subtema_id: subDominado.id,
        grande_area: subDominado.grande_area,
        especialidade: subDominado.especialidade,
        tema_central: subDominado.bloco_tema,
        tema: subDominado.subtema,
      })),
    ];

    const resumo = montarResumoHoje({
      hojeIso: "2026-12-26",
      respostas,
      catalogo: cat,
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [
        { instituicao: "ENARE", subtemaId: subFraco.id },
        { instituicao: "ENARE", subtemaId: subFraco.id },
      ],
      config: {
        provasAlvo: [{ instituicao: "ENARE", peso: 3 }],
        modoTrilha: "hibrido",
        pctRevisao: 50,
        agendaFixa: { sab: 90 },
      },
      concluidosHojeSlugs: new Set([subFraco.slug]),
    });

    const revItem = resumo.filaHoje.find(
      (b) => b.subtemaSlug === subFraco.slug,
    );
    expect(revItem).toBeDefined();
    expect(revItem?.tipo).toBe("revisao");
    expect(revItem?.concluidoHoje).toBe(true);
    expect(resumo.revisoesEmDia.some((r) => r.subtemaSlug === subDominado.slug)).toBe(
      true,
    );
    expect(resumo.metricas.concluidosHoje).toBe(1);
  });
});

describe("Bloco 5A — Serviço puro do Drawer de 6 Grandes Áreas", () => {
  it("agrega motivos de erro, desempenho efetivo e questões recentes por caminho da árvore", () => {
    const raw = JSON.stringify([
      {
        id_questao: "4000001",
        data: "2026-12-20",
        acertou: false,
        motivo: "confundi",
        grande_area: "Ginecologia",
        especialidade: "Ginecologia",
        tema_central: "Amenorreias",
        tema: "Amenorreia Primária",
        tema_path: "Ginecologia[$$]Amenorreias[$$]Amenorreia Primária",
        dificuldade: "media",
      },
      {
        id_questao: "4000002",
        data: "2026-12-24",
        acertou: true,
        motivo: "acerto_consciente",
        grande_area: "Obstetrícia",
        especialidade: "Obstetrícia",
        tema_central: "Pré-natal",
        tema: "Rotina",
        tema_path: "Obstetrícia[$$]Pré-natal[$$]Rotina",
        dificuldade: "facil",
      },
    ]);

    const parsed = parseRespostasJson(raw);
    const detalhes = construirDetalhesPorNo(parsed.validos);

    const goRoot = detalhes["Ginecologia e Obstetrícia"];
    expect(goRoot).toBeDefined();
    expect(goRoot.total).toBe(2);
    expect(goRoot.acertos).toBe(1);
    expect(goRoot.motivos.confundi).toBe(1);
    expect(goRoot.motivos.acerto_consciente).toBe(1);
    expect(goRoot.recentes[0].id_questao).toBe("4000002");

    const ginNode = detalhes["Ginecologia e Obstetrícia > Ginecologia"];
    expect(ginNode?.total).toBe(1);
    expect(ginNode?.motivos.confundi).toBe(1);
  });
});

describe("Bloco 5A — Preparação de upsert CSV de Provas", () => {
  it("vincula subtema_id do catálogo quando há correspondência no CSV classificado", () => {
    const csv = [
      "questao_num;id_questao;ano;uf;instituicao;modalidade;esfera;nivel;gabarito;anulada;tags_estrategia;trecho_enunciado;grande_area;especialidade;tema_central;subtema",
      "1;4000999;2026;MG;IPSEMG;Acesso Direto;Estadual;R1;A;false;Ginecologia;Paciente com amenorreia...;Ginecologia;Ginecologia;Amenorreia;Amenorreia",
    ].join("\n");

    const parsed = parseProvasCsv(csv);
    const slugToUuid = new Map<string, string>();
    for (const s of CATALOGO_SUBTEMAS) {
      slugToUuid.set(s.slug, `uuid-${s.slug}`);
    }

    const rows = prepararLinhasProvasUpsert(parsed.validos, slugToUuid);
    expect(rows).toHaveLength(1);
    expect(rows[0].chave_unica).toBe("4000999");
    expect(rows[0].grande_area).toBe("Ginecologia e Obstetrícia");
    expect(rows[0].subtema_id).toBeTruthy();
  });
});
