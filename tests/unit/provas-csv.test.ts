import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { computeProvasMerge, parseProvasCsv } from "@/lib/parsers/provas-csv";

describe("provas-csv parser (SPEC-006)", () => {
  it("parseia fixture CSV com delimitador ';', aspas escapadas, anuladas e linhas sem classificação", () => {
    const raw = fs.readFileSync(
      path.resolve(process.cwd(), "tests/fixtures/provas-sample.csv"),
      "utf8",
    );
    const result = parseProvasCsv(raw);

    expect(result.delimiter).toBe(";");
    expect(result.invalidos).toHaveLength(0);
    expect(result.validos).toHaveLength(5);

    // Aspas escapadas preservadas
    expect(result.validos[1].tags_estrategia).toBe(
      "Classificação da Cirurgia; Contaminação",
    );
    expect(result.validos[1].trecho_enunciado).toContain('"ferida operatória"');

    // Fallback determinístico de chave_unica quando id_questao está ausente
    expect(result.validos[3].id_questao).toBeNull();
    expect(result.validos[3].chave_unica).toBe("USP-SP|2025|4");
    expect(result.validos[3].anulada).toBe(true);
    expect(result.validos[3].grande_area).toBe("Ginecologia e Obstetrícia");

    // Linha 5 sem classificação sinalizada como pendente (sem abortar)
    expect(result.validos[4].classificacao_pendente).toBe(true);
    expect(result.semClassificacao).toBe(1);
  });

  it("aceita delimitador ',' e UTF-8 com BOM", () => {
    const csv =
      "\uFEFFquestao_num,id_questao,ano,instituicao,gabarito,grande_area,tema_central,subtema\n" +
      "10,4000123456,2026,ENARE,B,Clínica Médica,CARDIOLOGIA 01,Choque\n";

    const result = parseProvasCsv(csv);
    expect(result.delimiter).toBe(",");
    expect(result.validos).toHaveLength(1);
    expect(result.validos[0].chave_unica).toBe("4000123456");
    expect(result.validos[0].instituicao).toBe("ENARE");
  });

  it("reporta linhas inválidas sem abortar a prévia e faz upsert idempotente", () => {
    const csv =
      "questao_num;id_questao;ano;instituicao;grande_area;tema_central;subtema\n" +
      "1;4000297235;2027;IPSEMG;Cirurgia;TEMAS GERAIS EM CIRURGIA;Temas Gerais em Cirurgia\n" +
      "abc;4000000001;1800;;Cirurgia;TRAUMA;Trauma\n";

    const parsed = parseProvasCsv(csv);
    expect(parsed.validos).toHaveLength(1);
    expect(parsed.invalidos).toHaveLength(1);

    const merge = computeProvasMerge(parsed.validos, new Set(["4000297235"]));
    expect(merge.novos).toHaveLength(0);
    expect(merge.atualizaveis).toHaveLength(1);
  });

  it("remove bytes nulos (\\u0000) vindos de PDFs para evitar erro UTF-8 no PostgreSQL", () => {
    const csv =
      "questao_num;id_questao;ano;instituicao;trecho_enunciado;grande_area;tema_central;subtema\n" +
      "1;4000269083;2026;SUS SP;Paciente com dor\u0000 abdominal;Cirurgia;ABDOME AGUDO;Abdome Agudo Obstrutivo\n";

    const parsed = parseProvasCsv(csv);
    expect(parsed.validos).toHaveLength(1);
    expect(parsed.validos[0].instituicao).toBe("SUS-SP");
    expect(parsed.validos[0].trecho_enunciado).toBe("Paciente com dor abdominal");
    expect(parsed.validos[0].trecho_enunciado).not.toContain("\u0000");
  });

  it("unifica variações de nome de banca vindas de cabeçalhos de PDF", () => {
    const csv =
      "questao_num;id_questao;ano;instituicao;grande_area;tema_central;subtema\n" +
      "1;4000000011;2026;HIAE;Cirurgia;TRAUMA;Trauma -Choque\n" +
      "2;4000000012;2026;PSU MG;Cirurgia;TRAUMA;Trauma -Choque\n" +
      "3;4000000013;2026;UNIFESP (Hospital Universitário da UNIFESP);Cirurgia;TRAUMA;Trauma -Choque\n" +
      "4;4000000014;2026;RP (Hospital das Clínicas da Faculdade de Medicina de Ribeirão Preto da USP);Cirurgia;TRAUMA;Trauma -Choque\n";

    const parsed = parseProvasCsv(csv);
    expect(parsed.validos.map((v) => v.instituicao)).toEqual([
      "EINSTEIN",
      "PSU-MG",
      "UNIFESP",
      "USP-RP",
    ]);
  });
});
