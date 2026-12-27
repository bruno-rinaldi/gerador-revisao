import type { GrandeAreaCanon } from "@/lib/catalogo-subtemas";
import type { MotivoResposta } from "@/lib/parsers/respostas-json";

export interface ErroCopiavelItem {
  idQuestao: string;
  dataResposta: string; // YYYY-MM-DD
  grandeArea: GrandeAreaCanon;
  temaCentral: string;
  subtema: string;
  topicoLabel: string;
  motivo: MotivoResposta;
}

export interface OpcaoFiltroErro {
  value: string;
  label: string;
  count: number;
}

/**
 * Filtra erros/chutes copiáveis por dia (`YYYY-MM-DD`) e/ou tópico (label exato ou busca textual),
 * retornando IDs únicos preservando a ordem mais recente primeiro.
 */
export function filtrarIdsErrosCopiaveis(
  erros: readonly ErroCopiavelItem[],
  filtros: {
    dataIso?: string | null;
    topico?: string | null;
    busca?: string | null;
  },
): string[] {
  const dataAlvo = (filtros.dataIso ?? "").trim();
  const topicoAlvo = (filtros.topico ?? "").trim();
  const buscaNorm = (filtros.busca ?? "").trim().toLowerCase();

  const seen = new Set<string>();
  const out: string[] = [];

  for (const e of erros) {
    if (dataAlvo && e.dataResposta !== dataAlvo) continue;
    if (topicoAlvo && e.topicoLabel !== topicoAlvo) continue;
    if (buscaNorm) {
      const hay =
        `${e.grandeArea} ${e.temaCentral} ${e.subtema} ${e.topicoLabel} ${e.idQuestao}`.toLowerCase();
      if (!hay.includes(buscaNorm)) continue;
    }

    if (!seen.has(e.idQuestao)) {
      seen.add(e.idQuestao);
      out.push(e.idQuestao);
    }
  }

  return out;
}

export function listarDiasComErros(
  erros: readonly ErroCopiavelItem[],
  topicoFiltro?: string | null,
): OpcaoFiltroErro[] {
  const topicoAlvo = (topicoFiltro ?? "").trim();
  const porDia = new Map<string, Set<string>>();

  for (const e of erros) {
    if (topicoAlvo && e.topicoLabel !== topicoAlvo) continue;
    const set = porDia.get(e.dataResposta) ?? new Set<string>();
    set.add(e.idQuestao);
    porDia.set(e.dataResposta, set);
  }

  return [...porDia.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([iso, set]) => {
      const [y, m, d] = iso.split("-");
      const br = y && m && d ? `${d}/${m}/${y}` : iso;
      return { value: iso, label: `${br} (${set.size})`, count: set.size };
    });
}

export function listarTopicosComErros(
  erros: readonly ErroCopiavelItem[],
  dataFiltro?: string | null,
): OpcaoFiltroErro[] {
  const dataAlvo = (dataFiltro ?? "").trim();
  const porTopico = new Map<string, Set<string>>();

  for (const e of erros) {
    if (dataAlvo && e.dataResposta !== dataAlvo) continue;
    const set = porTopico.get(e.topicoLabel) ?? new Set<string>();
    set.add(e.idQuestao);
    porTopico.set(e.topicoLabel, set);
  }

  return [...porTopico.entries()]
    .sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0], "pt-BR"))
    .map(([label, set]) => ({
      value: label,
      label: `${label} (${set.size})`,
      count: set.size,
    }));
}
