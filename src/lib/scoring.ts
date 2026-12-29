/* ============================================================
   IRVORA · scoring formula
   Calculates transparent, performance-based scores locally across
   Easy, Medium, Difficult and all four game categories.
   ============================================================ */

import { SCORE_RULES, type Category, type LevelDef } from "./levels";

export interface ScoreInput {
  success: boolean;
  timeSeconds: number;
  accuracy: number;
  mistakes: number;
  hints: number;
  reactionMs?: number | null;
}

export interface ScoreBreakdown {
  base: number;
  accuracyBonus: number;
  timeBonus: number;
  difficultyBonus: number;
  achievementBonus: number;
  mistakePenalty: number;
  hintPenalty: number;
  total: number;
  max: number;
  stars: number;
  rating: string;
  perfect: boolean;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
// Postgres numeric round() is exact and rounds half away from zero. Normalise float noise first
// (inputs have bounded precision, so exact halves are never within 1e-9 of a non-half value).
const pgRound = (v: number) => {
  const x = +v.toFixed(9);
  return x < 0 ? -Math.round(-x) : Math.round(x);
};
const round2 = (v: number) => pgRound(v * 100) / 100;
const round1 = (v: number) => pgRound(v * 10) / 10;

export function computeScore(level: Pick<LevelDef, "category" | "parSeconds" | "difficulty" | "basePoints" | "maxScore">, m: ScoreInput): ScoreBreakdown {
  const R = SCORE_RULES;
  const acc = round1(clamp(m.accuracy, 0, 100));
  const tm = level.category === "speed" ? clamp(pgRound(m.reactionMs ?? 5000) / 1000, 0.15, 5) : round2(Math.max(0, m.timeSeconds));
  const timeBonus = pgRound(clamp((R.timeMax * (1.5 * level.parSeconds - tm)) / level.parSeconds, 0, R.timeMax));
  const accuracyBonus = pgRound((R.accuracyMax * acc) / 100);
  const difficultyBonus = R.perDifficulty * level.difficulty;
  const perfect = acc >= 100 && m.mistakes === 0 && m.hints === 0;
  const achievementBonus = perfect ? R.perfectBonus : 0;
  const mistakePenalty = Math.min(m.mistakes * R.mistakeCost, R.mistakeCap);
  const hintPenalty = m.hints * R.hintCost;
  const floor = pgRound(level.basePoints * R.floorPct);

  if (!m.success) {
    return {
      base: 0, accuracyBonus: 0, timeBonus: 0, difficultyBonus: 0, achievementBonus: 0, mistakePenalty: 0, hintPenalty: 0,
      total: 0, max: level.maxScore, stars: 0, rating: "Incomplete", perfect: false,
    };
  }
  const total = clamp(
    level.basePoints + accuracyBonus + timeBonus + difficultyBonus + achievementBonus - mistakePenalty - hintPenalty,
    floor,
    level.maxScore,
  );
  const stars = total >= R.threeStarPct * level.maxScore ? 3 : total >= R.twoStarPct * level.maxScore ? 2 : 1;
  const rating = stars === 3 && perfect ? "Legendary" : stars === 3 ? "Excellent" : stars === 2 ? "Great" : "Good";
  return {
    base: level.basePoints, accuracyBonus, timeBonus, difficultyBonus, achievementBonus, mistakePenalty, hintPenalty,
    total, max: level.maxScore, stars, rating, perfect,
  };
}

export function feedbackFor(b: ScoreBreakdown, category: Category): string {
  if (!b.stars) return "Not quite — review the instructions and try again.";
  const tips: string[] = [];
  if (b.mistakePenalty > 0) tips.push("fewer mistakes");
  if (b.hintPenalty > 0) tips.push("no hints");
  if (b.timeBonus < 200) tips.push(category === "speed" ? "faster reactions" : "a quicker finish");
  if (b.accuracyBonus < 280) tips.push("higher accuracy");
  if (b.stars === 3) return b.perfect ? "Flawless. A perfect, legendary run!" : "Excellent performance — three stars!";
  return `Good work! For more stars aim for ${tips.slice(0, 2).join(" and ") || "a cleaner run"}.`;
}
