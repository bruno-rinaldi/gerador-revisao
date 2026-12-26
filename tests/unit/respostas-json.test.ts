import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  computeRespostasMerge,
  parseRespostasJson,
  splitTopicPath,
} from "@/lib/parsers/respostas-json";

describe("respostas-json parser (SPEC-005)", () => {
  it("normaliza segmentos de tema_path removendo espaços extras com [$$] ou >", () => {
    expect(
      splitTopicPath(
        "Outros [$$]Psiquiatria[$$]Transtornos do Humor[$$]Depressão",
      ),
    ).toEqual(["Outros", "Psiquiatria", "Transtornos do Humor", "Depressão"]);

    expect(splitTopicPath("Clínica Médica > Cardiologia > HAS")).toEqual([
      "Clínica Médica",
      "Cardiologia",
      "HAS",
    ]);
  });

  it("importa 100% de fixture no formato legado v2.7-rt (array puro)", () => {
    const raw = fs.readFileSync(
      path.resolve(process.cwd(), "tests/fixtures/respostas-sample.json"),
      "utf8",
    );
    const result = parseRespostasJson(raw);

    expect(result.schemaVersion).toBe("0.9-legacy");
    expect(result.invalidos).toHaveLength(0);
    expect(result.validos).toHaveLength(3);
    expect(result.validos[1]).toMatchObject({
      id_questao: "4000292930",
      acertou: true,
      motivo: "chute",
    });
    expect(result.validos[2].topic_segments).toEqual([
      "Outros",
      "Psiquiatria",
      "Transtornos do Humor",
      "Transtorno do Humor Bipolar (THB)",
    ]);
  });

  it("importa formato canônico envelope v1.0", () => {
    const payload = JSON.stringify({
      schema_version: "1.0",
      source: "estrategia-med",
      collector_version: "3.0.0",
      exported_at: "2026-12-26T18:30:00Z",
      items: [
        {
          id_questao: "4000295251",
          data: "2026-12-20",
          acertou: false,
          motivo: "interpretacao",
          grande_area: "Cirurgia",
          especialidade: "Urgências Abdominais",
          tema_central: "Abdome Agudo Inflamatório",
          tema: "Colecistite Aguda",
        },
      ],
    });

    const result = parseRespostasJson(payload);
    expect(result.schemaVersion).toBe("1.0");
    expect(result.source).toBe("estrategia-med");
    expect(result.validos).toHaveLength(1);
    expect(result.invalidos).toHaveLength(0);
  });

  it("rejeita datas inválidas como 0-12-31 ou ano < 2020 sem abortar itens válidos", () => {
    const payload = JSON.stringify([
      {
        id_questao: "4000111111",
        data: "0-12-31",
        acertou: false,
        grande_area: "Cirurgia",
        especialidade: "Trauma",
        tema_central: "Trauma",
        tema: "Choque",
      },
      {
        id_questao: "4000222222",
        data: "2026-12-26",
        acertou: true,
        grande_area: "Pediatria",
        especialidade: "Imunizações",
        tema_central: "Imunizações",
        tema: "BCG",
      },
    ]);

    const result = parseRespostasJson(payload);
    expect(result.validos).toHaveLength(1);
    expect(result.invalidos).toHaveLength(1);
    expect(result.invalidos[0].index).toBe(0);
  });

  it("garante idempotência, merge sem regressão e bloqueio de cadernos ignorados (ex: mel)", () => {
    const existing = [
      {
        source: "estrategia-med",
        id_questao: "4000268027",
        data: "2026-12-19",
        acertou: false,
        motivo: "nao_classificado" as const,
        grande_area: "Pediatria",
        especialidade: "Emergências Pediátricas",
        tema_central: "Corpo Estranho/Engasgo",
        tema: "Broncoscopia",
        tema_path: "Pediatria[$$]Emergências Pediátricas",
        topic_segments: ["Pediatria", "Emergências Pediátricas"],
        topicos: [],
        caderno_id: null,
        caderno_nome: "IPSEMG",
        ano_prova: 2026,
        dificuldade: "desconhecida" as const,
        dificuldade_raw: null,
        origem: "QUESTOES",
        data_origem: "api" as const,
      },
      {
        source: "estrategia-med",
        id_questao: "4000286867",
        data: "2026-12-22",
        acertou: false,
        motivo: "atencao" as const,
        grande_area: "Cirurgia",
        especialidade: "Urologia",
        tema_central: "Câncer de Próstata",
        tema: "Rastreamento",
        tema_path: null,
        topic_segments: [],
        topicos: [],
        caderno_id: null,
        caderno_nome: "feluma",
        ano_prova: 2027,
        dificuldade: "media" as const,
        dificuldade_raw: "MEDIUM",
        origem: "QUESTOES",
        data_origem: "api" as const,
      },
    ];

    const parsed = parseRespostasJson(
      JSON.stringify([
        // Reclassificação: deve atualizar nao_classificado -> confundi
        {
          id_questao: "4000268027",
          data: "2026-12-19",
          acertou: false,
          motivo: "confundi",
          grande_area: "Pediatria",
          especialidade: "Emergências Pediátricas",
          tema_central: "Corpo Estranho/Engasgo",
          tema: "Broncoscopia",
        },
        // Tentativa de regressão: nao_classificado NÃO pode sobrescrever atencao
        {
          id_questao: "4000286867",
          data: "2026-12-22",
          acertou: false,
          motivo: "nao_classificado",
          grande_area: "pendente",
          especialidade: "pendente",
          tema_central: "pendente",
          tema: "pendente",
        },
        // Caderno bloqueado "mel"
        {
          id_questao: "4000999999",
          data: "2026-12-26",
          acertou: true,
          caderno_nome: "Mel",
          grande_area: "Pediatria",
          especialidade: "Imunizações",
          tema_central: "Imunizações",
          tema: "Vacinas",
        },
        // Nova tentativa em outra data da mesma questão -> deve entrar como nova
        {
          id_questao: "4000268027",
          data: "2026-12-26",
          acertou: true,
          motivo: "acerto_consciente",
          grande_area: "Pediatria",
          especialidade: "Emergências Pediátricas",
          tema_central: "Corpo Estranho/Engasgo",
          tema: "Broncoscopia",
        },
      ]),
    );

    const merge = computeRespostasMerge(parsed.validos, existing, ["mel"]);
    expect(merge.novos).toHaveLength(1);
    expect(merge.novos[0].data).toBe("2026-12-26");
    expect(merge.atualizaveis).toHaveLength(1);
    expect(merge.atualizaveis[0].motivo).toBe("confundi");
    expect(merge.duplicadosIgnorados).toHaveLength(1);
    expect(merge.bloqueadosPorCaderno).toHaveLength(1);
  });
});
