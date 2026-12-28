import { gzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  gerarNomeArquivoBackup,
  normalizarBackupScope,
  podeGerarBackupAdmin,
} from "@/lib/admin-backup";
import { gerarSnapshotBackupAdmin } from "@/lib/admin-backup-service";
import { getHojeIso } from "@/lib/date-br";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Endpoint server-only exclusivo do Admin para gerar backup local compactado (`.json.gz`).
 * A compactação Gzip (nível 6) reduz o payload em ~8–10x, mantendo a resposta
 * confortavelmente abaixo do limite de 4,5 MB da Vercel Free Tier.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  if (!podeGerarBackupAdmin(user.role)) {
    return NextResponse.json(
      { error: "Acesso restrito ao administrador." },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(request.url);
  const scope = normalizarBackupScope(searchParams.get("scope"));

  try {
    const snapshot = await gerarSnapshotBackupAdmin({
      scope,
      exportedBy: user.email,
    });

    const jsonBuffer = Buffer.from(JSON.stringify(snapshot), "utf8");
    const gzipBuffer = gzipSync(jsonBuffer, { level: 6 });
    const dataIso = getHojeIso(new Date(snapshot.exported_at));
    const fileName = gerarNomeArquivoBackup({ dataIso, scope, gzip: true });

    const totalRegistros = Object.values(snapshot.counts).reduce(
      (acc, n) => acc + n,
      0,
    );

    return new NextResponse(new Uint8Array(gzipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/gzip",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
        "X-Backup-FileName": fileName,
        "X-Backup-Sha256": snapshot.integrity.sha256,
        "X-Backup-Total-Rows": String(totalRegistros),
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Falha ao gerar backup: ${err.message}`
            : "Falha inesperada ao gerar backup.",
      },
      { status: 500 },
    );
  }
}
