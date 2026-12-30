/* ============================================================
   IRVORA · Practice Arena ("Endless Overdrive")
   Preserves the original timed escalating Puzzle waves, storing
   best run independently per player profile.
   ============================================================ */

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Infinity as InfinityIcon, Lightbulb, Pause, Play, RotateCcw, Timer, Trophy, Undo2, Waves } from "lucide-react";
import GameStage, { type StageApi } from "../components/GameStage";
import { endlessConfig, fmtCountdown, generateBoard, type LevelResult } from "../game/core";
import type { HudState } from "../game/controller";
import { audio } from "../game/audio";
import { Stat } from "../games/shared";
import { useStore } from "./store";

export function PracticeScreen() {
  const { navigate, profile, updateProfile } = useStore();
  const [seed, setSeed] = useState(() => (Math.random() * 0xffffffff) >>> 0 || 7);
  const [wave, setWave] = useState(0);
  const [runScore, setRunScore] = useState(0);
  const [hud, setHud] = useState<HudState | null>(null);
  const [state, setState] = useState<"ready" | "playing" | "cleared" | "over">("ready");
  const [paused, setPaused] = useState(false);
  const best = profile?.endlessBest ?? 0;
  const apiRef = useRef<StageApi | null>(null);
  const board = useMemo(() => generateBoard(endlessConfig(wave, seed)), [wave, seed]);
  const scoreRef = useRef(0);

  useEffect(() => {
    apiRef.current?.setPaused(paused || state !== "playing");
  }, [paused, state, board]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const api = apiRef.current;
      if (!api || state !== "playing") return;
      if (e.key === "p" || e.key === "P" || e.key === "Escape") { setPaused((p) => !p); return; }
      if (paused) return;
      const map: Record<string, [number, number]> = {
        ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
        w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
      };
      if (map[e.key]) { e.preventDefault(); api.moveCursor(...map[e.key]); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); api.activate(); }
      else if (e.key === "z" || e.key === "Z" || e.key === "Backspace") api.undo();
      else if (e.key === "h" || e.key === "H") api.hint();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, paused]);

  const onWin = (r: LevelResult) => {
    scoreRef.current += r.score;
    setRunScore(scoreRef.current);
    setState("cleared");
  };

  const onTimeout = () => {
    const total = scoreRef.current;
    if (total > best) {
      void updateProfile({ endlessBest: total });
    }
    setState("over");
  };

  const startRun = () => {
    audio.unlock();
    scoreRef.current = 0;
    setRunScore(0);
    setSeed((Math.random() * 0xffffffff) >>> 0 || 11);
    setWave(0);
    setPaused(false);
    setState("playing");
  };

  const nextWave = () => {
    setWave((w) => w + 1);
    setState("playing");
  };

  const low = (hud?.remainingMs ?? 99999) < 10000;

  return (
    <div className="theme-puzzle flex app-h-screen flex-col">
      <header className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--surface)]/80 px-3 pb-2 pt-[max(8px,env(safe-area-inset-top))] backdrop-blur-xl">
        <button type="button" className="icon-btn" onClick={() => navigate("dashboard")} aria-label="Exit practice"><ArrowLeft size={18} /></button>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-400">Practice Arena · {profile?.displayName}</div>
          <div className="truncate font-display text-sm font-bold sm:text-base">Endless Overdrive</div>
        </div>
        {state === "playing" && <button type="button" className="icon-btn" onClick={() => setPaused((p) => !p)} aria-label="Pause">{paused ? <Play size={18} /> : <Pause size={18} />}</button>}
      </header>

      <div className="flex flex-wrap items-center justify-center gap-2 px-3 pt-2">
        <Stat icon={<Waves size={16} />} label="Wave" value={wave + 1} tone="#22d3ee" />
        <Stat icon={<Trophy size={16} />} label="Run score" value={runScore.toLocaleString()} tone="#ff9f1c" />
        <Stat icon={<Timer size={16} />} label="Time left" value={hud ? fmtCountdown(hud.remainingMs) : "—"} tone={low ? "#f43f5e" : undefined} />
        <Stat icon={<InfinityIcon size={16} />} label="Best run" value={best.toLocaleString()} tone="#a855f7" />
      </div>

      <div className="relative flex min-h-0 flex-1">
        {state !== "ready" && <GameStage key={board.key} board={board} apiRef={apiRef} onHud={setHud} onWin={onWin} onTimeout={onTimeout} />}
        {state !== "playing" || paused ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--bg)]/70 p-4 backdrop-blur-sm">
            <div className="card w-full max-w-sm p-6 text-center">
              {state === "ready" && (
                <>
                  <InfinityIcon size={40} className="mx-auto text-cyan-400" />
                  <h2 className="mt-2 font-display text-xl font-bold">Endless Overdrive</h2>
                  <p className="mt-2 text-sm text-[var(--muted)]">Clear each Puzzle wave before the countdown hits zero. Boards grow, signals multiply, and blockers appear. Practice only — saved to {profile?.displayName}&apos;s profile.</p>
                  <button type="button" className="btn btn-primary btn-lg mt-5 w-full" onClick={startRun} autoFocus><Play size={18} /> Start Run</button>
                </>
              )}
              {state === "cleared" && (
                <>
                  <h2 className="font-display text-2xl font-bold text-emerald-400">Wave {wave + 1} cleared!</h2>
                  <p className="mt-1 text-sm text-[var(--muted)]">Run score {runScore.toLocaleString()}</p>
                  <button type="button" className="btn btn-success btn-lg mt-5 w-full" onClick={nextWave} autoFocus><Play size={18} /> Next Wave</button>
                </>
              )}
              {state === "over" && (
                <>
                  <h2 className="font-display text-2xl font-bold text-rose-400">Time up!</h2>
                  <p className="mt-1 text-sm text-[var(--muted)]">You cleared {wave} wave{wave === 1 ? "" : "s"} · score {runScore.toLocaleString()}</p>
                  {runScore >= best && runScore > 0 && <p className="mt-2 text-sm font-bold text-amber-400">New personal best!</p>}
                  <div className="mt-5 grid gap-2">
                    <button type="button" className="btn btn-primary" onClick={startRun} autoFocus><RotateCcw size={16} /> Retry Run</button>
                    <button type="button" className="btn btn-ghost" onClick={() => navigate("dashboard")}>Back to Dashboard</button>
                  </div>
                </>
              )}
              {state === "playing" && paused && (
                <>
                  <h2 className="font-display text-2xl font-bold">Paused</h2>
                  <button type="button" className="btn btn-primary mt-5 w-full" onClick={() => setPaused(false)} autoFocus><Play size={16} /> Resume</button>
                </>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex justify-center gap-2 px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-1">
        <button type="button" className="btn btn-orange btn-sm" onClick={() => apiRef.current?.hint()} disabled={state !== "playing" || paused}><Lightbulb size={16} /> Hint</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => apiRef.current?.undo()} disabled={state !== "playing" || paused}><Undo2 size={16} /> Undo</button>
      </div>
    </div>
  );
}
