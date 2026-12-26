import { describe, expect, it } from "vitest";
import {
  GRANDES_AREAS,
  OUTROS_ESPECIALIDADES,
  construirArvore6Areas,
  normalizarGrandeArea,
  vincularSubtema,
} from "@/lib/areas";
import { CATALOGO_SUBTEMAS } from "@/lib/catalogo-subtemas";
import { parseRespostasJson } from "@/lib/parsers/respostas-json";

describe("catalogo-subtemas e 6 Grandes Áreas (RF03 / SPEC-007)", () => {
  it("contém exatamente 202 subtemas teóricos da Trilha ENARE com slugs únicos e níveis 1..3", () => {
    expect(CATALOGO_SUBTEMAS).toHaveLength(202);

    const slugs = new Set(CATALOGO_SUBTEMAS.map((s) => s.slug));
    expect(slugs.size).toBe(202);

    const nivel1 = CATALOGO_SUBTEMAS.filter((s) => s.nivel_complexidade === 1);
    const nivel2 = CATALOGO_SUBTEMAS.filter((s) => s.nivel_complexidade === 2);
    const nivel3 = CATALOGO_SUBTEMAS.filter((s) => s.nivel_complexidade === 3);
    expect(nivel1.length).toBe(77);
    expect(nivel2.length).toBe(78);
    expect(nivel3.length).toBe(47);

    for (const s of CATALOGO_SUBTEMAS) {
      expect(GRANDES_AREAS).toContain(s.grande_area);
    }
  });

  it("normaliza corretamente as 6 Grandes Áreas, unificando GO e isolando os 4 itens de Outros", () => {
    expect(normalizarGrandeArea("Ginecologia")).toBe(
      "Ginecologia e Obstetrícia",
    );
    expect(normalizarGrandeArea("Obstetrícia")).toBe(
      "Ginecologia e Obstetrícia",
    );
    expect(normalizarGrandeArea("Dermatologia")).toBe("Clínica Médica");
    expect(normalizarGrandeArea("Cardiologia")).toBe("Clínica Médica");
    expect(normalizarGrandeArea("Preventiva")).toBe("Medicina Preventiva");
    expect(normalizarGrandeArea("Psiquiatria")).toBe("Outros");
    expect(normalizarGrandeArea("Ortopedia")).toBe("Outros");
    expect(normalizarGrandeArea("Oftalmologia")).toBe("Outros");
    expect(normalizarGrandeArea("Otorrinolaringologia")).toBe("Outros");
    expect(OUTROS_ESPECIALIDADES).toEqual([
      "Psiquiatria",
      "Oftalmologia",
      "Otorrinolaringologia",
      "Ortopedia",
    ]);
  });

  it("monta árvore com exatamente 6 raízes, GO dividido em Ginecologia/Obstetrícia e Outros dinâmico", () => {
    const parsed = parseRespostasJson(
      JSON.stringify([
        {
          id_questao: "1",
          data: "2026-12-26",
          acertou: true,
          grande_area: "Ginecologia",
          especialidade: "Ginecologia endócrina",
          tema_central: "Amenorreias",
          tema: "Síndrome de Rokitansky",
          tema_path:
            "Ginecologia[$$]Ginecologia endócrina[$$]Amenorreias[$$]Síndrome de Rokitansky",
        },
        {
          id_questao: "2",
          data: "2026-12-26",
          acertou: false,
          grande_area: "Outros",
          especialidade: "Oftalmologia",
          tema_central: "Glaucoma",
          tema: "Glaucoma Agudo",
          tema_path: "Outros[$$]Oftalmologia[$$]Glaucoma[$$]Glaucoma Agudo",
        },
        {
          id_questao: "3",
          data: "2026-12-26",
          acertou: true,
          grande_area: "Outros",
          especialidade: "Psiquiatria",
          tema_central: "Transtornos do Humor",
          tema: "Depressão",
          tema_path: "Outros [$$]Psiquiatria[$$]Transtornos do Humor[$$]Depressão",
        },
      ]),
    );

    const arvore = construirArvore6Areas(parsed.validos);
    expect(arvore.map((n) => n.nome)).toEqual([...GRANDES_AREAS]);

    const go = arvore.find((n) => n.nome === "Ginecologia e Obstetrícia")!;
    expect(go.total).toBe(1);
    expect(go.filhos.map((f) => f.nome)).toContain("Ginecologia");

    const outros = arvore.find((n) => n.nome === "Outros")!;
    expect(outros.total).toBe(2);
    expect(outros.filhos.map((f) => f.nome)).toEqual([
      "Psiquiatria",
      "Oftalmologia",
    ]);
  });

  it("vincula respostas reais do Estratégia MED aos subtemas da Trilha ENARE", () => {
    const match1 = vincularSubtema({
      grande_area: "Outros",
      especialidade: "Psiquiatria",
      tema_central: "Transtornos do Humor",
      tema: "Depressão",
    });
    expect(match1?.subtema).toBe("Transtornos do Humor");

    const match2 = vincularSubtema({
      grande_area: "Ginecologia",
      especialidade: "Ginecologia endócrina",
      tema_central: "Amenorreias",
      tema: "Síndrome de Rokitansky",
    });
    expect(match2?.subtema).toBe("Amenorreia");
  });
});
