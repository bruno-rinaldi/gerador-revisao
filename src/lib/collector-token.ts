import { createHash, randomBytes } from "node:crypto";

const TOKEN_REGEX = /^gr_[a-f0-9]{48}$/;

/**
 * Gera um token pessoal aleatório (192 bits de entropia) para um usuário conectar
 * o coletor Tampermonkey em uma ou mais máquinas sem expor o Supabase.
 */
export function generateCollectorToken(): string {
  return `gr_${randomBytes(24).toString("hex")}`;
}

/**
 * Calcula hash SHA-256 hex para armazenar no banco (nunca persistimos o token em texto puro).
 */
export function hashCollectorToken(token: string): string {
  return createHash("sha256").update(token.trim()).digest("hex");
}

/**
 * Extrai e valida o formato do token no header Authorization: Bearer <token>.
 */
export function extractBearerToken(
  authorizationHeader: string | null | undefined,
): string | null {
  if (!authorizationHeader) return null;
  const match = authorizationHeader.trim().match(/^Bearer\s+(\S+)$/i);
  if (!match) return null;
  const candidate = match[1].trim();
  return TOKEN_REGEX.test(candidate) ? candidate : null;
}
