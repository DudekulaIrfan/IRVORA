/* ============================================================
   IRVORA · deterministic level generator (single source of truth)
   levelPlan(n)  → the level definition for any level number
   buildLevel(n) → public configuration + secret answer key + checksum
   Same input → same output on every device, so previously generated
   challenges can be reconstructed and verified by checksum.
   Pure: no React, no DOM, no Math.random().
   ============================================================ */

import { generateBoard, mulberry32, shuffle, type LevelConfig } from "../game/core";
import { generateQuestionsSeeded } from "../games/logicQuestions";

export const GENERATOR_VERSION = 1;

export type Category = "puzzle" | "memory" | "logic" | "speed";
export const CATEGORY_ORDER: readonly Category[] = ["puzzle", "memory", "logic", "speed"];
export const CATEGORY_LABEL: Record<Category, string> = { puzzle: "Puzzle", memory: "Memory", logic: "Logic", speed: "Speed" };
export const TIER_NAMES = ["Neon Origins", "Circuit Depths", "Pulse City", "Quantum Peaks", "Nexus Core"] as const;

const LEVEL_NAMES: Record<Category, readonly string[]> = {
  puzzle: ["First Link", "Circuit Weave", "Signal Maze", "Quantum Knot", "Nexus Gridlock"],
  memory: ["Echo Cards", "Mirror Vault", "Recall Matrix", "Deep Memory", "Total Recall"],
  logic: ["Number Sense", "Pattern Path", "Mind Lattice", "Logic Storm", "Grandmaster Mind"],
  speed: ["Quick Spark", "Reflex Grid", "Decoy Dash", "Lightning Hands", "Hyper Reflex"],
};

export const basePointsFor = (d: number) => 300 + 100 * d;
export const maxScoreFor = (d: number) => basePointsFor(d) + 300 + 300 + 100 * d + 150;

export interface LevelDef {
  number: number;
  name: string;
  category: Category;
  difficulty: 1 | 2 | 3 | 4 | 5;
  tier: number;
  tierName: string;
  parSeconds: number;
  minSeconds: number;
  timeLimit: number;
  basePoints: number;
  maxScore: number;
  objective: string;
  completion: string;
  templateCode: string;
  params: Record<string, number>;
}

const r2 = (x: number) => Math.round(x * 100) / 100;

/** The plan for level n. Launch levels 1–20 are hand-tuned; later levels extend the same curve. */
export function levelPlan(n: number): LevelDef {
  const idx = n - 1;
  const category = CATEGORY_ORDER[idx % 4];
  const t = Math.floor(idx / 4) + 1;
  const difficulty = Math.min(5, t) as 1 | 2 | 3 | 4 | 5;
  const k = Math.max(0, t - 5); // extra tiers beyond the launch set
  const tierName = t <= 5 ? TIER_NAMES[t - 1] : `Overdrive ${t - 4}`;
  const name = t <= 5 ? LEVEL_NAMES[category][t - 1] : `${CATEGORY_LABEL[category]} Overdrive ${t - 4}`;
  const common = {
    number: n,
    name,
    category,
    difficulty,
    tier: t,
    tierName,
    basePoints: basePointsFor(difficulty),
    maxScore: maxScoreFor(difficulty),
    templateCode: `${category}-t${t}`,
  };

  if (category === "puzzle") {
    const size = t <= 5 ? [4, 5, 6, 7, 8][t - 1] : Math.min(9, 8 + Math.floor(k / 3));
    const pairs = t <= 5 ? [3, 4, 5, 6, 7][t - 1] : Math.min(8, 7 + Math.floor(k / 4));
    const rocks = t <= 5 ? [0, 1, 2, 3, 4][t - 1] : Math.min(10, 4 + Math.floor(k / 2));
    const par = t <= 5 ? [26, 28, 30, 36, 42][t - 1] : 42 + k * 4;
    return {
      ...common,
      parSeconds: par,
      minSeconds: r2(1 + size * size * 0.04),
      timeLimit: 0,
      objective: `Connect every matching neon signal on a ${size}×${size} grid and fill every square.`,
      completion: "All pairs linked and every playable square covered.",
      params: { size, pairs, rocks },
    };
  }

  if (category === "memory") {
    const [cols, rows] = t <= 5 ? ([[4, 3], [4, 4], [5, 4], [6, 4], [6, 5]][t - 1] as [number, number]) : [6, Math.min(8, 5 + Math.floor(k / 2))];
    const pairs = (cols * rows) / 2;
    const timeLimit = t <= 5 ? [60, 75, 90, 110, 130][t - 1] : 130 + k * 20;
    return {
      ...common,
      parSeconds: Math.round(pairs * 3.2),
      minSeconds: r2(pairs * 0.6),
      timeLimit,
      objective: `Find all ${pairs} matching pairs before the timer runs out.`,
      completion: `Match all ${pairs} pairs within ${timeLimit} seconds.`,
      params: {
        cols,
        rows,
        pairs,
        peeks: t <= 5 ? [2, 2, 1, 1, 1][t - 1] : 1,
        previewMs: t <= 5 ? [1800, 1600, 1500, 1400, 1300][t - 1] : 1200,
        timeLimit,
      },
    };
  }

  if (category === "logic") {
    const questions = t <= 5 ? [6, 8, 8, 10, 10][t - 1] : Math.min(15, 10 + Math.floor(k / 2));
    const timeLimit = t <= 5 ? [120, 140, 130, 150, 150][t - 1] : Math.min(240, 150 + k * 10);
    const passPct = t <= 5 ? [60, 65, 70, 70, 75][t - 1] : Math.min(85, 75 + k * 2);
    return {
      ...common,
      parSeconds: t <= 5 ? [36, 52, 60, 80, 90][t - 1] : 90 + k * 6,
      minSeconds: r2(questions * 0.9),
      timeLimit,
      objective: `Answer ${questions} reasoning challenges: sequences, maths, patterns and odd-one-out.`,
      completion: `Score at least ${passPct}% correct within ${timeLimit} seconds.`,
      params: { questions, timeLimit, passPct, fiftyFifty: t <= 5 ? [2, 2, 2, 1, 1][t - 1] : 1 },
    };
  }

  // speed
  const grid = t <= 5 ? [3, 3, 3, 4, 4][t - 1] : 4;
  const targets = t <= 5 ? [12, 16, 20, 24, 30][t - 1] : Math.min(40, 30 + k * 2);
  const windowMs = t <= 5 ? [1500, 1250, 1100, 950, 820][t - 1] : Math.max(500, 820 - k * 40);
  const intervalMs = t <= 5 ? [1000, 850, 780, 700, 620][t - 1] : Math.max(400, 620 - k * 30);
  const decoyRate = t <= 5 ? [0, 0, 0.2, 0.25, 0.3][t - 1] : 0.3;
  const passPct = t <= 5 ? [60, 65, 70, 70, 75][t - 1] : Math.min(80, 75 + k);
  return {
    ...common,
    parSeconds: r2(t <= 5 ? [0.75, 0.65, 0.58, 0.52, 0.46][t - 1] : Math.max(0.3, 0.46 - k * 0.03)),
    minSeconds: r2((targets * (1 + decoyRate) * intervalMs) / 1000 * 0.6),
    timeLimit: 0,
    objective: `Hit ${targets} glowing targets on a ${grid}×${grid} grid${decoyRate ? " while avoiding orange decoys" : ""}.`,
    completion: `Hit at least ${passPct}% of the targets.`,
    params: { grid, targets, windowMs, intervalMs, decoyRate, passPct },
  };
}

/* ---------------- Hashing & canonical JSON ---------------- */

export function fnv1a32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function seedFor(levelNumber: number, generatorVersion: number = GENERATOR_VERSION): number {
  return fnv1a32(`irvora:v${generatorVersion}:level:${levelNumber}`);
}

export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(",")}}`;
  }
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "null";
  return JSON.stringify(v) ?? "null";
}

export async function sha256Hex(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    // Deterministic pure-JS 64-hex-char fallback when crypto.subtle is unavailable (e.g. non-HTTPS LAN dev).
    let a = 0x811c9dc5;
    let b = 0x9e3779b9;
    let c = 0x85ebca6b;
    let d = 0xc2b2ae35;
    for (let i = 0; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      a = Math.imul(a ^ ch, 0x01000193) >>> 0;
      b = Math.imul(b ^ (ch + i), 0x85ebca6b) >>> 0;
      c = Math.imul(c ^ (ch * 31 + 7), 0xc2b2ae35) >>> 0;
      d = Math.imul(d ^ (ch + a), 0x27d4eb2f) >>> 0;
    }
    return [a, b, c, d, a ^ b, b ^ c, c ^ d, d ^ a].map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ---------------- Build ---------------- */

export interface BuiltLevel {
  level: LevelDef;
  seed: number;
  generatorVersion: number;
  config: Record<string, unknown>; // public, client-safe
  secret: Record<string, unknown>; // answers / solutions / decks — stored server-side only
  checksum: string;
}

export async function buildLevel(
  n: number,
  generatorVersion: number = GENERATOR_VERSION,
  override?: { level?: LevelDef; seed?: number; meta?: Record<string, unknown> },
): Promise<BuiltLevel> {
  const level = override?.level ?? levelPlan(n);
  const seed = override?.seed ?? seedFor(n, generatorVersion);
  const rng = mulberry32(seed);
  const p = level.params;
  let config: Record<string, unknown>;
  let secret: Record<string, unknown>;

  if (level.category === "puzzle") {
    const cfg: LevelConfig = {
      key: `L${n}`, depth: n, zone: level.tier - 1, stage: 0, zoneName: level.tierName, title: level.name,
      size: p.size, pairs: p.pairs, rocks: p.rocks, parMs: level.parSeconds * 1000, seed, endless: false, limitMs: 0,
    };
    const board = generateBoard(cfg);
    config = {
      kind: "puzzle",
      rows: board.rows,
      cols: board.cols,
      rocks: board.rocks,
      parMs: board.parMs,
      pairs: board.pairs.map((q) => ({ id: q.id, index: q.index, color: q.color, glow: q.glow, shape: q.shape, freq: q.freq, a: q.a, b: q.b })),
    };
    secret = { solution: board.solution };
  } else if (level.category === "memory") {
    const symbols = Array.from({ length: p.pairs }, (_, i) => i);
    const deck = shuffle(rng, [...symbols, ...symbols]);
    config = {
      kind: "memory", cols: p.cols, rows: p.rows, pairs: p.pairs,
      previewMs: p.previewMs, peeks: p.peeks, timeLimitSeconds: p.timeLimit,
    };
    secret = { deck };
  } else if (level.category === "logic") {
    const questions = generateQuestionsSeeded(level.difficulty, p.questions, rng);
    config = {
      kind: "logic", passPct: p.passPct, fiftyFifty: p.fiftyFifty, timeLimitSeconds: p.timeLimit,
      questions: questions.map((q) => ({ kind: q.kind, title: q.title, prompt: q.prompt, text: q.text ?? null, tokens: q.tokens ?? null, options: q.options })),
    };
    secret = { answers: questions.map((q) => q.answer), explanations: questions.map((q) => q.explain) };
  } else {
    const decoys = Math.round(p.targets * p.decoyRate);
    const rest = shuffle(rng, [...Array<string>(p.targets - 2).fill("T"), ...Array<string>(decoys).fill("D")]);
    config = {
      kind: "speed", grid: p.grid, targets: p.targets, windowMs: p.windowMs, intervalMs: p.intervalMs,
      decoyRate: p.decoyRate, passPct: p.passPct, sequence: ["T", "T", ...rest],
    };
    secret = {};
  }

  const checksum = await sha256Hex(canonicalJson({
    ...(override?.meta ?? {
      generatorVersion, levelNumber: n, seed, category: level.category,
      plan: {
        name: level.name, tier: level.tier, difficulty: level.difficulty, params: level.params,
        parSeconds: level.parSeconds, minSeconds: level.minSeconds, timeLimit: level.timeLimit,
        basePoints: level.basePoints, maxScore: level.maxScore,
      },
    }),
    config, secret,
  }));
  return { level, seed, generatorVersion, config, secret, checksum };
}

/** Template row (recipe) for the level's category and tier. */
export function templateRowFor(level: LevelDef) {
  return {
    code: level.templateCode,
    category: level.category,
    tier: level.tier,
    version: 1,
    name: `${CATEGORY_LABEL[level.category]} · ${level.tierName}`,
    params: level.params,
    scoring: { basePoints: level.basePoints, maxScore: level.maxScore, parSeconds: level.parSeconds, minSeconds: level.minSeconds, timeLimitSeconds: level.timeLimit },
    instructions: { objective: level.objective, completion: level.completion },
  };
}

/** Payload accepted by the admin_upsert_level() database function. */
export function levelPayload(built: BuiltLevel, publish: boolean) {
  const l = built.level;
  return {
    levelNumber: l.number,
    category: l.category,
    tier: l.tier,
    difficulty: l.difficulty,
    name: l.name,
    objective: l.objective,
    completionRule: l.completion,
    basePoints: l.basePoints,
    maxScore: l.maxScore,
    parSeconds: l.parSeconds,
    minSeconds: l.minSeconds,
    timeLimitSeconds: l.timeLimit,
    publish,
    template: templateRowFor(l),
    configuration: {
      generatorVersion: built.generatorVersion,
      seed: built.seed,
      checksum: built.checksum,
      config: built.config,
      secret: built.secret,
    },
  };
}
