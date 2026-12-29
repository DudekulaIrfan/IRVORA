/* ============================================================
   IRVORA · Unlimited Dynamic Level Engine
   Three difficulty modes (easy / medium / hard) × five tracks
   (mixed + the four reusable category templates) × infinite,
   deterministic level numbers. Same (mode, track, number) always
   rebuilds the identical, verified solvable challenge and checksum.
   ============================================================ */

import { evaluateBoard, type Board, type PairDef } from "../game/core";
import {
  buildLevel,
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  GENERATOR_VERSION,
  levelPlan as buildLevelPlanSync,
  type BuiltLevel,
  type Category,
  type LevelDef,
} from "./generators";

export type { Category, LevelDef } from "./generators";

export type ModeId = "easy" | "medium" | "hard";
export type TrackId = "mixed" | Category;

export interface ModeMeta {
  id: ModeId;
  label: string;
  tagline: string;
  color: string;
  color2: string;
  scoreMult: number;
  blurb: string;
}

export const MODES: ModeMeta[] = [
  { id: "easy", label: "EASY", tagline: "Beginner friendly", color: "#22c55e", color2: "#22d3ee", scoreMult: 1, blurb: "Smaller boards, simpler patterns, extra hints and generous timers." },
  { id: "medium", label: "MEDIUM", tagline: "Balanced challenge", color: "#3b82f6", color2: "#8b5cf6", scoreMult: 1.5, blurb: "The balanced IRVORA curve — multi-step logic, deeper grids and moderate limits." },
  { id: "hard", label: "DIFFICULT", tagline: "Expert only", color: "#f43f5e", color2: "#ff9f1c", scoreMult: 2.25, blurb: "Complex grids, deep reasoning, decoys, fewer hints and highest scores." },
];

export const MODE_MAP: Record<ModeId, ModeMeta> = Object.fromEntries(MODES.map((m) => [m.id, m])) as Record<ModeId, ModeMeta>;

export const TRACKS: { id: TrackId; label: string; color: string }[] = [
  { id: "mixed", label: "Mixed", color: "#e8eeff" },
  ...CATEGORY_ORDER.map((c) => ({
    id: c as TrackId,
    label: CATEGORY_LABEL[c],
    color: c === "puzzle" ? "#22d3ee" : c === "memory" ? "#a855f7" : c === "logic" ? "#3b82f6" : "#ff9f1c",
  })),
];

export interface ChallengePlan extends LevelDef {
  mode: ModeId;
  track: TrackId;
  trackNumber: number;
}

export interface BuiltChallenge extends BuiltLevel {
  mode: ModeId;
  track: TrackId;
  trackNumber: number;
  /** Arguments for the ensure_generated_level() RPC. */
  payload: Record<string, unknown>;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const r2 = (x: number) => Math.round(x * 100) / 100;

export const challengeSeed = (mode: ModeId, track: TrackId, n: number, v: number = GENERATOR_VERSION) => {
  let h = 0x811c9dc5;
  const s = `irvora:v${v}:${mode}:${track}:${n}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

/** Tier label inside unlimited progression (1..10, 11..25, 26..50, 51+). */
function bracketLabel(mode: ModeId, n: number): string {
  const prefix = MODE_MAP[mode].label;
  if (n <= 10) return `${prefix} · Stage I (1–10)`;
  if (n <= 25) return `${prefix} · Stage II (11–25)`;
  if (n <= 50) return `${prefix} · Stage III (26–50)`;
  return `${prefix} · Endless ${n}`;
}

/** Smoothly scales difficulty depth for unlimited progression brackets (1–10, 11–25, 26–50, 51+). */
function scaledDifficulty(mode: ModeId, categoryDepth: number): 1 | 2 | 3 | 4 | 5 {
  if (mode === "easy") {
    if (categoryDepth <= 5) return 1;
    if (categoryDepth <= 15) return 2;
    if (categoryDepth <= 35) return 3;
    return 4;
  }
  if (mode === "medium") {
    if (categoryDepth <= 2) return 1;
    if (categoryDepth <= 8) return 2;
    if (categoryDepth <= 20) return 3;
    if (categoryDepth <= 40) return 4;
    return 5;
  }
  // hard / difficult
  if (categoryDepth <= 4) return 3;
  if (categoryDepth <= 16) return 4;
  return 5;
}

/** Exact max achievable score under SQL compute_score() + TypeScript computeScore(). */
function modeScoring(mode: ModeId, difficulty: 1 | 2 | 3 | 4 | 5): { basePoints: number; maxScore: number } {
  const basePoints =
    mode === "easy"
      ? 250 + 80 * difficulty
      : mode === "medium"
        ? 300 + 100 * difficulty
        : 700 + 250 * difficulty;
  // Maximum achievable bonuses in compute_score(): accuracy(300) + time(300) + difficulty(100*d) + perfect(150)
  const maxScore = basePoints + 300 + 300 + 100 * difficulty + 150;
  return { basePoints, maxScore };
}

/** The deterministic plan for any mode/track/number — never repeats an identical board. */
export function challengePlan(mode: ModeId, track: TrackId, n: number): ChallengePlan {
  const category: Category = track === "mixed" ? CATEGORY_ORDER[(n - 1) % 4] : track;
  const depth = track === "mixed" ? Math.floor((n - 1) / 4) + 1 : n;

  // Preserve the canonical Medium / Mixed #1..20 launch campaign byte-for-byte.
  if (mode === "medium" && track === "mixed" && n <= 20) {
    const base = buildLevelPlanSync(n);
    return { ...base, number: n, mode, track, trackNumber: n };
  }

  // Smooth category depth curve: category tracks advance gradually so Lv 1..10 stay approachable.
  const effDepth = track === "mixed" ? depth : 1 + Math.floor((depth - 1) * 0.45);
  const difficulty = scaledDifficulty(mode, depth);
  const { basePoints, maxScore } = modeScoring(mode, difficulty);

  const params: Record<string, number> = {};
  let parSeconds = 30;
  let minSeconds = 2;
  let timeLimit = 0;

  if (category === "puzzle") {
    const size =
      mode === "easy"
        ? clamp(3 + Math.floor((effDepth - 1) / 2), 3, 7)
        : mode === "medium"
          ? clamp(4 + Math.floor((effDepth - 1) / 2), 4, 8)
          : clamp(5 + Math.floor((effDepth - 1) / 2), 5, 9);
    const pairs =
      mode === "easy"
        ? clamp(2 + Math.floor((effDepth - 1) / 2), 2, 6)
        : mode === "medium"
          ? clamp(3 + Math.floor((effDepth - 1) / 2), 3, 7)
          : clamp(4 + Math.floor((effDepth - 1) / 2), 4, 8);
    const rocks =
      mode === "easy"
        ? clamp(Math.floor((effDepth - 1) / 2), 0, 4)
        : mode === "medium"
          ? clamp(Math.floor(effDepth / 2), 0, 7)
          : clamp(1 + Math.floor(effDepth / 2), 1, 10);

    params.size = size;
    params.pairs = Math.min(pairs, Math.floor((size * size - rocks) / 2));
    params.rocks = rocks;
    parSeconds = r2(
      (16 + size * 3 + params.pairs * 2) * (mode === "easy" ? 1.25 : mode === "hard" ? 0.9 : 1),
    );
    minSeconds = r2(Math.max(0.8, 0.5 + size * size * 0.03));
  } else if (category === "memory") {
    let cols =
      mode === "easy"
        ? clamp(3 + Math.floor((effDepth - 1) / 3), 3, 6)
        : mode === "medium"
          ? clamp(4 + Math.floor((effDepth - 1) / 2), 4, 6)
          : clamp(4 + Math.floor(effDepth / 2), 4, 7);
    let rows =
      mode === "easy"
        ? clamp(2 + Math.floor(effDepth / 3), 2, 5)
        : mode === "medium"
          ? clamp(3 + Math.floor((effDepth - 1) / 3), 3, 6)
          : clamp(4 + Math.floor((effDepth - 1) / 2), 4, 6);
    if ((cols * rows) % 2 !== 0) rows = clamp(rows + 1, 2, 6);
    const pairs = (cols * rows) / 2;
    const peeks = mode === "easy" ? clamp(3 - Math.floor(effDepth / 6), 1, 3) : mode === "medium" ? clamp(2 - Math.floor(effDepth / 5), 1, 2) : clamp(1 - Math.floor(effDepth / 8), 0, 1);
    const previewMs =
      mode === "easy"
        ? Math.max(1500, 2200 - effDepth * 30)
        : mode === "medium"
          ? Math.max(1200, 1800 - effDepth * 35)
          : Math.max(850, 1450 - effDepth * 35);
    timeLimit = Math.round(
      pairs * (mode === "easy" ? 14 : mode === "medium" ? 10 : 8) + (mode === "easy" ? 20 : 12),
    );
    params.cols = cols;
    params.rows = rows;
    params.pairs = pairs;
    params.peeks = peeks;
    params.previewMs = previewMs;
    params.timeLimit = timeLimit;
    parSeconds = Math.round(pairs * (mode === "easy" ? 4.2 : mode === "medium" ? 3.2 : 2.6));
    minSeconds = r2(Math.max(1.2, pairs * 0.45));
  } else if (category === "logic") {
    const questions =
      mode === "easy"
        ? clamp(4 + Math.floor((effDepth - 1) / 2), 4, 10)
        : mode === "medium"
          ? clamp(6 + Math.floor((effDepth - 1) / 2), 6, 12)
          : clamp(8 + Math.floor((effDepth - 1) / 2), 8, 15);
    const passPct =
      mode === "easy"
        ? clamp(50 + Math.floor(effDepth * 2), 50, 70)
        : mode === "medium"
          ? clamp(60 + Math.floor(effDepth * 2), 60, 80)
          : clamp(70 + Math.floor(effDepth * 1.5), 70, 90);
    const fiftyFifty = mode === "easy" ? 3 : mode === "medium" ? 2 : 1;
    timeLimit = Math.round(
      questions * (mode === "easy" ? 25 : mode === "medium" ? 18 : 14),
    );
    params.questions = questions;
    params.passPct = passPct;
    params.fiftyFifty = fiftyFifty;
    params.timeLimit = timeLimit;
    parSeconds = r2(questions * (mode === "easy" ? 8.5 : mode === "medium" ? 6.8 : 5.6));
    minSeconds = r2(Math.max(2.0, questions * 0.75));
  } else {
    // speed
    const grid = mode === "easy" ? (effDepth > 10 ? 4 : 3) : mode === "medium" ? (effDepth > 4 ? 4 : 3) : 4;
    const targets =
      mode === "easy"
        ? clamp(8 + effDepth, 8, 26)
        : mode === "medium"
          ? clamp(12 + effDepth * 2, 12, 34)
          : clamp(16 + effDepth * 2, 16, 42);
    const windowMs =
      mode === "easy"
        ? Math.max(950, 1750 - effDepth * 45)
        : mode === "medium"
          ? Math.max(700, 1450 - effDepth * 45)
          : Math.max(520, 1100 - effDepth * 38);
    const intervalMs =
      mode === "easy"
        ? Math.max(700, 1150 - effDepth * 25)
        : mode === "medium"
          ? Math.max(520, 960 - effDepth * 25)
          : Math.max(400, 780 - effDepth * 22);
    const decoyRate =
      mode === "easy"
        ? r2(clamp((effDepth - 2) * 0.03, 0, 0.2))
        : mode === "medium"
          ? r2(clamp((effDepth - 1) * 0.04, 0, 0.32))
          : r2(clamp(0.15 + effDepth * 0.025, 0.15, 0.42));
    const passPct =
      mode === "easy"
        ? clamp(50 + Math.floor(effDepth * 2), 50, 70)
        : mode === "medium"
          ? clamp(60 + Math.floor(effDepth * 2), 60, 78)
          : clamp(70 + Math.floor(effDepth * 1.5), 70, 85);

    params.grid = grid;
    params.targets = targets;
    params.windowMs = windowMs;
    params.intervalMs = intervalMs;
    params.decoyRate = decoyRate;
    params.passPct = passPct;
    parSeconds = r2(
      mode === "easy"
        ? Math.max(0.5, 0.92 - effDepth * 0.02)
        : mode === "medium"
          ? Math.max(0.38, 0.72 - effDepth * 0.02)
          : Math.max(0.3, 0.56 - effDepth * 0.015),
    );
    minSeconds = r2(Math.max(3.5, (targets * (1 + decoyRate) * intervalMs) / 1000 * 0.55));
  }

  const modeLabel = MODE_MAP[mode].label;
  const niceMode = `${modeLabel[0]}${modeLabel.slice(1).toLowerCase()}`;
  const name =
    track === "mixed"
      ? `${niceMode} Arena ${n}`
      : `${niceMode} ${CATEGORY_LABEL[category]} ${n}`;

  return {
    number: n,
    name: name.slice(0, 80),
    category,
    difficulty,
    tier: clamp(Math.ceil(n / 4), 1, 5),
    tierName: bracketLabel(mode, n),
    templateCode: `${mode}-${track}-d${depth}`,
    parSeconds,
    minSeconds,
    timeLimit,
    basePoints,
    maxScore,
    objective: describeObjective(category, params),
    completion: describeCompletion(category, params),
    params,
    mode,
    track,
    trackNumber: n,
  };
}

function describeObjective(category: Category, p: Record<string, number>): string {
  if (category === "puzzle") return `Connect every matching neon signal on a ${p.size}×${p.size} grid and fill every square.`;
  if (category === "memory") return `Find all ${p.pairs} matching pairs before the timer runs out.`;
  if (category === "logic") return `Answer ${p.questions} reasoning challenges: sequences, maths, patterns and odd-one-out.`;
  return `Hit ${p.targets} glowing targets on a ${p.grid}×${p.grid} grid${p.decoyRate > 0 ? " while avoiding orange decoys" : ""}.`;
}
function describeCompletion(category: Category, p: Record<string, number>): string {
  if (category === "puzzle") return "All pairs linked and every playable square covered.";
  if (category === "memory") return `Match all ${p.pairs} pairs within ${p.timeLimit} seconds.`;
  if (category === "logic") return `Score at least ${p.passPct}% correct within ${p.timeLimit} seconds.`;
  return `Hit at least ${p.passPct}% of the targets.`;
}

function ensurePayload(mode: ModeId, track: TrackId, n: number, plan: LevelDef, built: BuiltLevel): Record<string, unknown> {
  return {
    mode,
    track,
    number: n,
    name: plan.name,
    category: plan.category,
    difficulty: plan.difficulty,
    tier: plan.tier,
    seed: built.seed,
    generatorVersion: built.generatorVersion,
    checksum: built.checksum,
    config: built.config,
    secret: built.secret,
    basePoints: plan.basePoints,
    maxScore: plan.maxScore,
    parSeconds: plan.parSeconds,
    minSeconds: plan.minSeconds,
    timeLimit: plan.timeLimit,
    objective: plan.objective,
    completion: plan.completion,
  };
}

/** Builds the fully playable, deterministic challenge (config + server secret + checksum). */
export async function buildChallenge(mode: ModeId, track: TrackId, n: number): Promise<BuiltChallenge> {
  // Keep Medium / Mixed 1..20 identical to the legacy seeded campaign.
  if (mode === "medium" && track === "mixed" && n <= 20) {
    const built = await buildLevel(n);
    return { ...built, mode, track, trackNumber: n, payload: ensurePayload(mode, track, n, built.level, built) };
  }

  const plan = challengePlan(mode, track, n);
  const seed = challengeSeed(mode, track, n);
  const built = await buildLevel(n, GENERATOR_VERSION, {
    level: plan,
    seed,
    meta: {
      challenge: `${mode}:${track}:${n}`,
      generatorVersion: GENERATOR_VERSION,
      seed,
      mode,
      track,
      number: n,
      category: plan.category,
      plan: {
        name: plan.name,
        tier: plan.tier,
        difficulty: plan.difficulty,
        params: plan.params,
        parSeconds: plan.parSeconds,
        minSeconds: plan.minSeconds,
        timeLimit: plan.timeLimit,
        basePoints: plan.basePoints,
        maxScore: plan.maxScore,
      },
    },
  });

  return { ...built, mode, track, trackNumber: n, payload: ensurePayload(mode, track, n, plan, built) };
}

export interface LastChallenge { mode: ModeId; track: TrackId; number: number }

/** Validates that a generated challenge is complete, solvable and playable before presenting it. */
export function validateChallenge(c: BuiltChallenge): string[] {
  const issues: string[] = [];
  const cfg = c.config as Record<string, any>;
  const secret = c.secret as Record<string, any>;
  if (!c.checksum || c.checksum.length !== 64) issues.push("bad checksum");
  if (!c.level.objective || !c.level.completion) issues.push("missing instructions");
  if (c.level.maxScore < c.level.basePoints) issues.push("invalid scoring bounds");

  if (c.level.category === "puzzle") {
    if (!cfg.rows || !cfg.cols || !Array.isArray(cfg.pairs) || cfg.pairs.length < 2) {
      issues.push("puzzle missing pairs");
    } else if (!secret?.solution || Object.keys(secret.solution).length !== cfg.pairs.length) {
      issues.push("puzzle solution missing");
    } else {
      const board: Board = {
        id: "val",
        key: "val",
        depth: 1,
        zone: 0,
        stage: 0,
        zoneName: "",
        title: "",
        rows: Number(cfg.rows),
        cols: Number(cfg.cols),
        rocks: (cfg.rocks ?? []) as number[],
        pairs: cfg.pairs as PairDef[],
        parMs: Number(cfg.parMs ?? 30000),
        seed: c.seed,
        endless: false,
        limitMs: 0,
        solution: secret.solution as Record<string, number[]>,
      };
      if (!evaluateBoard(board, secret.solution as Record<string, number[]>).win) {
        issues.push("puzzle solution failed solvability check");
      }
    }
  } else if (c.level.category === "memory") {
    if (!cfg.cols || !cfg.rows || (cfg.cols * cfg.rows) % 2 !== 0 || cfg.cols * cfg.rows !== (secret?.deck?.length ?? 0)) {
      issues.push("memory deck mismatch");
    }
  } else if (c.level.category === "logic") {
    if (!Array.isArray(cfg.questions) || cfg.questions.length < 4) issues.push("logic questions missing");
    if ((secret?.answers?.length ?? 0) !== cfg.questions.length) issues.push("logic answer key mismatch");
    else if (secret.answers.some((a: number, idx: number) => a < 0 || a >= cfg.questions[idx].options.length)) {
      issues.push("logic answer out of bounds");
    }
  } else if (c.level.category === "speed") {
    const expectedSpawns = cfg.targets + Math.round(cfg.targets * (cfg.decoyRate ?? 0));
    if (!cfg.grid || !cfg.targets || !Array.isArray(cfg.sequence) || cfg.sequence.length !== expectedSpawns) {
      issues.push("speed sequence mismatch");
    }
  }
  return issues;
}
