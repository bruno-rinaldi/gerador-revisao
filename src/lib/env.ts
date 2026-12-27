import { z } from "zod";

const serverEnvSchema = z.object({
  SUPABASE_URL: z
    .string({ required_error: "SUPABASE_URL não configurada." })
    .url("SUPABASE_URL deve ser uma URL válida."),
  SUPABASE_ANON_KEY: z
    .string({ required_error: "SUPABASE_ANON_KEY não configurada." })
    .min(1, "SUPABASE_ANON_KEY não configurada."),
  APP_URL: z
    .string()
    .url("APP_URL deve ser uma URL válida.")
    .default("http://localhost:3000"),
});

const adminEnvSchema = serverEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z
    .string({ required_error: "SUPABASE_SERVICE_ROLE_KEY não configurada." })
    .min(1, "SUPABASE_SERVICE_ROLE_KEY não configurada."),
});

export interface ServerEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  appUrl: string;
}

export interface AdminEnv extends ServerEnv {
  supabaseServiceRoleKey: string;
}

export function isSupabaseConfigured(
  source: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(source.SUPABASE_URL && source.SUPABASE_ANON_KEY);
}

export const PRODUCTION_APP_URL = "https://gerador-revisao.vercel.app";
export const DEV_APP_URL = "http://localhost:3000";

function defaultAppUrl(source: Record<string, string | undefined>): string {
  if (source.APP_URL) return source.APP_URL;
  return source.NODE_ENV === "production" ? PRODUCTION_APP_URL : DEV_APP_URL;
}

export function getServerEnv(
  source: Record<string, string | undefined> = process.env,
): ServerEnv {
  const parsed = serverEnvSchema.safeParse({
    SUPABASE_URL: source.SUPABASE_URL,
    SUPABASE_ANON_KEY: source.SUPABASE_ANON_KEY,
    APP_URL: defaultAppUrl(source),
  });

  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => i.message).join(" ");
    throw new Error(`Configuração de ambiente inválida: ${msg}`);
  }

  return {
    supabaseUrl: parsed.data.SUPABASE_URL.replace(/\/+$/, ""),
    supabaseAnonKey: parsed.data.SUPABASE_ANON_KEY,
    appUrl: parsed.data.APP_URL.replace(/\/+$/, ""),
  };
}

export function getAdminEnv(
  source: Record<string, string | undefined> = process.env,
): AdminEnv {
  const parsed = adminEnvSchema.safeParse({
    SUPABASE_URL: source.SUPABASE_URL,
    SUPABASE_ANON_KEY: source.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: source.SUPABASE_SERVICE_ROLE_KEY,
    APP_URL: defaultAppUrl(source),
  });

  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => i.message).join(" ");
    throw new Error(`Configuração de Admin inválida: ${msg}`);
  }

  return {
    supabaseUrl: parsed.data.SUPABASE_URL.replace(/\/+$/, ""),
    supabaseAnonKey: parsed.data.SUPABASE_ANON_KEY,
    supabaseServiceRoleKey: parsed.data.SUPABASE_SERVICE_ROLE_KEY,
    appUrl: parsed.data.APP_URL.replace(/\/+$/, ""),
  };
}
