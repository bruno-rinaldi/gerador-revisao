import { describe, expect, it } from "vitest";
import {
  construirSystemInstructionSocratica,
  type ModoPreceptorSocratico,
} from "@/lib/gemini-socratico";
import {
  montarQueryPubMed,
  normalizarResultadosEuropePmc,
} from "@/lib/pubmed-referencias";
import {
  gerarMarkdownConversaSocratica,
  gerarMarkdownReferenciasPubMed,
  slugPastaGrandeArea,
} from "@/lib/socratico-markdown";

describe("P19 + P24 — PubMed/NIH nativo, 3 modos (Vinheta/Feynman/2PL2R) e Exportação Local .md", () => {
  it("monta query médica limpa e normaliza artigos reais do Europe PMC com PMID e link PubMed", () => {
    const q = montarQueryPubMed({
      subtemaNome: "Rastreamento do Câncer de Colo de Útero",
      temaCentral: "Oncologia Ginecológica",
    });
    expect(q.length).toBeGreaterThan(5);
    expect(q.toLowerCase()).toContain("rastreamento");

    const artigos = normalizarResultadosEuropePmc({
      resultList: {
        result: [
          {
            pmid: "38901234",
            title: "Cervical cancer screening guidelines update.",
            journalTitle: "Lancet Oncol",
            pubYear: "2025",
            abstractText: "<p>Primary HPV testing improves sensitivity in screening.</p>",
          },
          {
            pmid: "38901234", // duplicado deve ser ignorado
            title: "Duplicado",
            pubYear: "2025",
          },
          {
            // sem pmid -> ignorado
            title: "Sem PMID",
          },
          {
            pmid: "37845112",
            title: "Management of HSIL in pregnancy.",
            journalTitle: "Obstet Gynecol",
            pubYear: "2024",
            abstractText: "Colposcopy is safe; excision is deferred postpartum.",
          },
        ],
      },
    });

    expect(artigos).toHaveLength(2);
    expect(artigos[0]).toMatchObject({
      pmid: "38901234",
      title: "Cervical cancer screening guidelines update.",
      journal: "Lancet Oncol",
      year: "2025",
      url: "https://pubmed.ncbi.nlm.nih.gov/38901234/",
    });
    expect(artigos[0].abstractSnippet).not.toContain("<p>");
  });

  it("adapta o system instruction para os 3 modos (vinheta, feynman, roteiro_2pl2r) injetando PMIDs e pilares do pré-teste", () => {
    const baseCtx = {
      subtemaNome: "Insuficiência Cardíaca",
      grandeArea: "Clínica Médica",
      temaCentral: "Cardiologia",
      caminhosErros: ["Clínica Médica > Cardiologia > ICFER > Terapia quádrupla"],
      errosIds: ["3001"],
      motivoDominante: "nao_sei" as const,
      usarBuscaWeb: false,
      pilaresPreTeste: ["Terapia quádrupla", "Perfil hemodinâmico"],
      referenciasPubMed: [
        {
          pmid: "39111222",
          title: "Heart Failure Guidelines 2025",
          journal: "Eur Heart J",
          year: "2025",
          url: "https://pubmed.ncbi.nlm.nih.gov/39111222/",
          abstractSnippet: "Quadruple therapy reduces mortality in HFrEF.",
        },
      ],
    };

    const modos: ModoPreceptorSocratico[] = ["vinheta", "feynman", "roteiro_2pl2r"];
    const prompts = Object.fromEntries(
      modos.map((modo) => [
        modo,
        construirSystemInstructionSocratica({ ...baseCtx, modo }),
      ]),
    ) as Record<ModoPreceptorSocratico, string>;

    // Todos injetam PMID real e pilares do Pré-teste
    for (const modo of modos) {
      expect(prompts[modo]).toContain("PubMed: 39111222");
      expect(prompts[modo]).toContain("Perfil hemodinâmico");
    }

    expect(prompts.vinheta).toContain("vinheta clínica");
    expect(prompts.feynman).toMatch(/feynman/i);
    expect(prompts.feynman).toContain("discriminação diferencial");
    expect(prompts.roteiro_2pl2r).toContain("2PL2R");
    expect(prompts.roteiro_2pl2r).toContain("SEM dar as respostas");
  });

  it("gera arquivos Markdown padronizados para conversas/ e referencias/ por pasta de Grande Área", () => {
    expect(slugPastaGrandeArea("Ginecologia e Obstetrícia")).toBe("go");
    expect(slugPastaGrandeArea("Clínica Médica")).toBe("clinica-medica");
    expect(slugPastaGrandeArea("Medicina Preventiva")).toBe("preventiva");

    const conv = gerarMarkdownConversaSocratica({
      dataIso: "2026-12-28",
      subtemaSlug: "ca-colo-utero",
      subtemaNome: "Rastreamento CA Colo",
      grandeArea: "Ginecologia e Obstetrícia",
      modo: "feynman",
      caminhosErros: ["GO > Oncologia > ASC-US"],
      tituloRegra: "ASC-US no SUS",
      regraDeBolso: "25–29a: 12 meses; >=30a: 6 meses.",
      resumoPontosCegos: "Corte etário 25–29 vs >=30.",
      divergenciasBrasilIntl: "SUS vs ASCCP",
      teveTravamento: false,
      mensagens: [
        { role: "user", content: "Explico ASC-US..." },
        { role: "model", content: "Boa síntese [PubMed: 38901234]." },
      ],
      referenciasPubMed: [
        {
          pmid: "38901234",
          title: "Cervical cancer screening",
          journal: "Lancet Oncol",
          year: "2025",
          url: "https://pubmed.ncbi.nlm.nih.gov/38901234/",
          abstractSnippet: "Primary HPV screening.",
        },
      ],
    });

    expect(conv.areaPasta).toBe("go");
    expect(conv.fileName).toBe("2026-12-28_ca-colo-utero.md");
    expect(conv.content).toContain("## 4. Regra de Bolso");
    expect(conv.content).toContain("PubMed: 38901234");
    expect(conv.content).toContain("**Modo:** Feynman");

    const refs = gerarMarkdownReferenciasPubMed({
      dataIso: "2026-12-28",
      subtemaSlug: "ca-colo-utero",
      subtemaNome: "Rastreamento CA Colo",
      grandeArea: "Ginecologia e Obstetrícia",
      referencias: [
        {
          pmid: "38901234",
          title: "Cervical cancer screening",
          journal: "Lancet Oncol",
          year: "2025",
          url: "https://pubmed.ncbi.nlm.nih.gov/38901234/",
          abstractSnippet: "Primary HPV screening.",
        },
      ],
    });

    expect(refs.areaPasta).toBe("go");
    expect(refs.fileName).toBe("ca-colo-utero.md");
    expect(refs.content).toContain("https://pubmed.ncbi.nlm.nih.gov/38901234/");
  });
});
