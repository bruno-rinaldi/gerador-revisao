import { z } from "zod";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerDb = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export const regraBolsoSchema = z.object({
  titulo: z.string().trim().min(1, "Informe um título.").max(140),
  conteudo: z.string().trim().min(1, "Escreva o conteúdo da regra.").max(4000),
  grande_area: z.string().trim().max(60).nullable().optional(),
  motivo_erro: z.string().trim().max(40).nullable().optional(),
  subtema_id: z.string().uuid().nullable().optional(),
  id_questao: z.string().trim().max(40).nullable().optional(),
});

export type RegraBolsoInput = z.infer<typeof regraBolsoSchema>;

export interface RegraBolsoItem {
  id: string;
  titulo: string;
  conteudo: string;
  grande_area: string | null;
  motivo_erro: string | null;
  subtema_id: string | null;
  id_questao: string | null;
  updated_at: string;
}

export async function listarRegrasUsuario(
  db: ServerDb,
  userId: string,
): Promise<RegraBolsoItem[]> {
  const { data, error } = await db
    .from("regras_bolso_usuario")
    .select(
      "id, titulo, conteudo, grande_area, motivo_erro, subtema_id, id_questao, updated_at",
    )
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(500);

  if (error) {
    throw new Error(`Falha ao carregar regras de bolso: ${error.message}`);
  }

  return (data ?? []).map((r) => ({
    id: String(r.id),
    titulo: String(r.titulo),
    conteudo: String(r.conteudo),
    grande_area: r.grande_area ? String(r.grande_area) : null,
    motivo_erro: r.motivo_erro ? String(r.motivo_erro) : null,
    subtema_id: r.subtema_id ? String(r.subtema_id) : null,
    id_questao: r.id_questao ? String(r.id_questao) : null,
    updated_at: String(r.updated_at),
  }));
}

export async function criarRegraUsuario(
  db: ServerDb,
  userId: string,
  input: RegraBolsoInput,
): Promise<void> {
  const { error } = await db.from("regras_bolso_usuario").insert({
    user_id: userId,
    titulo: input.titulo,
    conteudo: input.conteudo,
    grande_area: input.grande_area || null,
    motivo_erro: input.motivo_erro || null,
    subtema_id: input.subtema_id || null,
    id_questao: input.id_questao || null,
  });

  if (error) {
    throw new Error(`Falha ao criar regra de bolso: ${error.message}`);
  }
}

export async function atualizarRegraUsuario(
  db: ServerDb,
  userId: string,
  id: string,
  input: RegraBolsoInput,
): Promise<void> {
  const { error } = await db
    .from("regras_bolso_usuario")
    .update({
      titulo: input.titulo,
      conteudo: input.conteudo,
      grande_area: input.grande_area || null,
      motivo_erro: input.motivo_erro || null,
      subtema_id: input.subtema_id || null,
      id_questao: input.id_questao || null,
    })
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throw new Error(`Falha ao atualizar regra de bolso: ${error.message}`);
  }
}

export async function excluirRegraUsuario(
  db: ServerDb,
  userId: string,
  id: string,
): Promise<void> {
  const { error } = await db
    .from("regras_bolso_usuario")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throw new Error(`Falha ao excluir regra de bolso: ${error.message}`);
  }
}
