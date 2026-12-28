import type { ModoPreceptorSocratico } from "@/lib/gemini-socratico";
import type { ReferenciaPubMed } from "@/lib/pubmed-referencias";

export function slugPastaGrandeArea(grandeArea: string): string {
  const norm = grandeArea
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (norm.includes("clinica")) return "clinica-medica";
  if (norm.includes("cirurgia")) return "cirurgia";
  if (norm.includes("ginecologia") || norm.includes("obstetricia") || norm === "go") {
    return "go";
  }
  if (norm.includes("pediatria")) return "pediatria";
  if (norm.includes("preventiva") || norm.includes("coletiva") || norm.includes("familia")) {
    return "preventiva";
  }
  return "outros";
}

function sanitizarSlug(raw: string): string {
  return (
    raw
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "sessao"
  );
}

function labelModo(modo: ModoPreceptorSocratico): string {
  if (modo === "feynman") return "Feynman (Explicar Teoria)";
  if (modo === "roteiro_2pl2r") return "Roteiro de Leitura (2PL2R)";
  return "Vinheta Clínica";
}

export function gerarMarkdownConversaSocratica(params: {
  dataIso: string;
  subtemaSlug: string;
  subtemaNome: string;
  grandeArea: string;
  modo: ModoPreceptorSocratico;
  caminhosErros: string[];
  tituloRegra: string;
  regraDeBolso: string;
  resumoPontosCegos: string;
  divergenciasBrasilIntl: string;
  teveTravamento: boolean;
  mensagens: Array<{ role: "user" | "model"; content: string }>;
  referenciasPubMed: ReferenciaPubMed[];
}): { areaPasta: string; fileName: string; content: string } {
  const areaPasta = slugPastaGrandeArea(params.grandeArea);
  const slug = sanitizarSlug(params.subtemaSlug || params.subtemaNome);
  const data = /^\d{4}-\d{2}-\d{2}$/.test(params.dataIso)
    ? params.dataIso
    : "2026-01-01";
  const fileName = `${data}_${slug}.md`;

  const linhas = [
    `# Sessão Socrática — ${params.subtemaNome}`,
    "",
    `- **Data:** ${data}`,
    `- **Grande Área:** ${params.grandeArea}`,
    `- **Modo:** ${labelModo(params.modo)}`,
    `- **Travamento / 2 erros seguidos:** ${params.teveTravamento ? "Sim (sinalizado para reforço)" : "Não"}`,
    ...(params.caminhosErros.length > 0
      ? [
          `- **Caminhos específicos:**`,
          ...params.caminhosErros.map((c) => `  - ${c}`),
        ]
      : []),
    "",
    "## 1. Pontos Cegos Identificados",
    params.resumoPontosCegos.trim() || "_Sem pontos cegos registrados._",
    "",
    "## 2. Divergências Brasil (SUS/MS) × Internacional",
    params.divergenciasBrasilIntl.trim() ||
      "_Sem divergências relevantes registradas nesta sessão._",
    "",
    "## 3. Referências NIH / PubMed Consultadas",
    ...(params.referenciasPubMed.length > 0
      ? params.referenciasPubMed.map(
          (r) =>
            `- [PubMed: ${r.pmid}](${r.url}) — **${r.title}** (${r.journal}, ${r.year})`,
        )
      : ["_Nenhuma referência PubMed anexada nesta sessão._"]),
    "",
    `## 4. Regra de Bolso${params.tituloRegra ? ` — ${params.tituloRegra}` : ""}`,
    params.regraDeBolso.trim() || "_Não preenchida._",
    "",
    "## 5. Transcrição Completa",
    ...params.mensagens.flatMap((m, i) => [
      `### ${m.role === "user" ? "Aluno" : "Preceptor"} (${i + 1})`,
      m.content.trim(),
      "",
    ]),
  ];

  return {
    areaPasta,
    fileName,
    content: linhas.join("\n"),
  };
}

export function gerarMarkdownReferenciasPubMed(params: {
  dataIso: string;
  subtemaSlug: string;
  subtemaNome: string;
  grandeArea: string;
  referencias: ReferenciaPubMed[];
}): { areaPasta: string; fileName: string; content: string } {
  const areaPasta = slugPastaGrandeArea(params.grandeArea);
  const slug = sanitizarSlug(params.subtemaSlug || params.subtemaNome);
  const fileName = `${slug}.md`;

  const linhas = [
    `# Referências NIH / PubMed — ${params.subtemaNome}`,
    "",
    `- **Grande Área:** ${params.grandeArea}`,
    `- **Atualizado em:** ${params.dataIso}`,
    `- **Origem:** Europe PMC / NIH PubMed (coleta automática P19)`,
    "",
    "## Artigos e Diretrizes Indexados",
    "",
    ...params.referencias.flatMap((r) => [
      `### [PubMed: ${r.pmid}](${r.url}) — ${r.title}`,
      `- **Periódico / Ano:** ${r.journal} (${r.year})`,
      `- **Link oficial:** ${r.url}`,
      ...(r.abstractSnippet ? [`- **Resumo:** ${r.abstractSnippet}`] : []),
      "",
    ]),
  ];

  return {
    areaPasta,
    fileName,
    content: linhas.join("\n"),
  };
}
