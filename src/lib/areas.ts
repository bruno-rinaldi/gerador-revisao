import {
  CATALOGO_SUBTEMAS,
  type GrandeAreaCanon,
  type SubtemaCatalogo,
} from "@/lib/catalogo-subtemas";
import type { RespostaNormalizada } from "@/lib/parsers/respostas-json";

export const GRANDES_AREAS: readonly GrandeAreaCanon[] = [
  "Clínica Médica",
  "Cirurgia",
  "Ginecologia e Obstetrícia",
  "Pediatria",
  "Medicina Preventiva",
  "Outros",
] as const;

export const OUTROS_ESPECIALIDADES = [
  "Psiquiatria",
  "Oftalmologia",
  "Otorrinolaringologia",
  "Ortopedia",
] as const;

export interface ArvoreAreaNode {
  nome: string;
  total: number;
  acertos: number;
  pctAcerto: number;
  filhos: ArvoreAreaNode[];
}

function norm(texto: string | null | undefined): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CLINICA_ESPECIALIDADES = new Set([
  "clinica medica",
  "clm",
  "cardiologia",
  "endocrinologia",
  "infectologia",
  "pneumologia",
  "gastroenterologia",
  "hepatologia",
  "nefrologia",
  "hematologia",
  "neurologia",
  "reumatologia",
  "dermatologia",
]);

const OUTROS_SET = new Set(OUTROS_ESPECIALIDADES.map((e) => norm(e)));

function matchOutrosEspecialidade(
  ...candidatos: Array<string | null | undefined>
): (typeof OUTROS_ESPECIALIDADES)[number] | null {
  for (const c of candidatos) {
    const n = norm(c);
    if (!n) continue;
    for (const esp of OUTROS_ESPECIALIDADES) {
      if (n === norm(esp) || n.includes(norm(esp))) {
        return esp;
      }
    }
  }
  return null;
}

/**
 * Normaliza qualquer grande área/especialidade para exatamente uma das 6 Grandes Áreas (RF03).
 */
export function normalizarGrandeArea(
  rawArea: string,
  especialidade?: string,
): GrandeAreaCanon {
  const nArea = norm(rawArea);
  const nEsp = norm(especialidade);

  if (matchOutrosEspecialidade(rawArea, especialidade)) {
    return "Outros";
  }
  if (nArea === "outros" || OUTROS_SET.has(nEsp)) {
    return "Outros";
  }

  if (
    nArea.includes("ginecologia") ||
    nArea.includes("obstetricia") ||
    nArea === "go"
  ) {
    return "Ginecologia e Obstetrícia";
  }

  if (nArea.includes("pediatria")) {
    return "Pediatria";
  }

  if (nArea.includes("preventiva") || nArea === "sus") {
    return "Medicina Preventiva";
  }

  if (nArea.includes("cirurgia")) {
    return "Cirurgia";
  }

  if (CLINICA_ESPECIALIDADES.has(nArea) || CLINICA_ESPECIALIDADES.has(nEsp)) {
    return "Clínica Médica";
  }

  return "Clínica Médica";
}

interface MutableNode {
  nome: string;
  total: number;
  acertos: number;
  filhosMap: Map<string, MutableNode>;
}

function getOrCreateChild(parent: MutableNode, nome: string): MutableNode {
  let child = parent.filhosMap.get(nome);
  if (!child) {
    child = { nome, total: 0, acertos: 0, filhosMap: new Map() };
    parent.filhosMap.set(nome, child);
  }
  return child;
}

function toImmutable(node: MutableNode): ArvoreAreaNode {
  const filhos = [...node.filhosMap.values()].map(toImmutable);
  return {
    nome: node.nome,
    total: node.total,
    acertos: node.acertos,
    pctAcerto: node.total > 0 ? Math.round((node.acertos / node.total) * 100) : 0,
    filhos,
  };
}

/**
 * Constrói a árvore das 6 Grandes Áreas fixas na raiz, subdividindo dinamicamente
 * pelo `tema_path` real das questões importadas (RF03 + SPEC-007).
 */
export function construirArvore6Areas(
  respostas: RespostaNormalizada[],
): ArvoreAreaNode[] {
  const roots = new Map<GrandeAreaCanon, MutableNode>();
  for (const area of GRANDES_AREAS) {
    roots.set(area, { nome: area, total: 0, acertos: 0, filhosMap: new Map() });
  }

  for (const r of respostas) {
    const areaCanon = normalizarGrandeArea(r.grande_area, r.especialidade);
    const root = roots.get(areaCanon)!;
    root.total++;
    if (r.acertou) root.acertos++;

    // Determina os segmentos abaixo da Grande Área preservando GO (Ginecologia/Obstetrícia) e Outros (4 itens)
    const rawSegments =
      r.topic_segments.length > 0
        ? r.topic_segments
        : [r.grande_area, r.especialidade, r.tema_central, r.tema].filter(
            (s) => s && s !== "pendente",
          );

    let subPath: string[];
    if (areaCanon === "Ginecologia e Obstetrícia") {
      const subGrupo = norm(r.grande_area).includes("obstetricia")
        ? "Obstetrícia"
        : "Ginecologia";
      const rest = rawSegments.slice(1);
      subPath = [subGrupo, ...rest];
    } else if (areaCanon === "Outros") {
      const espOutros = matchOutrosEspecialidade(
        r.especialidade,
        r.grande_area,
        ...rawSegments,
      );
      if (!espOutros) continue;
      const idxEsp = rawSegments.findIndex((s) => norm(s) === norm(espOutros));
      const rest = idxEsp >= 0 ? rawSegments.slice(idxEsp + 1) : rawSegments.slice(1);
      subPath = [espOutros, ...rest];
    } else {
      const firstIsRoot = norm(rawSegments[0]) === norm(areaCanon);
      subPath = firstIsRoot ? rawSegments.slice(1) : rawSegments;
    }

    let current = root;
    for (const seg of subPath) {
      const label = seg.trim();
      if (!label || label.toLowerCase() === "pendente") continue;
      current = getOrCreateChild(current, label);
      current.total++;
      if (r.acertou) current.acertos++;
    }
  }

  // Em Outros, garante a ordem canônica das 4 especialidades (exibindo apenas as que têm questões)
  const outrosRoot = roots.get("Outros")!;
  const orderedOutros = new Map<string, MutableNode>();
  for (const esp of OUTROS_ESPECIALIDADES) {
    const node = outrosRoot.filhosMap.get(esp);
    if (node) orderedOutros.set(esp, node);
  }
  outrosRoot.filhosMap = orderedOutros;

  return GRANDES_AREAS.map((area) => toImmutable(roots.get(area)!));
}

function singularize(word: string): string {
  if (word.length > 4 && word.endsWith("s")) return word.slice(0, -1);
  return word;
}

function tokenSet(texto: string): Set<string> {
  return new Set(
    norm(texto)
      .split(" ")
      .filter((w) => w.length > 2)
      .map(singularize),
  );
}

/**
 * Vincula uma resposta JSON ou questão CSV ao subtema mais compatível do catálogo da Trilha ENARE.
 */
export function vincularSubtema(
  input: {
    grande_area?: string | null;
    especialidade?: string | null;
    tema_central?: string | null;
    tema?: string | null;
    subtema?: string | null;
  },
  catalogo: readonly SubtemaCatalogo[] = CATALOGO_SUBTEMAS,
): SubtemaCatalogo | null {
  const areaCanon = input.grande_area
    ? normalizarGrandeArea(input.grande_area, input.especialidade ?? undefined)
    : null;

  const candidatos = areaCanon
    ? catalogo.filter((s) => s.grande_area === areaCanon)
    : catalogo;

  const pool = candidatos.length > 0 ? candidatos : catalogo;
  const targets = [
    input.subtema,
    input.tema_central,
    input.tema,
    input.especialidade,
  ]
    .map((t) => norm(t))
    .filter((t) => t && t !== "pendente");

  if (targets.length === 0) return null;

  // 1. Correspondência exata ou por singularização (ex.: "amenorreias" -> "amenorreia")
  for (const target of targets) {
    const targetSing = singularize(target);
    const exact = pool.find((s) => {
      const nSub = norm(s.subtema);
      return nSub === target || singularize(nSub) === targetSing;
    });
    if (exact) return exact;
  }

  // 2. Inclusão direta ou melhor sobreposição de tokens
  let best: SubtemaCatalogo | null = null;
  let bestScore = 0;

  for (const s of pool) {
    const subNorm = norm(s.subtema);
    const subTokens = tokenSet(s.subtema);

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      const bonusPrioridade = 1 - i * 0.1;

      if (subNorm.includes(target) || target.includes(subNorm)) {
        const score = 0.85 * bonusPrioridade;
        if (score > bestScore) {
          bestScore = score;
          best = s;
        }
        continue;
      }

      const tTokens = tokenSet(target);
      if (tTokens.size === 0 || subTokens.size === 0) continue;

      let common = 0;
      for (const tok of tTokens) {
        if (subTokens.has(tok)) common++;
      }
      const jaccard = common / Math.max(tTokens.size, subTokens.size);
      const score = jaccard * bonusPrioridade;
      if (score >= 0.45 && score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
  }

  return best;
}
