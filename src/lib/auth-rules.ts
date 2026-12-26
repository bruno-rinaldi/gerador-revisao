import { z } from "zod";

export type UserRole = "admin" | "user";

export const inviteEmailSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Informe um endereço de e-mail válido."),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Informe um endereço de e-mail válido."),
  password: z.string().min(1, "Informe sua senha."),
});

export const passwordSchema = z
  .object({
    password: z
      .string()
      .min(8, "A senha deve ter pelo menos 8 caracteres.")
      .max(128, "A senha deve ter no máximo 128 caracteres."),
    confirmPassword: z.string().min(1, "Confirme sua senha."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não coincidem.",
    path: ["confirmPassword"],
  });

export const confirmParamsSchema = z.object({
  token_hash: z.string().min(1, "Token inválido."),
  type: z.enum(["invite", "recovery"]),
});

export function canDeleteUser(
  actorUserId: string,
  targetUserId: string,
  actorRole: UserRole,
): { allowed: true } | { allowed: false; reason: string } {
  if (actorRole !== "admin") {
    return {
      allowed: false,
      reason: "Apenas o Admin pode excluir usuários.",
    };
  }

  if (actorUserId === targetUserId) {
    return {
      allowed: false,
      reason: "O Admin não pode excluir a própria conta.",
    };
  }

  return { allowed: true };
}
