/* ============================================================
   IRVORA · Shared UI Components & Geometric Brand Crest
   ============================================================ */

import { useEffect, useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bot, Brain, Crown, Database, Eye, EyeOff, Flag, Flame, Gauge, Gem, Ghost, HardDrive,
  Lightbulb, Loader2, Medal, Orbit, Puzzle, Rocket, Shield, Star, Swords, Target, Trophy, X, Zap,
  type LucideIcon,
} from "lucide-react";
import type { Category } from "../lib/levels";
import { CATEGORY_META } from "../lib/levels";

/* ---------------- IRVORA Geometric Logo ----------------
   Communicates intelligence, strategy, technology, challenge & progress:
   Precision octagonal shield + ascending dual-vector chevron crest forming
   a sharp architectural "I / V" prism with an amber strategic apex. */

export function IrvoraLogoMark({ size = 40, variant = "dark" }: { size?: number; variant?: "dark" | "light" }) {
  const id = useId().replace(/:/g, "");
  const isLight = variant === "light";
  const shellFill = isLight ? "#f4f7ff" : "#070c1f";
  const innerTrack = isLight ? "#dce4f7" : "#121d42";

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`irv-g-${id}`} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#00e5ff" />
          <stop offset="0.5" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#8b5cf6" />
        </linearGradient>
        <linearGradient id={`irv-a-${id}`} x1="20" y1="14" x2="44" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#a855f7" />
        </linearGradient>
      </defs>
      {/* Architectural octagonal frame */}
      <polygon
        points="20,4 44,4 60,20 60,44 44,60 20,60 4,44 4,20"
        fill={shellFill}
        stroke={`url(#irv-g-${id})`}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Subtle strategy lattice */}
      <polygon
        points="23,10 41,10 54,23 54,41 41,54 23,54 10,41 10,23"
        fill="none"
        stroke={innerTrack}
        strokeWidth="1.4"
      />
      {/* Central precision pillar (I) + ascending strategy V-prism */}
      <path
        d="M32 16 L32 48"
        stroke={`url(#irv-a-${id})`}
        strokeWidth="5.4"
        strokeLinecap="round"
      />
      <path
        d="M19 25 L32 44 L45 25"
        fill="none"
        stroke={`url(#irv-g-${id})`}
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Crown spark vertex */}
      <polygon points="32,11 36.2,15.2 32,19.4 27.8,15.2" fill="#ff9f1c" />
    </svg>
  );
}

export function IrvoraLogo({
  size = 40,
  tagline = false,
  compact = false,
  variant = "dark",
}: {
  size?: number;
  tagline?: boolean;
  compact?: boolean;
  variant?: "dark" | "light";
}) {
  return (
    <div className="flex items-center gap-3">
      <IrvoraLogoMark size={size} variant={variant} />
      {!compact && (
        <div className="leading-none">
          <div className="font-display font-black tracking-[0.22em] text-gradient" style={{ fontSize: Math.max(15, size * 0.52) }}>
            IRVORA
          </div>
          <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.3em] text-[var(--muted)]">
            The Challenge Arena
          </div>
          {tagline && (
            <div className="mt-2 text-xs text-[var(--muted)]">
              Think Fast. Play Smart. Reach the Next Level.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Keep aliases for smooth imports
export const LogoMark = IrvoraLogoMark;
export const Logo = IrvoraLogo;

/* ---------------- Avatars ---------------- */
export const AVATARS: { id: string; label: string; icon: LucideIcon; from: string; to: string }[] = [
  { id: "a1", label: "Rocket", icon: Rocket, from: "#00e5ff", to: "#3b82f6" },
  { id: "a2", label: "Flame", icon: Flame, from: "#8b5cf6", to: "#ec4899" },
  { id: "a3", label: "Bot", icon: Bot, from: "#3b82f6", to: "#6366f1" },
  { id: "a4", label: "Swords", icon: Swords, from: "#ff9f1c", to: "#f43f5e" },
  { id: "a5", label: "Ghost", icon: Ghost, from: "#22c55e", to: "#22d3ee" },
  { id: "a6", label: "Shield", icon: Shield, from: "#64748b", to: "#3b82f6" },
  { id: "a7", label: "Gem", icon: Gem, from: "#ec4899", to: "#8b5cf6" },
  { id: "a8", label: "Orbit", icon: Orbit, from: "#0ea5e9", to: "#8b5cf6" },
  { id: "a9", label: "Crown", icon: Crown, from: "#ff9f1c", to: "#eab308" },
  { id: "a10", label: "Brain", icon: Brain, from: "#a855f7", to: "#3b82f6" },
  { id: "a11", label: "Bolt", icon: Zap, from: "#eab308", to: "#ff9f1c" },
  { id: "a12", label: "Target", icon: Target, from: "#f43f5e", to: "#8b5cf6" },
];

export function Avatar({ value, name, size = 40 }: { value?: string | null; name?: string; size?: number }) {
  const preset = AVATARS.find((a) => value === `preset:${a.id}`);
  const a = preset ?? AVATARS[0];
  const I = a.icon;
  return (
    <span
      className="inline-flex flex-none items-center justify-center rounded-full font-display font-bold text-white ring-2 ring-white/10"
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${a.from}, ${a.to})`, fontSize: size * 0.42 }}
      role="img"
      aria-label={name ? `${name}'s avatar` : "avatar"}
    >
      {preset ? <I size={Math.round(size * 0.5)} strokeWidth={2.2} /> : (name?.[0] ?? "?").toUpperCase()}
    </span>
  );
}

/* ---------------- Icons ---------------- */
export const CATEGORY_ICON: Record<Category, LucideIcon> = { puzzle: Puzzle, memory: Brain, logic: Lightbulb, speed: Zap };
const ACH_ICONS: Record<string, LucideIcon> = { trophy: Trophy, puzzle: Puzzle, brain: Brain, lightbulb: Lightbulb, gauge: Gauge, zap: Zap, target: Target, flag: Flag, medal: Medal, star: Star, crown: Crown };
export function AchievementIcon({ icon, size = 20 }: { icon: string; size?: number }) {
  const I = ACH_ICONS[icon] ?? Trophy;
  return <I size={size} />;
}

export function CategoryBadge({ category, size = "sm" }: { category: Category; size?: "sm" | "md" }) {
  const m = CATEGORY_META[category];
  const I = CATEGORY_ICON[category];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-3 py-1 text-xs"}`}
      style={{ color: m.color, borderColor: `${m.color}55`, background: `${m.color}14` }}
    >
      <I size={size === "sm" ? 12 : 14} /> {m.label}
    </span>
  );
}

export function Stars({ n, size = 16, animate = false }: { n: number; size?: number; animate?: boolean }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          initial={animate ? { scale: 0, rotate: -40 } : false}
          animate={animate ? { scale: 1, rotate: 0 } : undefined}
          transition={{ delay: 0.25 + i * 0.2, type: "spring", stiffness: 260, damping: 12 }}
        >
          <Star size={size} className={i < n ? "fill-amber-400 text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,.7)]" : "text-[var(--track-strong)]"} />
        </motion.span>
      ))}
    </span>
  );
}

export function ProgressRing({ pct, size = 96, stroke = 9, children }: { pct: number; size?: number; stroke?: number; children?: ReactNode }) {
  const id = useId().replace(/:/g, "");
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={`r${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#00e5ff" />
            <stop offset="1" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#r${id})`} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct / 100) }} transition={{ duration: 0.9, ease: "easeOut" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

export function Spinner({ size = 20, label }: { size?: number; label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[var(--muted)]" role="status">
      <Loader2 size={size} className="animate-spin text-cyan-400" />
      {label && <span className="text-sm">{label}</span>}
    </span>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose} role="dialog" aria-modal="true">
          <motion.div
            className={`card max-h-[92dvh] w-full overflow-y-auto rounded-b-none p-5 sm:rounded-b-[20px] sm:p-6 ${wide ? "sm:max-w-3xl" : "sm:max-w-md"}`}
            initial={{ y: 40, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ type: "spring", damping: 26, stiffness: 300 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="font-display text-lg font-bold">{title}</div>
              <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------------- Form field ---------------- */
export function Field({
  label, value, onChange, type = "text", error, hint, icon, autoComplete, placeholder, name, onBlur, maxLength, autoFocus,
}: {
  label: string; value: string; onChange: (v: string) => void; type?: string; error?: string | null; hint?: ReactNode;
  icon?: ReactNode; autoComplete?: string; placeholder?: string; name?: string; onBlur?: () => void; maxLength?: number; autoFocus?: boolean;
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  const isPw = type === "password";
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1.5 block text-xs font-semibold text-[var(--muted)]">{label}</span>
      <span className={`input-wrap ${error ? "has-error" : ""}`}>
        {icon && <span className="text-[var(--muted)]">{icon}</span>}
        <input
          id={id} name={name} type={isPw && show ? "text" : type} value={value} placeholder={placeholder} autoComplete={autoComplete}
          maxLength={maxLength} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} aria-invalid={!!error}
          className="min-w-0 flex-1 bg-transparent py-2.5 text-base outline-none placeholder:text-[var(--muted)]/60"
        />
        {isPw && (
          <button type="button" className="text-[var(--muted)] hover:text-[var(--text)]" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide" : "Show"}>
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </span>
      {error ? <span className="mt-1 block text-xs text-rose-400">{error}</span> : hint ? <span className="mt-1 block text-xs text-[var(--muted)]">{hint}</span> : null}
    </label>
  );
}

/* ---------------- Local Storage Engine Badge & helpers ---------------- */
export function StorageBadge({ engine = "indexeddb" }: { engine?: import("../lib/storage/types").StorageEngine }) {
  const label =
    engine === "sqlite" ? "SQLite Local"
    : engine === "localstorage" ? "Device Storage"
    : engine === "memory" ? "Session Only"
    : "IndexedDB Local";
  const title =
    engine === "sqlite" ? "Stored locally in native SQLite (irvora.db)"
    : engine === "localstorage" ? "Stored locally on this device (backup storage — IndexedDB unavailable)"
    : engine === "memory" ? "Browser storage is blocked — progress lasts for this session only"
    : "Stored locally in browser IndexedDB (IRVORA_LOCAL_DATABASE)";
  const warn = engine === "memory";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
        warn ? "border-amber-500/50 bg-amber-500/10 text-amber-300" : "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
      }`}
      title={title}
    >
      {engine === "sqlite" ? <HardDrive size={12} /> : <Database size={12} />}
      {label}
    </span>
  );
}

export function PageHeader({ title, subtitle, icon, right }: { title: string; subtitle?: string; icon?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="flex items-center gap-3">
        {icon && <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500/25 to-violet-500/25 text-cyan-300 ring-1 ring-white/10">{icon}</span>}
        <div>
          <h1 className="font-display text-xl font-bold sm:text-2xl">{title}</h1>
          {subtitle && <p className="text-sm text-[var(--muted)]">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center p-8 text-center">
      <span className="mb-3 text-[var(--muted)]">{icon}</span>
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[var(--muted)]">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function useCountUp(to: number, duration = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      setV(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, duration]);
  return v;
}

export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—";
export const fmtDateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
export const fmtSeconds = (s: number | null | undefined) => {
  if (s == null) return "—";
  if (s < 60) return `${s.toFixed(1)}s`;
  return `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
};
