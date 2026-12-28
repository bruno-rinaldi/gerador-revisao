import type { UserRole } from "@/lib/auth-rules";
import { getHojeIso } from "@/lib/date-br";
import {
  splitTopicPath,
  type MotivoResposta,
} from "@/lib/parsers/respostas-json";

/**
 * Regra de acesso: o recurso de Prompt Socrático é exclusivo do Admin.
 */
export function podeUsarPromptSocratico(
  role: UserRole | null | undefined,
): boolean {
  return role === "admin";
}

function normSeg(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Monta o caminho completo até o último nível de uma questão a partir de `tema_path`
 * (ou fallback estruturado de grande_area > especialidade > tema_central > tema).
 */
export function construirCaminhoCompletoQuestao(input: {
  tema_path?: string | null;
  grande_area?: string | null;
  especialidade?: string | null;
  tema_central?: string | null;
  tema?: string | null;
}): string | null {
  const rawSegments = splitTopicPath(input.tema_path);
  const base =
    rawSegments.length > 0
      ? rawSegments
      : [
          input.grande_area,
          input.especialidade,
          input.tema_central,
          input.tema,
        ].filter((v): v is string => Boolean(v && v.trim()));

  const limpos: string[] = [];
  for (const seg of base) {
    const label = seg.trim();
    if (!label || normSeg(label) === "pendente") continue;
    if (limpos.length > 0 && normSeg(limpos[limpos.length - 1]) === normSeg(label)) {
      continue;
    }
    limpos.push(label);
  }

  return limpos.length > 0 ? limpos.join(" > ") : null;
}

/**
 * Gera o Prompt Socrático blindado (máx. 6 turnos, sem entrega prematura de resposta)
 * para micro-sessões cirúrgicas em erros `nao_sei` ou `confundi`, utilizando o caminho
 * completo dos temas das questões até seu último nível.
 * Zero dependência de API externa: o usuário copia e cola na IA de sua preferência.
 */
export function gerarPromptSocratico(params: {
  subtemaNome: string;
  temaCentral?: string | null;
  grandeArea?: string | null;
  caminhoNo?: string | null;
  caminhosQuestoes?: string[];
  motivo?: MotivoResposta | "nao_sei" | "confundi" | null;
}): string {
  const caminhosLimpos: string[] = [];
  const vistos = new Set<string>();
  for (const raw of params.caminhosQuestoes ?? []) {
    const limpo = raw.trim();
    if (!limpo) continue;
    const key = normSeg(limpo);
    if (vistos.has(key)) continue;
    vistos.add(key);
    caminhosLimpos.push(limpo);
  }

  const contextoArea = [params.grandeArea, params.temaCentral]
    .filter((x): x is string => Boolean(x && x.trim()))
    .join(" · ");

  const temaLinhaBase =
    caminhosLimpos.length === 1
      ? caminhosLimpos[0]
      : params.caminhoNo && params.caminhoNo.trim()
        ? params.caminhoNo.trim()
        : `${params.subtemaNome}${contextoArea ? ` (${contextoArea})` : ""}`;

  const blocoCaminhos =
    caminhosLimpos.length > 1
      ? [
          "Caminhos específicos das questões erradas (até o último nível):",
          ...caminhosLimpos.slice(0, 10).map((c) => `- ${c}`),
          ...(caminhosLimpos.length > 10
            ? [`- (+${caminhosLimpos.length - 10} outros caminhos)`]
            : []),
        ]
      : [];

  const focoErro =
    params.motivo === "confundi"
      ? "confusão entre diagnósticos/condutas diferenciais (use vinhetas contrastivas A vs. B)"
      : "lacuna de base teórica (resgate os critérios-chave passo a passo)";

  return [
    "Atue como preceptor socrático para preparação de Residência Médica no Brasil.",
    `Tema/subtema atual: ${temaLinhaBase}.`,
    ...blocoCaminhos,
    `Tipo de erro predominante: ${focoErro}.`,
    "Regras obrigatórias:",
    "1. NÃO dê a resposta completa nem a conduta final logo de cara. Comece perguntando qual é o meu raciocínio ou apresentando 1 vinheta clínica curta (3–5 linhas) no cenário brasileiro (SUS/diretrizes atuais).",
    "2. Conduza no máximo 6 turnos por conceito, sem repetir perguntas já feitas.",
    "3. A cada resposta minha: avalie o que acertei/errei em 2–3 frases, aponte o ponto cego exato e faça apenas 1 pergunta de aprofundamento que exija discriminar hipóteses ou justificar o próximo passo.",
    '4. Se eu responder "não sei" ou errar duas vezes seguidas, entregue uma síntese estruturada (máx. 8 linhas) e encerre com 1 pergunta de aplicação imediata.',
    "5. Rigor acadêmico e hierarquia Brasil × Internacional: consulte primeiro fontes locais (`sessoes-socraticas/referencias/`), PubMed MCP e diretrizes oficiais (1º MS/CONITEC/PCDT/PNI; 2º Sociedade Brasileira; 3º Guidelines internacionais), sinalizando divergências Brasil × EUA/Europa. Nunca invente citações — marque doses e pontos de corte com [Fonte local], [PubMed MCP: PMID], [Verificado na web] ou [Memória — conferir].",
  ].join("\n");
}

function sanitizarSlugArquivo(slug: string): string {
  const limpo = slug
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return limpo || "subtema";
}

/**
 * Gera o arquivo Markdown pronto para arquivamento em `sessoes-socraticas/prompts/`
 * no padrão de data invertida `AAAA-MM-DD_prompt_<slug>.md`.
 */
export function gerarArquivoPromptSocratico(params: {
  dataIso: string;
  subtemaSlug: string;
  subtemaNome: string;
  temaCentral?: string | null;
  grandeArea?: string | null;
  caminhoNo?: string | null;
  caminhosQuestoes?: string[];
  errosIds?: string[];
  motivo?: MotivoResposta | "nao_sei" | "confundi" | null;
}): { fileName: string; content: string } {
  const dataLimpa = /^\d{4}-\d{2}-\d{2}$/.test(params.dataIso)
    ? params.dataIso
    : getHojeIso();
  const slugLimpo = sanitizarSlugArquivo(params.subtemaSlug || params.subtemaNome);
  const fileName = `${dataLimpa}_prompt_${slugLimpo}.md`;

  const promptTexto = gerarPromptSocratico({
    subtemaNome: params.subtemaNome,
    temaCentral: params.temaCentral,
    grandeArea: params.grandeArea,
    caminhoNo: params.caminhoNo,
    caminhosQuestoes: params.caminhosQuestoes,
    motivo: params.motivo,
  });

  const motivoLabel =
    params.motivo === "confundi"
      ? "[2] Confundi"
      : params.motivo === "nao_sei"
        ? "[1] Não sei"
        : (params.motivo ?? "Lacuna teórica");

  const errosIds = (params.errosIds ?? []).filter(Boolean);
  const caminhos = (params.caminhosQuestoes ?? []).filter(Boolean);

  const linhas = [
    `# Prompt Socrático — ${params.subtemaNome}`,
    "",
    `- **Data:** ${dataLimpa}`,
    `- **Grande Área:** ${params.grandeArea ?? "—"}`,
    ...(params.temaCentral ? [`- **Tema Central:** ${params.temaCentral}`] : []),
    `- **Motivo predominante:** ${motivoLabel}`,
    `- **IDs das questões erradas:** ${errosIds.length > 0 ? errosIds.join(", ") : "—"}`,
    ...(caminhos.length > 0
      ? [
          "- **Caminhos das questões (até o último nível):**",
          ...caminhos.map((c) => `  - ${c}`),
        ]
      : []),
    "",
    "---",
    "",
    "```text",
    promptTexto,
    "```",
    "",
  ];

  return { fileName, content: linhas.join("\n") };
}
