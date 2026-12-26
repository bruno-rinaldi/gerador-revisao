import Link from "next/link";
import { requireUser } from "@/lib/auth";

export default async function HojePage() {
  const user = await requireUser();

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <h1 className="text-xl font-medium text-[#202124]">
          Bem-vindo ao Gerador de Revisão
        </h1>
        <p className="mt-1 text-sm text-[#5f6368]">
          Sessão ativa como <strong className="text-[#202124]">{user.email}</strong>.
          Seus dados, revisões e agenda são estritamente individuais.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4">
            <p className="text-xs font-medium text-[#5f6368]">Fila de Hoje</p>
            <p className="mt-1 text-2xl font-semibold text-[#202124]">0</p>
            <p className="mt-1 text-xs text-[#5f6368]">
              Importe seu primeiro JSON para gerar revisões.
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
            <p className="text-xs font-medium text-[#5f6368]">Próximo passo</p>
            <Link
              href="/importar"
              className="mt-2 inline-block text-sm font-medium text-[#1a73e8] hover:underline"
            >
              Ir para Central de Importação →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
