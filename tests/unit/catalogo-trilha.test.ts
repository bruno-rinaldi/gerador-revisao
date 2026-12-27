import { describe, it, expect } from "vitest";
import {
  limparNumeralTemaCentral,
  parseCatalogoTrilha,
  exportarCatalogoCsv,
  exportarCatalogoJson,
} from "@/lib/parsers/catalogo-trilha";
import {
  vincularSubtemaEstrito,
  calcularDiffCatalogo,
  type CatalogoDbRow,
} from "@/lib/catalogo-service";

describe("SPEC-009 — Parser e Exportador do Catálogo de Trilha", () => {
  it("remove numerais arábicos e romanos apenas ao final do tema_central", () => {
    expect(limparNumeralTemaCentral("CARDIOLOGIA 1")).toBe("CARDIOLOGIA");
    expect(limparNumeralTemaCentral("INFECTOLOGIA 3")).toBe("INFECTOLOGIA");
    expect(limparNumeralTemaCentral("ESPECIALIDADES CIRÚRGICAS II")).toBe(
      "ESPECIALIDADES CIRÚRGICAS",
    );
    expect(limparNumeralTemaCentral("ESPECIALIDADES CIRÚRGICAS I")).toBe(
      "ESPECIALIDADES CIRÚRGICAS",
    );
    expect(limparNumeralTemaCentral("ABDOME AGUDO")).toBe("ABDOME AGUDO");
    expect(limparNumeralTemaCentral("PRÉ-NATAL")).toBe("PRÉ-NATAL");
  });

  it("desdobra termos separados por '+' em subtema_principal em tarefas independentes", () => {
    const csv = [
      "codigo;grande_area;especialidade;tema_central;subtema_principal;subtema_secundario;nivel_complexidade;ordem_pedagogica;aliases;ativo",
      "epidemiologia-parte-3;Medicina Preventiva;Preventiva;EPIDEMIOLOGIA 1;Indicadores Demográficos + Transição Demográfica-Epidemiológica;Medidas Parte III;1;32;Demografia|Transição;true",
    ].join("\n");

    const parsed = parseCatalogoTrilha(csv);
    expect(parsed.invalidos).toHaveLength(0);
    expect(parsed.validos).toHaveLength(2);
    expect(parsed.validos[0].subtema_principal).toBe("Indicadores Demográficos");
    expect(parsed.validos[1].subtema_principal).toBe(
      "Transição Demográfica-Epidemiológica",
    );
    expect(parsed.validos[0].tema_central).toBe("EPIDEMIOLOGIA");
    expect(parsed.validos[0].codigo).not.toBe(parsed.validos[1].codigo);
  });

  it("faz round-trip idempotente em CSV e JSON v1.0", () => {
    const jsonRaw = JSON.stringify({
      schema_version: "1.0",
      catalogo_nome: "Cronograma MG",
      catalogo_versao: "2026.1",
      items: [
        {
          codigo: "cardiologia-has",
          grande_area: "Clínica Médica",
          especialidade: "Cardiologia",
          tema_central: "CARDIOLOGIA 1",
          subtema_principal: "Hipertensão Arterial Sistêmica",
          subtema_secundario: "Tratamento",
          nivel_complexidade: 1,
          ordem_pedagogica: 10,
          aliases: ["HAS", "Hipertensão"],
          ativo: true,
        },
      ],
    });

    const p1 = parseCatalogoTrilha(jsonRaw);
    expect(p1.format).toBe("json");
    expect(p1.validos).toHaveLength(1);
    expect(p1.validos[0].tema_central).toBe("CARDIOLOGIA");

    const csvOut = exportarCatalogoCsv(p1.validos);
    const p2 = parseCatalogoTrilha(csvOut);
    expect(p2.format).toBe("csv");
    expect(p2.validos).toEqual(p1.validos);

    const jsonOut = exportarCatalogoJson(p1.validos);
    const p3 = parseCatalogoTrilha(jsonOut);
    expect(p3.validos).toEqual(p1.validos);
  });

  it("rejeita linhas inválidas (nível fora de 1..3 ou subtema vazio)", () => {
    const csv = [
      "codigo;grande_area;especialidade;tema_central;subtema_principal;subtema_secundario;nivel_complexidade;ordem_pedagogica;aliases;ativo",
      "item-ruim;Cirurgia;Cirurgia;TRAUMA;;Choque;5;1;;true",
    ].join("\n");

    const parsed = parseCatalogoTrilha(csv);
    expect(parsed.validos).toHaveLength(0);
    expect(parsed.invalidos.length).toBeGreaterThan(0);
  });
});

describe("SPEC-009 — Vínculo Estrito e Sincronização Preservando Histórico", () => {
  const catalogoMock: CatalogoDbRow[] = [
    {
      id: "uuid-has",
      slug: "cardiologia-has",
      grande_area: "Clínica Médica",
      especialidade: "Cardiologia",
      bloco_tema: "CARDIOLOGIA",
      subtema: "Hipertensão Arterial Sistêmica",
      subtema_secundario: "Tratamento",
      nivel_complexidade: 1,
      ordem_pedagogica: 1,
      aliases: ["HAS", "Crise Hipertensiva"],
      ativo: true,
    },
    {
      id: "uuid-apendicite",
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

  it("vincula estritamente por codigo -> subtema_principal -> subtema_secundario/aliases e retorna null sem match", () => {
    expect(
      vincularSubtemaEstrito({ codigo: "cardiologia-has" }, catalogoMock)?.id,
    ).toBe("uuid-has");

    expect(
      vincularSubtemaEstrito(
        {
          grande_area: "Clínica Médica",
          tema_central: "Hipertensão Arterial Sistêmica",
        },
        catalogoMock,
      )?.id,
    ).toBe("uuid-has");

    expect(
      vincularSubtemaEstrito(
        { grande_area: "Clínica Médica", tema: "Crise Hipertensiva" },
        catalogoMock,
      )?.id,
    ).toBe("uuid-has");

    expect(
      vincularSubtemaEstrito(
        { grande_area: "Cirurgia", tema: "Apendicite Aguda" },
        catalogoMock,
      )?.id,
    ).toBe("uuid-apendicite");

    // Fora do catálogo -> null (não inventa nem força match frouxo)
    expect(
      vincularSubtemaEstrito(
        {
          grande_area: "Outros",
          especialidade: "Oftalmologia",
          tema_central: "Glaucoma",
          tema: "Glaucoma Agudo",
        },
        catalogoMock,
      ),
    ).toBeNull();
  });

  it("calcula diff marcando itens ausentes como desativados (ativo = false) sem apagar", () => {
    const incoming = [
      {
        codigo: "cardiologia-has",
        grande_area: "Clínica Médica" as const,
        especialidade: "Cardiologia",
        tema_central: "CARDIOLOGIA",
        subtema_principal: "Hipertensão Arterial Sistêmica",
        subtema_secundario: "Tratamento",
        nivel_complexidade: 1 as const,
        ordem_pedagogica: 1,
        aliases: ["HAS"],
        ativo: true,
      },
      {
        codigo: "pediatria-imunizacoes",
        grande_area: "Pediatria" as const,
        especialidade: "Pediatria",
        tema_central: "IMUNIZAÇÕES",
        subtema_principal: "Imunizações",
        subtema_secundario: null,
        nivel_complexidade: 1 as const,
        ordem_pedagogica: 2,
        aliases: ["Vacinação"],
        ativo: true,
      },
    ];

    const diff = calcularDiffCatalogo(incoming, catalogoMock);
    expect(diff.novos).toHaveLength(1);
    expect(diff.novos[0].codigo).toBe("pediatria-imunizacoes");
    expect(diff.atualizados).toHaveLength(1);
    expect(diff.desativarSlugs).toEqual(["abdome-agudo-apendicite"]);
  });
});
