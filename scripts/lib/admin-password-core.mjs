/**
 * Núcleo puro da CLI de redefinição/criação da senha do Admin (somente console).
 * Nenhuma senha é armazenada no repositório: a senha informada localmente é
 * enviada diretamente ao banco (Supabase Auth) junto às contas dos demais usuários.
 */

export const ADMIN_EMAIL = "bru.rin@gmail.com";

/**
 * Faz o parse simples de um arquivo .env/.env.local (sem dependências externas).
 * @param {string} content
 * @returns {Record<string, string>}
 */
export function parseEnvContent(content) {
  /** @type {Record<string, string>} */
  const vars = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    vars[key] = value;
  }
  return vars;
}

/**
 * Valida a nova senha usando as mesmas regras de autenticação da aplicação.
 * @param {string} password
 * @param {string} confirmPassword
 * @returns {{ ok: true } | { ok: false; error: string }}
 */
export function validarNovaSenhaAdmin(password, confirmPassword) {
  if (typeof password !== "string" || password.length < 8) {
    return {
      ok: false,
      error: "A senha deve ter pelo menos 8 caracteres.",
    };
  }

  if (password.length > 128) {
    return {
      ok: false,
      error: "A senha deve ter no máximo 128 caracteres.",
    };
  }

  if (password !== confirmPassword) {
    return {
      ok: false,
      error: "As senhas não coincidem.",
    };
  }

  return { ok: true };
}

/**
 * Localiza o usuário pelo e-mail no Supabase Auth paginando com segurança.
 * @param {any} supabaseAdmin
 * @param {string} normalizedEmail
 */
async function findUserByEmail(supabaseAdmin, normalizedEmail) {
  const perPage = 200;
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });

    if (error) {
      throw new Error(`Falha ao consultar usuários no banco: ${error.message}`);
    }

    const users = data?.users ?? [];
    const match = users.find(
      (user) =>
        typeof user?.email === "string" &&
        user.email.trim().toLowerCase() === normalizedEmail,
    );

    if (match) return match;
    if (users.length === 0) return null;
  }

  return null;
}

/**
 * Cria ou atualiza a senha do Admin oficial no banco (Supabase Auth)
 * e garante `role = 'admin'` em `gerador_revisao.perfis`.
 *
 * @param {{ supabaseAdmin: any; password: string }} params
 * @returns {Promise<{ ok: true; acao: "criado" | "atualizado"; userId: string; email: string }>}
 */
export async function recriarSenhaAdmin({ supabaseAdmin, password }) {
  const validacao = validarNovaSenhaAdmin(password, password);
  if (!validacao.ok) {
    throw new Error(validacao.error);
  }

  const email = ADMIN_EMAIL;
  const existing = await findUserByEmail(supabaseAdmin, email);

  /** @type {string} */
  let userId;
  /** @type {"criado" | "atualizado"} */
  let acao;

  if (existing) {
    const { data, error } = await supabaseAdmin.auth.admin.updateUserById(
      existing.id,
      {
        password,
        email_confirm: true,
      },
    );

    if (error || !data?.user?.id) {
      throw new Error(
        `Falha ao atualizar a senha do Admin no banco: ${error?.message ?? "usuário não retornado"}`,
      );
    }

    userId = data.user.id;
    acao = "atualizado";
  } else {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error || !data?.user?.id) {
      throw new Error(
        `Falha ao criar a conta do Admin no banco: ${error?.message ?? "usuário não retornado"}`,
      );
    }

    userId = data.user.id;
    acao = "criado";
  }

  const { error: perfilError } = await supabaseAdmin
    .from("perfis")
    .upsert(
      { user_id: userId, email, role: "admin" },
      { onConflict: "user_id" },
    );

  if (perfilError) {
    throw new Error(
      `Senha gravada no Auth, mas falhou ao garantir papel admin em gerador_revisao.perfis: ${perfilError.message}`,
    );
  }

  return {
    ok: true,
    acao,
    userId,
    email,
  };
}
