/**
 * Parser puro e reversível para Revisão Ativa com lacunas `{{...}}` (Cloze)
 * em `/regras` e helpers do lembrete pós-teoria em Hoje (`/`).
 *
 * Sem persistência dedicada no banco: o texto permanece em texto puro em
 * `regras_bolso_usuario.conteudo`, garantindo remoção sem perdas se desejado.
 */

export const AREAS_REGRAS_BOLSO = [
  "Clínica Médica",
  "Cirurgia",
  "Ginecologia e Obstetrícia",
  "Pediatria",
  "Medicina Preventiva",
  "Outros",
] as const;

export type SegmentoCloze =
  | { tipo: "texto"; valor: string }
  | { tipo: "lacuna"; valor: string; indice: number };

export interface ResultadoParseCloze {
  segmentos: SegmentoCloze[];
  totalLacunas: number;
}

const CLOZE_REGEX = /\{\{([^{}]+?)\}\}/g;

function appendTexto(segmentos: SegmentoCloze[], valor: string) {
  if (!valor) return;
  const ultimo = segmentos[segmentos.length - 1];
  if (ultimo && ultimo.tipo === "texto") {
    ultimo.valor += valor;
  } else {
    segmentos.push({ tipo: "texto", valor });
  }
}

export function parsearClozeRegra(texto: string): ResultadoParseCloze {
  const segmentos: SegmentoCloze[] = [];
  let lastIndex = 0;
  let indice = 0;

  for (const match of texto.matchAll(CLOZE_REGEX)) {
    const matchIndex = match.index ?? 0;
    const raw = match[0];
    const conteudo = (match[1] ?? "").trim();

    if (matchIndex > lastIndex) {
      appendTexto(segmentos, texto.slice(lastIndex, matchIndex));
    }

    if (conteudo.length === 0) {
      appendTexto(segmentos, raw);
    } else {
      segmentos.push({ tipo: "lacuna", valor: conteudo, indice });
      indice += 1;
    }

    lastIndex = matchIndex + raw.length;
  }

  if (lastIndex < texto.length) {
    appendTexto(segmentos, texto.slice(lastIndex));
  }

  return { segmentos, totalLacunas: indice };
}

export function limparMarcacoesCloze(texto: string): string {
  return texto.replace(CLOZE_REGEX, (raw, inner: string) => {
    const limpo = inner.trim();
    return limpo.length > 0 ? limpo : raw;
  });
}

export function envolverSelecaoEmCloze(
  texto: string,
  inicio: number,
  fim: number,
): { texto: string; selecaoInicio: number; selecaoFim: number } {
  const s = Math.max(0, Math.min(inicio, texto.length));
  const e = Math.max(s, Math.min(fim, texto.length));
  const selecionado = texto.slice(s, e);

  // Toggle: se o usuário selecionou uma lacuna completa `{{...}}`, remove as chaves
  const jaEnvolto = /^\{\{([^{}]+)\}\}$/.exec(selecionado);
  if (jaEnvolto) {
    const interno = jaEnvolto[1];
    const novoTexto = texto.slice(0, s) + interno + texto.slice(e);
    return {
      texto: novoTexto,
      selecaoInicio: s,
      selecaoFim: s + interno.length,
    };
  }

  if (selecionado.trim().length > 0) {
    const leadingMatch = /^\s*/.exec(selecionado);
    const trailingMatch = /\s*$/.exec(selecionado);
    const leading = leadingMatch ? leadingMatch[0] : "";
    const trailing = trailingMatch ? trailingMatch[0] : "";
    const nucleo = selecionado.trim();
    const inserido = `${leading}{{${nucleo}}}${trailing}`;
    const novoTexto = texto.slice(0, s) + inserido + texto.slice(e);
    const selStart = s + leading.length + 2;
    return {
      texto: novoTexto,
      selecaoInicio: selStart,
      selecaoFim: selStart + nucleo.length,
    };
  }

  const placeholder = "termo-chave";
  const inserido = `{{${placeholder}}}`;
  const novoTexto = texto.slice(0, s) + inserido + texto.slice(e);
  return {
    texto: novoTexto,
    selecaoInicio: s + 2,
    selecaoFim: s + 2 + placeholder.length,
  };
}

export function deveExibirLembretePosTeoria(
  tipo: "revisao" | "estudo_novo" | "simulado",
): boolean {
  return tipo !== "simulado";
}

export function montarUrlRevisaoAtivaRegras(
  grandeArea?: string | null,
): string {
  const area = grandeArea?.trim() ?? "";
  const areaValida = (AREAS_REGRAS_BOLSO as readonly string[]).includes(area);
  if (!areaValida) {
    return "/regras?ativo=1";
  }
  return `/regras?ativo=1&area=${encodeURIComponent(area)}`;
}

/**
 * Molde contrastivo (Illness Script — PMID 39434098) pronto para o Modo Revisão Ativa (`{{...}}`).
 */
export const MOLDE_REGRA_CONTRASTIVA =
  "Se {{achado/cenário}} → {{conduta/diagnóstico}} (e NÃO {{distrator}}, porque {{critério discriminador}}).";

const MOTIVOS_VALIDOS_REGRA = [
  "nao_sei",
  "confundi",
  "interpretacao",
  "atencao",
  "chute",
] as const;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PrefillNovaRegra {
  titulo: string;
  grandeArea: string;
  subtemaId: string | null;
  motivoErro: string;
}

export function montarUrlNovaRegra(params: {
  grandeArea?: string | null;
  titulo?: string | null;
  subtemaId?: string | null;
  motivo?: string | null;
}): string {
  const qs = new URLSearchParams();
  qs.set("nova", "1");

  const area = params.grandeArea?.trim() ?? "";
  if ((AREAS_REGRAS_BOLSO as readonly string[]).includes(area)) {
    qs.set("area", area);
  }

  const titulo = params.titulo?.trim().slice(0, 140) ?? "";
  if (titulo) {
    qs.set("titulo", titulo);
  }

  const subtemaId = params.subtemaId?.trim() ?? "";
  if (UUID_REGEX.test(subtemaId)) {
    qs.set("subtemaId", subtemaId);
  }

  const motivo = params.motivo?.trim() ?? "";
  if ((MOTIVOS_VALIDOS_REGRA as readonly string[]).includes(motivo)) {
    qs.set("motivo", motivo);
  }

  return `/regras?${qs.toString()}`;
}

export function parsearPrefillNovaRegra(params: {
  nova?: string;
  area?: string;
  titulo?: string;
  subtemaId?: string;
  motivo?: string;
}): PrefillNovaRegra | null {
  if (params.nova !== "1") return null;

  const area = params.area?.trim() ?? "";
  const grandeArea = (AREAS_REGRAS_BOLSO as readonly string[]).includes(area)
    ? area
    : "";

  const titulo = params.titulo?.trim().slice(0, 140) ?? "";
  const subtemaRaw = params.subtemaId?.trim() ?? "";
  const subtemaId = UUID_REGEX.test(subtemaRaw) ? subtemaRaw : null;

  const motivoRaw = params.motivo?.trim() ?? "";
  const motivoErro = (MOTIVOS_VALIDOS_REGRA as readonly string[]).includes(
    motivoRaw,
  )
    ? motivoRaw
    : "";

  return {
    titulo,
    grandeArea,
    subtemaId,
    motivoErro,
  };
}
