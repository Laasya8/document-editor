"use client";

import clsx from "clsx";
import {
  Check,
  ChevronDown,
  Loader2,
  LogOut,
  Moon,
  Repeat,
  Sun,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { UserSummary } from "@/lib/types";
import { FolioMark } from "./FolioMark";
import { useTheme } from "./ThemeProvider";

interface NavbarProps {
  currentUser: UserSummary;
  demoUsers: UserSummary[];
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function Navbar({
  currentUser,
  demoUsers,
  leftSlot,
  rightSlot,
}: NavbarProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [isRefreshing, startTransition] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [menuOpen]);

  async function handleSwitchUser(userId: string) {
    if (userId === currentUser.id) {
      setMenuOpen(false);
      return;
    }

    // Close menu and display immediate feedback while cookie updates & page refreshes
    setMenuOpen(false);
    setSwitchingId(userId);
    try {
      const response = await fetch("/api/auth/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });

      if (!response.ok) {
        throw new Error("Could not switch user");
      }

      startTransition(() => {
        router.refresh();
      });
    } catch (error) {
      console.error("Failed to switch demo user:", error);
    } finally {
      setSwitchingId(null);
    }
  }

  const pendingUser = switchingId
    ? demoUsers.find((user) => user.id === switchingId) ?? currentUser
    : currentUser;
  const isBusySwitching = switchingId !== null || isRefreshing;

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/75 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Link
            href="/"
            className="group flex shrink-0 items-center gap-2 rounded-lg py-1 pr-1 text-slate-900 transition-opacity hover:opacity-85"
          >
            <FolioMark className="h-8 w-8 transition-transform duration-200 group-hover:scale-[1.03]" />
            <span className="hidden text-[15px] font-semibold tracking-tight sm:inline">
              Folio
            </span>
          </Link>
          {leftSlot}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {rightSlot}

          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-900"
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              disabled={isBusySwitching}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-75"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                style={{ backgroundColor: pendingUser.avatarColor }}
              >
                {isBusySwitching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  getInitials(pendingUser.name)
                )}
              </span>
              <span className="hidden max-w-[120px] truncate sm:inline">
                {isBusySwitching ? `Switching…` : currentUser.name}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="animate-menu-in absolute right-0 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-slate-900/5"
              >
                <div className="border-b border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <Repeat className="h-3 w-3" />
                    Switch Demo User
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Instantly test Owner, Editor, and Viewer flows
                  </p>
                </div>

                <div className="p-1.5">
                  {demoUsers.map((user) => {
                    const isActive = user.id === currentUser.id;
                    const isSwitching = switchingId === user.id;

                    return (
                      <button
                        key={user.id}
                        type="button"
                        disabled={switchingId !== null}
                        onClick={() => handleSwitchUser(user.id)}
                        className={clsx(
                          "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition",
                          isActive
                            ? "bg-blue-50 text-blue-900"
                            : "text-slate-700 hover:bg-slate-50",
                          isSwitching && "opacity-60"
                        )}
                      >
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                          style={{ backgroundColor: user.avatarColor }}
                        >
                          {getInitials(user.name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">
                            {user.name}
                          </div>
                          <div className="truncate text-xs text-slate-500">
                            {user.email}
                          </div>
                        </div>
                        {isActive && (
                          <Check className="h-4 w-4 shrink-0 text-blue-600" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="border-t border-slate-100 p-1.5">
                  <button
                    type="button"
                    disabled={loggingOut}
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {loggingOut ? "Signing out…" : "Sign out"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
