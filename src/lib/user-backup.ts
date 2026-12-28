import { createHash } from "node:crypto";
import { getHojeIso } from "@/lib/date-br";

export const USER_BACKUP_SCHEMA_VERSION = "1.0" as const;

export type FormatoBackupPessoal = "json" | "csv_respostas" | "csv_regras";

export interface BackupPessoalJson {
  schema_version: typeof USER_BACKUP_SCHEMA_VERSION;
  exported_at: string;
  user_email: string;
  counts: {
    respostas: number;
    regras_bolso: number;
    simulados: number;
    pomodoro_sessoes: number;
  };
  integrity: {
    algorithm: "sha256";
    sha256: string;
  };
  data: {
    respostas: Array<Record<string, unknown>>;
    regras_bolso: Array<Record<string, unknown>>;
    simulados: Array<Record<string, unknown>>;
    pomodoro_sessoes: Array<Record<string, unknown>>;
    config_estudo: Record<string, unknown> | null;
  };
}

export function normalizarFormatoBackupPessoal(
  raw: string | null | undefined,
): FormatoBackupPessoal {
  if (raw === "csv_respostas") return "csv_respostas";
  if (raw === "csv_regras") return "csv_regras";
  return "json";
}

export function gerarNomeArquivoBackupPessoal(params: {
  dataIso: string;
  formato: FormatoBackupPessoal;
}): string {
  const data = /^\d{4}-\d{2}-\d{2}$/.test(params.dataIso)
    ? params.dataIso
    : getHojeIso();
  if (params.formato === "csv_respostas") {
    return `${data}_minhas_respostas.csv`;
  }
  if (params.formato === "csv_regras") {
    return `${data}_minhas_regras_bolso.csv`;
  }
  return `${data}_meu_backup.json`;
}

function sanitizarConfig(
  cfg: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!cfg) return null;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(cfg)) {
    if (k.toLowerCase().includes("token")) continue;
    clean[k] = v;
  }
  return clean;
}

export function montarBackupPessoalJson(params: {
  exportedAtIso: string;
  userEmail: string;
  respostas: Array<Record<string, unknown>>;
  regrasBolso: Array<Record<string, unknown>>;
  simulados: Array<Record<string, unknown>>;
  pomodoroSessoes: Array<Record<string, unknown>>;
  configEstudo?: Record<string, unknown> | null;
}): BackupPessoalJson {
  const data = {
    respostas: params.respostas,
    regras_bolso: params.regrasBolso,
    simulados: params.simulados,
    pomodoro_sessoes: params.pomodoroSessoes,
    config_estudo: sanitizarConfig(params.configEstudo),
  };

  const sha256 = createHash("sha256")
    .update(JSON.stringify(data), "utf8")
    .digest("hex");

  return {
    schema_version: USER_BACKUP_SCHEMA_VERSION,
    exported_at: params.exportedAtIso,
    user_email: params.userEmail,
    counts: {
      respostas: params.respostas.length,
      regras_bolso: params.regrasBolso.length,
      simulados: params.simulados.length,
      pomodoro_sessoes: params.pomodoroSessoes.length,
    },
    integrity: {
      algorithm: "sha256",
      sha256,
    },
    data,
  };
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  // Mitiga CSV formula injection no Excel/Sheets
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const COLUNAS_CSV_RESPOSTAS = [
  "data_resposta",
  "id_questao",
  "acertou",
  "motivo",
  "dificuldade",
  "grande_area",
  "especialidade",
  "tema_central",
  "tema",
  "tema_path",
  "caderno_nome",
] as const;

export function gerarCsvRespostasPessoais(
  respostas: ReadonlyArray<Record<string, unknown>>,
): string {
  const linhas: string[] = [COLUNAS_CSV_RESPOSTAS.join(",")];
  for (const r of respostas) {
    linhas.push(
      COLUNAS_CSV_RESPOSTAS.map((col) => escapeCsvCell(r[col])).join(","),
    );
  }
  return `\uFEFF${linhas.join("\r\n")}`;
}

const COLUNAS_CSV_REGRAS = [
  "updated_at",
  "grande_area",
  "motivo_erro",
  "id_questao",
  "titulo",
  "conteudo",
] as const;

export function gerarCsvRegrasBolsoPessoais(
  regras: ReadonlyArray<Record<string, unknown>>,
): string {
  const linhas: string[] = [COLUNAS_CSV_REGRAS.join(",")];
  for (const r of regras) {
    linhas.push(
      COLUNAS_CSV_REGRAS.map((col) => escapeCsvCell(r[col])).join(","),
    );
  }
  return `\uFEFF${linhas.join("\r\n")}`;
}
