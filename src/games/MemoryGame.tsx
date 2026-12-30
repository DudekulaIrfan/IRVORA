/* ============================================================
   IRVORA · Memory Category (3D Flip & Match)
   Runs completely locally from deterministic level config + deck.
   ============================================================ */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Eye, Layers, Timer, TriangleAlert } from "lucide-react";
import { PALETTE } from "../game/core";
import { audio, haptic } from "../game/audio";
import { ShapeIcon } from "../components/Visuals";
import { Stat, TimeBar, fmtSec, useGameClock, useTicker, type LocalGameProps } from "./shared";

interface Card { id: number; sym: number; matched: boolean; up: boolean }

const symbol = (i: number) => ({
  shape: PALETTE[i % 8].shape,
  color: PALETTE[(i + Math.floor(i / 8) * 3) % 8].color,
  freq: PALETTE[i % 8].freq,
});

export default function MemoryGame({ level, config, secret, paused, onFinish }: LocalGameProps) {
  const cols = Number(config.cols);
  const rows = Number(config.rows);
  const totalCards = cols * rows;
  const totalPairs = totalCards / 2;
  const timeLimit = Number(config.timeLimitSeconds ?? level.timeLimit);
  const previewMs = Number(config.previewMs ?? 1500);
  const deck = useMemo<number[]>(() => (secret.deck ?? []) as number[], [secret.deck]);

  const [cards, setCards] = useState<Card[]>(() =>
    deck.map((sym, id) => ({ id, sym, matched: false, up: true })),
  );
  const [phase, setPhase] = useState<"preview" | "play" | "done">("preview");
  const [focus, setFocus] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [pairs, setPairs] = useState(0);
  const [peeks, setPeeks] = useState(Number(config.peeks ?? 1));
  const [hints, setHints] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const [lastMatch, setLastMatch] = useState<number | null>(null);

  const firstRef = useRef<number | null>(null);
  const lockRef = useRef(false);
  const finishedRef = useRef(false);
  const stats = useRef({ attempts: 0, mistakes: 0, pairs: 0, hints: 0 });
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const active = phase === "play" && !paused;
  const clock = useGameClock(active);
  useTicker(active);

  // Preview phase: show all cards for previewMs, then hide.
  useEffect(() => {
    if (phase !== "preview" || paused) return;
    const t = window.setTimeout(() => {
      setCards((cs) => cs.map((c) => ({ ...c, up: false })));
      setPhase("play");
    }, previewMs);
    return () => window.clearTimeout(t);
  }, [phase, paused, previewMs]);

  const finish = useCallback(
    (success: boolean, reason?: string) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setPhase("done");
      const s = stats.current;
      const elapsedSec = Math.max(0.5, +(clock() / 1000).toFixed(2));
      const accuracy = s.attempts > 0 ? Math.min(100, Math.round((100 * s.pairs) / s.attempts)) : 0;
      onFinishRef.current({
        success,
        reason,
        timeSeconds: elapsedSec,
        accuracy,
        mistakes: s.mistakes,
        hints: s.hints,
        stats: [
          { label: "Pairs found", value: `${s.pairs}/${totalPairs}` },
          { label: "Attempts", value: String(s.attempts) },
        ],
      });
    },
    [clock, totalPairs],
  );

  // Time limit
  const remaining = Math.max(0, timeLimit - clock() / 1000);
  useEffect(() => {
    if (phase === "play" && !paused && timeLimit > 0 && remaining <= 0) {
      audio.invalid();
      finish(false, "Time ran out before every pair was matched.");
    }
  }, [remaining, phase, paused, timeLimit, finish]);

  const flip = useCallback(
    (i: number) => {
      if (phase !== "play" || paused || lockRef.current || peeking || finishedRef.current) return;
      const c = cards[i];
      if (!c || c.matched || c.up) return;
      audio.click();
      setCards((cs) => cs.map((x, j) => (j === i ? { ...x, up: true } : x)));
      const first = firstRef.current;
      if (first === null) {
        firstRef.current = i;
        return;
      }
      firstRef.current = null;
      lockRef.current = true;
      stats.current.attempts++;
      setAttempts(stats.current.attempts);
      if (cards[first].sym === c.sym) {
        window.setTimeout(() => {
          if (finishedRef.current) return;
          setCards((cs) => cs.map((x, j) => (j === i || j === first ? { ...x, matched: true, up: true } : x)));
          stats.current.pairs++;
          setPairs(stats.current.pairs);
          setLastMatch(c.sym);
          audio.link(symbol(c.sym).freq);
          haptic(12);
          lockRef.current = false;
          if (stats.current.pairs >= totalPairs) {
            window.setTimeout(() => finish(true), 320);
          }
        }, 240);
      } else {
        stats.current.mistakes++;
        setMistakes(stats.current.mistakes);
        window.setTimeout(() => {
          audio.retrace();
          setCards((cs) => cs.map((x, j) => (j === i || j === first ? { ...x, up: false } : x)));
          lockRef.current = false;
        }, 720);
      }
    },
    [cards, phase, paused, peeking, totalPairs, finish],
  );

  const peek = useCallback(() => {
    if (phase !== "play" || paused || peeks <= 0 || peeking || lockRef.current || finishedRef.current) return;
    setPeeks((p) => p - 1);
    stats.current.hints++;
    setHints(stats.current.hints);
    setPeeking(true);
    audio.hint();
    window.setTimeout(() => setPeeking(false), 1200);
  }, [phase, paused, peeks, peeking]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || phase !== "play" || finishedRef.current) return;
      const n = cards.length;
      const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols };
      if (moves[e.key] !== undefined) {
        e.preventDefault();
        setFocus((f) => Math.min(n - 1, Math.max(0, f + moves[e.key])));
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        flip(focus);
      } else if (e.key === "h" || e.key === "H") {
        peek();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cards.length, cols, flip, focus, peek, paused, phase]);

  const ratio = (cols * 0.78) / rows;

  return (
    <div className="flex h-full min-h-0 flex-col theme-memory">
      <div className="flex flex-wrap items-center justify-center gap-2 px-3 pt-2">
        <Stat icon={<Layers size={16} />} label="Pairs" value={`${pairs}/${totalPairs}`} tone="#a855f7" />
        <Stat icon={<Check size={16} />} label="Attempts" value={attempts} />
        <Stat icon={<TriangleAlert size={16} />} label="Mistakes" value={mistakes} tone={mistakes ? "#f43f5e" : undefined} />
        <Stat icon={<Timer size={16} />} label="Time left" value={fmtSec(phase === "preview" ? timeLimit : remaining)} tone={remaining < 10 ? "#f43f5e" : undefined} />
      </div>
      <div className="mx-auto mt-2 w-full max-w-[640px] px-4">
        <TimeBar remaining={phase === "preview" ? timeLimit : remaining} total={timeLimit} color="#a855f7" />
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center p-3">
        <div
          className="grid gap-2 sm:gap-3"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, width: `min(100%, 760px, max(220px, calc((var(--app-vh, 1vh) * 100 - 290px) * ${ratio})))` }}
          role="grid"
          aria-label="Memory cards"
        >
          {cards.map((c, i) => {
            const sym = symbol(c.sym);
            const shown = c.up || c.matched || peeking || phase === "preview";
            return (
              <button
                key={c.id}
                type="button"
                className={`mem-card ${focus === i ? "is-focus" : ""} ${c.matched ? "is-matched" : ""} ${c.matched && lastMatch === c.sym ? "just-matched" : ""}`}
                onClick={() => { setFocus(i); flip(i); }}
                aria-label={shown ? `Card ${i + 1}, ${sym.shape}` : `Hidden card ${i + 1}`}
                disabled={c.matched || phase !== "play"}
              >
                <span className={`mem-inner ${shown ? "flipped" : ""}`}>
                  <span className="mem-face mem-back-side">
                    <span className="mem-logo">I</span>
                  </span>
                  <span className="mem-face mem-front-side" style={{ borderColor: c.matched ? "#22c55e" : `${sym.color}88`, boxShadow: `inset 0 0 24px ${sym.color}33` }}>
                    <ShapeIcon shape={sym.shape} color={sym.color} size={44} className="h-[55%] w-[55%]" />
                    {c.matched && <span className="mem-check"><Check size={12} strokeWidth={3} /></span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-center gap-3 px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {phase === "preview" ? (
          <p className="animate-pulse text-sm font-semibold text-violet-300">Memorise the cards…</p>
        ) : (
          <button type="button" className="btn btn-orange btn-sm" onClick={peek} disabled={peeks <= 0 || paused || peeking || phase !== "play"}>
            <Eye size={16} /> Peek ({peeks} left){hints ? ` · used ${hints}` : ""}
          </button>
        )}
      </div>
    </div>
  );
}
