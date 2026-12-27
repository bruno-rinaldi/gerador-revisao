export const ADMIN_EMAIL: "bru.rin@gmail.com";

export function parseEnvContent(content: string): Record<string, string>;

export function validarNovaSenhaAdmin(
  password: string,
  confirmPassword: string,
): { ok: true } | { ok: false; error: string };

export function recriarSenhaAdmin(params: {
  supabaseAdmin: unknown;
  password: string;
}): Promise<{
  ok: true;
  acao: "criado" | "atualizado";
  userId: string;
  email: string;
}>;
