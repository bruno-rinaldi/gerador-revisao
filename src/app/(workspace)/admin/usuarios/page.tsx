import { AdminBackupCard } from "@/components/admin-backup-card";
import {
  AdminUsersPanel,
  type ListedUser,
} from "@/components/admin-users-panel";
import { requireAdmin } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function AdminUsuariosPage() {
  const admin = await requireAdmin();
  const adminClient = createSupabaseAdminClient();

  const { data } = await adminClient
    .from("perfis")
    .select("user_id, email, role, created_at")
    .order("created_at", { ascending: true });

  const users: ListedUser[] = (data ?? []).map((row) => ({
    user_id: String(row.user_id),
    email: String(row.email),
    role: row.role === "admin" ? "admin" : "user",
    created_at: String(row.created_at),
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-medium text-[#202124]">
          Painel Administrativo
        </h1>
        <p className="mt-1 text-sm text-[#5f6368]">
          Convide ou remova contas e gere backups locais seguros do schema{" "}
          <code>gerador_revisao</code>.
        </p>
      </div>

      <AdminBackupCard />
      <AdminUsersPanel currentUserId={admin.id} users={users} />
    </div>
  );
}
