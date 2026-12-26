import { describe, expect, it } from "vitest";
import {
  canDeleteUser,
  confirmParamsSchema,
  inviteEmailSchema,
  loginSchema,
  passwordSchema,
} from "@/lib/auth-rules";

describe("auth-rules (ADR-0004 — multi-usuário simples)", () => {
  it("normaliza e valida e-mail de convite", () => {
    const ok = inviteEmailSchema.safeParse({ email: "  Aluno@Exemplo.COM  " });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.email).toBe("aluno@exemplo.com");
    }

    const bad = inviteEmailSchema.safeParse({ email: "invalido" });
    expect(bad.success).toBe(false);
  });

  it("valida login com e-mail e senha não vazia", () => {
    expect(
      loginSchema.safeParse({ email: "a@b.com", password: "segredo" }).success,
    ).toBe(true);
    expect(loginSchema.safeParse({ email: "a@b.com", password: "" }).success).toBe(
      false,
    );
  });

  it("exige senha com mínimo de 8 caracteres e confirmação idêntica", () => {
    expect(
      passwordSchema.safeParse({
        password: "1234567",
        confirmPassword: "1234567",
      }).success,
    ).toBe(false);

    expect(
      passwordSchema.safeParse({
        password: "minha-senha-segura",
        confirmPassword: "outra-senha-segura",
      }).success,
    ).toBe(false);

    expect(
      passwordSchema.safeParse({
        password: "minha-senha-segura",
        confirmPassword: "minha-senha-segura",
      }).success,
    ).toBe(true);
  });

  it("impede auto-exclusão do Admin e bloqueia usuário comum", () => {
    expect(canDeleteUser("admin-1", "admin-1", "admin")).toEqual({
      allowed: false,
      reason: "O Admin não pode excluir a própria conta.",
    });

    expect(canDeleteUser("user-1", "user-2", "user")).toEqual({
      allowed: false,
      reason: "Apenas o Admin pode excluir usuários.",
    });

    expect(canDeleteUser("admin-1", "user-2", "admin")).toEqual({
      allowed: true,
    });
  });

  it("aceita apenas type invite ou recovery em /auth/confirm", () => {
    expect(
      confirmParamsSchema.safeParse({
        token_hash: "abc123",
        type: "invite",
      }).success,
    ).toBe(true);

    expect(
      confirmParamsSchema.safeParse({
        token_hash: "abc123",
        type: "recovery",
      }).success,
    ).toBe(true);

    expect(
      confirmParamsSchema.safeParse({
        token_hash: "abc123",
        type: "magiclink",
      }).success,
    ).toBe(false);
  });
});
