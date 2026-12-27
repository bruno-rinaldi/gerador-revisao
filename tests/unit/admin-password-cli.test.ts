import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ADMIN_EMAIL,
  parseEnvContent,
  validarNovaSenhaAdmin,
  recriarSenhaAdmin,
} from "../../scripts/lib/admin-password-core.mjs";

function createFakeSupabaseAdmin(options?: {
  existingUsersPages?: Array<Array<{ id: string; email: string }>>;
  createdUserId?: string;
}) {
  const pages = options?.existingUsersPages ?? [[]];
  const updateUserById = vi.fn(async (id: string) => ({
    data: { user: { id, email: ADMIN_EMAIL } },
    error: null,
  }));
  const createUser = vi.fn(async () => ({
    data: {
      user: {
        id: options?.createdUserId ?? "user-admin-new",
        email: ADMIN_EMAIL,
      },
    },
    error: null,
  }));
  const listUsers = vi.fn(async ({ page }: { page: number }) => ({
    data: { users: pages[page - 1] ?? [] },
    error: null,
  }));
  const upsert = vi.fn(async () => ({ error: null }));
  const from = vi.fn(() => ({ upsert }));

  return {
    client: {
      auth: { admin: { listUsers, updateUserById, createUser } },
      from,
    },
    spies: { listUsers, updateUserById, createUser, from, upsert },
  };
}

describe("CLI exclusiva de console: recriação da senha do Admin", () => {
  it("vincula o comando ao e-mail oficial do Admin (bru.rin@gmail.com)", () => {
    expect(ADMIN_EMAIL).toBe("bru.rin@gmail.com");
  });

  it("valida tamanho mínimo, máximo e confirmação de senha", () => {
    expect(validarNovaSenhaAdmin("1234567", "1234567").ok).toBe(false);
    expect(validarNovaSenhaAdmin("SenhaForte123!", "OutraSenha123!").ok).toBe(
      false,
    );
    expect(validarNovaSenhaAdmin("SenhaForte123!", "SenhaForte123!")).toEqual({
      ok: true,
    });
  });

  it("interpreta variáveis de .env.local ignorando comentários e aspas", () => {
    const parsed = parseEnvContent(`
      # comentário
      SUPABASE_URL="https://exemplo.supabase.co"
      SUPABASE_SERVICE_ROLE_KEY='chave-secreta-local'
      EMPTY_LINE=
    `);
    expect(parsed).toEqual({
      SUPABASE_URL: "https://exemplo.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "chave-secreta-local",
      EMPTY_LINE: "",
    });
  });

  it("atualiza a senha no banco (Auth) quando o admin já existe e garante role=admin em perfis", async () => {
    const { client, spies } = createFakeSupabaseAdmin({
      existingUsersPages: [
        [{ id: "u-1", email: "outro@exemplo.com" }],
        [{ id: "u-admin-1", email: "BRU.RIN@GMAIL.COM" }],
      ],
    });

    const result = await recriarSenhaAdmin({
      supabaseAdmin: client,
      password: "NovaSenhaSegura123!",
    });

    expect(result).toEqual({
      ok: true,
      acao: "atualizado",
      userId: "u-admin-1",
      email: "bru.rin@gmail.com",
    });
    expect(spies.updateUserById).toHaveBeenCalledWith("u-admin-1", {
      password: "NovaSenhaSegura123!",
      email_confirm: true,
    });
    expect(spies.createUser).not.toHaveBeenCalled();
    expect(spies.from).toHaveBeenCalledWith("perfis");
    expect(spies.upsert).toHaveBeenCalledWith(
      { user_id: "u-admin-1", email: "bru.rin@gmail.com", role: "admin" },
      { onConflict: "user_id" },
    );
  });

  it("cria o usuário admin no banco quando ainda não existir e promove role=admin", async () => {
    const { client, spies } = createFakeSupabaseAdmin({
      existingUsersPages: [[]],
      createdUserId: "u-admin-created",
    });

    const result = await recriarSenhaAdmin({
      supabaseAdmin: client,
      password: "SenhaInicialAdmin123!",
    });

    expect(result).toEqual({
      ok: true,
      acao: "criado",
      userId: "u-admin-created",
      email: "bru.rin@gmail.com",
    });
    expect(spies.createUser).toHaveBeenCalledWith({
      email: "bru.rin@gmail.com",
      password: "SenhaInicialAdmin123!",
      email_confirm: true,
    });
    expect(spies.updateUserById).not.toHaveBeenCalled();
    expect(spies.upsert).toHaveBeenCalledWith(
      { user_id: "u-admin-created", email: "bru.rin@gmail.com", role: "admin" },
      { onConflict: "user_id" },
    );
  });

  it("garante que o script CLI exige console interativo e não aceita senha por argumento", () => {
    const cliPath = path.resolve(
      process.cwd(),
      "scripts/definir-senha-admin.mjs",
    );
    const source = readFileSync(cliPath, "utf8");
    expect(source).toContain("process.stdin.isTTY");
    expect(source).toContain("process.argv.length > 2");
    expect(source).not.toContain("NEXT_PUBLIC_");
  });
});
