export interface ReferenciaPubMed {
  pmid: string;
  title: string;
  journal: string;
  year: string;
  url: string;
  abstractSnippet: string;
}

const STOPWORDS_PT = new Set([
  "de",
  "da",
  "do",
  "das",
  "dos",
  "em",
  "no",
  "na",
  "nos",
  "nas",
  "para",
  "com",
  "sem",
  "por",
  "que",
  "e",
  "ou",
  "a",
  "o",
  "as",
  "os",
  "um",
  "uma",
  "ao",
  "aos",
  "sobre",
  "entre",
]);

function limparHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function montarQueryPubMed(params: {
  subtemaNome: string;
  temaCentral?: string | null;
  pilaresPreTeste?: string[];
}): string {
  const base = [params.subtemaNome, params.temaCentral ?? ""]
    .join(" ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  const tokens = base
    .split(" ")
    .filter((t) => t.length >= 3 && !STOPWORDS_PT.has(t.toLowerCase()))
    .slice(0, 6);

  return tokens.join(" ") || params.subtemaNome.trim();
}

export function normalizarResultadosEuropePmc(
  rawJson: unknown,
  maxItems = 5,
): ReferenciaPubMed[] {
  if (!rawJson || typeof rawJson !== "object") return [];
  const root = rawJson as {
    resultList?: {
      result?: Array<{
        pmid?: string;
        title?: string;
        journalTitle?: string;
        pubYear?: string;
        abstractText?: string;
      }>;
    };
  };

  const rows = root.resultList?.result ?? [];
  const out: ReferenciaPubMed[] = [];
  const seen = new Set<string>();

  for (const r of rows) {
    const pmid = typeof r.pmid === "string" ? r.pmid.trim() : "";
    if (!/^\d+$/.test(pmid) || seen.has(pmid)) continue;
    seen.add(pmid);

    const title = limparHtml(r.title ?? "").slice(0, 260);
    if (!title) continue;

    const journal = limparHtml(r.journalTitle ?? "").slice(0, 100);
    const year = typeof r.pubYear === "string" ? r.pubYear.trim().slice(0, 4) : "";
    const abstractClean = limparHtml(r.abstractText ?? "");
    const abstractSnippet =
      abstractClean.length > 320
        ? `${abstractClean.slice(0, 317)}...`
        : abstractClean;

    out.push({
      pmid,
      title,
      journal: journal || "PubMed",
      year: year || "—",
      url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
      abstractSnippet,
    });

    if (out.length >= maxItems) break;
  }

  return out;
}

async function consultarEuropePmc(query: string): Promise<ReferenciaPubMed[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const url =
      `https://www.ebi.ac.uk/europepmc/webservices/rest/search?` +
      `query=${encodeURIComponent(query)}&format=json&resultType=core&pageSize=6&sort_cited=y`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return [];
    const json = await res.json();
    return normalizarResultadosEuropePmc(json, 5);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function consultarNcbiFallback(query: string): Promise<ReferenciaPubMed[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const esearchUrl =
      `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=5&sort=relevance&term=${encodeURIComponent(query)}`;
    const sRes = await fetch(esearchUrl, { signal: controller.signal });
    if (!sRes.ok) return [];
    const sJson = (await sRes.json()) as { esearchresult?: { idlist?: string[] } };
    const ids = (sJson.esearchresult?.idlist ?? []).filter((id) => /^\d+$/.test(id));
    if (ids.length === 0) return [];

    const esumUrl =
      `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}`;
    const sumRes = await fetch(esumUrl, { signal: controller.signal });
    if (!sumRes.ok) return [];
    const sumJson = (await sumRes.json()) as {
      result?: Record<
        string,
        { title?: string; source?: string; pubdate?: string }
      >;
    };

    const out: ReferenciaPubMed[] = [];
    for (const pmid of ids) {
      const item = sumJson.result?.[pmid];
      if (!item?.title) continue;
      const yearMatch = (item.pubdate ?? "").match(/\b(19|20)\d{2}\b/);
      out.push({
        pmid,
        title: limparHtml(item.title).slice(0, 260),
        journal: limparHtml(item.source ?? "PubMed").slice(0, 100),
        year: yearMatch ? yearMatch[0] : "—",
        url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
        abstractSnippet: "",
      });
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Busca gratuita server-side no Europe PMC + fallback NCBI PubMed E-utilities
 * priorizando guidelines e revisões recentes (2019–2026) com PMID real.
 */
export async function buscarReferenciasPubMed(params: {
  subtemaNome: string;
  temaCentral?: string | null;
  pilaresPreTeste?: string[];
  queryEn?: string | null;
}): Promise<ReferenciaPubMed[]> {
  const termo = (params.queryEn?.trim() || montarQueryPubMed(params)).trim();
  if (!termo) return [];

  // 1ª tentativa: guidelines / revisões recentes
  const qGuiada = `(${termo}) AND (guideline OR review OR consensus) AND PUB_YEAR:[2019 TO 2026] AND HAS_ABSTRACT:y`;
  const prim = await consultarEuropePmc(qGuiada);
  if (prim.length >= 2) return prim;

  // 2ª tentativa: busca ampla no Europe PMC
  const ampla = await consultarEuropePmc(`(${termo}) AND HAS_ABSTRACT:y`);
  if (ampla.length > 0) return ampla;

  // 3ª tentativa: fallback direto no NCBI PubMed
  return consultarNcbiFallback(termo);
}
