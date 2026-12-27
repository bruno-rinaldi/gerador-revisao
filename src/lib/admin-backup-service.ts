import {
  listarTabelasPorEscopo,
  montarSnapshotBackupAdmin,
  type BackupAdminSnapshot,
  type BackupScope,
} from "@/lib/admin-backup";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { fetchAllSupabaseRows } from "@/lib/supabase/pagination";

const MAX_ROWS_PER_TABLE = 250_000;

/**
 * Executa a exportação paginada (1 tabela por vez para preservar conexões no Supabase Free Tier)
 * do schema `gerador_revisao`, retornando o snapshot com checksum SHA-256.
 * Server-only: chamar somente após validar `role === "admin"`.
 */
export async function gerarSnapshotBackupAdmin(params: {
  scope: BackupScope;
  exportedBy: string;
}): Promise<BackupAdminSnapshot> {
  const adminClient = createSupabaseAdminClient();
  const specs = listarTabelasPorEscopo(params.scope);
  const tables: Record<string, Array<Record<string, unknown>>> = {};

  for (const spec of specs) {
    const rows = await fetchAllSupabaseRows<Record<string, unknown>>(
      (from, to) => {
        let query = adminClient
          .from(spec.table)
          .select(spec.select, { count: "exact" });

        for (const col of spec.orderBy) {
          query = query.order(col, { ascending: true });
        }

        return query.range(from, to) as unknown as PromiseLike<{
          data: Record<string, unknown>[] | null;
          count?: number | null;
          error: { message: string } | null;
        }>;
      },
      MAX_ROWS_PER_TABLE,
    );

    tables[spec.table] = rows;
  }

  return montarSnapshotBackupAdmin({
    exportedAtIso: new Date().toISOString(),
    exportedBy: params.exportedBy,
    scope: params.scope,
    tables,
  });
}
