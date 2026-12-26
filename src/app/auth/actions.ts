"use server";

import { redirect } from "next/navigation";
import {
  inviteEmailSchema,
  loginSchema,
  passwordSchema,
} from "@/lib/auth-rules";
import { getServerEnv, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface ActionFeedback {
  error?: string;
  success?: string;
}

export async function loginAction(
  _prev: ActionFeedback,
  formData: FormData,
): Promise<ActionFeedback> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        "Supabase ainda não configurado no servidor (.env.local). Consulte o README.",
    };
  }

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Dados inválidos." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { error: "E-mail ou senha inválidos." };
  }

  redirect("/");
}

export async function requestPasswordResetAction(
  _prev: ActionFeedback,
  formData: FormData,
): Promise<ActionFeedback> {
  if (!isSupabaseConfigured()) {
    return {
      error: "Supabase ainda não configurado no servidor (.env.local).",
    };
  }

  const parsed = inviteEmailSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "E-mail inválido." };
  }

  const { appUrl } = getServerEnv();
  const supabase = await createSupabaseServerClient();

  // Resposta neutra intencional para não expor quais e-mails estão cadastrados.
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${appUrl}/definir-senha`,
  });

  return {
    success:
      "Se o e-mail estiver cadastrado, enviamos um link para redefinir sua senha.",
  };
}

export async function updatePasswordAction(
  _prev: ActionFeedback,
  formData: FormData,
): Promise<ActionFeedback> {
  if (!isSupabaseConfigured()) {
    return {
      error: "Supabase ainda não configurado no servidor (.env.local).",
    };
  }

  const parsed = passwordSchema.safeParse({
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Senha inválida." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      error:
        "Sessão de confirmação expirada ou ausente. Solicite um novo link.",
    };
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });

  if (error) {
    return {
      error: "Não foi possível salvar a nova senha. Tente novamente.",
    };
  }

  redirect("/");
}

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
