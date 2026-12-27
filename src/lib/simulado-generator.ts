import type { ProvaAlvoConfig } from "@/lib/algoritmo";
import { GRANDES_AREAS, normalizarGrandeArea } from "@/lib/areas";

export type ModoGeracaoSimulado = "balizamento" | "bimestral";

export interface QuestaoPoolSimulado {
  id_questao: string | null;
  instituicao: string;
  ano: number;
  grande_area: string | null;
  subtema_id: string | null;
  anulada?: boolean;
}

export interface ResultadoSimuladoGerado {
  modo: ModoGeracaoSimulado;
  quantidadeSolicitada: number;
  idsQuestoes: string[];
  qtdIneditas: number;
  qtdRevisao: number;
  totalPoolElegivel: number;
  totalSubtemasEstudados: number;
  distribuicaoBancas: Array<{ banca: string; quantidade: number }>;
  distribuicaoAreas: Array<{ grandeArea: string; quantidade: number }>;
  aviso: string | null;
}

function normBanca(b: string): string {
  return b.trim().toUpperCase().replace(/-/g, " ").replace(/\s+/g, " ");
}

/**
 * Distribui `total` inteiros proporcionalmente aos pesos usando o método dos maiores restos,
 * respeitando a ordem decrescente de preferência (peso) em caso de empate.
 */
function alocarCotasPorPeso(
  itens: Array<{ key: string; peso: number; capacidade: number }>,
  total: number,
): Map<string, number> {
  const aloc = new Map<string, number>();
  for (const it of itens) aloc.set(it.key, 0);
  if (total <= 0 || itens.length === 0) return aloc;

  let restante = total;
  const ativos = itens.map((it) => ({ ...it }));

  while (restante > 0) {
    const elegiveis = ativos.filter((it) => (aloc.get(it.key) ?? 0) < it.capacidade);
    if (elegiveis.length === 0) break;

    const somaPesos = elegiveis.reduce((acc, it) => acc + Math.max(1, it.peso), 0);
    const quotas = elegiveis.map((it) => {
      const exata = (restante * Math.max(1, it.peso)) / somaPesos;
      const capRestante = it.capacidade - (aloc.get(it.key) ?? 0);
      const piso = Math.min(capRestante, Math.floor(exata));
      return {
        it,
        piso,
        resto: exata - Math.floor(exata),
        capRestante,
      };
    });

    let distribuidoRodada = 0;
    for (const q of quotas) {
      if (q.piso > 0) {
        aloc.set(q.it.key, (aloc.get(q.it.key) ?? 0) + q.piso);
        distribuidoRodada += q.piso;
      }
    }
    restante -= distribuidoRodada;

    if (restante > 0) {
      const porResto = quotas
        .filter((q) => (aloc.get(q.it.key) ?? 0) < q.it.capacidade)
        .sort(
          (a, b) =>
            b.resto - a.resto ||
            b.it.peso - a.it.peso ||
            a.it.key.localeCompare(b.it.key),
        );

      let progresso = false;
      for (const q of porResto) {
        if (restante <= 0) break;
        if ((aloc.get(q.it.key) ?? 0) < q.it.capacidade) {
          aloc.set(q.it.key, (aloc.get(q.it.key) ?? 0) + 1);
          restante -= 1;
          progresso = true;
        }
      }
      if (!progresso) break;
    }
  }

  return aloc;
}

/**
 * Seleciona `qtd` questões dentro do pool de uma banca priorizando:
 * 1) Inéditas > Erros anteriores > Demais vistas (ou somente inéditas se solicitado);
 * 2) Equilíbrio entre as Grandes Áreas (round-robin);
 * 3) Diversidade de subtemas (evita repetir subtema antes de cobrir outros);
 * 4) Anos mais recentes (`ano DESC`).
 */
function selecionarBalanceadoDaBanca(params: {
  candidatas: Array<QuestaoPoolSimulado & { id_questao: string; areaCanon: string }>;
  quantidade: number;
  questoesRespondidasIds: Set<string>;
  questoesErradasIds: Set<string>;
  subtemaUsoGlobal: Map<string, number>;
  idsJaEscolhidos: Set<string>;
}): Array<QuestaoPoolSimulado & { id_questao: string; areaCanon: string }> {
  const rankPrioridade = (id: string) => {
    if (!params.questoesRespondidasIds.has(id)) return 0; // inédita
    if (params.questoesErradasIds.has(id)) return 1; // erro antigo
    return 2; // já acertada
  };

  const porArea = new Map<
    string,
    Array<QuestaoPoolSimulado & { id_questao: string; areaCanon: string }>
  >();

  for (const q of params.candidatas) {
    if (params.idsJaEscolhidos.has(q.id_questao)) continue;
    const list = porArea.get(q.areaCanon) ?? [];
    list.push(q);
    porArea.set(q.areaCanon, list);
  }

  for (const list of porArea.values()) {
    list.sort((a, b) => {
      const pDiff = rankPrioridade(a.id_questao) - rankPrioridade(b.id_questao);
      if (pDiff !== 0) return pDiff;
      if (b.ano !== a.ano) return b.ano - a.ano;
      return a.id_questao.localeCompare(b.id_questao);
    });
  }

  const ordemAreas = [
    ...GRANDES_AREAS.filter((a) => porArea.has(a)),
    ...[...porArea.keys()].filter(
      (a) => !(GRANDES_AREAS as readonly string[]).includes(a),
    ),
  ];

  const escolhidas: Array<
    QuestaoPoolSimulado & { id_questao: string; areaCanon: string }
  > = [];

  while (escolhidas.length < params.quantidade) {
    let pegouNaRodada = false;

    for (const area of ordemAreas) {
      if (escolhidas.length >= params.quantidade) break;
      const fila = porArea.get(area);
      if (!fila || fila.length === 0) continue;

      // Prefere questão da menor prioridade numérica (inédita) com subtema menos repetido
      let bestIdx = 0;
      let bestScore = Number.POSITIVE_INFINITY;
      const scanLimit = Math.min(fila.length, 30);

      for (let i = 0; i < scanLimit; i++) {
        const cand = fila[i];
        const prio = rankPrioridade(cand.id_questao);
        const usoSub = cand.subtema_id
          ? (params.subtemaUsoGlobal.get(cand.subtema_id) ?? 0)
          : 0;
        const score = prio * 1000 + usoSub * 10 + i * 0.01;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }

      const [picked] = fila.splice(bestIdx, 1);
      if (!picked || params.idsJaEscolhidos.has(picked.id_questao)) continue;

      params.idsJaEscolhidos.add(picked.id_questao);
      if (picked.subtema_id) {
        params.subtemaUsoGlobal.set(
          picked.subtema_id,
          (params.subtemaUsoGlobal.get(picked.subtema_id) ?? 0) + 1,
        );
      }
      escolhidas.push(picked);
      pegouNaRodada = true;
    }

    if (!pegouNaRodada) break;
  }

  return escolhidas;
}

/**
 * Gera uma lista sugerida de IDs de questões para Simulado de Balizamento (geral,
 * ponderado pela ordem de preferência das provas-alvo) ou Simulado Bimestral
 * (restrito exclusivamente aos subtemas já estudados pelo usuário).
 */
export function gerarSimuladoSugerido(params: {
  modo: ModoGeracaoSimulado;
  quantidade: number;
  apenasIneditas?: boolean;
  provasAlvo: ProvaAlvoConfig[];
  poolQuestoes: QuestaoPoolSimulado[];
  subtemasEstudadosIds: Set<string>;
  questoesRespondidasIds: Set<string>;
  questoesErradasIds: Set<string>;
}): ResultadoSimuladoGerado {
  const qtdAlvo = Math.max(10, Math.min(150, Math.round(params.quantidade || 100)));

  // 1. Filtra anuladas, sem id_questao e (no bimestral) somente subtemas já estudados
  const elegiveisBase: Array<
    QuestaoPoolSimulado & { id_questao: string; areaCanon: string }
  > = [];
  const idsUnicosPool = new Set<string>();

  for (const q of params.poolQuestoes) {
    if (q.anulada) continue;
    const id = q.id_questao?.trim();
    if (!id || idsUnicosPool.has(id)) continue;

    if (params.modo === "bimestral") {
      if (!q.subtema_id || !params.subtemasEstudadosIds.has(q.subtema_id)) {
        continue;
      }
    }

    if (params.apenasIneditas && params.questoesRespondidasIds.has(id)) {
      continue;
    }

    idsUnicosPool.add(id);
    elegiveisBase.push({
      ...q,
      id_questao: id,
      areaCanon: normalizarGrandeArea(q.grande_area ?? "Clínica Médica"),
    });
  }

  if (elegiveisBase.length === 0) {
    return {
      modo: params.modo,
      quantidadeSolicitada: qtdAlvo,
      idsQuestoes: [],
      qtdIneditas: 0,
      qtdRevisao: 0,
      totalPoolElegivel: 0,
      totalSubtemasEstudados: params.subtemasEstudadosIds.size,
      distribuicaoBancas: [],
      distribuicaoAreas: [],
      aviso:
        params.modo === "bimestral"
          ? "Você ainda não possui subtemas estudados suficientes para gerar o Simulado Bimestral. Resolva questões ou use o modo Balizamento."
          : "Nenhuma questão elegível encontrada na base compartilhada com os filtros selecionados.",
    };
  }

  // 2. Agrupa por banca e aplica pesos das provas-alvo em 2 passadas:
  //    Passada 1: somente questões INÉDITAS (respeitando ordem de preferência das bancas)
  //    Passada 2: se ainda faltar para atingir `qtdAlvo` (e !apenasIneditas), completa com já respondidas (erros primeiro)
  const pesoConfig = new Map<string, number>();
  for (const p of params.provasAlvo) {
    const key = normBanca(p.instituicao);
    if (key) {
      pesoConfig.set(key, Math.max(pesoConfig.get(key) ?? 0, p.peso));
    }
  }

  const idsJaEscolhidos = new Set<string>();
  const subtemaUsoGlobal = new Map<string, number>();
  const selecionadas: Array<
    QuestaoPoolSimulado & { id_questao: string; areaCanon: string }
  > = [];

  const executarPassada = (
    poolPassada: Array<
      QuestaoPoolSimulado & { id_questao: string; areaCanon: string }
    >,
    metaPassada: number,
  ) => {
    if (metaPassada <= 0 || poolPassada.length === 0) return;

    const porBanca = new Map<
      string,
      {
        label: string;
        itens: Array<
          QuestaoPoolSimulado & { id_questao: string; areaCanon: string }
        >;
      }
    >();

    for (const q of poolPassada) {
      if (idsJaEscolhidos.has(q.id_questao)) continue;
      const key = normBanca(q.instituicao);
      const cur = porBanca.get(key) ?? { label: q.instituicao.trim(), itens: [] };
      cur.itens.push(q);
      porBanca.set(key, cur);
    }

    const bancasPreferenciais = [...porBanca.entries()]
      .filter(([k]) => pesoConfig.has(k))
      .map(([k, v]) => ({
        key: k,
        peso: pesoConfig.get(k) ?? 2,
        capacidade: v.itens.length,
      }))
      .sort((a, b) => b.peso - a.peso || a.key.localeCompare(b.key));

    const bancasRestantes = [...porBanca.entries()]
      .filter(([k]) => !pesoConfig.has(k))
      .map(([k, v]) => ({
        key: k,
        peso: 1,
        capacidade: v.itens.length,
      }))
      .sort((a, b) => b.capacidade - a.capacidade || a.key.localeCompare(b.key));

    const capPreferenciais = bancasPreferenciais.reduce(
      (acc, b) => acc + b.capacidade,
      0,
    );

    const listaBancasAlocacao =
      bancasPreferenciais.length > 0 && capPreferenciais >= metaPassada
        ? bancasPreferenciais
        : bancasPreferenciais.length > 0
          ? [...bancasPreferenciais, ...bancasRestantes]
          : bancasRestantes;

    const cotas = alocarCotasPorPeso(listaBancasAlocacao, metaPassada);

    for (const b of listaBancasAlocacao) {
      const cota = cotas.get(b.key) ?? 0;
      if (cota <= 0) continue;
      const grupo = porBanca.get(b.key);
      if (!grupo) continue;

      const picked = selecionarBalanceadoDaBanca({
        candidatas: grupo.itens,
        quantidade: cota,
        questoesRespondidasIds: params.questoesRespondidasIds,
        questoesErradasIds: params.questoesErradasIds,
        subtemaUsoGlobal,
        idsJaEscolhidos,
      });
      selecionadas.push(...picked);
    }
  };

  const poolIneditas = elegiveisBase.filter(
    (q) => !params.questoesRespondidasIds.has(q.id_questao),
  );
  executarPassada(poolIneditas, qtdAlvo);

  if (selecionadas.length < qtdAlvo && !params.apenasIneditas) {
    const poolRevisao = elegiveisBase.filter((q) =>
      params.questoesRespondidasIds.has(q.id_questao),
    );
    executarPassada(poolRevisao, qtdAlvo - selecionadas.length);
  }

  const countBanca = new Map<string, number>();
  const countArea = new Map<string, number>();
  let qtdIneditas = 0;

  for (const q of selecionadas) {
    const bLabel = q.instituicao.trim();
    countBanca.set(bLabel, (countBanca.get(bLabel) ?? 0) + 1);
    countArea.set(q.areaCanon, (countArea.get(q.areaCanon) ?? 0) + 1);
    if (!params.questoesRespondidasIds.has(q.id_questao)) {
      qtdIneditas += 1;
    }
  }

  const distribuicaoBancas = [...countBanca.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([banca, quantidade]) => ({ banca, quantidade }));

  const distribuicaoAreas = [...countArea.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([grandeArea, quantidade]) => ({ grandeArea, quantidade }));

  const aviso =
    selecionadas.length < qtdAlvo
      ? `Foram encontradas ${selecionadas.length} de ${qtdAlvo} questões elegíveis (${params.modo === "bimestral" ? `${params.subtemasEstudadosIds.size} subtemas já estudados` : "pool atual"}).`
      : null;

  return {
    modo: params.modo,
    quantidadeSolicitada: qtdAlvo,
    idsQuestoes: selecionadas.map((q) => q.id_questao),
    qtdIneditas,
    qtdRevisao: selecionadas.length - qtdIneditas,
    totalPoolElegivel: elegiveisBase.length,
    totalSubtemasEstudados: params.subtemasEstudadosIds.size,
    distribuicaoBancas,
    distribuicaoAreas,
    aviso,
  };
}
