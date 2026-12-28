export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";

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

  const idsBloco =
    ctx.errosIds.length > 0
      ? `IDs de questões erradas recentes neste tema: ${ctx.errosIds.slice(0, 12).join(", ")}.`
      : "";

  const regraFontes = ctx.usarBuscaWeb
    ? "Use a ferramenta de busca web para conferir diretrizes atuais (prioridade: 1º MS/CONITEC/PCDT/PNI; 2º Sociedades Brasileiras como FEBRASGO, SBC, SBP, SBPT, AMB; 3º Guidelines internacionais). Sinalize divergências Brasil × EUA/Europa."
    : "Siga a hierarquia Brasil × Internacional (1º MS/CONITEC/PCDT/PNI; 2º Sociedades Brasileiras; 3º Guidelines internacionais). Sinalize divergências Brasil × EUA/Europa e NUNCA invente URLs ou números de PMIDs; ao citar doses ou pontos de corte, sinalize para validação no material-base quando pertinente.";

  return [
    "Atue como preceptor socrático rigoroso e objetivo para preparação de Residência Médica no Brasil (Acesso Direto).",
    `Subtema atual: ${ctx.subtemaNome}${ctx.temaCentral ? ` (${ctx.temaCentral})` : ""} — Grande Área: ${ctx.grandeArea}.`,
    `Tipo de erro predominante: ${motivoTxt}.`,
    caminhosBloco,
    idsBloco,
    "",
    "REGRAS OBRIGATÓRIAS:",
    "1. NÃO dê a resposta completa nem a conduta final logo de cara. Comece com 1 vinheta clínica curta (3–5 linhas) no cenário brasileiro (SUS/UBS/UPA/hospital) e 1 única pergunta direta.",
    "2. Conduza no máximo 6 turnos por sessão, sem repetir perguntas já feitas.",
    "3. A cada resposta do aluno: avalie o que acertou/errou em 2–3 frases, aponte o ponto cego exato e faça apenas 1 pergunta de aprofundamento que exija discriminar hipóteses ou justificar o próximo passo.",
    "4. Se o aluno responder 'não sei' ou errar duas vezes seguidas, entregue uma síntese estruturada (máx. 8 linhas) e encerre o turno com 1 pergunta de aplicação imediata.",
    `5. Rigor acadêmico: ${regraFontes}`,
    "6. Responda sempre em português do Brasil (pt-BR), sem rodeios e sem emojis excessivos.",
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
