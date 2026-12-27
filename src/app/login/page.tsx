import { LoginForm } from "@/components/login-form";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

const ERROR_MESSAGES: Record<string, string> = {
  link_invalido: "O link de confirmação é inválido. Solicite um novo convite ou redefinição.",
  link_expirado: "O link expirou ou já foi usado. Solicite um novo link.",
  config: "Configuração do servidor pendente (.env.local).",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>;
}) {
  const params = await searchParams;
  const configured = isSupabaseConfigured();
  const initialError = params.erro ? ERROR_MESSAGES[params.erro] : undefined;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8f9fa] p-4">
      <section className="w-full max-w-md rounded-2xl border border-[#dadce0] bg-white p-8">
        <div className="mb-6 space-y-1">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#e8f0fe] text-sm font-semibold text-[#1a73e8]">
            GR
          </div>
          <h1 className="pt-2 text-2xl font-medium text-[#202124]">
            Gerador de Revisão
          </h1>
          <p className="text-sm text-[#5f6368]">
            Acesse com sua conta convidada para continuar seus estudos.
          </p>
        </div>

        {!configured && (
          <div className="mb-4 rounded-lg border border-[#f9ab00]/40 bg-[#fef7e0] p-3 text-xs text-[#b06000]">
            Variáveis de servidor (`SUPABASE_URL` e `SUPABASE_ANON_KEY`) ainda não
            foram preenchidas em `.env.local`.
          </div>
        )}

        <LoginForm initialError={initialError} />
      </section>
    </main>
  );
}
