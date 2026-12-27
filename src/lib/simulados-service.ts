import { z } from "zod";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

type ServerDb = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export interface AcertoAreaSimulado {
  acertos: number;
  total: number;
}

export interface SimuladoUsuarioItem {
  id: string;
  data_realizacao: string;
  banca: string;
  ano: number | null;
  titulo: string | null;
  total_questoes: number;
  total_acertos: number;
  nota_pct: number;
  tempo_minutos: number | null;
  acertos_por_area: Record<string, AcertoAreaSimulado>;
  observacoes: string | null;
}

export interface SimuladoInput {
  data_realizacao: string;
  banca: string;
  ano?: number | null;
  titulo?: string | null;
  total_questoes: number;
  total_acertos: number;
  tempo_minutos?: number | null;
  acertos_por_area?: Record<string, AcertoAreaSimulado>;
  observacoes?: string | null;
}

const acertoAreaSchema = z
  .object({
    acertos: z.number().int().min(0),
    total: z.number().int().min(0),
  })
  .refine((v) => v.acertos <= v.total, {
    message: "Acertos por área não podem superar o total de questões da área.",
  });

export const simuladoInputSchema = z
  .object({
    data_realizacao: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (esperado AAAA-MM-DD)."),
    banca: z
      .string()
      .trim()
      .min(2, "Informe a banca ou nome do simulado.")
      .max(80, "Nome da banca muito longo."),
    ano: z
      .number()
      .int()
      .min(1990)
      .max(2035)
      .nullable()
      .optional(),
    titulo: z.string().trim().max(120).nullable().optional(),
    total_questoes: z
      .number()
      .int()
      .min(1, "Total de questões deve ser maior que zero.")
      .max(300, "Total de questões deve ser de até 300."),
    total_acertos: z.number().int().min(0, "Total de acertos não pode ser negativo."),
    tempo_minutos: z
      .number()
      .int()
      .min(1, "Tempo gasto deve ser maior que zero.")
      .max(900, "Tempo gasto deve ser de até 900 minutos.")
      .nullable()
      .optional(),
    acertos_por_area: z.record(z.string(), acertoAreaSchema).optional(),
    observacoes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((v) => v.total_acertos <= v.total_questoes, {
    message: "Total de acertos não pode ser maior que o total de questões.",
    path: ["total_acertos"],
  });

export function calcularNotaSimuladoPct(acertos: number, total: number): number {
  if (!Number.isFinite(acertos) || !Number.isFinite(total) || total <= 0) {
    return 0;
  }
  const pct = (Math.max(0, Math.min(acertos, total)) / total) * 100;
  return Number(pct.toFixed(1));
}

export function validarSimuladoInput(
  raw: unknown,
): { ok: true; data: SimuladoInput } | { ok: false; error: string } {
  const parsed = simuladoInputSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Dados do simulado inválidos.",
    };
  }

  // Remove áreas vazias (total === 0) para manter o JSONB enxuto
  const areasLimpas: Record<string, AcertoAreaSimulado> = {};
  for (const [area, stats] of Object.entries(parsed.data.acertos_por_area ?? {})) {
    if (stats.total > 0) {
      areasLimpas[area] = {
        acertos: stats.acertos,
        total: stats.total,
      };
    }
  }

  return {
    ok: true,
    data: {
      data_realizacao: parsed.data.data_realizacao,
      banca: parsed.data.banca,
      ano: parsed.data.ano ?? null,
      titulo: parsed.data.titulo?.trim() || null,
      total_questoes: parsed.data.total_questoes,
      total_acertos: parsed.data.total_acertos,
      tempo_minutos: parsed.data.tempo_minutos ?? null,
      acertos_por_area: areasLimpas,
      observacoes: parsed.data.observacoes?.trim() || null,
    },
  };
}

export function mapSimuladoRow(
  row: Record<string, unknown>,
): SimuladoUsuarioItem {
  const totalQuestoes = Number(row.total_questoes ?? 0);
  const totalAcertos = Number(row.total_acertos ?? 0);
  const rawAreas =
    row.acertos_por_area && typeof row.acertos_por_area === "object"
      ? (row.acertos_por_area as Record<string, unknown>)
      : {};

  const acertosPorArea: Record<string, AcertoAreaSimulado> = {};
  for (const [area, val] of Object.entries(rawAreas)) {
    if (val && typeof val === "object") {
      const obj = val as { acertos?: unknown; total?: unknown };
      const a = Number(obj.acertos ?? 0);
      const t = Number(obj.total ?? 0);
      if (Number.isFinite(a) && Number.isFinite(t) && t > 0) {
        acertosPorArea[area] = { acertos: a, total: t };
      }
    }
  }

  return {
    id: String(row.id),
    data_realizacao: String(row.data_realizacao),
    banca: String(row.banca),
    ano: typeof row.ano === "number" ? row.ano : null,
    titulo: row.titulo ? String(row.titulo) : null,
    total_questoes: totalQuestoes,
    total_acertos: totalAcertos,
    nota_pct: calcularNotaSimuladoPct(totalAcertos, totalQuestoes),
    tempo_minutos:
      typeof row.tempo_minutos === "number" ? row.tempo_minutos : null,
    acertos_por_area: acertosPorArea,
    observacoes: row.observacoes ? String(row.observacoes) : null,
  };
}

export async function criarSimuladoUsuario(
  db: ServerDb,
  userId: string,
  input: SimuladoInput,
): Promise<SimuladoUsuarioItem> {
  const { data, error } = await db
    .from("simulados_usuario")
    .insert({
      user_id: userId,
      data_realizacao: input.data_realizacao,
      banca: input.banca,
      ano: input.ano ?? null,
      titulo: input.titulo ?? null,
      total_questoes: input.total_questoes,
      total_acertos: input.total_acertos,
      tempo_minutos: input.tempo_minutos ?? null,
      acertos_por_area: input.acertos_por_area ?? {},
      observacoes: input.observacoes ?? null,
    })
    .select(
      "id, data_realizacao, banca, ano, titulo, total_questoes, total_acertos, tempo_minutos, acertos_por_area, observacoes",
    )
    .single();

  if (error || !data) {
    throw new Error(
      `Falha ao salvar simulado: ${error?.message ?? "registro não retornado."}`,
    );
  }

  return mapSimuladoRow(data as Record<string, unknown>);
}

export async function excluirSimuladoUsuario(
  db: ServerDb,
  userId: string,
  simuladoId: string,
): Promise<void> {
  const { error } = await db
    .from("simulados_usuario")
    .delete()
    .eq("id", simuladoId)
    .eq("user_id", userId);

  if (error) {
    throw new Error(`Falha ao excluir simulado: ${error.message}`);
  }
}
