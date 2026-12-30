/* ============================================================
   IRVORA · Speed Category (Reaction Grid)
   Uses stable onFinishRef so the rAF loop never restarts when
   parent UI state updates.
   ============================================================ */

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Crosshair, Gauge, Play, Target, TriangleAlert, X } from "lucide-react";
import { audio, haptic } from "../game/audio";
import { HAS_POINTER_EVENTS, Stat, type LocalGameProps } from "./shared";

interface Active { type: "T" | "D"; spawnAt: number; id: number }
type Flash = { kind: "hit" | "bad" | "miss"; until: number };

const KEYS3 = ["q", "w", "e", "a", "s", "d", "z", "x", "c"];
const NUM3 = ["7", "8", "9", "4", "5", "6", "1", "2", "3"];
const KEYS4 = ["1", "2", "3", "4", "q", "w", "e", "r", "a", "s", "d", "f", "z", "x", "c", "v"];

function perfLabel(ms: number | null) {
  if (ms == null) return { label: "—", color: "var(--muted)" };
  if (ms < 400) return { label: "Lightning", color: "#22d3ee" };
  if (ms < 550) return { label: "Fast", color: "#22c55e" };
  if (ms < 750) return { label: "Good", color: "#ff9f1c" };
  return { label: "Slow", color: "#f43f5e" };
}

export default function SpeedGame({ config, paused, onFinish }: LocalGameProps) {
  const grid = Number(config.grid);
  const cells = grid * grid;
  const targets = Number(config.targets);
  const windowMs = Number(config.windowMs);
  const intervalMs = Number(config.intervalMs);
  const passPct = Number(config.passPct);
  const decoyRate = Number(config.decoyRate ?? 0);
  const sequence = useMemo<("T" | "D")[]>(() => (config.sequence ?? []) as ("T" | "D")[], [config]);

  const [phase, setPhase] = useState<"ready" | "countdown" | "running" | "done">("ready");
  const [, force] = useReducer((x: number) => x + 1, 0);
  const g = useRef({
    gt: 0, nextSpawn: 0, spawnIdx: 0, active: new Map<number, Active>(), flashes: new Map<number, Flash>(),
    hits: 0, misses: 0, wrong: 0, reactions: [] as number[], uid: 0, last: null as number | null, count: 3,
  });
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const finishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const s = g.current;
    setPhase("done");
    const hitPct = Math.round((100 * s.hits) / Math.max(1, targets));
    const success = hitPct >= passPct;
    const avg = s.reactions.length ? s.reactions.reduce((a, b) => a + b, 0) / s.reactions.length : null;
    onFinishRef.current({
      success,
      reason: success ? undefined : `You hit ${hitPct}% of targets — ${passPct}% is required.`,
      timeSeconds: Math.max(0.5, +(s.gt / 1000).toFixed(2)),
      accuracy: Math.round((100 * s.hits) / Math.max(1, targets + s.wrong)),
      mistakes: s.misses + s.wrong,
      hints: 0,
      reactionMs: avg == null ? 5000 : Math.round(avg),
      stats: [
        { label: "Targets hit", value: `${s.hits}/${targets}` },
        { label: "Avg reaction", value: avg == null ? "—" : `${Math.round(avg)} ms` },
        { label: "Missed / wrong taps", value: `${s.misses} / ${s.wrong}` },
      ],
    });
  }, [passPct, targets]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      const s = g.current;
      const ph = phaseRef.current;
      let changed = false;
      if (!pausedRef.current && (ph === "countdown" || ph === "running")) {
        s.gt += dt;
        if (ph === "countdown") {
          const c = 3 - Math.floor(s.gt / 1000);
          if (c !== s.count) { s.count = c; changed = true; if (c > 0) audio.click(); }
          if (s.gt >= 3000) { s.gt = 0; s.nextSpawn = 200; setPhase("running"); audio.pickup(); }
        } else {
          while (s.spawnIdx < sequence.length && s.gt >= s.nextSpawn) {
            const free = Array.from({ length: cells }, (_, i) => i).filter((i) => !s.active.has(i) && !s.flashes.has(i));
            if (!free.length) { s.nextSpawn = s.gt + 120; break; }
            const cell = free[Math.floor(Math.random() * free.length)];
            s.active.set(cell, { type: sequence[s.spawnIdx], spawnAt: s.gt, id: ++s.uid });
            s.spawnIdx++;
            s.nextSpawn += intervalMs * (0.8 + Math.random() * 0.4);
            changed = true;
          }
          for (const [cell, a] of s.active) {
            if (s.gt - a.spawnAt >= windowMs) {
              s.active.delete(cell);
              if (a.type === "T") { s.misses++; s.flashes.set(cell, { kind: "miss", until: s.gt + 260 }); }
              changed = true;
            }
          }
          if (s.spawnIdx >= sequence.length && s.active.size === 0) { finish(); changed = true; }
        }
        for (const [cell, f] of s.flashes) if (s.gt >= f.until) { s.flashes.delete(cell); changed = true; }
      }
      if (changed) force();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [cells, intervalMs, windowMs, sequence, finish]);

  const start = useCallback(() => {
    if (phaseRef.current !== "ready") return;
    audio.unlock();
    g.current.gt = 0;
    g.current.count = 3;
    setPhase("countdown");
  }, []);

  const tap = useCallback((cell: number) => {
    if (phaseRef.current !== "running" || pausedRef.current || finishedRef.current) return;
    const s = g.current;
    const a = s.active.get(cell);
    if (a && a.type === "T") {
      s.hits++;
      const r = s.gt - a.spawnAt;
      s.reactions.push(r);
      s.last = r;
      s.active.delete(cell);
      s.flashes.set(cell, { kind: "hit", until: s.gt + 220 });
      audio.link(523.25 + Math.min(8, s.hits) * 40);
      haptic(8);
    } else {
      s.wrong++;
      if (a) s.active.delete(cell);
      s.flashes.set(cell, { kind: "bad", until: s.gt + 260 });
      audio.invalid();
      haptic([18, 30, 18]);
    }
    force();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current || finishedRef.current) return;
      if (e.key === " " || e.key === "Enter") { if (phaseRef.current === "ready") { e.preventDefault(); start(); } return; }
      const k = e.key.toLowerCase();
      let i = grid === 3 ? KEYS3.indexOf(k) : KEYS4.indexOf(k);
      if (i < 0 && grid === 3) i = NUM3.indexOf(k);
      if (i >= 0) { e.preventDefault(); tap(i); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [grid, start, tap]);

  const s = g.current;
  const avg = s.reactions.length ? Math.round(s.reactions.reduce((a, b) => a + b, 0) / s.reactions.length) : null;
  const perf = perfLabel(avg);
  const keyLabels = grid === 3 ? KEYS3 : KEYS4;
  const progress = Math.round((100 * s.spawnIdx) / Math.max(1, sequence.length));

  return (
    <div className="flex h-full min-h-0 flex-col theme-speed">
      <div className="flex flex-wrap items-center justify-center gap-2 px-3 pt-2">
        <Stat icon={<Target size={16} />} label="Hits" value={`${s.hits}/${targets}`} tone="#22d3ee" />
        <Stat icon={<X size={16} />} label="Missed" value={s.misses} tone={s.misses ? "#f43f5e" : undefined} />
        <Stat icon={<TriangleAlert size={16} />} label="Wrong taps" value={s.wrong} tone={s.wrong ? "#f43f5e" : undefined} />
        <Stat icon={<Gauge size={16} />} label="Avg reaction" value={avg == null ? "—" : `${avg}ms`} tone={perf.color} />
      </div>
      <div className="mx-auto mt-2 flex w-full max-w-[640px] items-center gap-3 px-4 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
        Round
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--track)]">
          <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-rose-500 transition-[width]" style={{ width: `${progress}%` }} />
        </div>
        <span style={{ color: perf.color }}>{perf.label}</span>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center p-3">
        <div className="speed-grid" style={{ gridTemplateColumns: `repeat(${grid}, minmax(0,1fr))`, width: "min(100%, 560px, max(220px, calc(var(--app-vh, 1vh) * 100 - 300px)))" }}>
          {Array.from({ length: cells }, (_, i) => {
            const a = s.active.get(i);
            const f = s.flashes.get(i);
            return (
              <button
                key={i}
                type="button"
                className={`speed-pad ${a?.type === "T" ? "is-target" : ""} ${a?.type === "D" ? "is-decoy" : ""} ${f ? `flash-${f.kind}` : ""}`}
                onPointerDown={(e) => { e.preventDefault(); tap(i); }}
                onTouchStart={HAS_POINTER_EVENTS ? undefined : (e) => { e.preventDefault(); tap(i); }}
                aria-label={a?.type === "T" ? "Target — hit it" : a?.type === "D" ? "Decoy — avoid" : "Empty pad"}
              >
                {a && (
                  <span key={a.id} className="speed-life" style={{ animationDuration: `${windowMs}ms`, animationPlayState: paused ? "paused" : "running" }} />
                )}
                {a?.type === "T" && <Crosshair className="relative" size={30} />}
                {a?.type === "D" && <X className="relative" size={30} strokeWidth={3} />}
                <span className="speed-key">{keyLabels[i]?.toUpperCase()}</span>
              </button>
            );
          })}
        </div>

        {(phase === "ready" || phase === "countdown") && (
          <div className="absolute inset-0 flex items-center justify-center bg-[var(--bg)]/60 backdrop-blur-[2px]">
            {phase === "ready" ? (
              <div className="card max-w-sm p-6 text-center">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-400">Get ready</p>
                <p className="mt-2 text-sm text-[var(--muted)]">Hit cyan targets{decoyRate ? ", avoid orange decoys" : ""}. {targets} targets in this round.</p>
                <button type="button" className="btn btn-orange btn-lg mt-5 w-full" onClick={start} autoFocus>
                  <Play size={18} /> Start round
                </button>
                <p className="mt-2 text-xs text-[var(--muted)]">or press Space</p>
              </div>
            ) : (
              <div key={s.count} className="font-display text-8xl font-black text-orange-400 [animation:countPop_.9s_ease]">{Math.max(1, s.count)}</div>
            )}
          </div>
        )}
      </div>

      <div className="pb-[max(12px,env(safe-area-inset-bottom))] text-center text-xs text-[var(--muted)]">
        {s.last != null && phase === "running" ? <>Last reaction: <b style={{ color: perfLabel(s.last).color }}>{Math.round(s.last)} ms</b></> : "No hints in speed levels — pure reflexes."}
      </div>
    </div>
  );
}
