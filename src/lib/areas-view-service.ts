import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { calcularDesempenhoEfetivo } from "@/lib/algoritmo";
import {
  construirArvore6Areas,
  normalizarGrandeArea,
  OUTROS_ESPECIALIDADES,
  type ArvoreAreaNode,
} from "@/lib/areas";
import {
  splitTopicPath,
  type DataOrigem,
  type Dificuldade,
  type MotivoResposta,
  type RespostaNormalizada,
  type TopicoItem,
} from "@/lib/parsers/respostas-json";
import { fetchAllSupabaseRows } from "@/lib/supabase/pagination";

type ServerDb = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface QuestaoRecenteNode {
  id_questao: string;
  data: string;
  acertou: boolean;
  motivo: MotivoResposta;
  dificuldade: Dificuldade;
  tema: string;
  caderno_nome: string | null;
}

export interface DetalheNoArea {
  caminho: string;
  nome: string;
  total: number;
  acertos: number;
  pctAcerto: number;
  dEffPct: number;
  ultimaData: string | null;
  motivos: Record<MotivoResposta, number>;
  idsErros: string[];
  caminhosErrosTeoricos: string[];
  recentes: QuestaoRecenteNode[];
}

export interface AreasViewPayload {
  arvore: ArvoreAreaNode[];
  detalhesPorCaminho: Record<string, DetalheNoArea>;
  totalRespostas: number;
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

function emptyMotivos(): Record<MotivoResposta, number> {
  return {
    acerto_consciente: 0,
    nao_classificado: 0,
    nao_sei: 0,
    confundi: 0,
    interpretacao: 0,
    atencao: 0,
    chute: 0,
  };
}

/**
 * Calcula métricas detalhadas (desempenho efetivo, motivos de erro 1..5 e últimas questões)
 * para cada caminho da árvore das 6 Grandes Áreas, alimentando o Drawer lateral em `/areas`.
 */
export function construirDetalhesPorNo(
  respostas: RespostaNormalizada[],
): Record<string, DetalheNoArea> {
  const bucket = new Map<
    string,
    Array<{ item: RespostaNormalizada; caminhoCompleto: string }>
  >();

  const pushTo = (
    caminho: string,
    item: RespostaNormalizada,
    caminhoCompleto: string,
  ) => {
    let list = bucket.get(caminho);
    if (!list) {
      list = [];
      bucket.set(caminho, list);
    }
    list.push({ item, caminhoCompleto });
  };

  for (const r of respostas) {
    const areaCanon = normalizarGrandeArea(r.grande_area, r.especialidade);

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
      subPath = [subGrupo, ...rawSegments.slice(1)];
    } else if (areaCanon === "Outros") {
      const espOutros = matchOutrosEspecialidade(
        r.especialidade,
        r.grande_area,
        ...rawSegments,
      );
      if (!espOutros) {
        pushTo(areaCanon, r, areaCanon);
        continue;
      }
      const idxEsp = rawSegments.findIndex((s) => norm(s) === norm(espOutros));
      const rest =
        idxEsp >= 0 ? rawSegments.slice(idxEsp + 1) : rawSegments.slice(1);
      subPath = [espOutros, ...rest];
    } else {
      const firstIsRoot = norm(rawSegments[0]) === norm(areaCanon);
      subPath = firstIsRoot ? rawSegments.slice(1) : rawSegments;
    }

    const caminhosDoItem: string[] = [areaCanon];
    let caminhoAtual: string = areaCanon;
    for (const seg of subPath) {
      const label = seg.trim();
      if (!label || label.toLowerCase() === "pendente") continue;
      caminhoAtual = `${caminhoAtual} > ${label}`;
      caminhosDoItem.push(caminhoAtual);
    }

    const caminhoCompleto = caminhosDoItem[caminhosDoItem.length - 1];
    for (const c of caminhosDoItem) {
      pushTo(c, r, caminhoCompleto);
    }
  }

  const detalhes: Record<string, DetalheNoArea> = {};

  for (const [caminho, entradas] of bucket.entries()) {
    const lista = entradas.map((e) => e.item);
    const motivos = emptyMotivos();
    let acertos = 0;
    const freqTeoricos = new Map<string, number>();
    const freqErros = new Map<string, number>();

    for (const { item: r, caminhoCompleto } of entradas) {
      if (r.acertou) acertos += 1;
      motivos[r.motivo] = (motivos[r.motivo] ?? 0) + 1;

      if (!r.acertou && (r.motivo === "nao_sei" || r.motivo === "confundi")) {
        freqTeoricos.set(
          caminhoCompleto,
          (freqTeoricos.get(caminhoCompleto) ?? 0) + 1,
        );
      }
      if (!r.acertou || r.motivo === "chute") {
        freqErros.set(
          caminhoCompleto,
          (freqErros.get(caminhoCompleto) ?? 0) + 1,
        );
      }
    }

    const fonteCaminhos = freqTeoricos.size > 0 ? freqTeoricos : freqErros;
    const caminhosErrosTeoricos = [...fonteCaminhos.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([path]) => path);

    const dEff = calcularDesempenhoEfetivo(
      lista.map((r) => ({
        data: r.data,
        acertou: r.acertou,
        motivo: r.motivo,
        dificuldade: r.dificuldade,
      })),
    );

    const ordenadas = [...lista].sort((a, b) => b.data.localeCompare(a.data));
    const nome = caminho.split(" > ").at(-1) ?? caminho;
    const idsErros = [
      ...new Set(
        ordenadas
          .filter((r) => !r.acertou || r.motivo === "chute")
          .map((r) => r.id_questao),
      ),
    ];

    detalhes[caminho] = {
      caminho,
      nome,
      total: lista.length,
      acertos,
      pctAcerto: lista.length > 0 ? Math.round((acertos / lista.length) * 100) : 0,
      dEffPct: Math.round(dEff * 100),
      ultimaData: ordenadas[0]?.data ?? null,
      motivos,
      idsErros,
      caminhosErrosTeoricos,
      recentes: ordenadas.slice(0, 12).map((r) => ({
        id_questao: r.id_questao,
        data: r.data,
        acertou: r.acertou,
        motivo: r.motivo,
        dificuldade: r.dificuldade,
        tema: r.tema !== "pendente" ? r.tema : r.tema_central,
        caderno_nome: r.caderno_nome,
      })),
    };
  }

  return detalhes;
}

export async function carregarArvoreAreasUsuario(
  db: ServerDb,
  userId: string,
): Promise<AreasViewPayload> {
  const rows = await fetchAllSupabaseRows((from, to) =>
    db
      .from("respostas_usuario")
      .select(
        "source, id_questao, data_resposta, acertou, motivo, grande_area, especialidade, tema_central, tema, tema_path, topicos, caderno_id, caderno_nome, ano_prova, dificuldade, dificuldade_raw, origem, data_origem",
        { count: "exact" },
      )
      .eq("user_id", userId)
      .order("data_resposta", { ascending: false })
      .order("id", { ascending: true })
      .range(from, to),
  );

  const normalizadas: RespostaNormalizada[] = rows.map((row) => ({
    source: String(row.source),
    id_questao: String(row.id_questao),
    data: String(row.data_resposta),
    acertou: Boolean(row.acertou),
    motivo: row.motivo as MotivoResposta,
    grande_area: String(row.grande_area),
    especialidade: String(row.especialidade),
    tema_central: String(row.tema_central),
    tema: String(row.tema),
    tema_path: row.tema_path ? String(row.tema_path) : null,
    topic_segments: splitTopicPath(row.tema_path ? String(row.tema_path) : null),
    topicos: Array.isArray(row.topicos) ? (row.topicos as TopicoItem[]) : [],
    caderno_id: row.caderno_id ? String(row.caderno_id) : null,
    caderno_nome: row.caderno_nome ? String(row.caderno_nome) : null,
    ano_prova: typeof row.ano_prova === "number" ? row.ano_prova : null,
    dificuldade: (row.dificuldade ?? "desconhecida") as Dificuldade,
    dificuldade_raw: row.dificuldade_raw ? String(row.dificuldade_raw) : null,
    origem: String(row.origem ?? "QUESTOES"),
    data_origem: (row.data_origem ?? "api") as DataOrigem,
  }));

  return {
    arvore: construirArvore6Areas(normalizadas),
    detalhesPorCaminho: construirDetalhesPorNo(normalizadas),
    totalRespostas: normalizadas.length,
  };
}
