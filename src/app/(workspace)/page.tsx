import Link from "next/link";
import { QueueProcessCard } from "@/components/queue-process-card";
import { requireUser } from "@/lib/auth";
import { obterResumoFilaUsuario } from "@/lib/fila-ingestao-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function HojePage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();

  const [resumoFila, countRespostas] = await Promise.all([
    obterResumoFilaUsuario(supabase, user.id),
    supabase
      .from("respostas_usuario")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
  ]);

  const totalRespostas = countRespostas.count ?? 0;

  return (
    <div className="space-y-6">
      <QueueProcessCard resumo={resumoFila} />

      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <h1 className="text-xl font-medium text-[#202124]">
          Bem-vindo ao Gerador de Revisão
        </h1>
        <p className="mt-1 text-sm text-[#5f6368]">
          Sessão ativa como{" "}
          <strong className="text-[#202124]">{user.email}</strong>. Seus dados,
          fila, revisões e agenda são estritamente individuais.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
            <p className="text-xs font-medium text-[#5f6368]">
              Questões consolidadas
            </p>
            <p className="mt-1 text-2xl font-semibold text-[#202124]">
              {totalRespostas}
            </p>
            <p className="mt-1 text-xs text-[#5f6368]">
              Sincronize via coletor e processe sua fila acima.
            </p>
          </div>
          <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
            <p className="text-xs font-medium text-[#5f6368]">6 Grandes Áreas</p>
            <p className="mt-1 text-2xl font-semibold text-[#202124]">202</p>
            <p className="mt-1 text-xs text-[#5f6368]">
              Subtemas mapeados pela Trilha ENARE (SPEC-007).
            </p>
          </div>
          <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
            <p className="text-xs font-medium text-[#5f6368]">Coletor & Dados</p>
            <Link
              href="/importar"
              className="mt-2 inline-block text-sm font-medium text-[#1a73e8] hover:underline"
            >
              Configurar Token Pessoal →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
