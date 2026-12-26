"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { canDeleteUser, inviteEmailSchema } from "@/lib/auth-rules";
import { getAdminEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface AdminActionState {
  error?: string;
  success?: string;
}

export async function inviteUserAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireAdmin();

  const parsed = inviteEmailSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "E-mail inválido." };
  }

  const { appUrl } = getAdminEnv();
  const adminClient = createSupabaseAdminClient();

  const { data, error } = await adminClient.auth.admin.inviteUserByEmail(
    parsed.data.email,
    { redirectTo: `${appUrl}/definir-senha` },
  );

  if (error || !data.user) {
    return {
      error: error?.message || "Não foi possível enviar o convite.",
    };
  }

  const { error: perfilError } = await adminClient.from("perfis").upsert(
    {
      user_id: data.user.id,
      email: parsed.data.email,
      role: "user",
    },
    { onConflict: "user_id" },
  );

  if (perfilError) {
    return {
      error: "Convite enviado, mas houve erro ao registrar o perfil no schema.",
    };
  }

  revalidatePath("/admin/usuarios");
  return {
    success: `Convite enviado para ${parsed.data.email}.`,
  };
}

export async function deleteUserAction(
  _prev: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireAdmin();
  const targetUserId = String(formData.get("userId") ?? "").trim();

  if (!targetUserId) {
    return { error: "Usuário inválido." };
  }

  const check = canDeleteUser(actor.id, targetUserId, actor.role);
  if (!check.allowed) {
    return { error: check.reason };
  }

  const adminClient = createSupabaseAdminClient();
  const { error } = await adminClient.auth.admin.deleteUser(targetUserId);

  if (error) {
    return {
      error: error.message || "Não foi possível excluir o usuário.",
    };
  }

  revalidatePath("/admin/usuarios");
  return { success: "Usuário excluído com sucesso." };
}
