#!/usr/bin/env node
/**
 * Script exclusivo de console para criar ou recriar a senha do Admin oficial
 * (`bru.rin@gmail.com`) diretamente no banco de dados (Supabase Auth),
 * junto às contas dos demais usuários, sem jamais salvar senhas no repositório.
 *
 * Uso (PowerShell / Terminal):
 *   npm run admin:senha
 */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  ADMIN_EMAIL,
  parseEnvContent,
  validarNovaSenhaAdmin,
  recriarSenhaAdmin,
} from "./lib/admin-password-core.mjs";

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

/**
 * Lê uma senha no terminal sem exibi-la em texto plano (imprime `*`).
 * @param {string} promptText
 * @returns {Promise<string>}
 */
function perguntarSenhaOculta(promptText) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;

    stdout.write(promptText);
    stdin.setEncoding("utf8");
    stdin.resume();

    if (typeof stdin.setRawMode === "function") {
      stdin.setRawMode(true);
    }

    let value = "";

    const cleanup = () => {
      stdin.removeListener("data", onData);
      if (typeof stdin.setRawMode === "function") {
        stdin.setRawMode(false);
      }
      stdin.pause();
    };

    const onData = (chunk) => {
      for (const ch of chunk) {
        // Enter (CR ou LF)
        if (ch === "\r" || ch === "\n") {
          cleanup();
          stdout.write("\n");
          resolve(value);
          return;
        }

        // Ctrl+C
        if (ch === "\u0003") {
          cleanup();
          stdout.write("\n");
          reject(new Error("Operação cancelada pelo usuário."));
          return;
        }

        // Backspace (Windows \b ou Unix \x7f)
        if (ch === "\b" || ch === "\u007f") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            stdout.write("\b \b");
          }
          continue;
        }

        // Ignora outros caracteres de controle
        if (ch < " ") continue;

        value += ch;
        stdout.write("*");
      }
    };

    stdin.on("data", onData);
  });
}

async function main() {
  // Bloqueia passagem de senha por argumento de linha de comando (evita histórico do shell)
  if (process.argv.length > 2) {
    console.error(
      "Erro: não passe a senha nem argumentos pela linha de comando. Execute apenas: npm run admin:senha",
    );
    process.exit(1);
  }

  // Garante execução exclusiva em console interativo
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error(
      "Erro: este comando só pode ser executado diretamente em um console interativo local.",
    );
    process.exit(1);
  }

  loadLocalEnv();

  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      "Erro: defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no arquivo .env.local antes de executar este comando.",
    );
    process.exit(1);
  }

  console.log("");
  console.log("=== Gerador de Revisão — Senha do Admin (Somente Console) ===");
  console.log(`Conta vinculada: ${ADMIN_EMAIL}`);
  console.log("A senha será gravada apenas no banco de dados (Supabase Auth).");
  console.log("");

  const password = await perguntarSenhaOculta("Digite a nova senha do Admin: ");
  const confirmPassword = await perguntarSenhaOculta("Confirme a nova senha: ");

  const validacao = validarNovaSenhaAdmin(password, confirmPassword);
  if (!validacao.ok) {
    console.error(`\nErro de validação: ${validacao.error}`);
    process.exit(1);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    db: { schema: "gerador_revisao" },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const result = await recriarSenhaAdmin({ supabaseAdmin, password });

  console.log("");
  if (result.acao === "criado") {
    console.log(
      `Conta Admin criada e senha gravada com segurança no banco para ${result.email}.`,
    );
  } else {
    console.log(
      `Senha do Admin recriada e gravada com segurança no banco para ${result.email}.`,
    );
  }
  console.log("Papel 'admin' garantido em gerador_revisao.perfis.");
  console.log("Você já pode entrar normalmente em /login.");
}

main().catch((err) => {
  console.error(`\nErro: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
