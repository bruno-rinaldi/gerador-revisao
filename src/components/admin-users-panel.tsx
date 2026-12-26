"use client";

import { useActionState } from "react";
import {
  deleteUserAction,
  inviteUserAction,
  type AdminActionState,
} from "@/app/(workspace)/admin/usuarios/actions";
import type { UserRole } from "@/lib/auth-rules";

export interface ListedUser {
  user_id: string;
  email: string;
  role: UserRole;
  created_at: string;
}

const initialState: AdminActionState = {};

export function AdminUsersPanel({
  currentUserId,
  users,
}: {
  currentUserId: string;
  users: ListedUser[];
}) {
  const [inviteState, inviteDispatch, invitePending] = useActionState(
    inviteUserAction,
    initialState,
  );
  const [deleteState, deleteDispatch, deletePending] = useActionState(
    deleteUserAction,
    initialState,
  );

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <h2 className="text-base font-medium text-[#202124]">
          Convidar novo usuário
        </h2>
        <p className="mt-1 text-sm text-[#5f6368]">
          O convidado receberá um e-mail com link para definir a própria senha.
          Cada usuário enxerga apenas os próprios estudos.
        </p>

        <form
          action={inviteDispatch}
          className="mt-4 flex flex-col gap-3 sm:flex-row"
        >
          <input
            name="email"
            type="email"
            required
            placeholder="email-do-usuario@exemplo.com"
            className="flex-1 rounded-lg border border-[#dadce0] bg-white px-3.5 py-2.5 text-sm text-[#202124] outline-none transition focus:border-[#1a73e8] focus:ring-2 focus:ring-[#e8f0fe]"
          />
          <button
            type="submit"
            disabled={invitePending}
            className="rounded-lg bg-[#1a73e8] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#1557b0] disabled:opacity-60"
          >
            {invitePending ? "Enviando..." : "Enviar convite"}
          </button>
        </form>

        {inviteState.error && (
          <p className="mt-3 rounded-lg bg-[#fce8e6] px-3 py-2 text-xs text-[#d93025]">
            {inviteState.error}
          </p>
        )}
        {inviteState.success && (
          <p className="mt-3 rounded-lg bg-[#e6f4ea] px-3 py-2 text-xs text-[#1e8e3e]">
            {inviteState.success}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-medium text-[#202124]">
            Usuários cadastrados ({users.length})
          </h2>
        </div>

        {deleteState.error && (
          <p className="mb-3 rounded-lg bg-[#fce8e6] px-3 py-2 text-xs text-[#d93025]">
            {deleteState.error}
          </p>
        )}
        {deleteState.success && (
          <p className="mb-3 rounded-lg bg-[#e6f4ea] px-3 py-2 text-xs text-[#1e8e3e]">
            {deleteState.success}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#dadce0] text-xs text-[#5f6368]">
                <th className="py-2.5 pr-4 font-medium">E-mail</th>
                <th className="py-2.5 pr-4 font-medium">Papel</th>
                <th className="py-2.5 pr-4 font-medium">Criado em</th>
                <th className="py-2.5 text-right font-medium">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dadce0]">
              {users.map((u) => {
                const isSelf = u.user_id === currentUserId;
                return (
                  <tr key={u.user_id} className="hover:bg-[#f8f9fa]">
                    <td className="py-3 pr-4 text-[#202124]">{u.email}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          u.role === "admin"
                            ? "bg-[#e8f0fe] text-[#1a73e8]"
                            : "bg-[#f1f3f4] text-[#5f6368]"
                        }`}
                      >
                        {u.role === "admin" ? "Admin" : "Usuário"}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#5f6368]">
                      {new Date(u.created_at).toLocaleDateString("pt-BR")}
                    </td>
                    <td className="py-3 text-right">
                      {isSelf ? (
                        <span className="text-xs text-[#5f6368]">Sua conta</span>
                      ) : (
                        <form
                          action={deleteDispatch}
                          onSubmit={(e) => {
                            if (
                              !window.confirm(
                                `Excluir ${u.email} e todos os seus dados de estudo?`,
                              )
                            ) {
                              e.preventDefault();
                            }
                          }}
                        >
                          <input type="hidden" name="userId" value={u.user_id} />
                          <button
                            type="submit"
                            disabled={deletePending}
                            className="rounded-lg border border-[#d93025]/40 px-3 py-1.5 text-xs font-medium text-[#d93025] transition hover:bg-[#fce8e6] disabled:opacity-60"
                          >
                            Excluir
                          </button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
