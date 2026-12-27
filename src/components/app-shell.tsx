"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logoutAction } from "@/app/auth/actions";
import { PomodoroTimer } from "@/components/pomodoro-timer";
import { ThemeToggle } from "@/components/theme-toggle";
import type { UserRole } from "@/lib/auth-rules";

interface AppShellProps {
  user: {
    email: string;
    role: UserRole;
  };
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  short: string;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Hoje", short: "H" },
  { href: "/areas", label: "6 Grandes Áreas", short: "6A" },
  { href: "/importar", label: "Importar", short: "IM" },
  { href: "/estatisticas", label: "Estatísticas & Provas", short: "ES" },
  { href: "/agenda", label: "Agenda & Cronograma", short: "AG" },
  { href: "/regras", label: "Regras de Bolso", short: "RB" },
  { href: "/admin/usuarios", label: "Usuários (Admin)", short: "AD", adminOnly: true },
];

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.adminOnly || user.role === "admin",
  );

  const currentItem =
    visibleItems.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href),
    ) ?? visibleItems[0];

  return (
    <div className="flex min-h-screen flex-col bg-[#f8f9fa]">
      {/* Topbar fixa estilo Google Workspace */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#dadce0] bg-white px-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label="Alternar menu lateral"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#5f6368] transition hover:bg-[#f1f3f4]"
          >
            ☰
          </button>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#e8f0fe] text-xs font-semibold text-[#1a73e8]">
              GR
            </span>
            <span className="text-base font-medium text-[#202124]">
              {currentItem.label}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <PomodoroTimer />
          <ThemeToggle />

          <Link
            href="/importar"
            className="rounded-lg bg-[#1a73e8] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#1557b0] sm:text-sm"
          >
            + Importar
          </Link>

          <Link
            href="/definir-senha"
            className="hidden rounded-lg border border-[#dadce0] px-3 py-1.5 text-xs font-medium text-[#5f6368] transition hover:bg-[#f1f3f4] sm:inline-block"
          >
            Alterar senha
          </Link>

          <span
            title={user.email}
            className="hidden max-w-[180px] truncate text-xs text-[#5f6368] md:inline-block"
          >
            {user.email}
          </span>

          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded-lg border border-[#dadce0] px-3 py-1.5 text-xs font-medium text-[#202124] transition hover:bg-[#f1f3f4]"
            >
              Sair
            </button>
          </form>
        </div>
      </header>

      <div className="flex flex-1">
        {/* Sidebar recolhível */}
        <aside
          className={`border-r border-[#dadce0] bg-white transition-all ${
            collapsed ? "w-16" : "w-60"
          }`}
        >
          <nav className="flex flex-col gap-1 p-2" aria-label="Navegação principal">
            {visibleItems.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={`flex items-center gap-3 rounded-full px-3 py-2.5 text-sm transition ${
                    active
                      ? "bg-[#e8f0fe] font-medium text-[#1a73e8]"
                      : "text-[#5f6368] hover:bg-[#f1f3f4] hover:text-[#202124]"
                  }`}
                >
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-black/5 text-[11px] font-semibold">
                    {item.short}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Área principal */}
        <main className="flex-1 p-5 sm:p-8">
          <div className="mx-auto max-w-5xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
