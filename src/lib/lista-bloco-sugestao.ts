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

export interface SugestaoListaBlocoMeta {
  tamanhoPadrao: number;
  dEffBlocoPct: number | null;
  subdivisoes: SubdivisaoPesoItem[];
  bancas: BancaPesoItem[];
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
