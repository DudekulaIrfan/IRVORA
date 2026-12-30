import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { LevelDef } from "../lib/levels";

export interface GameFinish {
  success: boolean;
  timeSeconds: number;
  accuracy: number;
  mistakes: number;
  hints: number;
  reactionMs?: number | null;
  reason?: string;
  stats: { label: string; value: string }[];
}

export interface LocalGameProps {
  level: LevelDef;
  config: Record<string, any>;
  secret: Record<string, any>;
  paused: boolean;
  touchPad: boolean;
  onFinish: (r: GameFinish) => void;
}

/** Active-play clock that excludes paused time. */
export function useGameClock(active: boolean) {
  const acc = useRef(0);
  const since = useRef<number | null>(null);
  useEffect(() => {
    if (active && since.current === null) since.current = performance.now();
    if (!active && since.current !== null) {
      acc.current += performance.now() - since.current;
      since.current = null;
    }
  }, [active]);
  return useCallback(() => acc.current + (since.current !== null ? performance.now() - since.current : 0), []);
}

/** Re-render every `ms` while active (for timers). */
export function useTicker(active: boolean, ms = 200) {
  const [, setT] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setT((t) => t + 1), ms);
    return () => window.clearInterval(id);
  }, [active, ms]);
}

export function Stat({ icon, label, value, tone }: { icon?: ReactNode; label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="stat-chip">
      {icon && <span className="opacity-90" style={{ color: tone }}>{icon}</span>}
      <span className="min-w-0">
        <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">{label}</span>
        <span className="block font-display text-sm font-bold tabular-nums sm:text-base" style={{ color: tone }}>{value}</span>
      </span>
    </div>
  );
}

export function TimeBar({ remaining, total, color }: { remaining: number; total: number; color: string }) {
  const pct = Math.max(0, Math.min(100, (remaining / Math.max(1, total)) * 100));
  const low = pct < 20;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--track)]" role="progressbar" aria-valuenow={Math.round(pct)} aria-label="Time remaining">
      <div
        className="h-full rounded-full transition-[width] duration-200"
        style={{ width: `${pct}%`, background: low ? "linear-gradient(90deg,#f43f5e,#ff9f1c)" : `linear-gradient(90deg, ${color}, #00e5ff)` }}
      />
    </div>
  );
}

export const fmtSec = (s: number) => {
  const v = Math.max(0, s);
  const m = Math.floor(v / 60);
  const r = Math.floor(v % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
};

/** False on very old mobile browsers without PointerEvent support (touch fallback is used instead). */
export const HAS_POINTER_EVENTS = typeof window !== "undefined" && "PointerEvent" in window;
