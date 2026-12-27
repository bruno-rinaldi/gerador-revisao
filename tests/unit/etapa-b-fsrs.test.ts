import { describe, it, expect } from "vitest";
import {
  calcularDesempenhoEfetivo,
  calcularEstadoFsrs,
  calcularRegimeDescansoTerco,
} from "@/lib/algoritmo";
import {
  gerarArquivoPromptSocratico,
  gerarPromptSocratico,
  podeUsarPromptSocratico,
} from "@/lib/prompt-socratico";
import { resolverDiretorioPrompts } from "@/lib/local-folder-export";
import { calcularAnaliseDesempenho } from "@/lib/estatisticas-service";
import { construirDetalhesPorNo } from "@/lib/areas-view-service";
import { montarResumoHoje } from "@/lib/hoje-service";
import { gerarProjecao28Dias } from "@/lib/agenda-service";
import type { CatalogoDbRow } from "@/lib/catalogo-service";

describe("Etapa B — Motor FSRS (S, D, R) e Etiquetas Cirúrgicas", () => {
  it("trata 'chute' com peso 0.0 (equivalente a erro) para evitar falso domínio", () => {
    const chutes = Array.from({ length: 10 }, (_, i) => ({
      data: `2026-12-${String(10 + i).padStart(2, "0")}`,
      acertou: true,
      motivo: "chute" as const,
      dificuldade: "media" as const,
    }));

    expect(calcularDesempenhoEfetivo(chutes)).toBe(0);
  });

  it("separa 'interpretacao' e 'atencao' como Erros de Execução sem derrubar a Estabilidade S", () => {
    const sessaoSolida = [
      ...Array.from({ length: 5 }, () => ({
        data: "2026-12-10",
        acertou: true,
        motivo: "acerto_consciente" as const,
        dificuldade: "media" as const,
      })),
      ...Array.from({ length: 5 }, () => ({
        data: "2026-12-15",
        acertou: true,
        motivo: "acerto_consciente" as const,
        dificuldade: "media" as const,
      })),
    ];

    const comErrosExecucao = [
      ...sessaoSolida,
      {
        data: "2026-12-15",
        acertou: false,
        motivo: "atencao" as const,
        dificuldade: "media" as const,
      },
      {
        data: "2026-12-15",
        acertou: false,
        motivo: "interpretacao" as const,
        dificuldade: "media" as const,
      },
    ];

    const fsrsLimpo = calcularEstadoFsrs(sessaoSolida, {
      hojeIso: "2026-12-20",
    });
    const fsrsComExec = calcularEstadoFsrs(comErrosExecucao, {
      hojeIso: "2026-12-20",
    });

    // Erros de execução NÃO derrubam a Estabilidade S, mas disparam alerta de execução
    expect(fsrsComExec.estabilidadeDias).toBe(fsrsLimpo.estabilidadeDias);
    expect(fsrsComExec.errosExecucao).toBe(2);
    expect(fsrsComExec.alertaExecucao).toBe(true);
  });

  it("aplica teto dinâmico de ~20% dos dias restantes na reta final", () => {
    const forte = [
      ...Array.from({ length: 8 }, () => ({
        data: "2026-10-01",
        acertou: true,
        motivo: "acerto_consciente" as const,
        dificuldade: "dificil" as const,
      })),
      ...Array.from({ length: 8 }, () => ({
        data: "2026-10-15",
        acertou: true,
        motivo: "acerto_consciente" as const,
        dificuldade: "dificil" as const,
      })),
      ...Array.from({ length: 8 }, () => ({
        data: "2026-11-01",
        acertou: true,
        motivo: "acerto_consciente" as const,
        dificuldade: "dificil" as const,
      })),
    ];

    const normal = calcularEstadoFsrs(forte, { hojeIso: "2026-11-05" });
    const retaFinal = calcularEstadoFsrs(forte, {
      hojeIso: "2026-11-05",
      diasAteProvaPrioritaria: 25,
    });

    expect(retaFinal.intervaloAlvoDias).toBeLessThanOrEqual(5); // 20% de 25d = 5d
    expect(retaFinal.intervaloAlvoDias).toBeLessThan(normal.intervaloAlvoDias);
  });

  it("calcula o regime de descanso progressivo por terços da preparação", () => {
    const t1 = calcularRegimeDescansoTerco({
      hojeIso: "2027-01-15",
      inicioIso: "2026-12-27",
      fimIso: "2027-09-18",
    });
    const t2 = calcularRegimeDescansoTerco({
      hojeIso: "2027-05-10",
      inicioIso: "2026-12-27",
      fimIso: "2027-09-18",
    });
    const t3Fim = calcularRegimeDescansoTerco({
      hojeIso: "2027-09-01",
      inicioIso: "2026-12-27",
      fimIso: "2027-09-18",
    });

    expect(t1.terco).toBe(1);
    expect(t1.extrasMes).toBe(2);
    expect(t2.terco).toBe(2);
    expect(t2.extrasMes).toBe(1);
    expect(t3Fim.terco).toBe(3);
    expect(t3Fim.frequenciaBase).toBe("quinzenal");
  });
});

describe("Etapa B — Prompt Socrático Blindado e Refino Bayesiano por Banca", () => {
  it("gera prompt socrático com limite de 6 turnos e sem resposta imediata", () => {
    const prompt = gerarPromptSocratico({
      subtemaNome: "Tromboembolismo Pulmonar (TEP)",
      temaCentral: "PNEUMOLOGIA",
      grandeArea: "Clínica Médica",
      motivo: "confundi",
    });
    expect(prompt).toContain("Tromboembolismo Pulmonar (TEP)");
    expect(prompt).toContain("6 turnos");
    expect(prompt).toContain("NÃO dê a resposta completa");
    expect(prompt).toContain("Brasil × Internacional");
    expect(prompt).toContain("[PubMed MCP: PMID]");
  });

  it("restringe a função de Prompt Socrático exclusivamente ao Admin", () => {
    expect(podeUsarPromptSocratico("admin")).toBe(true);
    expect(podeUsarPromptSocratico("user")).toBe(false);
    expect(podeUsarPromptSocratico(null)).toBe(false);
    expect(podeUsarPromptSocratico(undefined)).toBe(false);
  });

  it("usa o caminho completo das questões até o último nível ao formar o Prompt Socrático", () => {
    const promptUnico = gerarPromptSocratico({
      subtemaNome: "Ginecologia",
      caminhoNo: "Ginecologia e Obstetrícia > Ginecologia",
      caminhosQuestoes: [
        "Ginecologia e Obstetrícia > Ginecologia > Patologia Cervical > Rastreamento do Câncer do Colo do Útero",
      ],
      motivo: "nao_sei",
    });

    expect(promptUnico).toContain(
      "Tema/subtema atual: Ginecologia e Obstetrícia > Ginecologia > Patologia Cervical > Rastreamento do Câncer do Colo do Útero.",
    );

    const promptMultiplo = gerarPromptSocratico({
      subtemaNome: "Ginecologia",
      caminhoNo: "Ginecologia e Obstetrícia > Ginecologia",
      caminhosQuestoes: [
        "Ginecologia e Obstetrícia > Ginecologia > Vulvovaginites > Vaginose Bacteriana",
        "Ginecologia e Obstetrícia > Ginecologia > Patologia Cervical > Rastreamento do Câncer do Colo do Útero",
      ],
      motivo: "confundi",
    });

    expect(promptMultiplo).toContain(
      "Tema/subtema atual: Ginecologia e Obstetrícia > Ginecologia.",
    );
    expect(promptMultiplo).toContain(
      "Caminhos específicos das questões erradas (até o último nível):",
    );
    expect(promptMultiplo).toContain(
      "- Ginecologia e Obstetrícia > Ginecologia > Vulvovaginites > Vaginose Bacteriana",
    );
    expect(promptMultiplo).toContain(
      "- Ginecologia e Obstetrícia > Ginecologia > Patologia Cervical > Rastreamento do Câncer do Colo do Útero",
    );
  });

  it("propaga os caminhos até o último nível nos detalhes de /areas (mesmo ao clicar em nó pai)", () => {
    const detalhes = construirDetalhesPorNo([
      {
        source: "estrategia-med",
        id_questao: "q1",
        data: "2026-12-20",
        acertou: false,
        motivo: "nao_sei",
        grande_area: "Ginecologia",
        especialidade: "Ginecologia",
        tema_central: "Patologia Cervical",
        tema: "Rastreamento do Câncer do Colo do Útero",
        tema_path:
          "Ginecologia[$$]Patologia Cervical[$$]Rastreamento do Câncer do Colo do Útero",
        topic_segments: [
          "Ginecologia",
          "Patologia Cervical",
          "Rastreamento do Câncer do Colo do Útero",
        ],
        topicos: [],
        caderno_id: null,
        caderno_nome: null,
        ano_prova: null,
        dificuldade: "media",
        dificuldade_raw: null,
        origem: "QUESTOES",
        data_origem: "api",
      },
    ]);

    const noPai = detalhes["Ginecologia e Obstetrícia > Ginecologia"];
    expect(noPai).toBeDefined();
    expect(noPai.caminhosErrosTeoricos).toEqual([
      "Ginecologia e Obstetrícia > Ginecologia > Patologia Cervical > Rastreamento do Câncer do Colo do Útero",
    ]);
  });

  it("gera arquivo .md padronizado do Prompt Socrático com data invertida, IDs e caminhos completos", () => {
    const arquivo = gerarArquivoPromptSocratico({
      dataIso: "2026-12-27",
      subtemaSlug: "pneumo-tep",
      subtemaNome: "Tromboembolismo Pulmonar (TEP)",
      temaCentral: "PNEUMOLOGIA",
      grandeArea: "Clínica Médica",
      caminhosQuestoes: [
        "Clínica Médica > Pneumologia > Doenças Vasculares > Tromboembolismo Pulmonar",
      ],
      errosIds: ["5001", "5002"],
      motivo: "confundi",
    });

    expect(arquivo.fileName).toBe("2026-12-27_prompt_pneumo-tep.md");
    expect(arquivo.content).toContain("# Prompt Socrático — Tromboembolismo Pulmonar (TEP)");
    expect(arquivo.content).toContain("- **Data:** 2026-12-27");
    expect(arquivo.content).toContain("5001, 5002");
    expect(arquivo.content).toContain(
      "Clínica Médica > Pneumologia > Doenças Vasculares > Tromboembolismo Pulmonar",
    );
    expect(arquivo.content).toContain("```text");
  });

  it("resolve a subpasta prompts/ automaticamente ao vincular sessoes-socraticas ou prompts", async () => {
    const promptsDir = {
      name: "prompts",
      getDirectoryHandle: async () => promptsDir,
    };
    const rootDir = {
      name: "sessoes-socraticas",
      getDirectoryHandle: async (name: string) => {
        expect(name).toBe("prompts");
        return promptsDir;
      },
    };

    const viaRoot = await resolverDiretorioPrompts(rootDir);
    const viaPrompts = await resolverDiretorioPrompts(promptsDir);

    expect(viaRoot).toBe(promptsDir);
    expect(viaPrompts).toBe(promptsDir);
  });

  it("aplica suavização Bayesiana, perfil da banca e fallback por caderno_nome em /estatisticas", () => {
    const cat: CatalogoDbRow[] = [
      {
        id: "s1",
        slug: "trauma-choque",
        grande_area: "Cirurgia",
        especialidade: "Cirurgia",
        bloco_tema: "TRAUMA",
        subtema: "Trauma - Choque",
        subtema_secundario: null,
        nivel_complexidade: 1,
        ordem_pedagogica: 1,
        aliases: [],
        ativo: true,
      },
    ];

    const res = calcularAnaliseDesempenho({
      respostas: [
        {
          id_questao: "999999",
          data_resposta: "2026-12-20",
          acertou: false,
          motivo: "nao_sei",
          dificuldade: "dificil",
          grande_area: "Cirurgia",
          especialidade: "Cirurgia",
          tema_central: "TRAUMA",
          caderno_nome: "USP RP 2026",
          subtema_id: "s1",
        },
        ...Array.from({ length: 10 }, (_, i) => ({
          id_questao: `g-${i}`,
          data_resposta: "2026-12-21",
          acertou: true,
          motivo: "acerto_consciente" as const,
          dificuldade: "media" as const,
          grande_area: "Clínica Médica",
          especialidade: "Cardiologia",
          tema_central: "CARDIOLOGIA",
          caderno_nome: "Revisão Geral",
          subtema_id: null,
        })),
      ],
      provas: [
        {
          instituicao: "USP RP",
          ano: 2026,
          id_questao: "4000001",
          grande_area: "Cirurgia",
          tema_central: "TRAUMA",
          subtema_id: "s1",
        },
      ],
      catalogo: cat,
      provasAlvo: [{ instituicao: "USP RP", peso: 3 }],
      snapshots: [],
    });

    const usprp = res.predicoesProvas[0];
    // Com suavização Bayesiana (m=5), 1 erro isolado em TRAUMA não despenca a nota para 0%
    expect(usprp.notaEstimadaPct).toBeGreaterThan(40);
    expect(usprp.perfilDificuldade).toContain("Muito Alta");
    // Fallback por caderno_nome "USP RP 2026" contabiliza 1 questão na própria banca
    expect(usprp.naPropriaBanca.total).toBe(1);
  });

  it("integra FSRS, bloco padrão 45 min, modo Reta Final, alertas e IDs de erro em montarResumoHoje", () => {
    const cat = [
      {
        id: "sub-1",
        slug: "pneumo-tep",
        grande_area: "Clínica Médica" as const,
        especialidade: "Pneumologia",
        bloco_tema: "PNEUMOLOGIA 1",
        subtema: "Tromboembolismo Pulmonar",
        nivel_complexidade: 2 as const,
        ordem_pedagogica: 1,
      },
      {
        id: "sub-2",
        slug: "cardio-has",
        grande_area: "Clínica Médica" as const,
        especialidade: "Cardiologia",
        bloco_tema: "CARDIOLOGIA",
        subtema: "Hipertensão Arterial",
        nivel_complexidade: 1 as const,
        ordem_pedagogica: 2,
      },
    ];

    const respostas = [
      {
        id_questao: "5001",
        data_resposta: "2026-09-10",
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
        id_questao: "5002",
        data_resposta: "2026-09-11",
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
        id_questao: "5003",
        data_resposta: "2026-09-12",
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
        id_questao: "5004",
        data_resposta: "2026-09-13",
        acertou: false,
        motivo: "atencao" as const,
        dificuldade: "facil" as const,
        subtema_id: "sub-1",
        grande_area: "Clínica Médica",
        especialidade: "Pneumologia",
        tema_central: "PNEUMOLOGIA",
        tema: "Tromboembolismo Pulmonar",
      },
      {
        id_questao: "5005",
        data_resposta: "2026-09-14",
        acertou: false,
        motivo: "interpretacao" as const,
        dificuldade: "facil" as const,
        subtema_id: "sub-1",
        grande_area: "Clínica Médica",
        especialidade: "Pneumologia",
        tema_central: "PNEUMOLOGIA",
        tema: "Tromboembolismo Pulmonar",
      },
    ];

    // 2026-09-21 é segunda-feira e posterior à data limite 2026-09-18 -> Reta Final (dia útil)
    const resumo = montarResumoHoje({
      hojeIso: "2026-09-21",
      respostas,
      catalogo: cat,
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config: {
        provasAlvo: [{ instituicao: "ENARE", peso: 3, dataProva: "2026-10-15" }],
        modoTrilha: "hibrido",
        pctRevisao: 40,
        agendaFixa: { seg: 90 },
        dataLimiteMateriaNova: "2026-09-18",
      },
      concluidosHojeSlugs: new Set(),
    });

    expect(resumo.metricas.emRetaFinal).toBe(true);
    expect(resumo.metricas.pctRevisao).toBe(100);
    expect(resumo.metricas.minutosPorBloco).toBe(45);
    expect(resumo.metricas.metaQuestoesDia).toBe(50);

    const tep = resumo.filaHoje.find((b) => b.subtemaSlug === "pneumo-tep");
    expect(tep).toBeDefined();
    expect(tep?.minutosEstimados).toBe(45);
    expect(tep?.errosIds).toHaveLength(5);
    expect(tep?.temErroTeorico).toBe(true);
    expect(tep?.motivoDominante).toBe("nao_sei");
    expect(tep?.alertaExecucao).toBe(true);
    expect(tep?.alertaTeoria).toBe(true);
    expect(tep?.estabilidadeDias).toBeGreaterThan(0);
  });

  it("não gera revisão no mesmo dia do 1º estudo, mas agenda a 1ª revisão em dia posterior na Agenda 28d", () => {
    const cat: CatalogoDbRow[] = [
      {
        id: "sub-novo-hoje",
        slug: "cardio-ic",
        grande_area: "Clínica Médica",
        especialidade: "Cardiologia",
        bloco_tema: "CARDIOLOGIA",
        subtema: "Insuficiência Cardíaca Aguda",
        subtema_secundario: null,
        nivel_complexidade: 1,
        ordem_pedagogica: 1,
        aliases: [],
        ativo: true,
      },
      {
        id: "sub-outro",
        slug: "pneumo-dpoc",
        grande_area: "Clínica Médica",
        especialidade: "Pneumologia",
        bloco_tema: "PNEUMOLOGIA",
        subtema: "DPOC",
        subtema_secundario: null,
        nivel_complexidade: 1,
        ordem_pedagogica: 2,
        aliases: [],
        ativo: true,
      },
    ];

    // Usuário estudou IC Aguda pela 1ª vez HOJE (2026-12-28, segunda) e errou todas
    const respostasHoje = Array.from({ length: 5 }, (_, i) => ({
      id_questao: `ic-${i}`,
      data_resposta: "2026-12-28",
      acertou: false,
      motivo: "nao_sei" as const,
      dificuldade: "media" as const,
      subtema_id: "sub-novo-hoje",
      grande_area: "Clínica Médica",
      especialidade: "Cardiologia",
      tema_central: "CARDIOLOGIA",
      tema: "Insuficiência Cardíaca Aguda",
    }));

    // 1. Em Hoje (/): NÃO aparece como tarefa de revisão hoje, fica protegido em revisoesEmDia
    const resumoHoje = montarResumoHoje({
      hojeIso: "2026-12-28",
      respostas: respostasHoje,
      catalogo: cat,
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config: {
        provasAlvo: [],
        modoTrilha: "hibrido",
        pctRevisao: 50,
        agendaFixa: { seg: 90, ter: 90, qua: 90, qui: 90, sex: 90, sab: 90, dom: 0 },
      },
      concluidosHojeSlugs: new Set(),
    });

    expect(
      resumoHoje.filaHoje.some(
        (b) => b.subtemaSlug === "cardio-ic" && b.tipo === "revisao",
      ),
    ).toBe(false);
    const protegido = resumoHoje.revisoesEmDia.find(
      (r) => r.subtemaSlug === "cardio-ic",
    );
    expect(protegido).toBeDefined();
    expect(protegido?.intervaloAlvoDias).toBeGreaterThanOrEqual(1);
    expect(protegido?.justificativa).toContain("1º estudo hoje");

    // 2. Em Agenda 28d (/agenda): NÃO aparece no dia 0 (hoje), mas É agendada em dia posterior (>= 1)
    const dias28 = gerarProjecao28Dias({
      inicioIso: "2026-12-28",
      catalogo: cat,
      respostas: respostasHoje,
      progressoPorSubtemaId: new Map(),
      provasQuestoes: [],
      config: {
        provasAlvo: [],
        modoTrilha: "hibrido",
        pctRevisao: 50,
        agendaFixa: { seg: 90, ter: 90, qua: 90, qui: 90, sex: 90, sab: 90, dom: 0 },
      },
    });

    expect(
      dias28[0].blocos.some(
        (b) => b.subtemaSlug === "cardio-ic" && b.tipo === "revisao",
      ),
    ).toBe(false);

    const diaAgendadoIdx = dias28.findIndex(
      (d, idx) =>
        idx >= 1 &&
        d.blocos.some(
          (b) => b.subtemaSlug === "cardio-ic" && b.tipo === "revisao",
        ),
    );
    expect(diaAgendadoIdx).toBeGreaterThanOrEqual(1);
  });
});
