import { describe, it, expect } from "vitest";
import { calcularAnaliseDesempenho } from "@/lib/estatisticas-service";
import {
  filtrarIdsErrosCopiaveis,
  listarDiasComErros,
  listarTopicosComErros,
} from "@/lib/erros-filter";
import type { CatalogoDbRow } from "@/lib/catalogo-service";

const CATALOGO_MOCK: CatalogoDbRow[] = [
  {
    id: "sub-has",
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
    id: "sub-trauma",
    slug: "trauma-choque",
    grande_area: "Cirurgia",
    especialidade: "Cirurgia",
    bloco_tema: "TRAUMA",
    subtema: "Trauma - Choque",
    subtema_secundario: null,
    nivel_complexidade: 1,
    ordem_pedagogica: 2,
    aliases: ["Choque"],
    ativo: true,
  },
];

describe("Etapa A — Nova Análise de Desempenho & Predição (/estatisticas)", () => {
  it("retorna coleções vazias e ZERO dados fictícios quando não há questões nem provas CSV", () => {
    const res = calcularAnaliseDesempenho({
      respostas: [],
      provas: [],
      catalogo: CATALOGO_MOCK,
      provasAlvo: [],
      snapshots: [],
    });

    expect(res.totalRespostas).toBe(0);
    expect(res.totalProvasQuestoes).toBe(0);
    expect(res.arvoreDesempenho).toEqual([]);
    expect(res.pontosQuadranteAreas).toEqual([]);
    expect(res.pontosQuadranteTemas).toEqual([]);
    expect(res.predicoesProvas).toEqual([]);
    expect(res.evolucaoSnapshots).toEqual([]);
    expect(res.idsErrosCopiaveis).toEqual([]);
    expect(res.errosExecucao.total).toBe(0);
  });

  it("calcula árvore real, quadrantes (Áreas e Temas), erros de execução, IDs copiáveis e predição por banca", () => {
    const respostas = [
      {
        id_questao: "40001001",
        data_resposta: "2026-12-20",
        acertou: true,
        motivo: "acerto_consciente" as const,
        dificuldade: "media" as const,
        grande_area: "Clínica Médica",
        especialidade: "Cardiologia",
        tema_central: "CARDIOLOGIA",
        tema: "HAS",
        tema_path: "Clínica Médica[$$]Cardiologia[$$]Hipertensão Arterial Sistêmica",
        subtema_id: "sub-has",
      },
      {
        id_questao: "40001002",
        data_resposta: "2026-12-21",
        acertou: false,
        motivo: "nao_sei" as const,
        dificuldade: "dificil" as const,
        grande_area: "Cirurgia",
        especialidade: "Cirurgia",
        tema_central: "TRAUMA",
        tema: "Choque",
        tema_path: "Cirurgia[$$]Trauma[$$]Choque",
        subtema_id: "sub-trauma",
      },
      {
        id_questao: "40001003",
        data_resposta: "2026-12-22",
        acertou: false,
        motivo: "atencao" as const,
        dificuldade: "facil" as const,
        grande_area: "Cirurgia",
        especialidade: "Cirurgia",
        tema_central: "TRAUMA",
        tema: "Choque",
        tema_path: "Cirurgia[$$]Trauma[$$]Choque",
        subtema_id: "sub-trauma",
      },
    ];

    const provas = [
      {
        instituicao: "IPSEMG",
        ano: 2026,
        id_questao: "40001002",
        grande_area: "Cirurgia",
        tema_central: "TRAUMA",
        subtema_id: "sub-trauma",
      },
      {
        instituicao: "IPSEMG",
        ano: 2026,
        id_questao: "40001001",
        grande_area: "Clínica Médica",
        tema_central: "CARDIOLOGIA",
        subtema_id: "sub-has",
      },
    ];

    const res = calcularAnaliseDesempenho({
      respostas,
      provas,
      catalogo: CATALOGO_MOCK,
      provasAlvo: [{ instituicao: "IPSEMG", peso: 4 }],
      snapshots: [
        {
          data_snapshot: "2026-12-22",
          total_respostas: 3,
          acerto_geral_pct: 33.3,
          nota_media_q1_pct: 50.0,
        },
      ],
    });

    expect(res.arvoreDesempenho).toHaveLength(2);
    expect(res.pontosQuadranteAreas).toHaveLength(2);
    expect(res.pontosQuadranteTemas.length).toBeGreaterThanOrEqual(2);

    // Erros de execução (interpretacao + atencao) separados de erros teóricos
    expect(res.errosExecucao.atencao).toBe(1);
    expect(res.errosExecucao.total).toBe(1);
    expect(res.idsErrosCopiaveis).toEqual(["40001003", "40001002"]);

    // Predição real para IPSEMG com cruzamento 1:1 de id_questao na própria banca
    expect(res.predicoesProvas).toHaveLength(1);
    const ipsemg = res.predicoesProvas[0];
    expect(ipsemg.instituicao).toBe("IPSEMG");
    expect(ipsemg.tier).toBe("Q1");
    expect(ipsemg.naPropriaBanca.total).toBe(2);
    expect(ipsemg.naPropriaBanca.acertos).toBe(1);
    expect(ipsemg.coberturaPct).toBe(100);
    expect(ipsemg.gargalos.length).toBeGreaterThan(0);
    expect(ipsemg.gargalos[0].tema).toBe("TRAUMA");

    // Filtro de IDs de erros por dia e por tópico
    expect(res.errosCopiaveisDetalhados).toHaveLength(2);
    expect(listarDiasComErros(res.errosCopiaveisDetalhados)).toHaveLength(2);
    expect(listarTopicosComErros(res.errosCopiaveisDetalhados)).toHaveLength(1);
    expect(
      filtrarIdsErrosCopiaveis(res.errosCopiaveisDetalhados, {
        dataIso: "2026-12-21",
      }),
    ).toEqual(["40001002"]);
    expect(
      filtrarIdsErrosCopiaveis(res.errosCopiaveisDetalhados, {
        dataIso: "2026-12-22",
        topico: "TRAUMA · Trauma - Choque",
      }),
    ).toEqual(["40001003"]);
    expect(
      filtrarIdsErrosCopiaveis(res.errosCopiaveisDetalhados, {
        busca: "cardiologia",
      }),
    ).toEqual([]);
  });

  it("retorna até 10 principais gargalos por banca para o Drawer de detalhamento (P23)", () => {
    const catalogo12: CatalogoDbRow[] = Array.from({ length: 12 }, (_, i) => ({
      id: `sub-${i + 1}`,
      slug: `tema-${i + 1}`,
      grande_area: "Clínica Médica",
      especialidade: "Clínica Médica",
      bloco_tema: `TEMA_${i + 1}`,
      subtema: `Subtema ${i + 1}`,
      subtema_secundario: null,
      nivel_complexidade: 1,
      ordem_pedagogica: i + 1,
      aliases: [],
      ativo: true,
    }));

    const provas = catalogo12.map((c, i) => ({
      instituicao: "ENARE",
      ano: 2025,
      id_questao: `pq-${i + 1}`,
      grande_area: "Clínica Médica",
      tema_central: c.bloco_tema,
      subtema_id: c.id,
    }));

    const respostas = catalogo12.map((c, i) => ({
      id_questao: `r-${i + 1}`,
      data_resposta: "2026-12-20",
      acertou: false,
      motivo: "nao_sei" as const,
      dificuldade: "media" as const,
      grande_area: "Clínica Médica",
      especialidade: "Clínica Médica",
      tema_central: c.bloco_tema,
      tema: c.subtema,
      subtema_id: c.id,
    }));

    const res = calcularAnaliseDesempenho({
      respostas,
      provas,
      catalogo: catalogo12,
      provasAlvo: [{ instituicao: "ENARE", peso: 5 }],
      snapshots: [],
    });

    expect(res.predicoesProvas[0].gargalos).toHaveLength(10);
  });

  it("exibe silenciosamente apenas as bancas cadastradas em provasAlvo e ignora provas R+ na predição (P24)", () => {
    const res = calcularAnaliseDesempenho({
      respostas: [
        {
          id_questao: "r-1",
          data_resposta: "2026-12-20",
          acertou: true,
          motivo: "acerto_consciente",
          dificuldade: "media",
          grande_area: "Clínica Médica",
          especialidade: "Clínica Médica",
          tema_central: "CARDIOLOGIA",
          tema: "Insuficiência Cardíaca",
          subtema_id: "sub-cardio",
        },
      ],
      provas: [
        {
          instituicao: "PSU-MG",
          ano: 2025,
          id_questao: "pq-psu-ad",
          modalidade: "Acesso Direto",
          grande_area: "Clínica Médica",
          tema_central: "CARDIOLOGIA",
          subtema_id: "sub-cardio",
        },
        {
          instituicao: "PSU-MG",
          ano: 2025,
          id_questao: "pq-psu-rplus",
          modalidade: "R+ Clínica Médica",
          grande_area: "Clínica Médica",
          tema_central: "CARDIOLOGIA",
          subtema_id: "sub-cardio",
        },
        {
          instituicao: "USP-SP",
          ano: 2025,
          id_questao: "pq-usp-ad",
          modalidade: "Acesso Direto",
          grande_area: "Clínica Médica",
          tema_central: "CARDIOLOGIA",
          subtema_id: "sub-cardio",
        },
      ],
      catalogo: [
        {
          id: "sub-cardio",
          slug: "ic",
          grande_area: "Clínica Médica",
          especialidade: "Clínica Médica",
          bloco_tema: "CARDIOLOGIA",
          subtema: "Insuficiência Cardíaca",
          subtema_secundario: null,
          nivel_complexidade: 1,
          ordem_pedagogica: 1,
          aliases: [],
          ativo: true,
        },
      ],
      provasAlvo: [{ instituicao: "PSU-MG", peso: 5 }],
      snapshots: [],
    });

    // USP-SP não está em provasAlvo -> ocultada silenciosamente
    expect(res.predicoesProvas.map((p) => p.instituicao)).toEqual(["PSU-MG"]);
    // Apenas a questão Acesso Direto conta na predição da PSU-MG (R+ ignorada)
    expect(res.predicoesProvas[0].totalQuestoesBase).toBe(1);
  });
});
