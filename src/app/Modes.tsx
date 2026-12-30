/* ============================================================
   IRVORA · Difficulty Selection, Level Selection & Explicit Gameplay State Machine
   States:
     LOADING_CHALLENGE -> INSTRUCTIONS -> PLAYING -> COMPLETING
     -> SAVING_RESULT -> RESULTS -> (NEXT_LEVEL_LOADING | REPLAY | LEVEL_SELECTION)
   ============================================================ */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft, Award, BookOpen, Brain, Check, CheckCircle2, ChevronRight, Clock, Crown,
  Database, Infinity as InfinityIcon, Lightbulb, Lock, Pause, Play, Puzzle as PuzzleIcon,
  Repeat, RotateCcw, Sparkles, Star, Target, TriangleAlert, Trophy, Zap,
} from "lucide-react";
import { useStore } from "./store";
import {
  MODES, MODE_MAP, TRACKS, buildChallenge, challengePlan, validateChallenge,
  type BuiltChallenge, type ModeId, type TrackId,
} from "../lib/challenges";
import { CATEGORY_META, getAchievement } from "../lib/levels";
import { feedbackFor } from "../lib/scoring";
import type { GameSession, ResultSnapshot } from "../lib/storage/types";
import { audio as audioEngine } from "../game/audio";
import { Instructions } from "./Play";
import { IrvoraLogo, Modal, Spinner, Stars, useCountUp } from "./ui";
import { LOCK_MSG } from "./Dashboard";
import PuzzleGame from "../games/PuzzleGame";
import MemoryGame from "../games/MemoryGame";
import LogicGame from "../games/LogicGame";
import SpeedGame from "../games/SpeedGame";
import type { GameFinish } from "../games/shared";

export type ArenaState =
  | "LOADING_CHALLENGE"
  | "INSTRUCTIONS"
  | "PLAYING"
  | "COMPLETING"
  | "SAVING_RESULT"
  | "RESULTS"
  | "SAVE_ERROR"
  | "NEXT_LEVEL_LOADING";

const useTouch = () =>
  useMemo(() => {
    try {
      if (typeof window === "undefined") return false;
      if (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) return true;
      return "ontouchstart" in window || (typeof navigator !== "undefined" && (navigator as Navigator & { maxTouchPoints?: number }).maxTouchPoints > 0);
    } catch {
      return false;
    }
  }, []);

function CategoryGlyph({ category }: { category: string }) {
  if (category === "memory") return <Brain size={20} />;
  if (category === "logic") return <Lightbulb size={20} />;
  if (category === "speed") return <Zap size={20} />;
  return <PuzzleIcon size={20} />;
}

/* ============================ Difficulty Selection Screen ============================ */

export function ModesScreen() {
  const { modeOverview, navigate, profile } = useStore();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-black sm:text-3xl">Difficulty Selection</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          <b>{profile?.displayName}</b> — Easy, Medium, and Difficult maintain separate progress, unlocked levels, and scores. Switch anytime without losing progress.
        </p>
      </div>

      <div className="mode-grid">
        {MODES.map((m, i) => {
          const o = modeOverview.find((x) => x.mode === m.id);
          const completedMixed = o?.completedMixed ?? 0;
          const current = Math.max(o?.currentMixed ?? 1, completedMixed + 1);
          const completed = o?.completedAll ?? 0;
          const totalScore = o?.totalScore ?? 0;
          const best = o?.bestScore ?? 0;
          const stars = o?.stars ?? 0;
          const chapterSize = 10;
          const chapterDone = (current - 1) % chapterSize;
          const chapterPct = Math.round((chapterDone / chapterSize) * 100);

          return (
            <motion.button
              key={m.id}
              type="button"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.07 }}
              onClick={() => navigate(`track/${m.id}/mixed`)}
              className="mode-card"
              style={{ ["--mc" as string]: m.color, ["--mc2" as string]: m.color2 }}
              aria-label={`Enter ${m.label} mode`}
            >
              <div className="flex items-center justify-between">
                <span className="mode-card-icon"><InfinityIcon size={26} /></span>
                <span
                  className="rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.2em]"
                  style={{ color: m.color, borderColor: `${m.color}55`, background: `${m.color}14` }}
                >
                  {m.tagline}
                </span>
              </div>
              <div>
                <div className="font-display text-3xl font-black tracking-[0.12em]" style={{ color: m.color, textShadow: `0 0 22px ${m.color}66` }}>
                  {m.label}
                </div>
                <p className="mt-1 text-sm leading-snug text-[var(--muted)]">{m.blurb}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="mode-stat"><span className="mode-stat-v text-emerald-400">{completed}</span><span className="mode-stat-l">Completed</span></div>
                <div className="mode-stat"><span className="mode-stat-v" style={{ color: m.color }}>Lv {current}</span><span className="mode-stat-l">Current level</span></div>
                <div className="mode-stat"><span className="mode-stat-v text-amber-400">{totalScore.toLocaleString()}</span><span className="mode-stat-l">Total score</span></div>
                <div className="mode-stat"><span className="mode-stat-v text-cyan-300">{best.toLocaleString()}</span><span className="mode-stat-l">Best score</span></div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px] font-semibold text-[var(--muted)]">
                  <span>Stage {Math.floor((current - 1) / chapterSize) + 1} progress ({chapterPct}%)</span>
                  <span className="inline-flex items-center gap-1"><Star size={11} className="fill-amber-400 text-amber-400" /> {stars}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--track)]">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: `linear-gradient(90deg, ${m.color}, ${m.color2})` }}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(4, chapterPct)}%` }}
                    transition={{ duration: 0.7, delay: 0.15 + i * 0.08 }}
                  />
                </div>
              </div>

              <span className="mode-enter">
                Enter {m.label} <ChevronRight size={18} />
              </span>
            </motion.button>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <button type="button" onClick={() => navigate("track/medium/mixed")} className="card card-hover flex items-center gap-3 p-4 text-left">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-cyan-400/15 text-cyan-300"><Trophy size={20} /></span>
          <span className="min-w-0"><span className="block font-semibold">Classic 20-Level Track</span><span className="block text-xs text-[var(--muted)]">Medium Mixed levels 1–20 &amp; beyond</span></span>
        </button>
        <button type="button" onClick={() => navigate("practice")} className="card card-hover flex items-center gap-3 p-4 text-left">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-violet-400/15 text-violet-300"><InfinityIcon size={20} /></span>
          <span className="min-w-0"><span className="block font-semibold">Practice Arena</span><span className="block text-xs text-[var(--muted)]">Timed Endless Overdrive mode</span></span>
        </button>
        <button type="button" onClick={() => navigate("leaderboard")} className="card card-hover flex items-center gap-3 p-4 text-left">
          <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300"><Crown size={20} /></span>
          <span className="min-w-0"><span className="block font-semibold">Device Leaderboard</span><span className="block text-xs text-[var(--muted)]">Compare local players on this device</span></span>
        </button>
      </div>
    </div>
  );
}

/* ============================ Category & Level Selection Screen ============================ */

export function TrackScreen({ mode, initialTrack = "mixed" }: { mode: ModeId; initialTrack?: TrackId }) {
  const { navigate, toast, getTrackStatuses, profile } = useStore();
  const meta = MODE_MAP[mode] ?? MODE_MAP.easy;
  const track: TrackId = TRACKS.some((t) => t.id === initialTrack) ? initialTrack : "mixed";
  const [windowSize, setWindowSize] = useState(24);
  const [shake, setShake] = useState<number | null>(null);

  useEffect(() => {
    setWindowSize(24);
  }, [mode, track]);

  const statuses = useMemo(
    () => getTrackStatuses(mode, track, windowSize),
    [getTrackStatuses, mode, track, windowSize],
  );

  const completedCount = statuses.filter((s) => s.completed).length;
  const currentNum = statuses.find((s) => s.isCurrent)?.number ?? 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" className="icon-btn" onClick={() => navigate("modes")} aria-label="Back to modes"><ArrowLeft size={18} /></button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl font-black sm:text-2xl" style={{ color: meta.color }}>{meta.label} MODE</h1>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                {completedCount} completed · Lv {currentNum}
              </span>
            </div>
            <p className="truncate text-sm text-[var(--muted)]">{profile?.displayName} · {meta.tagline} · unlimited sequential levels</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => navigate(`track/${m.id}/${track}`)}
              className={`chip ${m.id === mode ? "is-active" : ""}`}
              style={m.id === mode ? { color: m.color, borderColor: m.color, background: `${m.color}1a` } : undefined}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category selection tabs */}
      <div className="track-chips" role="tablist" aria-label="Category track">
        {TRACKS.map((t) => {
          const active = t.id === track;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => navigate(`track/${mode}/${t.id}`)}
              className={`chip ${active ? "is-active" : ""}`}
              style={active ? { color: t.color === "#e8eeff" ? "var(--cyan)" : t.color, borderColor: t.color === "#e8eeff" ? "var(--cyan)" : t.color, background: `${t.color}14` } : undefined}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="track-grid">
        {statuses.map((st) => {
          const plan = challengePlan(mode, track, st.number);
          const color = CATEGORY_META[plan.category].color;
          return (
            <motion.button
              key={st.number}
              type="button"
              animate={shake === st.number ? { x: [0, -8, 7, -5, 4, 0] } : {}}
              transition={{ duration: 0.4 }}
              onClick={() => {
                if (!st.unlocked) {
                  toast(LOCK_MSG, "error");
                  setShake(st.number);
                  window.setTimeout(() => setShake(null), 450);
                  return;
                }
                navigate(`play2/${mode}/${track}/${st.number}`);
              }}
              className={`level-card ${st.unlocked ? "" : "is-locked"} ${st.isCurrent ? "is-current" : ""} ${st.completed ? "border-emerald-500/45" : ""}`}
              style={{ ["--cat" as string]: color, ["--cat2" as string]: CATEGORY_META[plan.category].color2 }}
              aria-disabled={!st.unlocked}
              aria-label={st.unlocked ? `${meta.label} ${track} level ${st.number}: ${plan.name}` : `Level ${st.number} locked. ${LOCK_MSG}`}
            >
              <div className="flex items-start justify-between">
                <span className="level-icon">
                  {st.completed ? <Check size={20} strokeWidth={2.7} /> : st.unlocked ? <CategoryGlyph category={plan.category} /> : <Lock size={18} />}
                </span>
                <div className="flex flex-col items-end">
                  <span className="font-display text-2xl font-black text-[var(--text)]/80">{String(st.number).padStart(2, "0")}</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: meta.color }}>{meta.label}</span>
                </div>
              </div>
              <div className="mt-3 text-left">
                <div className="truncate font-semibold">{plan.name}</div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--muted)]">
                  <span style={{ color }}>{CATEGORY_META[plan.category].label}</span>
                  <span className="flex gap-0.5">
                    {Array.from({ length: 5 }, (_, d) => (
                      <span key={d} className="h-1.5 w-1.5 rounded-full" style={{ background: d < plan.difficulty ? color : "var(--track)" }} />
                    ))}
                  </span>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-xs">
                {st.completed ? (
                  <>
                    <Stars n={st.stars} size={13} />
                    <span className="font-semibold text-amber-400">{st.bestScore.toLocaleString()}</span>
                  </>
                ) : st.isCurrent ? (
                  <span className="font-semibold text-cyan-400">▶ Play</span>
                ) : st.unlocked ? (
                  <span className="font-semibold text-cyan-400">Unlocked</span>
                ) : (
                  <span className="flex items-center gap-1 text-[var(--muted)]"><Lock size={12} /> Locked</span>
                )}
                <span className="text-[var(--muted)]">{st.completed ? "Replay" : `Max ${plan.maxScore.toLocaleString()}`}</span>
              </div>
            </motion.button>
          );
        })}
      </div>

      <div className="flex justify-center pt-1">
        <button type="button" className="btn btn-ghost" onClick={() => setWindowSize((w) => w + 24)}>
          <InfinityIcon size={16} /> Generate next 24 levels
        </button>
      </div>
    </div>
  );
}

/* ============================ Gameplay State Machine Runner ============================ */

export function ChallengePlayScreen({ mode, track, number }: { mode: ModeId; track: TrackId; number: number }) {
  const { profile, settings, isUnlocked, startSession, commitAttempt, navigate, toast } = useStore();
  const autoTouch = useTouch();
  const touchPad = useMemo(
    () => settings.touchPad === "on" || (settings.touchPad === "auto" && autoTouch),
    [settings.touchPad, autoTouch],
  );

  const [arenaState, setArenaState] = useState<ArenaState>("LOADING_CHALLENGE");
  const arenaStateRef = useRef<ArenaState>("LOADING_CHALLENGE");
  const setMachineState = useCallback((next: ArenaState) => {
    arenaStateRef.current = next;
    setArenaState(next);
  }, []);

  const [built, setBuilt] = useState<BuiltChallenge | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [session, setSession] = useState<GameSession | null>(null);
  const [paused, setPaused] = useState(false);
  const [help, setHelp] = useState(false);
  const [quitPrompt, setQuitPrompt] = useState(false);
  const [replayCount, setReplayCount] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Immutable result snapshot — persists safely across gameplay component unmounts!
  const [resultSnapshot, setResultSnapshot] = useState<ResultSnapshot | null>(null);
  const resultSnapshotRef = useRef<ResultSnapshot | null>(null);
  const pendingOutcomeRef = useRef<GameFinish | null>(null);
  const startingRef = useRef(false);

  // Enforce sequential unlocking & generate deterministic challenge ONLY when loading/replaying.
  useEffect(() => {
    let alive = true;
    // Never clobber an active RESULTS screen from a stray effect!
    if (arenaStateRef.current === "RESULTS" && replayCount === 0) return;

    setMachineState("LOADING_CHALLENGE");
    setLoadError(null);
    setSaveError(null);
    setPaused(false);
    setHelp(false);
    setQuitPrompt(false);
    setSession(null);
    pendingOutcomeRef.current = null;

    if (!isUnlocked(mode, track, number)) {
      toast(LOCK_MSG, "error");
      navigate(`track/${mode}/${track}`);
      return;
    }

    buildChallenge(mode, track, number)
      .then((b) => {
        if (!alive) return;
        const issues = validateChallenge(b);
        if (issues.length > 0) {
          setLoadError(`Challenge failed validation: ${issues.join(", ")}`);
          setMachineState("SAVE_ERROR");
          return;
        }
        setBuilt(b);
        setResultSnapshot(null);
        resultSnapshotRef.current = null;
        setMachineState("INSTRUCTIONS");
      })
      .catch((e) => {
        if (!alive) return;
        setLoadError(e instanceof Error ? e.message : "Could not generate challenge.");
        setMachineState("SAVE_ERROR");
      });

    return () => {
      alive = false;
    };
    // Intentionally depend ONLY on level coordinates & replayCount — never on workspace/progress updates!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, track, number, replayCount]);

  const handleStartLevel = async () => {
    if (!built || !profile || startingRef.current) return;
    if (arenaStateRef.current !== "INSTRUCTIONS") return;
    startingRef.current = true;
    audioEngine.unlock();
    audioEngine.click();
    try {
      const ses = await startSession({
        mode,
        track,
        category: built.level.category,
        levelNumber: number,
        levelName: built.level.name,
      });
      setSession(ses);
      setPaused(false);
      setMachineState("PLAYING");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Unable to start level.", "error");
    } finally {
      startingRef.current = false;
    }
  };

  const persistCompletion = useCallback(
    async (f: GameFinish) => {
      if (!built || !session) return;
      setMachineState("SAVING_RESULT");
      setSaveError(null);
      try {
        // Also validate next level configuration is deterministically generatable before confirming unlock
        if (f.success) {
          const nextChallenge = await buildChallenge(mode, track, number + 1);
          const nextIssues = validateChallenge(nextChallenge);
          if (nextIssues.length > 0) {
            throw new Error(`Next level validation failed (${nextIssues.join(", ")})`);
          }
        }

        const snapshot = await commitAttempt({
          sessionId: session.sessionId,
          mode,
          track,
          category: built.level.category,
          levelId: `${mode}:${track}:${number}`,
          levelNumber: number,
          levelName: built.level.name,
          seed: built.seed,
          generatorVersion: built.generatorVersion,
          success: f.success,
          reason: f.reason ?? null,
          timeSeconds: f.timeSeconds,
          accuracy: f.accuracy,
          mistakes: f.mistakes,
          hintsUsed: f.hints,
          reactionMs: f.reactionMs ?? null,
          parSeconds: built.level.parSeconds,
          difficulty: built.level.difficulty,
          basePoints: built.level.basePoints,
          maxScore: built.level.maxScore,
          stats: f.stats,
        });

        // Store immutable snapshot and transition straight to RESULTS
        resultSnapshotRef.current = snapshot;
        setResultSnapshot(snapshot);
        setMachineState("RESULTS");

        snapshot.newAchievements.forEach((id) => {
          const a = getAchievement(id);
          if (a) toast(`Achievement unlocked: ${a.name}`, "achievement");
        });
      } catch (e) {
        setSaveError(e instanceof Error ? e.message : "Could not save result to local database.");
        setMachineState("SAVE_ERROR");
      }
    },
    [built, session, mode, track, number, commitAttempt, setMachineState, toast],
  );

  // Common completion handler called by ALL 4 game categories (Puzzle, Memory, Logic, Speed)
  const handleGameComplete = useCallback(
    (f: GameFinish) => {
      if (arenaStateRef.current !== "PLAYING") return; // Prevent duplicate completion submissions
      setMachineState("COMPLETING");
      setPaused(true);
      pendingOutcomeRef.current = f;
      void persistCompletion(f);
    },
    [persistCompletion, setMachineState],
  );

  const handleNextLevel = () => {
    const snap = resultSnapshot ?? resultSnapshotRef.current;
    if (!snap || !snap.success || !snap.nextLevelUnlocked) return;
    setMachineState("NEXT_LEVEL_LOADING");
    navigate(`play2/${mode}/${track}/${snap.nextLevelNumber}`);
  };

  const handleReplayLevel = () => {
    setResultSnapshot(null);
    resultSnapshotRef.current = null;
    pendingOutcomeRef.current = null;
    setMachineState("LOADING_CHALLENGE");
    setReplayCount((c) => c + 1);
  };

  const handleBackToLevels = () => {
    navigate(`track/${mode}/${track}`);
  };

  // Global pause shortcut during gameplay
  useEffect(() => {
    if (arenaState !== "PLAYING") return;
    const on = (e: KeyboardEvent) => {
      if (help || quitPrompt) return;
      if (e.key === "Escape" || e.key === "p" || e.key === "P") {
        e.preventDefault();
        setPaused((p) => { if (!p) audioEngine.pause(); return !p; });
      }
      if (e.key === "i" || e.key === "I") {
        setPaused(true);
        setHelp(true);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [arenaState, help, quitPrompt]);

  const meta = MODE_MAP[mode] ?? MODE_MAP.easy;
  const category = built?.level.category;
  const Game = category === "memory" ? MemoryGame : category === "logic" ? LogicGame : category === "speed" ? SpeedGame : PuzzleGame;

  if (arenaState === "LOADING_CHALLENGE" || arenaState === "NEXT_LEVEL_LOADING") {
    return (
      <div className="flex app-min-h-screen items-center justify-center">
        <Spinner size={28} label={arenaState === "NEXT_LEVEL_LOADING" ? "Preparing next level…" : "Generating challenge…"} />
      </div>
    );
  }

  if (arenaState === "SAVE_ERROR") {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <TriangleAlert size={42} className="mx-auto text-rose-400" />
        <h1 className="mt-3 font-display text-xl font-bold">{loadError ? "Challenge Unavailable" : "Could Not Save Result"}</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">{loadError ?? saveError ?? "An unexpected local storage error occurred."}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          {pendingOutcomeRef.current && (
            <button type="button" className="btn btn-primary" onClick={() => void persistCompletion(pendingOutcomeRef.current!)}>
              <RotateCcw size={16} /> Retry Save
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={handleReplayLevel}>Restart Level</button>
          <button type="button" className="btn btn-ghost" onClick={handleBackToLevels}>Back to Levels</button>
        </div>
      </div>
    );
  }

  // Dedicated RESULTS state — never unmounted or redirected by background updates
  if (arenaState === "RESULTS" && (resultSnapshot ?? resultSnapshotRef.current)) {
    const snap = (resultSnapshot ?? resultSnapshotRef.current)!;
    return (
      <div className={`theme-${snap.category} app-min-h-screen`}>
        <ResultsScreen
          snapshot={snap}
          themeVariant={settings.theme}
          onNextLevel={handleNextLevel}
          onReplayLevel={handleReplayLevel}
          onBackToLevels={handleBackToLevels}
        />
      </div>
    );
  }

  return (
    <div className={`theme-${category ?? "puzzle"} flex app-h-screen flex-col`}>
      <header className="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--surface)]/80 px-3 pb-2 pt-[max(8px,env(safe-area-inset-top))] backdrop-blur-xl">
        <button
          type="button"
          className="icon-btn"
          onClick={() => {
            if (arenaState === "PLAYING") { setPaused(true); setQuitPrompt(true); }
            else handleBackToLevels();
          }}
          aria-label="Back to level map"
        >
          <ArrowLeft size={18} />
        </button>
        <span className="hidden h-9 w-9 items-center justify-center rounded-xl text-white sm:flex" style={{ background: `linear-gradient(135deg, ${meta.color}, ${meta.color2})` }}>
          {category ? <CategoryGlyph category={category} /> : <Sparkles size={17} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] font-bold uppercase tracking-[0.18em]" style={{ color: meta.color }}>
            {meta.label} · {track === "mixed" ? "Mixed" : CATEGORY_META[track as keyof typeof CATEGORY_META]?.label ?? track} · Lv {number}
          </div>
          <div className="truncate font-display text-sm font-bold sm:text-base">{built?.level.name ?? `Level ${number}`}</div>
        </div>
        {arenaState === "PLAYING" && (
          <>
            <button type="button" className="icon-btn" onClick={() => { setPaused(true); setHelp(true); }} aria-label="Instructions" title="Instructions (I)"><BookOpen size={18} /></button>
            <button type="button" className="icon-btn" onClick={() => { audioEngine.pause(); setPaused(true); }} aria-label="Pause" title="Pause (P)"><Pause size={18} /></button>
          </>
        )}
      </header>

      <div className="relative min-h-0 flex-1">
        {arenaState === "INSTRUCTIONS" && built && (
          <div className="h-full overflow-y-auto">
            <div className="mx-auto max-w-4xl px-4 py-5">
              <div className="card mb-4 p-5" style={{ background: `linear-gradient(135deg, ${meta.color}22, transparent 60%), var(--surface)` }}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="rounded-full px-3 py-1 text-xs font-black uppercase tracking-widest" style={{ color: meta.color, background: `${meta.color}1a`, border: `1px solid ${meta.color}55` }}>{meta.label} mode</span>
                    <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-semibold text-[var(--muted)]">{CATEGORY_META[built.level.category].label} · Level {number}</span>
                    <span className="text-xs text-[var(--muted)]">Seed {built.seed} · v{built.generatorVersion}</span>
                  </div>
                  <span className="text-xs font-semibold text-cyan-300">Player: {profile?.displayName}</span>
                </div>
              </div>
              <Instructions level={built.level} />
              <div className="sticky bottom-0 mt-4 flex flex-col gap-2 border-t border-[var(--border)] bg-[var(--surface)]/95 p-4 backdrop-blur sm:flex-row sm:justify-end">
                <button type="button" className="btn btn-ghost" onClick={handleBackToLevels}>Back to Levels</button>
                <button type="button" className="btn btn-primary btn-lg" onClick={() => void handleStartLevel()} autoFocus>
                  <Play size={18} /> Start Level
                </button>
              </div>
            </div>
          </div>
        )}

        {(arenaState === "PLAYING" || arenaState === "COMPLETING" || arenaState === "SAVING_RESULT") && built && session && (
          <Game
            key={`${session.sessionId}-${replayCount}`}
            level={built.level}
            config={built.config}
            secret={built.secret}
            paused={paused || arenaState !== "PLAYING"}
            touchPad={touchPad}
            onFinish={handleGameComplete}
          />
        )}

        {paused && arenaState === "PLAYING" && !help && !quitPrompt && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[var(--bg)]/70 p-4 backdrop-blur-sm">
            <motion.div initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="card w-full max-w-sm p-6 text-center">
              <Pause size={36} className="mx-auto text-cyan-400" />
              <h2 className="mt-2 font-display text-2xl font-bold">Paused</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">Your current round progress is preserved.</p>
              <div className="mt-5 grid gap-2.5">
                <button type="button" className="btn btn-primary" onClick={() => setPaused(false)} autoFocus><Play size={16} /> Resume</button>
                <button type="button" className="btn btn-ghost" onClick={() => setHelp(true)}><BookOpen size={16} /> View Instructions</button>
                <button type="button" className="btn btn-ghost" onClick={handleReplayLevel}><RotateCcw size={16} /> Restart Level</button>
                <button type="button" className="btn btn-danger" onClick={() => setQuitPrompt(true)}>Quit to Levels</button>
              </div>
            </motion.div>
          </div>
        )}

        {(arenaState === "COMPLETING" || arenaState === "SAVING_RESULT") && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[var(--bg)]/75 p-4 backdrop-blur-sm">
            <div className="card w-full max-w-sm p-6 text-center">
              <Database size={36} className="mx-auto animate-pulse text-cyan-400" />
              <h2 className="mt-2 font-display text-lg font-bold">Saving Score &amp; Unlocking…</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">Recording attempt in local storage and updating progression.</p>
              <div className="mt-4"><Spinner /></div>
            </div>
          </div>
        )}
      </div>

      <Modal open={help} onClose={() => setHelp(false)} title="Instructions" wide>
        {built && <Instructions level={built.level} compact />}
        <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => { setHelp(false); setPaused(false); }}><Play size={16} /> Back to Game</button>
      </Modal>

      <Modal open={quitPrompt} onClose={() => setQuitPrompt(false)} title="Quit this level?">
        <p className="text-sm text-[var(--muted)]">This round will not be scored. Completed levels and best scores remain untouched.</p>
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button type="button" className="btn btn-ghost" onClick={() => setQuitPrompt(false)}>Keep Playing</button>
          <button type="button" className="btn btn-danger" onClick={handleBackToLevels}>Quit</button>
        </div>
      </Modal>
    </div>
  );
}

/* ============================ Dedicated Results & Scoreboard Screen ============================ */

function ResultsScreen({
  snapshot,
  themeVariant,
  onNextLevel,
  onReplayLevel,
  onBackToLevels,
}: {
  snapshot: ResultSnapshot;
  themeVariant: "dark" | "light";
  onNextLevel: () => void;
  onReplayLevel: () => void;
  onBackToLevels: () => void;
}) {
  const animatedScore = useCountUp(snapshot.finalScore, 900);
  const ok = snapshot.success;
  const meta = MODE_MAP[snapshot.mode] ?? MODE_MAP.easy;
  const catMeta = CATEGORY_META[snapshot.category];
  const [showBreakdown, setShowBreakdown] = useState(false);

  useEffect(() => {
    if (ok) audioEngine.win();
    else audioEngine.timeout();
  }, [ok]);

  const metric = (icon: React.ReactNode, label: string, value: React.ReactNode, tone?: string) => (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/75 p-3">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">{icon}{label}</div>
      <div className="mt-1 font-display text-base font-bold tabular-nums sm:text-lg" style={{ color: tone }}>{value}</div>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="card relative overflow-hidden p-5 text-center sm:p-7"
      >
        <div className={`pointer-events-none absolute -top-28 left-1/2 h-56 w-80 -translate-x-1/2 rounded-full blur-3xl ${ok ? "bg-emerald-500/25" : "bg-rose-500/20"}`} />
        <div className="relative">
          {/* IRVORA Branding & Player header */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
            <IrvoraLogo size={30} variant={themeVariant} />
            <span className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-xs font-semibold">
              Player: <b className="text-cyan-400">{snapshot.playerName}</b>
            </span>
          </div>

          {ok ? <CheckCircle2 size={50} className="mx-auto text-emerald-400" /> : <TriangleAlert size={50} className="mx-auto text-rose-400" />}

          <p className="mt-2 text-xs font-bold uppercase tracking-[0.22em]" style={{ color: ok ? "#22c55e" : "#f43f5e" }}>
            {meta.label} · {catMeta.label} · Level {snapshot.levelNumber}
          </p>
          <h1 className="mt-1 font-display text-2xl font-black sm:text-3xl">
            {ok ? "LEVEL COMPLETED!" : "LEVEL NOT COMPLETED"}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--muted)]">{snapshot.levelName}</p>

          {!ok && snapshot.reason && (
            <p className="mx-auto mt-3 max-w-md rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-sm text-rose-300">
              {snapshot.reason}
            </p>
          )}

          {ok && (
            <div className="mt-4 flex justify-center">
              <Stars n={snapshot.stars} size={38} animate />
            </div>
          )}

          <div className="mt-3 font-display text-5xl font-black tabular-nums text-amber-400 drop-shadow-[0_0_18px_rgba(255,159,28,.45)]">
            {animatedScore.toLocaleString()}
          </div>
          <div className="text-xs text-[var(--muted)]">
            of {snapshot.breakdown.max.toLocaleString()} possible · <b style={{ color: ok ? "#22d3ee" : undefined }}>{snapshot.rating}</b>
          </div>

          {snapshot.isNewPersonalBest && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-3.5 py-1 text-xs font-bold text-slate-950 shadow-lg">
              <Trophy size={13} /> NEW PERSONAL BEST!
            </div>
          )}

          <p className="mt-3 text-sm">{feedbackFor(snapshot.breakdown, snapshot.category)}</p>

          {ok && snapshot.nextLevelUnlocked && (
            <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-4 py-1.5 text-xs font-bold text-emerald-300">
              <CheckCircle2 size={14} /> Next Level Unlocked: {meta.label} Level {snapshot.nextLevelNumber}!
            </div>
          )}

          {/* Complete Scoreboard Grid */}
          <div className="mt-5 grid grid-cols-2 gap-2 text-left sm:grid-cols-4">
            {metric(<Trophy size={12} />, "Best Score", snapshot.bestScore.toLocaleString(), "#ff9f1c")}
            {metric(<Award size={12} />, "Previous Best", snapshot.previousBestScore.toLocaleString(), "#8c98c6")}
            {metric(<Target size={12} />, "Accuracy", `${snapshot.accuracy}%`, snapshot.accuracy >= 90 ? "#22c55e" : undefined)}
            {metric(<Clock size={12} />, "Time Taken", `${snapshot.timeTaken}s`)}
            {metric(<TriangleAlert size={12} />, "Mistakes", snapshot.mistakes, snapshot.mistakes ? "#f43f5e" : undefined)}
            {metric(<Star size={12} />, "Hints Used", snapshot.hintsUsed)}
            {metric(<Repeat size={12} />, "Attempt #", snapshot.attemptNumber)}
            {metric(<Crown size={12} />, "Player Total", snapshot.totalPlayerScore.toLocaleString(), "#22d3ee")}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-xs text-[var(--muted)]">
            <span className="rounded-full border border-[var(--border)] px-2.5 py-1">
              Total Completed Levels: <b className="text-[var(--text)]">{snapshot.totalCompletedLevels}</b>
            </span>
            {snapshot.stats.map((s) => (
              <span key={s.label} className="rounded-full border border-[var(--border)] px-2.5 py-1">
                {s.label}: <b className="text-[var(--text)]">{s.value}</b>
              </span>
            ))}
          </div>

          {snapshot.newAchievements.length > 0 && (
            <div className="mt-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-400">Achievements Unlocked</p>
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                {snapshot.newAchievements.map((id) => {
                  const a = getAchievement(id);
                  return a ? (
                    <span key={id} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-1 text-xs font-bold text-slate-950">
                      <Trophy size={13} /> {a.name}
                    </span>
                  ) : null;
                })}
              </div>
            </div>
          )}

          {/* Expandable Breakdown */}
          <div className="mt-4">
            <button type="button" className="text-xs font-semibold text-cyan-400 hover:underline" onClick={() => setShowBreakdown((s) => !s)}>
              {showBreakdown ? "Hide score formula breakdown ▲" : "View score formula breakdown ▼"}
            </button>
            {showBreakdown && (
              <div className="mt-2.5 space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-3.5 text-left text-xs">
                <div className="flex justify-between"><span className="text-[var(--muted)]">Base completion points</span><span className="font-bold">+{snapshot.breakdown.base}</span></div>
                <div className="flex justify-between"><span className="text-[var(--muted)]">Accuracy bonus</span><span className="font-bold text-cyan-400">+{snapshot.breakdown.accuracyBonus}</span></div>
                <div className="flex justify-between"><span className="text-[var(--muted)]">Time bonus</span><span className="font-bold text-emerald-400">+{snapshot.breakdown.timeBonus}</span></div>
                <div className="flex justify-between"><span className="text-[var(--muted)]">Difficulty bonus</span><span className="font-bold text-violet-400">+{snapshot.breakdown.difficultyBonus}</span></div>
                <div className="flex justify-between"><span className="text-[var(--muted)]">Perfect-run bonus</span><span className="font-bold text-amber-400">+{snapshot.breakdown.achievementBonus}</span></div>
                <div className="flex justify-between"><span className="text-[var(--muted)]">Mistake penalty</span><span className="font-bold text-rose-400">-{snapshot.breakdown.mistakePenalty}</span></div>
                <div className="flex justify-between"><span className="text-[var(--muted)]">Hint penalty</span><span className="font-bold text-rose-400">-{snapshot.breakdown.hintPenalty}</span></div>
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-emerald-400">
            <Database size={13} /> Saved locally to {snapshot.playerName}&apos;s independent profile
          </div>

          {/* Primary Action Buttons */}
          <div className={`mt-5 grid gap-2.5 ${ok && snapshot.nextLevelUnlocked ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
            {ok && snapshot.nextLevelUnlocked && (
              <button type="button" className="btn btn-success" onClick={onNextLevel} autoFocus>
                NEXT LEVEL <ChevronRight size={16} />
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={onReplayLevel}>
              <RotateCcw size={16} /> REPLAY LEVEL
            </button>
            <button type="button" className="btn btn-ghost" onClick={onBackToLevels}>
              <ArrowLeft size={16} /> BACK TO LEVELS
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
