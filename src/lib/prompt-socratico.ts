import type { UserRole } from "@/lib/auth-rules";
import type { MotivoResposta } from "@/lib/parsers/respostas-json";

/**
 * Regra de acesso: o recurso de Prompt Socrático é exclusivo do Admin.
 */
export function podeUsarPromptSocratico(
  role: UserRole | null | undefined,
): boolean {
  return role === "admin";
}

/**
 * Gera o Prompt Socrático blindado (máx. 6 turnos, sem entrega prematura de resposta)
 * para micro-sessões cirúrgicas em erros `nao_sei` ou `confundi`.
 * Zero dependência de API externa: o usuário copia e cola na IA de sua preferência.
 */
export function gerarPromptSocratico(params: {
  subtemaNome: string;
  temaCentral?: string | null;
  grandeArea?: string | null;
  motivo?: MotivoResposta | "nao_sei" | "confundi" | null;
}): string {
  const contextoArea = [params.grandeArea, params.temaCentral]
    .filter((x): x is string => Boolean(x && x.trim()))
    .join(" · ");

  const focoErro =
    params.motivo === "confundi"
      ? "confusão entre diagnósticos/condutas diferenciais (use vinhetas contrastivas A vs. B)"
      : "lacuna de base teórica (resgate os critérios-chave passo a passo)";

  return [
    "Atue como preceptor socrático para preparação de Residência Médica no Brasil.",
    `Tema/subtema atual: ${params.subtemaNome}${contextoArea ? ` (${contextoArea})` : ""}.`,
    `Tipo de erro predominante: ${focoErro}.`,
    "Regras obrigatórias:",
    "1. NÃO dê a resposta completa nem a conduta final logo de cara. Comece perguntando qual é o meu raciocínio ou apresentando 1 vinheta clínica curta (3–5 linhas) no cenário brasileiro (SUS/diretrizes atuais).",
    "2. Conduza no máximo 6 turnos por conceito, sem repetir perguntas já feitas.",
    "3. A cada resposta minha: avalie o que acertei/errei em 2–3 frases, aponte o ponto cego exato e faça apenas 1 pergunta de aprofundamento que exija discriminar hipóteses ou justificar o próximo passo.",
    '4. Se eu responder "não sei" ou errar duas vezes seguidas, entregue uma síntese estruturada (máx. 8 linhas) e encerre com 1 pergunta de aplicação imediata.',
    "5. Rigor acadêmico e hierarquia Brasil × Internacional: consulte primeiro fontes locais (`sessoes-socraticas/referencias/`), PubMed MCP e diretrizes oficiais (1º MS/CONITEC/PCDT/PNI; 2º Sociedade Brasileira; 3º Guidelines internacionais), sinalizando divergências Brasil × EUA/Europa. Nunca invente citações — marque doses e pontos de corte com [Fonte local], [PubMed MCP: PMID], [Verificado na web] ou [Memória — conferir].",
  ].join("\n");
}
