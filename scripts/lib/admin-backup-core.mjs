import { createHash } from "node:crypto";

export const BACKUP_SCHEMA_VERSION = "1.0";
export const BACKUP_DB_SCHEMA = "gerador_revisao";

export const TABELAS_BACKUP_CLI = [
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
];

/**
 * Interpreta argumentos do comando `npm run admin:backup`.
 * @param {string[]} argv
 */
export function parseBackupCliArgs(argv) {
  let scope = "completo";
  let gzip = false;
  let outDir = "backups";

  for (const arg of argv) {
    if (arg === "--gzip" || arg === "-z") {
      gzip = true;
      continue;
    }
    if (arg.startsWith("--scope=")) {
      const value = arg.slice("--scope=".length).trim().toLowerCase();
      if (value !== "completo" && value !== "compartilhado") {
        return {
          ok: false,
          error: `Valor inválido para --scope: '${value}'. Use 'completo' ou 'compartilhado'.`,
        };
      }
      scope = value;
      continue;
    }
    if (arg.startsWith("--out=")) {
      const dir = arg.slice("--out=".length).trim();
      if (!dir) {
        return { ok: false, error: "Informe um diretório válido em --out=..." };
      }
      outDir = dir;
      continue;
    }
    return {
      ok: false,
      error: `Argumento não reconhecido: '${arg}'. Opções válidas: --scope=completo|compartilhado, --gzip, --out=<pasta>.`,
    };
  }

  return { ok: true, scope, gzip, outDir };
}

export function gerarNomeArquivoBackupCli({ dataIso, scope, gzip }) {
  const data = /^\d{4}-\d{2}-\d{2}$/.test(dataIso)
    ? dataIso
    : new Date().toISOString().slice(0, 10);
  const sufixo = scope === "compartilhado" ? "_compartilhado" : "";
  return `${data}_backup_gerador_revisao${sufixo}${gzip ? ".json.gz" : ".json"}`;
}

export function montarSnapshotCli({ exportedAtIso, exportedBy, scope, tables }) {
  const cleanTables = {};
  const counts = {};

  for (const [name, rows] of Object.entries(tables)) {
    const cleanRows =
      name === "perfis"
        ? rows.map((r) => ({
            user_id: r.user_id,
            email: r.email,
            role: r.role,
            created_at: r.created_at,
          }))
        : rows;
    cleanTables[name] = cleanRows;
    counts[name] = cleanRows.length;
  }

  const sha256 = createHash("sha256")
    .update(JSON.stringify(cleanTables), "utf8")
    .digest("hex");

  return {
    schema_version: BACKUP_SCHEMA_VERSION,
    schema: BACKUP_DB_SCHEMA,
    scope,
    exported_at: exportedAtIso,
    exported_by: exportedBy,
    integrity: {
      algorithm: "sha256",
      sha256,
    },
    counts,
    tables: cleanTables,
  };
}
