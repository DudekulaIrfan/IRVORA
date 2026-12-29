/* ============================================================
   IRVORA · Logic Category (Timed Reasoning Challenges)
   Runs locally from deterministic generated questions & secret keys.
   ============================================================ */

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CircleHelp, Scissors, Timer, X } from "lucide-react";
import { audio, haptic } from "../game/audio";
import { ShapeIcon } from "../components/Visuals";
import { Stat, TimeBar, fmtSec, useGameClock, useTicker, type LocalGameProps } from "./shared";

export default function LogicGame({ level, config, secret, paused, onFinish }: LocalGameProps) {
  const questions: any[] = config.questions ?? [];
  const answers: number[] = secret.answers ?? [];
  const explanations: string[] = secret.explanations ?? [];
  const passPct = Number(config.passPct ?? 60);
  const timeLimit = Number(config.timeLimitSeconds ?? level.timeLimit);
  const fiftyInit = Number(config.fiftyFifty ?? 1);

  const [idx, setIdx] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [removed, setRemoved] = useState<number[]>([]);
  const [results, setResults] = useState<boolean[]>([]);
  const [fifty, setFifty] = useState(fiftyInit);
  const [hints, setHints] = useState(0);
  const [done, setDone] = useState(false);

  const active = !paused && !done;
  const clock = useGameClock(active);
  useTicker(active);

  const resultsRef = useRef<boolean[]>([]);
  const hintsRef = useRef(0);
  const finishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const q = questions[idx];

  const finish = useCallback(
    (timedOut: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setDone(true);
      const correct = resultsRef.current.filter(Boolean).length;
      const wrong = resultsRef.current.length - correct;
      const pct = questions.length > 0 ? Math.round((100 * correct) / questions.length) : 0;
      const success = !timedOut && pct >= passPct;
      onFinishRef.current({
        success,
        reason: timedOut
          ? "Time ran out before all questions were answered."
          : success
            ? undefined
            : `You scored ${pct}% — ${passPct}% is required to pass.`,
        timeSeconds: Math.max(0.5, +(clock() / 1000).toFixed(2)),
        accuracy: pct,
        mistakes: wrong,
        hints: hintsRef.current,
        stats: [
          { label: "Correct answers", value: `${correct}/${questions.length}` },
          { label: "Pass mark", value: `${passPct}%` },
        ],
      });
    },
    [clock, passPct, questions.length],
  );

  const remaining = Math.max(0, timeLimit - clock() / 1000);
  useEffect(() => {
    if (!done && !paused && timeLimit > 0 && remaining <= 0) {
      audio.invalid();
      finish(true);
    }
  }, [remaining, done, paused, timeLimit, finish]);

  const choose = useCallback(
    (i: number) => {
      if (paused || done || chosen !== null || removed.includes(i) || finishedRef.current) return;
      setChosen(i);
      const correctAns = answers[idx];
      const ok = i === correctAns;
      resultsRef.current = [...resultsRef.current, ok];
      setResults(resultsRef.current);
      if (ok) { audio.link(659.25); haptic(10); } else { audio.invalid(); haptic([20, 40, 20]); }
      window.setTimeout(() => {
        if (finishedRef.current) return;
        if (idx + 1 >= questions.length) finish(false);
        else { setIdx((v) => v + 1); setChosen(null); setRemoved([]); }
      }, ok ? 750 : 1350);
    },
    [paused, done, chosen, removed, answers, idx, questions.length, finish],
  );

  const useFifty = useCallback(() => {
    if (paused || done || chosen !== null || fifty <= 0 || removed.length || !q) return;
    const correctAns = answers[idx];
    const wrong = q.options
      .map((_: unknown, i: number) => i)
      .filter((i: number) => i !== correctAns)
      .sort(() => Math.random() - 0.5)
      .slice(0, 2);
    setRemoved(wrong);
    setFifty((f) => f - 1);
    hintsRef.current++;
    setHints(hintsRef.current);
    audio.hint();
  }, [paused, done, chosen, fifty, removed.length, q, answers, idx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || done || finishedRef.current) return;
      const map: Record<string, number> = { "1": 0, "2": 1, "3": 2, "4": 3, a: 0, b: 1, c: 2, d: 3, A: 0, B: 1, C: 2, D: 3 };
      if (map[e.key] !== undefined && q && map[e.key] < q.options.length) choose(map[e.key]);
      else if (e.key === "h" || e.key === "H") useFifty();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, useFifty, paused, done, q]);

  const correctCount = results.filter(Boolean).length;
  const correctAns = answers[idx];

  return (
    <div className="flex h-full min-h-0 flex-col theme-logic">
      <div className="flex flex-wrap items-center justify-center gap-2 px-3 pt-2">
        <Stat icon={<CircleHelp size={16} />} label="Question" value={`${Math.min(idx + 1, questions.length)}/${questions.length}`} tone="#3b82f6" />
        <Stat icon={<Check size={16} />} label="Correct" value={correctCount} tone="#22c55e" />
        <Stat icon={<X size={16} />} label="Wrong" value={results.length - correctCount} tone={results.length - correctCount ? "#f43f5e" : undefined} />
        <Stat icon={<Timer size={16} />} label="Time left" value={fmtSec(remaining)} tone={remaining < 15 ? "#f43f5e" : undefined} />
      </div>
      <div className="mx-auto mt-2 flex w-full max-w-[720px] flex-col gap-2 px-4">
        <TimeBar remaining={remaining} total={timeLimit} color="#3b82f6" />
        <div className="flex justify-center gap-1.5" aria-label="Question progress">
          {questions.map((_, i) => (
            <span key={i} className={`h-2 w-6 rounded-full ${i < results.length ? (results[i] ? "bg-emerald-500" : "bg-rose-500") : i === idx ? "bg-blue-400" : "bg-[var(--track)]"}`} />
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-3 sm:p-5">
        <AnimatePresence mode="wait">
          {q && (
            <motion.div
              key={idx}
              initial={{ opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -40 }}
              transition={{ duration: 0.25 }}
              className="w-full max-w-[720px]"
            >
              <div className="card p-5 text-center sm:p-7">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-400">{q.title}</p>
                <h2 className="mt-2 text-lg font-semibold sm:text-xl">{q.prompt}</h2>
                {q.text && <p className="mt-4 font-display text-2xl font-bold tracking-wide text-[var(--text)] sm:text-4xl">{q.text}</p>}
                {q.tokens && (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {q.tokens.map((t: any, i: number) => (
                      <span key={i} className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] sm:h-14 sm:w-14">
                        <ShapeIcon shape={t.shape} color={t.color} size={30} />
                      </span>
                    ))}
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-dashed border-blue-400 font-display text-xl text-blue-300 sm:h-14 sm:w-14">?</span>
                  </div>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                {q.options.map((o: any, i: number) => {
                  const isRemoved = removed.includes(i);
                  const state = chosen === null ? "" : i === correctAns ? "is-correct" : i === chosen ? "is-wrong" : "is-dim";
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={isRemoved || chosen !== null || paused}
                      onClick={() => choose(i)}
                      className={`answer-btn ${state} ${isRemoved ? "is-removed" : ""}`}
                    >
                      <span className="answer-key">{String.fromCharCode(65 + i)}</span>
                      {o.label && <span className="font-display text-xl font-bold sm:text-2xl">{o.label}</span>}
                      {o.token && <ShapeIcon shape={o.token.shape} color={o.token.color} size={38} />}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 min-h-[28px] text-center text-sm font-medium" aria-live="polite">
                {chosen !== null && (
                  <span className={chosen === correctAns ? "text-emerald-400" : "text-rose-400"}>
                    {chosen === correctAns ? "Correct! " : "Incorrect. "}
                    <span className="text-[var(--muted)]">{explanations[idx] ?? ""}</span>
                  </span>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex justify-center px-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <button type="button" className="btn btn-orange btn-sm" onClick={useFifty} disabled={fifty <= 0 || chosen !== null || removed.length > 0 || paused}>
          <Scissors size={16} /> 50/50 ({fifty} left){hints ? ` · used ${hints}` : ""}
        </button>
      </div>
    </div>
  );
}
