/* ============================================================
   IRVORA · App Shell (Desktop Sidebar + Mobile Header & Bottom Nav)
   ============================================================ */

import type { ReactNode } from "react";
import { Award, BarChart3, LayoutDashboard, LayoutGrid, Settings, Trophy, User, Users } from "lucide-react";
import { Avatar, IrvoraLogo, IrvoraLogoMark, StorageBadge } from "./ui";
import { useStore } from "./store";

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "levels", label: "Play", icon: LayoutGrid },
  { id: "scores", label: "My Scores", icon: BarChart3 },
  { id: "achievements", label: "Achievements", icon: Award },
  { id: "leaderboard", label: "Leaderboard", icon: Trophy },
  { id: "profile", label: "Profile & Backup", icon: User },
  { id: "settings", label: "Settings", icon: Settings },
];
const MOBILE = ["dashboard", "levels", "scores", "leaderboard", "profile"];

export function Shell({ children }: { children: ReactNode }) {
  const { route, navigate, profile, statistics, settings, storageHealth, switchToPlayerPrompt } = useStore();
  const current = route[0] ?? "dashboard";
  const variant = settings.theme === "light" ? "light" : "dark";

  return (
    <div className="flex app-min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden app-h-screen w-64 flex-none flex-col border-r border-[var(--border)] bg-[var(--surface)]/75 p-4 backdrop-blur-xl lg:flex">
        <button type="button" onClick={() => navigate("dashboard")} className="px-2 py-2 text-left">
          <IrvoraLogo size={38} variant={variant} />
        </button>

        <nav className="mt-6 flex flex-1 flex-col gap-1" aria-label="Main">
          {NAV.map((n) => {
            const I = n.icon;
            const on = current === n.id || (n.id === "levels" && (current === "modes" || current === "track"));
            return (
              <button key={n.id} type="button" onClick={() => navigate(n.id)} aria-current={on ? "page" : undefined} className={`nav-item ${on ? "is-active" : ""}`}>
                <I size={18} /> {n.label}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
          <div className="flex items-center gap-3">
            <Avatar value={profile?.avatarId} name={profile?.displayName} size={38} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{profile?.displayName}</div>
              <div className="truncate text-xs text-[var(--muted)]">{(statistics?.totalScore ?? 0).toLocaleString()} pts</div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <StorageBadge engine={storageHealth?.engine ?? "indexeddb"} />
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm w-full"
            onClick={() => void switchToPlayerPrompt()}
            title="Switch to another local player profile"
          >
            <Users size={15} /> Switch Player
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)]/85 px-3 pb-2.5 pt-[max(10px,env(safe-area-inset-top))] backdrop-blur-xl lg:hidden">
          <button type="button" onClick={() => navigate("dashboard")} className="flex items-center gap-2">
            <IrvoraLogoMark size={30} variant={variant} />
            <span className="font-display text-base font-black tracking-[0.2em] text-gradient">IRVORA</span>
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void switchToPlayerPrompt()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-semibold"
              title="Switch Player"
            >
              <Users size={14} className="text-cyan-400" />
              <span className="max-w-[78px] truncate">{profile?.displayName}</span>
            </button>
            <button type="button" className="icon-btn" onClick={() => navigate("achievements")} aria-label="Achievements">
              <Award size={17} />
            </button>
            <button type="button" className="icon-btn" onClick={() => navigate("settings")} aria-label="Settings">
              <Settings size={17} />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">{children}</main>

        {/* Mobile bottom nav */}
        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-[max(6px,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl lg:hidden" aria-label="Main mobile">
          {MOBILE.map((id) => {
            const n = NAV.find((x) => x.id === id)!;
            const I = n.icon;
            const on = current === id || (id === "levels" && (current === "modes" || current === "track"));
            return (
              <button
                key={id}
                type="button"
                onClick={() => navigate(id)}
                aria-current={on ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-semibold ${on ? "text-cyan-400" : "text-[var(--muted)]"}`}
              >
                <span className={`flex h-8 w-12 items-center justify-center rounded-full ${on ? "bg-cyan-400/15" : ""}`}>
                  <I size={19} />
                </span>
                {n.label.replace(" & Backup", "").replace("My ", "")}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
