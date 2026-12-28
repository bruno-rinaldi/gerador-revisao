export interface SubdivisaoPesoItem {
  nome: string;
  peso: number;
  origem: "historico" | "incidencia" | "catalogo";
  detalhe: string;
}

export interface BancaPesoItem {
  banca: string;
  peso: number;
  disponiveis: number;
}

export interface QuestaoCandidataListaBloco {
  idQuestao: string;
  banca: string;
  ano: number;
  nivel: string | null;
  isAlvo: boolean;
  pesoBanca: number;
  isRPlus: boolean;
  subdivisao: string | null;
}

export interface SugestaoListaBlocoMeta {
  tamanhoPadrao: number;
  dEffBlocoPct: number | null;
  subdivisoes: SubdivisaoPesoItem[];
  bancas: BancaPesoItem[];
  candidatas?: QuestaoCandidataListaBloco[];
}

export interface ResultadoSelecaoListaBloco {
  quantidadeTotal: number;
  preTeste: QuestaoCandidataListaBloco[];
  fixacao: QuestaoCandidataListaBloco[];
  todosIds: QuestaoCandidataListaBloco[];
  cotaLivre: number;
  qtdProvasAlvo: number;
  qtdOutrasBancas: number;
  qtdRPlus: number;
}

export interface ResultadoDistribuicaoListaBloco {
  quantidadeTotal: number;
  modoDistribuicao: "subdivisoes" | "bancas" | "direto";
  splitPreTeste: { preTeste: number; fixacao: number } | null;
  itensSubdivisao: Array<{
    nome: string;
    quantidade: number;
    origem: "historico" | "incidencia" | "catalogo";
    detalhe: string;
  }>;
  itensBanca: Array<{
    banca: string;
    quantidade: number;
    disponiveis: number;
  }>;
}

export function sugerirTamanhoListaBloco(
  metaQuestoesDia: number,
  totalBlocosEstudo: number,
): number {
  const meta = Number.isFinite(metaQuestoesDia) && metaQuestoesDia > 0
    ? metaQuestoesDia
    : 50;
  const blocos = Math.max(1, Math.round(totalBlocosEstudo || 1));
  const bruto = Math.round(meta / blocos);
  return Math.max(8, Math.min(25, bruto));
}

export function extrairTagsSubdivisao(
  raw: string | null | undefined,
): string[] {
  if (!raw || typeof raw !== "string") return [];
  return raw
    .split(/[|;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.toLowerCase() !== "pendente");
}

function alocarProporcionalInteiros(
  pesos: number[],
  total: number,
): number[] {
  if (pesos.length === 0 || total <= 0) return pesos.map(() => 0);

  const seguros = pesos.map((p) => (Number.isFinite(p) && p > 0 ? p : 0.01));
  const soma = seguros.reduce((a, b) => a + b, 0);

  // Garante mínimo 1 por subdivisão quando há questões suficientes
  const garanteMinimo = total >= seguros.length;
  const base: number[] = seguros.map(() => (garanteMinimo ? 1 : 0));
  const restanteParaDistribuir = total - base.reduce((a, b) => a + b, 0);

  if (restanteParaDistribuir <= 0) return base;

  const exatas = seguros.map((p) => (p / soma) * restanteParaDistribuir);
  const pisos = exatas.map((v) => Math.floor(v));
  const result = base.map((b, i) => b + pisos[i]);

  let falta = total - result.reduce((a, b) => a + b, 0);
  const ordemRestos = exatas
    .map((v, idx) => ({ idx, resto: v - pisos[idx], peso: seguros[idx] }))
    .sort((a, b) => b.resto - a.resto || b.peso - a.peso || a.idx - b.idx);

  for (const item of ordemRestos) {
    if (falta <= 0) break;
    result[item.idx] += 1;
    falta -= 1;
  }

  return result;
}

/**
 * Calcula a distribuição recomendada de `quantidadeTotal` questões dentro de 1 bloco
 * de estudo em Hoje (`/`), no modelo Híbrido (Opção B):
 * - Distribui por subdivisões quando houver >= 2 subdivisões válidas (ponderadas por
 *   fraqueza em Revisões ou por incidência nas Provas-Alvo em Estudo Novo);
 * - Mostra distribuição complementar/fallback por Banca-Alvo;
 * - Calcula split Pré-teste (5–8q) + Fixação em Estudo Novo ou Revisão crítica (<65%).
 */
export function calcularDistribuicaoListaBloco(params: {
  tipo: "revisao" | "estudo_novo";
  quantidadeTotal: number;
  dEffBlocoPct: number | null;
  subdivisoes: SubdivisaoPesoItem[];
  bancas: BancaPesoItem[];
}): ResultadoDistribuicaoListaBloco {
  const total = Math.max(5, Math.min(50, Math.round(params.quantidadeTotal || 15)));

  const precisaPreTeste =
    params.tipo === "estudo_novo" ||
    (params.dEffBlocoPct !== null && params.dEffBlocoPct < 65);

  const splitPreTeste = precisaPreTeste
    ? (() => {
        const preTeste = Math.min(
          8,
          Math.max(5, Math.round(total * 0.4)),
          Math.max(1, total - 2),
        );
        return { preTeste, fixacao: Math.max(0, total - preTeste) };
      })()
    : null;

  // Limita a até 5 subdivisões principais (ordenadas por peso decrescente)
  const topSub = [...params.subdivisoes]
    .filter((s) => s.nome.trim().length > 0 && s.peso > 0)
    .sort((a, b) => b.peso - a.peso || a.nome.localeCompare(b.nome))
    .slice(0, Math.min(5, total));

  const subQtds =
    topSub.length >= 2
      ? alocarProporcionalInteiros(
          topSub.map((s) => s.peso),
          total,
        )
      : [];

  const itensSubdivisao =
    topSub.length >= 2
      ? topSub
          .map((s, idx) => ({
            nome: s.nome,
            quantidade: subQtds[idx] ?? 0,
            origem: s.origem,
            detalhe: s.detalhe,
          }))
          .filter((i) => i.quantidade > 0)
      : [];

  const topBancas = [...params.bancas]
    .filter((b) => b.banca.trim().length > 0 && b.disponiveis > 0)
    .sort(
      (a, b) =>
        b.peso - a.peso ||
        b.disponiveis - a.disponiveis ||
        a.banca.localeCompare(b.banca),
    )
    .slice(0, Math.min(5, total));

  const bancaQtds =
    topBancas.length > 0
      ? alocarProporcionalInteiros(
          topBancas.map((b) => Math.max(1, b.peso)),
          total,
        )
      : [];

  const itensBanca = topBancas
    .map((b, idx) => ({
      banca: b.banca,
      quantidade: bancaQtds[idx] ?? 0,
      disponiveis: b.disponiveis,
    }))
    .filter((i) => i.quantidade > 0);

  const modoDistribuicao: "subdivisoes" | "bancas" | "direto" =
    itensSubdivisao.length >= 2
      ? "subdivisoes"
      : itensBanca.length > 0
        ? "bancas"
        : "direto";

  return {
    quantidadeTotal: total,
    modoDistribuicao,
    splitPreTeste,
    itensSubdivisao,
    itensBanca,
  };
}

function normalizarTexto(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Identifica provas de especialidades / pré-requisito (R+, R3, R4, etc.).
 * Usado para blindar Predição, Incidência e Simulados de Acesso Direto,
 * e para dosar R+ apenas em revisões consolidadas (>= 70%).
 */
export function isProvaRPlus(
  modalidade?: string | null,
  instituicao?: string | null,
): boolean {
  const mod = normalizarTexto(modalidade);
  const inst = normalizarTexto(instituicao);

  if (mod && mod !== "acesso direto" && mod !== "ad") {
    if (
      /\br\s*\+/.test(mod) ||
      /\br[345]\b/.test(mod) ||
      mod.includes("pre-requisito") ||
      mod.includes("pre requisito") ||
      mod.includes("especialidad") ||
      mod.includes("subespecial") ||
      mod.includes("ano adicional")
    ) {
      return true;
    }
  }

  if (inst && (/\br\s*\+/.test(inst) || /\br[345]\b/.test(inst))) {
    return true;
  }

  return false;
}

function scoreNivelPreTeste(nivel: string | null | undefined): number {
  const n = normalizarTexto(nivel);
  if (!n) return 2;
  if (n.includes("facil")) return 3;
  if (n.includes("medi")) return 3;
  if (n.includes("dific")) return 0;
  return 2;
}

function ordenarParaPreTeste(
  lista: QuestaoCandidataListaBloco[],
): QuestaoCandidataListaBloco[] {
  return [...lista].sort((a, b) => {
    const nDiff = scoreNivelPreTeste(b.nivel) - scoreNivelPreTeste(a.nivel);
    if (nDiff !== 0) return nDiff;
    if (b.ano !== a.ano) return b.ano - a.ano;
    if (b.pesoBanca !== a.pesoBanca) return b.pesoBanca - a.pesoBanca;
    return a.idQuestao.localeCompare(b.idQuestao);
  });
}

function ordenarParaFixacao(
  lista: QuestaoCandidataListaBloco[],
): QuestaoCandidataListaBloco[] {
  return [...lista].sort((a, b) => {
    if (b.pesoBanca !== a.pesoBanca) return b.pesoBanca - a.pesoBanca;
    if (b.ano !== a.ano) return b.ano - a.ano;
    return a.idQuestao.localeCompare(b.idQuestao);
  });
}

/**
 * Seleciona questões concretas da base (`70% IDs prontos + 30% Cota Livre`),
 * com fallback automático para Cota Livre se o estoque inédito for menor:
 * - Admin (`isAdmin: true`): destaca as 5–8 primeiras questões para Pré-teste
 *   Diagnóstico (100% Acesso Direto, recentes, nível fácil/médio, 1 por subdivisão distinta).
 * - Fixação: ~65% Provas-Alvo + ~35% Outras Bancas da base.
 * - Dosagem R+: 0% em Estudo Novo e Revisão < 70%; até ~20% da Fixação em Revisão >= 70%.
 */
export function selecionarQuestoesListaBloco(params: {
  tipo: "revisao" | "estudo_novo";
  quantidadeTotal: number;
  dEffBlocoPct: number | null;
  isAdmin: boolean;
  candidatas: QuestaoCandidataListaBloco[];
}): ResultadoSelecaoListaBloco {
  const total = Math.max(
    5,
    Math.min(50, Math.round(params.quantidadeTotal || 10)),
  );
  const metaIds = Math.round(total * 0.7);

  // Deduplica por idQuestao preservando ordem
  const seen = new Set<string>();
  const acessoDireto: QuestaoCandidataListaBloco[] = [];
  const rPlusPool: QuestaoCandidataListaBloco[] = [];

  for (const q of params.candidatas) {
    const id = q.idQuestao.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (q.isRPlus) {
      rPlusPool.push({ ...q, idQuestao: id });
    } else {
      acessoDireto.push({ ...q, idQuestao: id });
    }
  }

  const permiteRPlus =
    params.tipo === "revisao" &&
    params.dEffBlocoPct !== null &&
    params.dEffBlocoPct >= 70 &&
    rPlusPool.length > 0;

  const preTeste: QuestaoCandidataListaBloco[] = [];
  const usadosIds = new Set<string>();

  if (params.isAdmin && acessoDireto.length > 0) {
    const maxPreDisponivel = Math.min(metaIds, acessoDireto.length);
    const metaPre = Math.min(
      maxPreDisponivel,
      Math.max(5, Math.min(8, Math.round(total * 0.4))),
    );
    const ordenadasPre = ordenarParaPreTeste(acessoDireto);
    const subdivsUsadas = new Set<string>();

    // Passo 1: 1 questão por subdivisão distinta (cobertura diagnóstica ampla)
    for (const q of ordenadasPre) {
      if (preTeste.length >= metaPre) break;
      const subKey = normalizarTexto(q.subdivisao);
      if (subKey && !subdivsUsadas.has(subKey)) {
        preTeste.push(q);
        usadosIds.add(q.idQuestao);
        subdivsUsadas.add(subKey);
      }
    }

    // Passo 2: completa se houver menos subdivisões distintas do que metaPre
    for (const q of ordenadasPre) {
      if (preTeste.length >= metaPre) break;
      if (!usadosIds.has(q.idQuestao)) {
        preTeste.push(q);
        usadosIds.add(q.idQuestao);
      }
    }
  }

  const fixacao: QuestaoCandidataListaBloco[] = [];
  const faltaFix = Math.max(0, metaIds - preTeste.length);

  if (faltaFix > 0) {
    let cotaRPlus = 0;
    if (permiteRPlus) {
      cotaRPlus = Math.min(
        rPlusPool.length,
        Math.max(1, Math.round(faltaFix * 0.2)),
      );
    }

    const rPlusSelecionadas = ordenarParaFixacao(rPlusPool).slice(0, cotaRPlus);
    const faltaAD = Math.max(0, faltaFix - rPlusSelecionadas.length);

    const restAD = acessoDireto.filter((q) => !usadosIds.has(q.idQuestao));
    const alvosAD = ordenarParaFixacao(restAD.filter((q) => q.isAlvo));
    const outrasAD = ordenarParaFixacao(restAD.filter((q) => !q.isAlvo));

    const takeAlvo = Math.min(alvosAD.length, Math.round(faltaAD * 0.65));
    for (const q of alvosAD.slice(0, takeAlvo)) {
      fixacao.push(q);
      usadosIds.add(q.idQuestao);
    }

    const takeOutras = Math.min(
      outrasAD.length,
      Math.max(0, faltaAD - fixacao.length),
    );
    for (const q of outrasAD.slice(0, takeOutras)) {
      fixacao.push(q);
      usadosIds.add(q.idQuestao);
    }

    // Completa se um dos grupos (Alvo ou Outras) tiver menos que o previsto
    for (const q of ordenarParaFixacao(restAD)) {
      if (fixacao.length >= faltaAD) break;
      if (!usadosIds.has(q.idQuestao)) {
        fixacao.push(q);
        usadosIds.add(q.idQuestao);
      }
    }

    // Adiciona questões R+ de aprofundamento ao final da Fixação
    for (const q of rPlusSelecionadas) {
      if (fixacao.length >= faltaFix) break;
      if (!usadosIds.has(q.idQuestao)) {
        fixacao.push(q);
        usadosIds.add(q.idQuestao);
      }
    }
  }

  const todosIds = [...preTeste, ...fixacao];
  const cotaLivre = Math.max(0, total - todosIds.length);
  const qtdProvasAlvo = fixacao.filter((q) => !q.isRPlus && q.isAlvo).length;
  const qtdOutrasBancas = fixacao.filter((q) => !q.isRPlus && !q.isAlvo).length;
  const qtdRPlus = todosIds.filter((q) => q.isRPlus).length;

  return {
    quantidadeTotal: total,
    preTeste,
    fixacao,
    todosIds,
    cotaLivre,
    qtdProvasAlvo,
    qtdOutrasBancas,
    qtdRPlus,
  };
}
