import Link from "next/link";
import { PasswordForm } from "@/components/password-form";

export default function DefinirSenhaPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f8f9fa] p-4">
      <section className="w-full max-w-md rounded-2xl border border-[#dadce0] bg-white p-8">
        <div className="mb-6 space-y-1">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#e8f0fe] text-sm font-semibold text-[#1a73e8]">
            GR
          </div>
          <h1 className="pt-2 text-2xl font-medium text-[#202124]">
            Definir senha
          </h1>
          <p className="text-sm text-[#5f6368]">
            Escolha sua senha pessoal para acessar o Gerador de Revisão.
          </p>
        </div>

        <PasswordForm />

        <div className="mt-6 border-t border-[#dadce0] pt-4 text-center">
          <Link
            href="/"
            className="text-xs font-medium text-[#5f6368] hover:text-[#1a73e8]"
          >
            Voltar ao painel
          </Link>
        </div>
      </section>
    </main>
  );
}
