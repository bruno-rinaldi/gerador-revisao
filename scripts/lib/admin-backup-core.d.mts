export const BACKUP_SCHEMA_VERSION: string;
export const BACKUP_DB_SCHEMA: string;

export interface TabelaBackupCliSpec {
  table: string;
  select: string;
  orderBy: string[];
  compartilhada: boolean;
}

export const TABELAS_BACKUP_CLI: TabelaBackupCliSpec[];

export function parseBackupCliArgs(
  argv: string[],
):
  | { ok: true; scope: "completo" | "compartilhado"; gzip: boolean; outDir: string }
  | { ok: false; error: string };

export function gerarNomeArquivoBackupCli(params: {
  dataIso: string;
  scope: "completo" | "compartilhado";
  gzip: boolean;
}): string;

export function montarSnapshotCli(params: {
  exportedAtIso: string;
  exportedBy: string;
  scope: "completo" | "compartilhado";
  tables: Record<string, Array<Record<string, unknown>>>;
}): {
  schema_version: string;
  schema: string;
  scope: "completo" | "compartilhado";
  exported_at: string;
  exported_by: string;
  integrity: { algorithm: "sha256"; sha256: string };
  counts: Record<string, number>;
  tables: Record<string, Array<Record<string, unknown>>>;
};
