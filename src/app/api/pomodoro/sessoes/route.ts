import { NextResponse } from "next/server";
import { validarPomodoroSessaoInput } from "@/lib/pomodoro-historico";
import { registrarSessaoPomodoroUsuario } from "@/lib/pomodoro-historico-service";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const validacao = validarPomodoroSessaoInput(body);
  if (!validacao.ok) {
    return NextResponse.json({ error: validacao.error }, { status: 400 });
  }

  try {
    const sessao = await registrarSessaoPomodoroUsuario(
      supabase,
      user.id,
      validacao.data,
    );
    return NextResponse.json({ ok: true, sessao }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Falha ao salvar sessão do Pomodoro.",
      },
      { status: 500 },
    );
  }
}
