/* ============================================================
   IRVORA · Reusable Category Instruction Panel
   Displays Objective, Rules, Controls (Keyboard, Mouse, Touch),
   Time Limit, Scoring Criteria, Completion Requirements & Tips.
   ============================================================ */

import { BookOpen, ClipboardList, Clock, Hand, Keyboard, ListChecks, Mouse, Sparkles, Target, Timer, Trophy, Zap } from "lucide-react";
import { CATEGORY_META, SCORE_RULES, type LevelDef } from "../lib/levels";

export function Instructions({ level, compact = false }: { level: LevelDef; compact?: boolean }) {
  const m = CATEGORY_META[level.category];
  const Section = ({ icon, title, items }: { icon: React.ReactNode; title: string; items: string[] }) => (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-bold" style={{ color: m.color }}>{icon} {title}</h3>
      <ul className="space-y-1.5 text-sm leading-relaxed text-[var(--text)]/90">
        {items.map((t) => <li key={t} className="flex gap-2"><span style={{ color: m.color }}>›</span><span>{t}</span></li>)}
      </ul>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border p-4" style={{ borderColor: `${m.color}44`, background: `linear-gradient(135deg, ${m.color}1c, transparent)` }}>
        <h3 className="flex items-center gap-2 text-sm font-bold" style={{ color: m.color }}><Target size={16} /> Objective</h3>
        <p className="mt-1 text-[15px]">{level.objective}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="info-pill"><Timer size={13} /> {level.timeLimit ? `${level.timeLimit}s limit` : "No time limit"}</div>
          <div className="info-pill"><Trophy size={13} /> Max {level.maxScore.toLocaleString()}</div>
          <div className="info-pill"><Zap size={13} /> Difficulty {level.difficulty}/5</div>
          <div className="info-pill"><Clock size={13} /> Par {level.category === "speed" ? `${Math.round(level.parSeconds * 1000)}ms avg` : `${level.parSeconds}s`}</div>
        </div>
      </div>

      <div className={`grid gap-3 ${compact ? "" : "md:grid-cols-2"}`}>
        <Section icon={<BookOpen size={15} />} title="How to play" items={m.howTo} />
        <Section icon={<ListChecks size={15} />} title="Rules" items={[...m.rules, m.hints]} />
        <Section icon={<Keyboard size={15} />} title="Keyboard controls" items={m.keyboard} />
        <Section icon={<Mouse size={15} />} title="Mouse controls" items={m.mouse} />
        <Section icon={<Hand size={15} />} title="Touch controls" items={m.touch} />
        <Section icon={<Sparkles size={15} />} title="Tips" items={m.tips} />
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4 text-sm">
        <h3 className="mb-2 flex items-center gap-2 font-bold text-amber-400"><ClipboardList size={15} /> Scoring & completion</h3>
        <p><b>Completion requirement:</b> {level.completion}</p>
        <p className="mt-1.5 text-[var(--muted)]">
          Score = Base {level.basePoints} + Accuracy (up to {SCORE_RULES.accuracyMax}) + Time bonus (up to {SCORE_RULES.timeMax}{level.category === "speed" ? ", from average reaction" : ""}) + Difficulty {SCORE_RULES.perDifficulty * level.difficulty} + Perfect-run bonus {SCORE_RULES.perfectBonus} − {SCORE_RULES.mistakeCost}/mistake (max {SCORE_RULES.mistakeCap}) − {SCORE_RULES.hintCost}/hint.
          ★★★ ≥ {Math.round(SCORE_RULES.threeStarPct * level.maxScore)} · ★★ ≥ {Math.round(SCORE_RULES.twoStarPct * level.maxScore)} · ★ any completion. Scores and unlocks are saved locally in your profile.
        </p>
      </div>
    </div>
  );
}
