import { createHash } from "node:crypto";
import { getHojeIso } from "@/lib/date-br";
import type { UserRole } from "@/lib/auth-rules";

export const BACKUP_SCHEMA_VERSION = "1.0" as const;
export const BACKUP_DB_SCHEMA = "gerador_revisao" as const;

export type BackupScope = "completo" | "compartilhado";

export interface TabelaBackupSpec {
  table:
    | "perfis"
    | "subtemas_catalogo"
    | "provas_questoes"
    | "respostas_usuario"
    | "config_estudo_usuario"
    | "progresso_subtema_usuario"
    | "agenda_itens_usuario"
    | "regras_bolso_usuario"
    | "fila_ingestao_usuario"
    | "historico_evolucao_usuario"
    | "simulados_usuario"
    | "sessoes_socraticas_usuario"
    | "pomodoro_sessoes_usuario";
  select: string;
  orderBy: readonly string[];
  compartilhada: boolean;
}

/**
 * Ordem determinística por chave primária (evita duplicação/perda na paginação PostgREST)
 * e omite explicitamente `collector_token_hash` em `perfis` por princípio de menor privilégio.
 */
export const TABELAS_BACKUP_ADMIN: readonly TabelaBackupSpec[] = [
  {
    table: "perfis",
    select: "user_id, email, role, created_at",
    orderBy: ["user_id"],
    compartilhada: false,
  },
  {
    table: "subtemas_catalogo",
    select: "*",
    orderBy: ["ordem_pedagogica", "id"],
    compartilhada: true,
  },
  {
    table: "provas_questoes",
    select: "*",
    orderBy: ["id"],
    compartilhada: true,
  },
  {
    table: "respostas_usuario",
    select: "*",
    orderBy: ["id"],
    compartilhada: false,
  },
  {
    table: "config_estudo_usuario",
    select: "*",
    orderBy: ["user_id"],
    compartilhada: false,
  },
  {
    table: "progresso_subtema_usuario",
    select: "*",
    orderBy: ["user_id", "subtema_id"],
    compartilhada: false,
  },
  {
    table: "agenda_itens_usuario",
    select: "*",
    orderBy: ["id"],
    compartilhada: false,
  },
  {
    table: "regras_bolso_usuario",
    select: "*",
    orderBy: ["id"],
    compartilhada: false,
  },
  {
    table: "fila_ingestao_usuario",
    select: "*",
    orderBy: ["id"],
    compartilhada: false,
  },
  {
    table: "historico_evolucao_usuario",
    select: "*",
    orderBy: ["id"],
    compartilhada: false,
  },
  {
    table: "simulados_usuario",
    select: "*",
    orderBy: ["id"],
    compartilhada: false,
  },
  {
    table: "sessoes_socraticas_usuario",
    select: "*",
    orderBy: ["id"],
    compartilhada: false,
  },
  {
    table: "pomodoro_sessoes_usuario",
    select: "*",
    orderBy: ["id"],
    compartilhada: false,
  },
] as const;

export interface BackupAdminSnapshot {
  schema_version: typeof BACKUP_SCHEMA_VERSION;
  schema: typeof BACKUP_DB_SCHEMA;
  scope: BackupScope;
  exported_at: string;
  exported_by: string;
  integrity: {
    algorithm: "sha256";
    sha256: string;
  };
  counts: Record<string, number>;
  tables: Record<string, Array<Record<string, unknown>>>;
}

export function podeGerarBackupAdmin(
  role: UserRole | null | undefined,
): boolean {
  return role === "admin";
}

export function normalizarBackupScope(raw: string | null | undefined): BackupScope {
  return raw === "compartilhado" ? "compartilhado" : "completo";
}

export function listarTabelasPorEscopo(
  scope: BackupScope,
): readonly TabelaBackupSpec[] {
  if (scope === "compartilhado") {
    return TABELAS_BACKUP_ADMIN.filter((t) => t.compartilhada);
  }
  return TABELAS_BACKUP_ADMIN;
}

export function sanitizarLinhaPerfil(
  row: Record<string, unknown>,
): Record<string, unknown> {
  return {
    user_id: row.user_id,
    email: row.email,
    role: row.role,
    created_at: row.created_at,
  };
}

export function gerarNomeArquivoBackup(params: {
  dataIso: string;
  scope: BackupScope;
  gzip: boolean;
}): string {
  const data = /^\d{4}-\d{2}-\d{2}$/.test(params.dataIso)
    ? params.dataIso
    : getHojeIso();
  const sufixoEscopo =
    params.scope === "compartilhado" ? "_compartilhado" : "";
  const ext = params.gzip ? ".json.gz" : ".json";
  return `${data}_backup_gerador_revisao${sufixoEscopo}${ext}`;
}

export function calcularSha256Tables(
  tables: Record<string, Array<Record<string, unknown>>>,
): string {
  return createHash("sha256").update(JSON.stringify(tables), "utf8").digest("hex");
}

export function montarSnapshotBackupAdmin(params: {
  exportedAtIso: string;
  exportedBy: string;
  scope: BackupScope;
  tables: Record<string, Array<Record<string, unknown>>>;
}): BackupAdminSnapshot {
  const tablesSanitizadas: Record<string, Array<Record<string, unknown>>> = {};
  const counts: Record<string, number> = {};

  for (const [tableName, rows] of Object.entries(params.tables)) {
    const cleanRows =
      tableName === "perfis"
        ? rows.map((r) => sanitizarLinhaPerfil(r))
        : rows;
    tablesSanitizadas[tableName] = cleanRows;
    counts[tableName] = cleanRows.length;
  }

  return {
    schema_version: BACKUP_SCHEMA_VERSION,
    schema: BACKUP_DB_SCHEMA,
    scope: params.scope,
    exported_at: params.exportedAtIso,
    exported_by: params.exportedBy,
    integrity: {
      algorithm: "sha256",
      sha256: calcularSha256Tables(tablesSanitizadas),
    },
    counts,
    tables: tablesSanitizadas,
  };
}

export function validarSnapshotBackupAdmin(
  rawJson: string,
): { ok: true; snapshot: BackupAdminSnapshot } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson.replace(/^\uFEFF/, ""));
  } catch {
    return { ok: false, error: "JSON de backup inválido ou malformado." };
  }

  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "Estrutura de backup inválida." };
  }

  const obj = parsed as Partial<BackupAdminSnapshot>;
  if (obj.schema !== BACKUP_DB_SCHEMA) {
    return {
      ok: false,
      error: `Schema inválido (esperado '${BACKUP_DB_SCHEMA}').`,
    };
  }
  if (obj.schema_version !== BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Versão de backup não suportada (${String(obj.schema_version)}).`,
    };
  }
  if (!obj.tables || typeof obj.tables !== "object") {
    return { ok: false, error: "Bloco 'tables' ausente no backup." };
  }
  if (!obj.integrity?.sha256 || typeof obj.integrity.sha256 !== "string") {
    return { ok: false, error: "Checksum SHA-256 ausente no backup." };
  }

  const calculado = calcularSha256Tables(obj.tables);
  if (calculado !== obj.integrity.sha256) {
    return {
      ok: false,
      error:
        "Falha de integridade SHA-256: os dados do arquivo não conferem com o checksum registrado.",
    };
  }

  return { ok: true, snapshot: obj as BackupAdminSnapshot };
}
