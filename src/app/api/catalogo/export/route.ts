import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  carregarCatalogoBanco,
  mapDbRowsToSpec009,
} from "@/lib/catalogo-service";
import { getHojeIso } from "@/lib/date-br";
import {
  exportarCatalogoCsv,
  exportarCatalogoJson,
} from "@/lib/parsers/catalogo-trilha";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Exporta o Catálogo Canônico de Subtemas (`SPEC-009 v1.0`) diretamente do banco
 * no formato `.csv` ou `.json` para uso como vocabulário controlado na classificação
 * das provas antigas (`SPEC-006`) ou edição pelo Admin.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const format =
    request.nextUrl.searchParams.get("format")?.toLowerCase() === "json"
      ? "json"
      : "csv";
  const includeInactive =
    request.nextUrl.searchParams.get("incluir_inativos") === "true";

  const supabase = await createSupabaseServerClient();
  const rows = await carregarCatalogoBanco(supabase, {
    apenasAtivos: !includeInactive,
  });
  const items = mapDbRowsToSpec009(rows);
  const dateStamp = getHojeIso();

  if (format === "json") {
    const content = exportarCatalogoJson(items, {
      nome: "Catálogo Gerador de Revisão",
      versao: dateStamp,
    });
    return new NextResponse(content, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${dateStamp}_catalogo_subtemas.json"`,
      },
    });
  }

  const csv = `\uFEFF${exportarCatalogoCsv(items)}`;
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${dateStamp}_catalogo_subtemas.csv"`,
    },
  });
}
