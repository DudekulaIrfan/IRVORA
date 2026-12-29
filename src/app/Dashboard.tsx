/* ============================================================
   IRVORA · Player Dashboard
   Strictly isolated to the currently active local player profile.
   Includes prominent Switch Player, Continue Playing, Easy/Medium/Difficult
   mode cards, Practice Arena, stats, recent activity, and achievements.
   ============================================================ */

import { motion } from "framer-motion";
import {
  Award, BarChart3, ChevronRight, Clock, Flame, Gamepad2, History, Infinity as InfinityIcon,
  LayoutGrid, Play, Star, Target, Trophy, Unlock, Users,
} from "lucide-react";
import { ACHIEVEMENTS, CATEGORY_META, LEVELS, TIERS } from "../lib/levels";
import { MODES, MODE_MAP, challengePlan } from "../lib/challenges";
import { AchievementIcon, Avatar, CATEGORY_ICON, CategoryBadge, ProgressRing, Stars, StorageBadge, fmtDateTime } from "./ui";
import { useStore } from "./store";

export const LOCK_MSG = "Complete the previous level to unlock this challenge.";

function StatTile({ icon, label, value, accent, sub }: { icon: React.ReactNode; label: string; value: React.ReactNode; accent: string; sub?: string }) {
  return (
    <div className="card card-hover p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-xl" style={{ background: `${accent}1f`, color: accent }}>{icon}</span>
      </div>
      <div className="mt-2 font-display text-2xl font-bold tabular-nums">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-[var(--muted)]">{sub}</div>}
    </div>
  );
}

export function Dashboard() {
  const {
    profile, statistics, continueTarget, modeOverview, navigate, history, achievements,
    bestScores, storageHealth, switchToPlayerPrompt, knownProfiles,
  } = useStore();

  if (!profile) return null;

  const next = challengePlan(continueTarget.mode, continueTarget.track, continueTarget.number);
  const modeMeta = MODE_MAP[continueTarget.mode];
  const nm = CATEGORY_META[next.category];
  const NI = CATEGORY_ICON[next.category];
  const recent = history.slice(0, 6);
  const earnedSet = new Set(achievements.map((a) => a.achievementId));

  const totalCompleted = statistics?.totalCompletedLevels ?? 0;
  const totalScore = statistics?.totalScore ?? 0;
  const bestSingle = statistics?.bestSingleScore ?? 0;
  const totalAttempts = statistics?.totalAttempts ?? 0;
  const totalStars = statistics?.totalStars ?? 0;
  const achCount = earnedSet.size;
  const pct = Math.min(100, Math.round((100 * totalCompleted) / Math.max(20, totalCompleted)));

  return (
    <div className="space-y-6">
      {/* Active Player Welcome + Switch Player */}
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-violet-600/25 blur-3xl" />
        <div className="relative flex flex-wrap items-center gap-4">
          <Avatar value={profile.avatarId} name={profile.displayName} size={64} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-400">Active Player</p>
            <h1 className="truncate font-display text-2xl font-bold sm:text-3xl">{profile.displayName}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StorageBadge engine={storageHealth?.engine ?? "indexeddb"} />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void switchToPlayerPrompt()}
              >
                <Users size={14} /> Switch Player {knownProfiles.length > 1 ? `(${knownProfiles.length})` : ""}
              </button>
            </div>
          </div>
          <ProgressRing pct={pct} size={92}>
            <span className="font-display text-xl font-bold">{totalCompleted}</span>
            <span className="text-[10px] uppercase tracking-wider text-[var(--muted)]">cleared</span>
          </ProgressRing>
        </div>
      </motion.section>

      {/* Continue Playing */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        className="relative overflow-hidden rounded-[22px] border p-5 sm:p-6"
        style={{ borderColor: `${nm.color}55`, background: `linear-gradient(135deg, ${nm.color}26, ${nm.color2}14 55%, transparent), var(--surface)` }}
      >
        <div className="flex flex-wrap items-center gap-5">
          <span className="flex h-16 w-16 flex-none items-center justify-center rounded-2xl text-white shadow-lg" style={{ background: `linear-gradient(135deg, ${nm.color}, ${nm.color2})` }}>
            <NI size={30} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.2em]" style={{ color: nm.color }}>
              Continue playing · {modeMeta.label} mode
            </p>
            <h2 className="mt-1 font-display text-xl font-bold sm:text-2xl">Level {next.number} · {next.name}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
              <CategoryBadge category={next.category} />
              <span className="font-semibold" style={{ color: modeMeta.color }}>{modeMeta.label}</span>
              <span>· {continueTarget.track === "mixed" ? "Mixed track" : CATEGORY_META[next.category].label}</span>
              <span>· Max {next.maxScore.toLocaleString()}</span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-lg w-full sm:w-auto"
            onClick={() => navigate(`play2/${continueTarget.mode}/${continueTarget.track}/${continueTarget.number}`)}
          >
            <Play size={18} /> Continue
          </button>
        </div>
      </motion.section>

      {/* Easy / Medium / Difficult quick switcher */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {MODES.map((m) => {
          const o = modeOverview.find((x) => x.mode === m.id);
          const curLv = Math.max(Number(o?.currentMixed ?? 1), Number(o?.completedMixed ?? 0) + 1);
          const done = Number(o?.completedAll ?? 0);
          const sc = Number(o?.totalScore ?? 0);
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => navigate(`track/${m.id}/mixed`)}
              className="card card-hover flex items-center justify-between gap-3 p-4 text-left"
              style={{ borderColor: `${m.color}44` }}
            >
              <div className="min-w-0">
                <div className="font-display text-sm font-black tracking-wider" style={{ color: m.color }}>{m.label}</div>
                <div className="mt-0.5 text-xs text-[var(--muted)]">{done} done · Current Lv {curLv}</div>
              </div>
              <div className="text-right">
                <div className="font-display text-sm font-bold text-amber-400">{sc.toLocaleString()}</div>
                <div className="text-[10px] uppercase text-[var(--muted)]">Score</div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Practice arena (Endless Overdrive) */}
      <button type="button" onClick={() => navigate("practice")} className="card card-hover flex w-full items-center gap-4 p-4 text-left">
        <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400 to-violet-600 text-white">
          <InfinityIcon size={24} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Practice Arena · Endless Overdrive</span>
          <span className="block text-sm text-[var(--muted)]">
            Escalating timed Puzzle waves · Best run for {profile.displayName}: {(profile.endlessBest ?? 0).toLocaleString()}
          </span>
        </span>
        <ChevronRight size={18} className="text-[var(--muted)]" />
      </button>

      {/* Player Stats */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile icon={<Trophy size={16} />} label="Total score" value={totalScore.toLocaleString()} accent="#ff9f1c" sub="Sum of best scores" />
        <StatTile icon={<Target size={16} />} label="Levels done" value={totalCompleted} accent="#22c55e" sub="Across all modes" />
        <StatTile icon={<Unlock size={16} />} label="Current level" value={`${modeMeta.label[0]}·${continueTarget.number}`} accent="#22d3ee" sub={next.name} />
        <StatTile icon={<Flame size={16} />} label="Best score" value={bestSingle.toLocaleString()} accent="#f43f5e" />
        <StatTile icon={<Gamepad2 size={16} />} label="Attempts" value={totalAttempts} accent="#3b82f6" />
        <StatTile icon={<Star size={16} />} label="Total stars" value={totalStars} accent="#eab308" sub="Up to 3 per level" />
        <StatTile icon={<Award size={16} />} label="Achievements" value={`${achCount}/${ACHIEVEMENTS.length}`} accent="#a855f7" />
        <StatTile icon={<BarChart3 size={16} />} label="Accuracy wins" value={statistics?.totalWins ?? 0} accent="#8b5cf6" />
      </section>

      {/* Quick navigation */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { id: "levels", l: "All Modes", i: <LayoutGrid size={18} />, c: "#22d3ee" },
          { id: "scores", l: "My Scores", i: <BarChart3 size={18} />, c: "#3b82f6" },
          { id: "achievements", l: "Achievements", i: <Award size={18} />, c: "#ff9f1c" },
          { id: "leaderboard", l: "Leaderboard", i: <Trophy size={18} />, c: "#a855f7" },
        ].map((q) => (
          <button key={q.id} type="button" onClick={() => navigate(q.id)} className="card card-hover flex items-center gap-3 p-3.5 text-left">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: `${q.c}1f`, color: q.c }}>{q.i}</span>
            <span className="flex-1 text-sm font-semibold">{q.l}</span>
            <ChevronRight size={16} className="text-[var(--muted)]" />
          </button>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* Recent activity */}
        <section className="card p-5">
          <h3 className="mb-3 flex items-center gap-2 font-semibold"><History size={17} className="text-cyan-400" /> Recent activity</h3>
          {recent.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--muted)]">No games yet for {profile.displayName} — start Level 1!</p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {recent.map((h) => {
                const I = CATEGORY_ICON[h.category];
                const mColor = MODE_MAP[h.mode].color;
                return (
                  <li key={h.historyId} className="flex items-center gap-3 py-2.5">
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl" style={{ background: `${CATEGORY_META[h.category].color}1f`, color: CATEGORY_META[h.category].color }}>
                      <I size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">
                        <span className="mr-1.5 text-[10px] font-black uppercase" style={{ color: mColor }}>{MODE_MAP[h.mode].label}</span>
                        L{h.levelNumber} · {h.levelName}
                      </div>
                      <div className="flex items-center gap-1 text-xs text-[var(--muted)]"><Clock size={11} /> {fmtDateTime(h.timestamp)}</div>
                    </div>
                    {h.success ? (
                      <div className="text-right"><div className="font-display text-sm font-bold text-amber-400">{h.score.toLocaleString()}</div><Stars n={h.stars} size={11} /></div>
                    ) : (
                      <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-400">Failed</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Achievements + Medium progression preview */}
        <section className="space-y-6">
          <div className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-semibold"><Award size={17} className="text-amber-400" /> Achievements</h3>
              <button type="button" className="text-xs font-semibold text-cyan-400" onClick={() => navigate("achievements")}>View all</button>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {ACHIEVEMENTS.slice(0, 12).map((a) => {
                const got = earnedSet.has(a.id);
                return (
                  <span
                    key={a.id}
                    title={`${a.name}${got ? " — earned" : ""}`}
                    className={`flex aspect-square items-center justify-center rounded-xl ${got ? "bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_0_14px_rgba(255,159,28,.4)]" : "bg-[var(--surface-2)] text-[var(--track-strong)]"}`}
                  >
                    <AchievementIcon icon={a.icon} size={17} />
                  </span>
                );
              })}
            </div>
          </div>

          <div className="card p-5">
            <h3 className="mb-3 font-semibold">Category mastery</h3>
            <div className="space-y-3">
              {TIERS.map((t, i) => {
                const lv = LEVELS.filter((l) => l.tier === i + 1);
                const done = lv.filter((l) => bestScores.some((b) => b.mode === "medium" && b.track === "mixed" && b.levelNumber === l.number && b.completions > 0)).length;
                return (
                  <div key={t.name}>
                    <div className="flex justify-between text-xs"><span className="font-semibold">{i + 1}. {t.name}</span><span className="text-[var(--muted)]">{done}/{lv.length}</span></div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--track)]"><div className="h-full rounded-full" style={{ width: `${(done / lv.length) * 100}%`, background: t.accent }} /></div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
