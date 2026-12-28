import type { ReferenciaPubMed } from "@/lib/pubmed-referencias";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";

export type ModoPreceptorSocratico = "vinheta" | "feynman" | "roteiro_2pl2r";

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

export interface ContextoPreceptorSocratico {
  subtemaId?: string | null;
  subtemaSlug?: string;
  subtemaNome: string;
  grandeArea: string;
  temaCentral?: string | null;
  caminhosErros: string[];
  errosIds: string[];
  motivoDominante: "nao_sei" | "confundi" | null;
  usarBuscaWeb: boolean;
  modo?: ModoPreceptorSocratico;
  pilaresPreTeste?: string[];
  referenciasPubMed?: ReferenciaPubMed[];
}

export interface MensagemSocratica {
  role: "user" | "model";
  content: string;
  sources?: FonteVerificadaSocratica[];
}

export interface FonteVerificadaSocratica {
  title: string;
  url: string;
}

export interface FechamentoSocraticoResumo {
  tituloRegra: string;
  regraDeBolso: string;
  resumoPontosCegos: string;
  divergenciasBrasilIntl: string;
  teveTravamento: boolean;
}

export function getGeminiConfig(
  source: Record<string, string | undefined> = process.env,
): GeminiConfig {
  const apiKey = source.GEMINI_API_KEY?.trim() ?? "";
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY não configurada no servidor. Adicione em .env.local e nas Environment Variables da Vercel.",
    );
  }
  const model = source.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  return { apiKey, model };
}

export function construirSystemInstructionSocratica(
  ctx: ContextoPreceptorSocratico,
): string {
  const modo: ModoPreceptorSocratico = ctx.modo ?? "vinheta";

  const motivoTxt =
    ctx.motivoDominante === "confundi"
      ? "confusão entre diagnósticos diferenciais / critérios semelhantes ([2] Confundi)"
      : "lacuna de base teórica ([1] Não sei — resgate os critérios-chave passo a passo)";

  const caminhosBloco =
    ctx.caminhosErros.length > 0
      ? `Caminhos específicos das questões erradas (até o último nível):\n${ctx.caminhosErros
          .slice(0, 6)
          .map((c) => `- ${c}`)
          .join("\n")}`
      : "";

  const pilaresBloco =
    ctx.pilaresPreTeste && ctx.pilaresPreTeste.length > 0
      ? `Pilares/subdivisões trabalhados no Pré-teste (P24):\n${ctx.pilaresPreTeste
          .slice(0, 8)
          .map((p) => `- ${p}`)
          .join("\n")}`
      : "";

  const idsBloco =
    ctx.errosIds.length > 0
      ? `IDs de questões erradas recentes neste tema: ${ctx.errosIds.slice(0, 12).join(", ")}.`
      : "";

  const refsBloco =
    ctx.referenciasPubMed && ctx.referenciasPubMed.length > 0
      ? [
          "REFERÊNCIAS REAIS DO NIH/PUBMED CARREGADAS PARA ESTA SESSÃO (cite como [PubMed: PMID] quando pertinente; nunca invente outros PMIDs):",
          ...ctx.referenciasPubMed.slice(0, 5).map(
            (r) =>
              `- [PubMed: ${r.pmid}] ${r.title} (${r.journal}, ${r.year})${r.abstractSnippet ? ` — ${r.abstractSnippet}` : ""}`,
          ),
        ].join("\n")
      : "";

  const regraFontes = ctx.usarBuscaWeb
    ? "Use a busca web e as referências NIH/PubMed acima para conferir diretrizes atuais (prioridade: 1º MS/CONITEC/PCDT/PNI; 2º Sociedades Brasileiras como FEBRASGO, SBC, SBP, SBPT, AMB; 3º Guidelines internacionais). Sinalize divergências Brasil × EUA/Europa."
    : "Siga a hierarquia Brasil × Internacional (1º MS/CONITEC/PCDT/PNI; 2º Sociedades Brasileiras; 3º Guidelines internacionais). Use as referências [PubMed: PMID] carregadas acima quando aplicável, sinalize divergências Brasil × EUA/Europa e NUNCA invente URLs ou números de PMIDs.";

  const regrasModo =
    modo === "feynman"
      ? [
          "MODO ATIVO: TÉCNICA DE FEYNMAN / AUTOEXPLICAÇÃO PÓS-TEORIA (2–3 turnos curtos).",
          "1. Peça ao aluno para explicar com suas próprias palavras (de memória, sem consultar a apostila) os critérios-chave e condutas do subtema.",
          "2. Quando o aluno enviar sua explicação: (a) destaque em 2 frases o que ficou sólido; (b) aponte com precisão qual elo fisiopatológico, dose ou ponto de corte ele pulou ou distorceu; (c) faça 1 única pergunta de discriminação diferencial (interleaving com diagnóstico parecido).",
          "3. Se o aluno responder 'não sei' ou travar, entregue uma síntese estruturada (máx. 8 linhas) e 1 pergunta de aplicação imediata.",
          `4. Rigor acadêmico: ${regraFontes}`,
          "5. Responda sempre em pt-BR, direto ao ponto, sem aula longa.",
        ]
      : modo === "roteiro_2pl2r"
        ? [
            "MODO ATIVO: ROTEIRO DE LEITURA ATIVA (MODO FBI / 2PL2R) PÓS-PRÉ-TESTE.",
            "1. Entregue um roteiro enxuto com 5 a 7 perguntas-guia cirúrgicas para o aluno caçar as respostas na apostila/aula — SEM dar as respostas prontas (evitar leitura passiva).",
            "2. Cubra tanto os pilares que o aluno errou quanto as subdivisões de alta incidência do tema que não apareceram no pré-teste.",
            "3. Agrupe de forma clara: (a) Perguntas-guia de leitura ativa; (b) Pontos de atenção Brasil (SUS/MS) × Internacional para conferir no material.",
            "4. Caso o aluno volte depois trazendo as respostas que encontrou, avalie em 2–3 frases, corrija pontos cegos e feche com 1 pergunta de consolidação.",
            `5. Rigor acadêmico: ${regraFontes}`,
            "6. Responda sempre em pt-BR, objetivo e limpo.",
          ]
        : [
            "MODO ATIVO: VINHETA CLÍNICA SOCRÁTICA (até 6 turnos).",
            "1. NÃO dê a resposta completa nem a conduta final logo de cara. Comece com 1 vinheta clínica curta (3–5 linhas) no cenário brasileiro (SUS/UBS/UPA/hospital) e 1 única pergunta direta.",
            "2. Conduza no máximo 6 turnos por sessão, sem repetir perguntas já feitas.",
            "3. A cada resposta do aluno: avalie o que acertou/errou em 2–3 frases, aponte o ponto cego exato e faça apenas 1 pergunta de aprofundamento que exija discriminar hipóteses ou justificar o próximo passo.",
            "4. Se o aluno responder 'não sei' ou errar duas vezes seguidas, entregue uma síntese estruturada (máx. 8 linhas) e encerre o turno com 1 pergunta de aplicação imediata.",
            `5. Rigor acadêmico: ${regraFontes}`,
            "6. Responda sempre em português do Brasil (pt-BR), sem rodeios e sem emojis excessivos.",
          ];

  return [
    "Atue como preceptor socrático rigoroso e objetivo para preparação de Residência Médica no Brasil (Acesso Direto).",
    `Subtema atual: ${ctx.subtemaNome}${ctx.temaCentral ? ` (${ctx.temaCentral})` : ""} — Grande Área: ${ctx.grandeArea}.`,
    `Tipo de erro predominante: ${motivoTxt}.`,
    caminhosBloco,
    pilaresBloco,
    idsBloco,
    refsBloco,
    "",
    "REGRAS OBRIGATÓRIAS:",
    ...regrasModo,
  ]
    .filter(Boolean)
    .join("\n");
}

export function construirPayloadGeminiSocratico(params: {
  contexto: ContextoPreceptorSocratico;
  mensagens: Array<{ role: "user" | "model"; content: string }>;
}) {
  const contents = params.mensagens
    .filter((m) => m.content.trim().length > 0)
    .map((m) => ({
      role: m.role,
      parts: [{ text: m.content.trim() }],
    }));

  const payload: {
    system_instruction: { parts: Array<{ text: string }> };
    contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>;
    generationConfig: { temperature: number; maxOutputTokens: number };
    tools?: Array<{ google_search: Record<string, never> }>;
  } = {
    system_instruction: {
      parts: [{ text: construirSystemInstructionSocratica(params.contexto) }],
    },
    contents,
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 1200,
    },
  };

  if (params.contexto.usarBuscaWeb) {
    payload.tools = [{ google_search: {} }];
  }

  return payload;
}

export function extrairDeltaSseGemini(rawLine: string): {
  text: string;
  sources: FonteVerificadaSocratica[];
} {
  const trimmed = rawLine.trim();
  if (!trimmed.startsWith("data:")) {
    return { text: "", sources: [] };
  }
  const jsonStr = trimmed.slice(5).trim();
  if (!jsonStr || jsonStr === "[DONE]") {
    return { text: "", sources: [] };
  }

  try {
    const parsed = JSON.parse(jsonStr) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        groundingMetadata?: {
          groundingChunks?: Array<{
            web?: { uri?: string; title?: string };
          }>;
        };
      }>;
    };

    const cand = parsed.candidates?.[0];
    if (!cand) return { text: "", sources: [] };

    const text = (cand.content?.parts ?? [])
      .filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text ?? "")
      .join("");

    const sources: FonteVerificadaSocratica[] = [];
    const seen = new Set<string>();
    for (const chunk of cand.groundingMetadata?.groundingChunks ?? []) {
      const url = chunk.web?.uri?.trim();
      if (!url || seen.has(url)) continue;
      seen.add(url);
      sources.push({
        title: chunk.web?.title?.trim() || url,
        url,
      });
    }

    return { text, sources };
  } catch {
    return { text: "", sources: [] };
  }
}

export function construirPromptFechamentoSocratico(params: {
  subtemaNome: string;
  grandeArea: string;
  mensagens: Array<{ role: "user" | "model"; content: string }>;
}): string {
  const transcricao = params.mensagens
    .map((m) => `${m.role === "user" ? "ALUNO" : "PRECEPTOR"}: ${m.content}`)
    .join("\n\n");

  return [
    `Analise a sessão socrática de Residência Médica abaixo sobre "${params.subtemaNome}" (${params.grandeArea}) e retorne EXCLUSIVAMENTE um JSON válido (sem comentários fora do JSON) com as seguintes chaves:`,
    "{",
    '  "titulo_regra": "título curto e direto para /regras (máx. 110 caracteres)",',
    '  "regra_de_bolso": "regra prática de bolso em bullets objetivos (máx. 6 linhas) com critérios-chave, pontos de corte e condutas que o aluno precisou reforçar",',
    '  "resumo_pontos_cegos": "resumo em 1–3 frases dos pontos cegos identificados na conversa",',
    '  "divergencias_brasil_intl": "divergências Brasil (SUS/MS) x Internacional citadas na sessão, ou string vazia se não aplicável",',
    '  "teve_travamento": true ou false (true se o aluno respondeu não sei ou errou 2 vezes seguidas)',
    "}",
    "",
    "TRANSCRIÇÃO:",
    transcricao,
  ].join("\n");
}

export function extrairJsonFechamentoSocratico(
  rawText: string,
  subtemaFallback: string,
): FechamentoSocraticoResumo {
  const semFence = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const start = semFence.indexOf("{");
  const end = semFence.lastIndexOf("}");
  const slice = start >= 0 && end > start ? semFence.slice(start, end + 1) : semFence;

  try {
    const obj = JSON.parse(slice) as Record<string, unknown>;
    const titulo =
      typeof obj.titulo_regra === "string" && obj.titulo_regra.trim()
        ? obj.titulo_regra.trim().slice(0, 140)
        : subtemaFallback.slice(0, 140);
    const regra =
      typeof obj.regra_de_bolso === "string" && obj.regra_de_bolso.trim()
        ? obj.regra_de_bolso.trim().slice(0, 3800)
        : "";
    const pontos =
      typeof obj.resumo_pontos_cegos === "string"
        ? obj.resumo_pontos_cegos.trim().slice(0, 1500)
        : "";
    const div =
      typeof obj.divergencias_brasil_intl === "string"
        ? obj.divergencias_brasil_intl.trim().slice(0, 1500)
        : "";
    const travamento = Boolean(obj.teve_travamento);

    return {
      tituloRegra: titulo,
      regraDeBolso: regra,
      resumoPontosCegos: pontos,
      divergenciasBrasilIntl: div,
      teveTravamento: travamento,
    };
  } catch {
    return {
      tituloRegra: subtemaFallback.slice(0, 140),
      regraDeBolso: rawText.trim().slice(0, 3800),
      resumoPontosCegos: "",
      divergenciasBrasilIntl: "",
      teveTravamento: false,
    };
  }
}

export async function abrirStreamGeminiSocratico(params: {
  contexto: ContextoPreceptorSocratico;
  mensagens: Array<{ role: "user" | "model"; content: string }>;
  config?: GeminiConfig;
}): Promise<{ response: Response; groundingFallback: boolean }> {
  const cfg = params.config ?? getGeminiConfig();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:streamGenerateContent?alt=sse`;

  const chamar = async (usarBuscaWeb: boolean) => {
    const payload = construirPayloadGeminiSocratico({
      contexto: { ...params.contexto, usarBuscaWeb },
      mensagens: params.mensagens,
    });
    return fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": cfg.apiKey,
      },
      body: JSON.stringify(payload),
    });
  };

  const first = await chamar(params.contexto.usarBuscaWeb);
  if (first.ok) {
    return { response: first, groundingFallback: false };
  }

  // Fallback transparente se google_search falhar por cota (429) ou indisponibilidade (400/403)
  if (
    params.contexto.usarBuscaWeb &&
    (first.status === 429 || first.status === 400 || first.status === 403)
  ) {
    const fallback = await chamar(false);
    return { response: fallback, groundingFallback: true };
  }

  return { response: first, groundingFallback: false };
}

export async function gerarResumoFechamentoGemini(params: {
  subtemaNome: string;
  grandeArea: string;
  mensagens: Array<{ role: "user" | "model"; content: string }>;
  config?: GeminiConfig;
}): Promise<FechamentoSocraticoResumo> {
  const cfg = params.config ?? getGeminiConfig();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": cfg.apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: construirPromptFechamentoSocratico(params) }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1000,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) {
    const errTxt = await res.text().catch(() => "");
    throw new Error(
      `Falha ao gerar resumo da sessão no Gemini (HTTP ${res.status}): ${errTxt.slice(0, 180)}`,
    );
  }

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };
  const texto = (json.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text ?? "")
    .join("");

  return extrairJsonFechamentoSocratico(texto, params.subtemaNome);
}
