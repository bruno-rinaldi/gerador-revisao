#!/usr/bin/env node
/**
 * Script exclusivo de console local para gerar backup completo (ou compartilhado)
 * do schema `gerador_revisao` diretamente do Supabase para a pasta `backups/`
 * (ignorada pelo `.gitignore`), sem passar pelos limites de payload/timeout da Vercel.
 *
 * Uso (PowerShell / Terminal):
 *   npm run admin:backup
 *   npm run admin:backup -- --gzip
 *   npm run admin:backup -- --scope=compartilhado
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import { ADMIN_EMAIL, parseEnvContent } from "./lib/admin-password-core.mjs";
import {
  TABELAS_BACKUP_CLI,
  gerarNomeArquivoBackupCli,
  montarSnapshotCli,
  parseBackupCliArgs,
} from "./lib/admin-backup-core.mjs";

const PAGE_SIZE = 1000;
const MAX_ROWS_PER_TABLE = 500_000;

function loadLocalEnv() {
  const rootDir = process.cwd();
  for (const filename of [".env.local", ".env"]) {
    const fullPath = path.join(rootDir, filename);
    if (!existsSync(fullPath)) continue;

    const parsed = parseEnvContent(readFileSync(fullPath, "utf8"));
    for (const [key, value] of Object.entries(parsed)) {
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  }
}

async function fetchTableSequentially(supabaseAdmin, spec) {
  const rows = [];
  let from = 0;

  while (from < MAX_ROWS_PER_TABLE) {
    let query = supabaseAdmin
      .from(spec.table)
      .select(spec.select)
      .range(from, from + PAGE_SIZE - 1);

    for (const col of spec.orderBy) {
      query = query.order(col, { ascending: true });
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Tabela '${spec.table}': ${error.message}`);
    }

    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return rows;
}

async function main() {
  const parsedArgs = parseBackupCliArgs(process.argv.slice(2));
  if (!parsedArgs.ok) {
    console.error(`Erro: ${parsedArgs.error}`);
    process.exit(1);
  }

  loadLocalEnv();

  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      "Erro: defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY em .env.local antes de executar este comando.",
    );
    process.exit(1);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    db: { schema: "gerador_revisao" },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const specs =
    parsedArgs.scope === "compartilhado"
      ? TABELAS_BACKUP_CLI.filter((t) => t.compartilhada)
      : TABELAS_BACKUP_CLI;

  console.log("");
  console.log("=== Gerador de Revisão — Backup Local do Admin (gerador_revisao) ===");
  console.log(`Escopo: ${parsedArgs.scope} (${specs.length} tabela(s))`);

  const tables = {};
  for (const spec of specs) {
    process.stdout.write(`- Exportando ${spec.table}... `);
    const rows = await fetchTableSequentially(supabaseAdmin, spec);
    tables[spec.table] = rows;
    console.log(`${rows.length} linha(s)`);
  }

  const exportedAtIso = new Date().toISOString();
  const snapshot = montarSnapshotCli({
    exportedAtIso,
    exportedBy: `cli:${ADMIN_EMAIL}`,
    scope: parsedArgs.scope,
    tables,
  });

  const outDirPath = path.resolve(process.cwd(), parsedArgs.outDir);
  mkdirSync(outDirPath, { recursive: true });

  const fileName = gerarNomeArquivoBackupCli({
    dataIso: exportedAtIso.slice(0, 10),
    scope: parsedArgs.scope,
    gzip: parsedArgs.gzip,
  });
  const fullOutputPath = path.join(outDirPath, fileName);

  const jsonBuffer = Buffer.from(JSON.stringify(snapshot, null, 2), "utf8");
  const finalBuffer = parsedArgs.gzip
    ? gzipSync(Buffer.from(JSON.stringify(snapshot), "utf8"), { level: 6 })
    : jsonBuffer;

  writeFileSync(fullOutputPath, finalBuffer);

  const totalRows = Object.values(snapshot.counts).reduce((a, b) => a + b, 0);
  const sizeKb = (finalBuffer.length / 1024).toFixed(1);

  console.log("");
  console.log(`Backup concluído com sucesso!`);
  console.log(`Arquivo : ${fullOutputPath}`);
  console.log(`Tamanho : ${sizeKb} KB${parsedArgs.gzip ? " (gzip)" : ""}`);
  console.log(`Linhas  : ${totalRows} registros no total`);
  console.log(`SHA-256 : ${snapshot.integrity.sha256}`);
  console.log("");
}

main().catch((err) => {
  console.error(`\nErro no backup: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
