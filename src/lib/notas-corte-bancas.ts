/**
 * Referência histórica (2024–2026) de notas de corte por banca e especialidade
 * de Acesso Direto (padronizadas em escala 0–100%).
 *
 * - `cortePrimeiraFasePct`: média histórica da 1ª fase (prova objetiva).
 * - `corteFinalPct`: média histórica da nota final quando a banca inclui currículo e/ou prova prática
 *   (`null` quando o processo é 100% prova objetiva, como o SUS-SP).
 * - `tipoDado`: `"oficial"` (média de cortes divulgados), `"estimado"` (banca não publica tabela oficial,
 *   como UNESP/VUNESP e UNIFESP) ou `"nao_ofertada"` (sem oferta regular de Acesso Direto).
 */

export const ESPECIALIDADES_ACESSO_DIRETO = [
  "Psiquiatria",
  "Clínica Médica",
  "Cirurgia Geral",
  "Pediatria",
  "Ginecologia e Obstetrícia",
  "Anestesiologia",
  "Dermatologia",
  "Ortopedia e Traumatologia",
  "Oftalmologia",
  "Otorrinolaringologia",
  "Neurologia",
  "Radiologia e Diagnóstico por Imagem",
  "Medicina de Família e Comunidade",
] as const;

export type EspecialidadeAcessoDireto =
  (typeof ESPECIALIDADES_ACESSO_DIRETO)[number];

export interface NotaCorteHistorica {
  banca: string;
  especialidade: EspecialidadeAcessoDireto;
  cortePrimeiraFasePct: number | null;
  corteFinalPct: number | null;
  composicaoFases: string;
  periodo: string;
  tipoDado: "oficial" | "estimado" | "nao_ofertada";
  observacao?: string;
  personalizado?: boolean;
}

export interface NotaCorteCustomEntry {
  primeiraFasePct: number;
  notaFinalPct: number | null;
  observacao?: string;
}

export type NotasCorteCustomMap = Record<string, NotaCorteCustomEntry>;

interface CorteRaw {
  f1: number | null;
  final: number | null;
  tipo?: "oficial" | "estimado" | "nao_ofertada";
  obs?: string;
}

const META_BANCAS: Record<
  string,
  { composicao: string; periodo: string; obsPadrao?: string }
> = {
  EINSTEIN: {
    composicao: "Obj + Prática/Entrevista + Currículo",
    periodo: "2024–2026",
  },
  FELUMA: {
    composicao: "90% Objetiva + 10% Currículo",
    periodo: "2024–2026",
  },
  IAMSPE: {
    composicao: "90% Objetiva + 10% Currículo",
    periodo: "2024–2026",
  },
  INEP: {
    composicao: "ENARE: 90% Objetiva + 10% Currículo",
    periodo: "2024–2026",
    obsPadrao: "ENARE varia conforme o hospital; média de hospitais de referência.",
  },
  IPSEMG: {
    composicao: "90% Objetiva + 10% Currículo",
    periodo: "2024–2026",
  },
  "PSU-MG": {
    composicao: "90% Objetiva + 10% Currículo",
    periodo: "2024–2026",
    obsPadrao: "Média geral das instituições credenciadas em MG (varia por hospital).",
  },
  SCMSP: {
    composicao: "90% Objetiva + 10% Currículo",
    periodo: "2024–2026",
  },
  "SUS-SP": {
    composicao: "100% Prova Objetiva (fase única)",
    periodo: "2024–2026",
  },
  UNESP: {
    composicao: "Obj + Prática + Currículo",
    periodo: "2024–2026",
    obsPadrao: "UNESP/VUNESP não divulga tabela oficial de corte; valor de referência.",
  },
  UNICAMP: {
    composicao: "Obj + Currículo/Entrevista",
    periodo: "2024–2026",
  },
  UNIFESP: {
    composicao: "Obj + Prática + Currículo",
    periodo: "2024–2026",
    obsPadrao: "Edital fixa mínimo teórico (60–70%); corte real estimado de convocados.",
  },
  "USP-RP": {
    composicao: "50% Obj + 40% Prática + 10% Currículo",
    periodo: "2024–2026",
  },
};

const TABELA_CORTES: Record<
  EspecialidadeAcessoDireto,
  Record<string, CorteRaw>
> = {
  Psiquiatria: {
    EINSTEIN: { f1: 75.4, final: 83.0 },
    FELUMA: { f1: 77.7, final: 84.0 },
    IAMSPE: { f1: 75.7, final: 81.6 },
    INEP: { f1: 81.5, final: 86.5 },
    IPSEMG: { f1: 85.8, final: 95.8, obs: "1ª fase estimada descontando currículo; corte final oficial ~95,8%." },
    "PSU-MG": { f1: 71.0, final: 78.5 },
    SCMSP: { f1: 82.0, final: 84.6 },
    "SUS-SP": { f1: 76.9, final: null },
    UNESP: { f1: 77.5, final: 79.0, tipo: "estimado" },
    UNICAMP: { f1: 68.8, final: 73.3 },
    UNIFESP: { f1: 72.0, final: 77.0, tipo: "estimado", obs: "Mínimo de edital: 60%; UNIFESP não divulga corte final oficial." },
    "USP-RP": { f1: 67.9, final: 77.3 },
  },
  "Clínica Médica": {
    EINSTEIN: { f1: 75.4, final: 82.0 },
    FELUMA: { f1: 78.1, final: 84.5 },
    IAMSPE: { f1: 70.2, final: 76.5 },
    INEP: { f1: 79.0, final: 84.5 },
    IPSEMG: { f1: 84.6, final: 94.6 },
    "PSU-MG": { f1: 63.5, final: 69.8 },
    SCMSP: { f1: 78.5, final: 81.0 },
    "SUS-SP": { f1: 66.0, final: null },
    UNESP: { f1: 73.0, final: 75.5, tipo: "estimado" },
    UNICAMP: { f1: 67.6, final: 73.0 },
    UNIFESP: { f1: 70.0, final: 74.5, tipo: "estimado" },
    "USP-RP": { f1: 72.6, final: 76.2 },
  },
  "Cirurgia Geral": {
    EINSTEIN: { f1: 77.7, final: 83.5 },
    FELUMA: { f1: 80.0, final: 86.0 },
    IAMSPE: { f1: 76.7, final: 81.5 },
    INEP: { f1: 82.5, final: 88.0 },
    IPSEMG: { f1: 85.5, final: 95.5 },
    "PSU-MG": { f1: 75.5, final: 83.4 },
    SCMSP: { f1: 81.0, final: 83.6 },
    "SUS-SP": { f1: 73.0, final: null },
    UNESP: { f1: 76.0, final: 78.5, tipo: "estimado" },
    UNICAMP: { f1: 71.0, final: 75.5 },
    UNIFESP: { f1: 73.5, final: 78.0, tipo: "estimado" },
    "USP-RP": { f1: 74.2, final: 78.1 },
  },
  Pediatria: {
    EINSTEIN: { f1: 67.0, final: 74.5 },
    FELUMA: { f1: 81.7, final: 86.5 },
    IAMSPE: { f1: 70.0, final: 75.0 },
    INEP: { f1: 74.0, final: 79.0 },
    IPSEMG: { f1: 84.6, final: 94.6 },
    "PSU-MG": { f1: 65.0, final: 72.5 },
    SCMSP: { f1: 74.5, final: 77.6 },
    "SUS-SP": { f1: 63.0, final: null },
    UNESP: { f1: 67.0, final: 70.0, tipo: "estimado" },
    UNICAMP: { f1: 59.5, final: 65.5 },
    UNIFESP: { f1: 65.0, final: 69.0, tipo: "estimado" },
    "USP-RP": { f1: 67.6, final: 74.0 },
  },
  "Ginecologia e Obstetrícia": {
    EINSTEIN: { f1: 74.6, final: 81.0 },
    FELUMA: { f1: 77.5, final: 83.5, tipo: "estimado" },
    IAMSPE: { f1: 73.8, final: 78.5 },
    INEP: { f1: 78.5, final: 84.0 },
    IPSEMG: { f1: 85.6, final: 95.6 },
    "PSU-MG": { f1: 76.5, final: 84.3 },
    SCMSP: { f1: 79.5, final: 82.4 },
    "SUS-SP": { f1: 71.5, final: null },
    UNESP: { f1: 73.5, final: 76.0, tipo: "estimado" },
    UNICAMP: { f1: 69.5, final: 74.5 },
    UNIFESP: { f1: 71.5, final: 76.0, tipo: "estimado" },
    "USP-RP": { f1: 74.0, final: 77.8 },
  },
  Anestesiologia: {
    EINSTEIN: { f1: 75.4, final: 82.0 },
    FELUMA: { f1: 81.2, final: 87.0 },
    IAMSPE: { f1: 75.8, final: 81.0 },
    INEP: { f1: 83.5, final: 89.5 },
    IPSEMG: { f1: 85.5, final: 95.5 },
    "PSU-MG": { f1: 81.0, final: 89.2 },
    SCMSP: { f1: 81.5, final: 83.7 },
    "SUS-SP": { f1: 73.7, final: null },
    UNESP: { f1: 75.5, final: 78.0, tipo: "estimado" },
    UNICAMP: { f1: 67.6, final: 73.5 },
    UNIFESP: { f1: 74.0, final: 78.5, tipo: "estimado" },
    "USP-RP": { f1: 73.3, final: 78.4 },
  },
  Dermatologia: {
    EINSTEIN: { f1: null, final: null, tipo: "nao_ofertada", obs: "Einstein não oferta vaga regular de Dermatologia em Acesso Direto." },
    FELUMA: { f1: 82.0, final: 88.5, tipo: "estimado" },
    IAMSPE: { f1: 74.6, final: 81.5 },
    INEP: { f1: 85.0, final: 91.0 },
    IPSEMG: { f1: 86.0, final: 96.0, tipo: "estimado" },
    "PSU-MG": { f1: 80.5, final: 88.0 },
    SCMSP: { f1: 81.5, final: 84.1 },
    "SUS-SP": { f1: 83.5, final: null },
    UNESP: { f1: 79.0, final: 82.0, tipo: "estimado" },
    UNICAMP: { f1: 74.5, final: 79.0, tipo: "estimado" },
    UNIFESP: { f1: 77.5, final: 80.0, tipo: "estimado", obs: "Mínimo de edital na 1ª fase: 70%." },
    "USP-RP": { f1: 72.5, final: 74.7 },
  },
  "Ortopedia e Traumatologia": {
    EINSTEIN: { f1: 71.0, final: 77.5 },
    FELUMA: { f1: 81.2, final: 86.5 },
    IAMSPE: { f1: 70.0, final: 75.5 },
    INEP: { f1: 76.0, final: 81.5 },
    IPSEMG: { f1: 83.7, final: 93.7 },
    "PSU-MG": { f1: 72.0, final: 79.5 },
    SCMSP: { f1: 74.0, final: 76.8 },
    "SUS-SP": { f1: 60.5, final: null },
    UNESP: { f1: 70.0, final: 73.0, tipo: "estimado" },
    UNICAMP: { f1: 64.0, final: 69.5, tipo: "estimado" },
    UNIFESP: { f1: 68.0, final: 72.5, tipo: "estimado" },
    "USP-RP": { f1: 67.5, final: 69.9 },
  },
  Oftalmologia: {
    EINSTEIN: { f1: null, final: null, tipo: "nao_ofertada", obs: "Einstein não oferta vaga regular de Oftalmologia em Acesso Direto." },
    FELUMA: { f1: 84.0, final: 89.5 },
    IAMSPE: { f1: 76.3, final: 82.0 },
    INEP: { f1: 84.0, final: 90.0 },
    IPSEMG: { f1: 86.4, final: 96.4 },
    "PSU-MG": { f1: 79.5, final: 87.0 },
    SCMSP: { f1: 81.0, final: 83.8 },
    "SUS-SP": { f1: 83.5, final: null },
    UNESP: { f1: 78.0, final: 80.5, tipo: "estimado" },
    UNICAMP: { f1: 73.5, final: 78.0, tipo: "estimado" },
    UNIFESP: { f1: 77.0, final: 80.5, tipo: "estimado" },
    "USP-RP": { f1: 73.0, final: 75.3 },
  },
  Otorrinolaringologia: {
    EINSTEIN: { f1: null, final: null, tipo: "nao_ofertada", obs: "Einstein não oferta vaga regular de Otorrinolaringologia em Acesso Direto." },
    FELUMA: { f1: 81.5, final: 87.5, tipo: "estimado" },
    IAMSPE: { f1: 75.0, final: 81.0 },
    INEP: { f1: 83.5, final: 89.5 },
    IPSEMG: { f1: 86.4, final: 96.4 },
    "PSU-MG": { f1: 80.0, final: 87.5 },
    SCMSP: { f1: 80.0, final: 82.9 },
    "SUS-SP": { f1: 83.0, final: null },
    UNESP: { f1: 77.5, final: 80.0, tipo: "estimado" },
    UNICAMP: { f1: 73.0, final: 77.5, tipo: "estimado" },
    UNIFESP: { f1: 76.5, final: 80.0, tipo: "estimado" },
    "USP-RP": { f1: 72.5, final: 74.9 },
  },
  Neurologia: {
    EINSTEIN: { f1: 76.8, final: 83.0 },
    FELUMA: { f1: 79.0, final: 85.0, tipo: "estimado" },
    IAMSPE: { f1: 73.8, final: 79.5 },
    INEP: { f1: 81.0, final: 86.5 },
    IPSEMG: { f1: 86.4, final: 96.4 },
    "PSU-MG": { f1: 74.0, final: 81.5 },
    SCMSP: { f1: 81.0, final: 83.8 },
    "SUS-SP": { f1: 81.0, final: null },
    UNESP: { f1: 75.0, final: 77.5, tipo: "estimado" },
    UNICAMP: { f1: 71.0, final: 75.5, tipo: "estimado" },
    UNIFESP: { f1: 74.0, final: 78.0, tipo: "estimado" },
    "USP-RP": { f1: 72.0, final: 74.3 },
  },
  "Radiologia e Diagnóstico por Imagem": {
    EINSTEIN: { f1: 72.3, final: 78.5 },
    FELUMA: { f1: 77.5, final: 83.5, tipo: "estimado" },
    IAMSPE: { f1: 71.3, final: 76.5 },
    INEP: { f1: 78.0, final: 83.5 },
    IPSEMG: { f1: 86.2, final: 96.2 },
    "PSU-MG": { f1: 73.0, final: 80.0 },
    SCMSP: { f1: 77.0, final: 79.9 },
    "SUS-SP": { f1: 74.5, final: null },
    UNESP: { f1: 73.0, final: 75.5, tipo: "estimado" },
    UNICAMP: { f1: 68.5, final: 73.0, tipo: "estimado" },
    UNIFESP: { f1: 72.0, final: 76.0, tipo: "estimado" },
    "USP-RP": { f1: 70.5, final: 72.9 },
  },
  "Medicina de Família e Comunidade": {
    EINSTEIN: { f1: null, final: null, tipo: "nao_ofertada", obs: "Einstein não oferta vaga regular de MFC em Acesso Direto." },
    FELUMA: { f1: 70.0, final: 76.0, tipo: "estimado" },
    IAMSPE: { f1: null, final: null, tipo: "nao_ofertada", obs: "IAMSPE não oferta vaga regular de MFC em Acesso Direto." },
    INEP: { f1: 68.5, final: 73.5 },
    IPSEMG: { f1: 82.0, final: 92.0, tipo: "estimado" },
    "PSU-MG": { f1: 58.0, final: 64.5 },
    SCMSP: { f1: 68.0, final: 72.0, tipo: "estimado" },
    "SUS-SP": { f1: 58.5, final: null },
    UNESP: { f1: 62.0, final: 65.5, tipo: "estimado" },
    UNICAMP: { f1: 56.0, final: 61.5, tipo: "estimado" },
    UNIFESP: { f1: 61.0, final: 65.0, tipo: "estimado" },
    "USP-RP": { f1: 59.5, final: 61.8 },
  },
};

function normalizarChaveBanca(instituicao: string): string {
  const low = instituicao.trim().toLowerCase();
  if (low === "hiae" || low.includes("einstein")) return "EINSTEIN";
  if (low.includes("feluma")) return "FELUMA";
  if (low.includes("iamspe")) return "IAMSPE";
  if (low.includes("inep") || low.includes("enare") || low.includes("enamed") || low.includes("revalida")) {
    return "INEP";
  }
  if (low.includes("ipsemg")) return "IPSEMG";
  if (low.includes("psu")) return "PSU-MG";
  if (low.includes("scmsp") || low.includes("santa casa")) return "SCMSP";
  if (low.includes("sus")) return "SUS-SP";
  if (low.includes("unesp")) return "UNESP";
  if (low.includes("unicamp")) return "UNICAMP";
  if (low.includes("unifesp")) return "UNIFESP";
  if (low.includes("usp") && (low.includes("rp") || low.includes("ribeir"))) return "USP-RP";
  return instituicao.trim().toUpperCase();
}

export function chaveNotaCorteCustom(
  especialidade: EspecialidadeAcessoDireto,
  instituicao: string,
): string {
  return `${especialidade}::${normalizarChaveBanca(instituicao)}`;
}

export function normalizarNotasCorteCustomMap(
  raw: unknown,
): NotasCorteCustomMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

  const out: NotasCorteCustomMap = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!key.includes("::") || !val || typeof val !== "object") continue;
    const obj = val as Record<string, unknown>;
    const f1 = Number(obj.primeiraFasePct);
    if (!Number.isFinite(f1) || f1 < 0 || f1 > 100) continue;

    let notaFinalPct: number | null = null;
    if (
      obj.notaFinalPct !== null &&
      obj.notaFinalPct !== undefined &&
      obj.notaFinalPct !== ""
    ) {
      const nf = Number(obj.notaFinalPct);
      if (!Number.isFinite(nf) || nf < 0 || nf > 100) continue;
      notaFinalPct = Number(nf.toFixed(1));
    }

    const obs =
      typeof obj.observacao === "string"
        ? obj.observacao.trim().slice(0, 140)
        : "";

    out[key] = {
      primeiraFasePct: Number(f1.toFixed(1)),
      notaFinalPct,
      ...(obs ? { observacao: obs } : {}),
    };
  }
  return out;
}

export function obterNotaCorteBanca(
  instituicao: string,
  especialidade: EspecialidadeAcessoDireto,
): NotaCorteHistorica | null {
  const bancaCanon = normalizarChaveBanca(instituicao);
  const meta = META_BANCAS[bancaCanon];
  const porEsp = TABELA_CORTES[especialidade];
  const raw = porEsp?.[bancaCanon];

  if (!meta || !raw) return null;

  return {
    banca: bancaCanon,
    especialidade,
    cortePrimeiraFasePct: raw.f1,
    corteFinalPct: raw.final,
    composicaoFases: meta.composicao,
    periodo: meta.periodo,
    tipoDado: raw.tipo ?? "oficial",
    observacao: raw.obs ?? meta.obsPadrao,
  };
}

/**
 * Mescla o corte histórico padrão (2024–2026) com eventuais overrides salvos pelo
 * usuário em `config_estudo_usuario.notas_corte_custom` (P05). Também funciona para
 * bancas novas ainda ausentes da tabela histórica.
 */
export function obterNotaCorteComCustom(
  instituicao: string,
  especialidade: EspecialidadeAcessoDireto,
  customMap?: NotasCorteCustomMap | null,
): NotaCorteHistorica | null {
  const base = obterNotaCorteBanca(instituicao, especialidade);
  const chave = chaveNotaCorteCustom(especialidade, instituicao);
  const custom = customMap?.[chave];

  if (!custom) return base;

  const bancaCanon = normalizarChaveBanca(instituicao);
  return {
    banca: base?.banca ?? bancaCanon,
    especialidade,
    cortePrimeiraFasePct: custom.primeiraFasePct,
    corteFinalPct: custom.notaFinalPct,
    composicaoFases:
      base?.composicaoFases ??
      (custom.notaFinalPct !== null
        ? "1ª Fase + Nota Final (custom)"
        : "Prova Objetiva (custom)"),
    periodo: "Personalizado",
    tipoDado: "oficial",
    observacao: custom.observacao ?? base?.observacao,
    personalizado: true,
  };
}
