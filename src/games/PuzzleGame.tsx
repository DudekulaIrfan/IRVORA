/* ============================================================
   IRVORA · Puzzle Category (Connect-Pairs Grid)
   Preserves the full NEON LINK canvas mechanics, touch drag,
   keyboard cursor, D-pad, undo, reset, and ghost-route hints.
   ============================================================ */

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Footprints, Lightbulb, Link2, RotateCcw, Timer, TriangleAlert, Undo2, Zap } from "lucide-react";
import GameStage, { type StageApi } from "../components/GameStage";
import type { Board, LevelResult, PairDef } from "../game/core";
import type { HudState } from "../game/controller";
import { HAS_POINTER_EVENTS, Stat, fmtSec, type LocalGameProps } from "./shared";

export default function PuzzleGame({ level, config, secret, paused, touchPad, onFinish }: LocalGameProps) {
  const board = useMemo<Board>(() => ({
    id: `L${level.number}`,
    key: `${level.templateCode}-${level.number}`,
    depth: level.number,
    zone: level.tier - 1,
    stage: 0,
    zoneName: level.tierName,
    title: level.name,
    rows: Number(config.rows),
    cols: Number(config.cols),
    rocks: (config.rocks ?? []) as number[],
    pairs: (config.pairs ?? []) as PairDef[],
    parMs: Number(config.parMs ?? level.parSeconds * 1000),
    seed: 0,
    endless: false,
    limitMs: 0,
    solution: (secret.solution ?? {}) as Record<string, number[]>,
  }), [level, config, secret]);

  const apiRef = useRef<StageApi | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const finished = useRef(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => {
    apiRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pausedRef.current || finished.current) return;
      const api = apiRef.current;
      if (!api) return;
      const map: Record<string, [number, number]> = {
        ArrowUp: [0, -1], w: [0, -1], W: [0, -1], ArrowDown: [0, 1], s: [0, 1], S: [0, 1],
        ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0], ArrowRight: [1, 0], d: [1, 0], D: [1, 0],
      };
      if (map[e.key]) { e.preventDefault(); api.moveCursor(...map[e.key]); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); api.activate(); }
      else if (e.key === "z" || e.key === "Z" || e.key === "Backspace") { e.preventDefault(); api.undo(); }
      else if (e.key === "h" || e.key === "H") { api.hint(); }
      else if (e.key === "r" || e.key === "R") { api.reset(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleWin = (r: LevelResult) => {
    if (finished.current) return;
    finished.current = true;
    const optimal = Math.max(1, board.rows * board.cols - board.rocks.length - board.pairs.length);
    const steps = r.steps ?? optimal;
    const mistakes = r.mistakes ?? 0;
    const accuracy = Math.max(0, Math.min(100, Math.round((100 * optimal) / Math.max(optimal, steps + mistakes))));
    onFinishRef.current({
      success: true,
      timeSeconds: +(r.elapsedMs / 1000).toFixed(2),
      accuracy,
      mistakes,
      hints: r.hintsUsed,
      stats: [
        { label: "Moves", value: `${steps} (optimal ${optimal})` },
        { label: "Max combo", value: `×${r.maxCombo}` },
        { label: "Grid", value: `${board.rows}×${board.cols}` },
      ],
    });
  };

  const cov = hud && hud.totalCells ? Math.round((hud.covered / hud.totalCells) * 100) : 0;

  return (
    <div className="flex h-full min-h-0 flex-col theme-puzzle">
      <div className="flex flex-wrap items-center justify-center gap-2 px-3 pt-2">
        <Stat icon={<Link2 size={16} />} label="Links" value={`${hud?.linked ?? 0}/${hud?.total ?? board.pairs.length}`} tone="#22d3ee" />
        <Stat icon={<Footprints size={16} />} label="Moves" value={hud?.moves ?? 0} />
        <Stat icon={<TriangleAlert size={16} />} label="Mistakes" value={hud?.mistakes ?? 0} tone={(hud?.mistakes ?? 0) > 0 ? "#f43f5e" : undefined} />
        <Stat icon={<Timer size={16} />} label="Time" value={fmtSec((hud?.elapsedMs ?? 0) / 1000)} />
        <Stat icon={<Lightbulb size={16} />} label="Hints" value={hud?.hints ?? 0} tone="#ff9f1c" />
      </div>
      <div className="mx-auto mt-2 w-full max-w-[640px] px-4">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          Coverage
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--track)]">
            <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500 transition-[width]" style={{ width: `${cov}%` }} />
          </div>
          <span className="tabular-nums">{cov}%</span>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1">
        <GameStage key={board.key} board={board} apiRef={apiRef} onHud={setHud} onWin={handleWin} onTimeout={() => {}} />
        {hud?.notice && (
          <div key={hud.noticeAt} className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 animate-[toastIn_.25s_ease] rounded-xl border border-cyan-400/40 bg-[var(--surface-2)]/95 px-4 py-2 text-sm font-medium shadow-lg" role="status">
            {hud.notice}
          </div>
        )}
      </div>

      <div className="flex items-end justify-center gap-4 px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-1">
        {touchPad && (
          <div className="dpad" aria-label="Directional pad">
            {[
              { c: "dpad-up", i: <ArrowUp size={20} />, f: () => apiRef.current?.moveCursor(0, -1), l: "Up" },
              { c: "dpad-left", i: <ArrowLeft size={20} />, f: () => apiRef.current?.moveCursor(-1, 0), l: "Left" },
              { c: "dpad-center", i: <Zap size={20} />, f: () => apiRef.current?.activate(), l: "Select" },
              { c: "dpad-right", i: <ArrowRight size={20} />, f: () => apiRef.current?.moveCursor(1, 0), l: "Right" },
              { c: "dpad-down", i: <ArrowDown size={20} />, f: () => apiRef.current?.moveCursor(0, 1), l: "Down" },
            ].map((b) => (
              <button key={b.c} type="button" aria-label={b.l} className={`dpad-btn ${b.c}`} onPointerDown={(e) => { e.preventDefault(); if (!paused) b.f(); }} onTouchStart={HAS_POINTER_EVENTS ? undefined : (e) => { e.preventDefault(); if (!paused) b.f(); }}>
                {b.i}
              </button>
            ))}
          </div>
        )}
        <div className={`flex gap-2 ${touchPad ? "flex-col" : "flex-row"}`}>
          <button type="button" className="btn btn-orange btn-sm" onClick={() => apiRef.current?.hint()} disabled={paused}>
            <Lightbulb size={16} /> Hint
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => apiRef.current?.undo()} disabled={paused}>
            <Undo2 size={16} /> Undo
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => apiRef.current?.reset()} disabled={paused}>
            <RotateCcw size={16} /> Reset
          </button>
        </div>
      </div>
    </div>
  );
}
