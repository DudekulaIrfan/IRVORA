/* ============================================================
   TAVIBEE · NEON LINK — core game logic
   Types · seeded RNG · guaranteed-solvable level generator ·
   connect-pairs rule engine (classic flow / numberlink) ·
   campaign curve · scoring · persistence.
   Pure-ish: only touches localStorage (guarded). No React/DOM.
   ============================================================ */

export type ShapeKind =
  | "circle"
  | "diamond"
  | "triangle"
  | "square"
  | "star"
  | "hex"
  | "bolt"
  | "heart";

export interface PaletteEntry {
  name: string;
  color: string;
  glow: string;
  shape: ShapeKind;
  freq: number;
}

/** Eight maximally distinct neon signals, each with its own shape + note. */
export const PALETTE: PaletteEntry[] = [
  { name: "CYAN", color: "#25e5ff", glow: "rgba(37,229,255,0.9)", shape: "circle", freq: 523.25 },
  { name: "PINK", color: "#ff41d9", glow: "rgba(255,65,217,0.9)", shape: "diamond", freq: 587.33 },
  { name: "LIME", color: "#8dff3f", glow: "rgba(141,255,63,0.9)", shape: "triangle", freq: 659.25 },
  { name: "AMBER", color: "#ffb13b", glow: "rgba(255,177,59,0.9)", shape: "square", freq: 783.99 },
  { name: "VIOLET", color: "#9d6bff", glow: "rgba(157,107,255,0.95)", shape: "star", freq: 880.0 },
  { name: "CORAL", color: "#ff5470", glow: "rgba(255,84,112,0.9)", shape: "hex", freq: 1046.5 },
  { name: "YELLOW", color: "#ffe23d", glow: "rgba(255,226,61,0.95)", shape: "bolt", freq: 1174.66 },
  { name: "MINT", color: "#3dffb0", glow: "rgba(61,255,176,0.9)", shape: "heart", freq: 1318.51 },
];

export interface PairDef {
  id: string;
  index: number;
  color: string;
  glow: string;
  shape: ShapeKind;
  freq: number;
  a: number;
  b: number;
}

export interface Board {
  id: string;
  key: string;
  depth: number;
  zone: number;
  stage: number;
  zoneName: string;
  title: string;
  rows: number;
  cols: number;
  rocks: number[];
  pairs: PairDef[];
  parMs: number;
  seed: number;
  endless: boolean;
  limitMs: number;
  solution: Record<string, number[]>;
}

export interface LevelConfig {
  key: string;
  depth: number;
  zone: number;
  stage: number;
  zoneName: string;
  title: string;
  size: number;
  pairs: number;
  rocks: number;
  parMs: number;
  seed: number;
  endless: boolean;
  limitMs: number;
}

/* ---------------- Seeded RNG ---------------- */

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

export function shuffle<T>(rng: Rng, arr: readonly T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------------- Grid helpers ---------------- */

export const rowOf = (x: number, cols: number) => Math.floor(x / cols);
export const colOf = (x: number, cols: number) => x % cols;
export const rcToIndex = (r: number, c: number, cols: number) => r * cols + c;

export function adjacent(a: number, b: number, cols: number): boolean {
  return Math.abs(rowOf(a, cols) - rowOf(b, cols)) + Math.abs(colOf(a, cols) - colOf(b, cols)) === 1;
}

export function neighbors4(x: number, rows: number, cols: number): number[] {
  const r = rowOf(x, cols);
  const c = colOf(x, cols);
  const out: number[] = [];
  if (r > 0) out.push(x - cols);
  if (r < rows - 1) out.push(x + cols);
  if (c > 0) out.push(x - 1);
  if (c < cols - 1) out.push(x + 1);
  return out;
}

/* ---------------- Campaign curve (5 zones x 5 stages = 25) ---------------- */

export interface ZoneDef {
  name: string;
  tagline: string;
  size: number;
  k: number[];
  rocks: number[];
  par: number[];
  accent: string;
}

export const ZONES: ZoneDef[] = [
  {
    name: "PIXEL GARDEN",
    tagline: "Where Tavi first learns to link",
    size: 4,
    k: [3, 3, 3, 3, 4],
    rocks: [0, 0, 0, 1, 1],
    par: [26000, 24000, 22000, 22000, 20000],
    accent: "#8dff3f",
  },
  {
    name: "CIRCUIT CAVERNS",
    tagline: "Echoes in the neon crystal",
    size: 5,
    k: [3, 4, 4, 4, 5],
    rocks: [0, 1, 1, 2, 2],
    par: [30000, 28000, 26000, 24000, 22000],
    accent: "#25e5ff",
  },
  {
    name: "NEON DOWNTOWN",
    tagline: "Rooftop signals after dark",
    size: 6,
    k: [4, 4, 5, 5, 6],
    rocks: [1, 2, 2, 3, 3],
    par: [34000, 32000, 30000, 28000, 26000],
    accent: "#ff41d9",
  },
  {
    name: "PLASMA PEAKS",
    tagline: "Thin air, thick current",
    size: 7,
    k: [5, 5, 6, 6, 7],
    rocks: [2, 3, 3, 4, 4],
    par: [42000, 40000, 38000, 36000, 33000],
    accent: "#9d6bff",
  },
  {
    name: "THE HIVE CORE",
    tagline: "All signals lead home",
    size: 8,
    k: [6, 7, 7, 8, 8],
    rocks: [3, 4, 5, 5, 6],
    par: [52000, 48000, 45000, 42000, 38000],
    accent: "#ffb13b",
  },
];

export const STAGE_TITLES: string[][] = [
  ["First Bloom", "Bee-ginner", "Pollen Paths", "Sprout Links", "Garden Gate"],
  ["Crystal Hum", "Bat Signal", "Gem Junction", "Echo Route", "Cavern Heart"],
  ["Startup Buzz", "Billboard Maze", "Roof Runner", "Midnight Grid", "Downtown Core"],
  ["Thin Current", "Storm Steps", "Aurora Link", "Summit Switch", "Peak Plasma"],
  ["Warm Honey", "Royal Jelly", "Comb Circuit", "Queen's Gambit", "Hive Ascendant"],
];

export const CAMPAIGN_COUNT = ZONES.length * 5; // 25

export function campaignConfig(index: number): LevelConfig {
  const zone = Math.max(0, Math.min(ZONES.length - 1, Math.floor(index / 5)));
  const stage = ((index % 5) + 5) % 5;
  const z = ZONES[zone];
  const seed = (0x9e3779b9 ^ Math.imul(index + 1, 2654435761)) >>> 0;
  return {
    key: `c${index}`,
    depth: index,
    zone,
    stage,
    zoneName: z.name,
    title: STAGE_TITLES[zone][stage],
    size: z.size,
    pairs: z.k[stage],
    rocks: z.rocks[stage],
    parMs: z.par[stage],
    seed,
    endless: false,
    limitMs: 0,
  };
}

export function endlessConfig(depth: number, runSeed: number): LevelConfig {
  const size = depth < 2 ? 6 : depth < 5 ? 7 : 8;
  const pairs = Math.min(8, 5 + Math.floor(depth / 2));
  const rocks = Math.min(6, 2 + Math.floor(depth / 2));
  const parMs = Math.max(20000, 42000 - depth * 1300);
  const limitMs = Math.max(24000, 46000 - depth * 1400);
  const seed = (Math.imul(runSeed >>> 0, 2246822519) ^ Math.imul(depth + 7, 3266489917)) >>> 0;
  return {
    key: `e${depth}-${runSeed}`,
    depth: CAMPAIGN_COUNT + depth,
    zone: ZONES.length - 1,
    stage: depth % 5,
    zoneName: "ENDLESS HIVE",
    title: `Overdrive ${depth + 1}`,
    size,
    pairs,
    rocks,
    parMs,
    seed,
    endless: true,
    limitMs,
  };
}

/* ---------------- Guaranteed-solvable generator ---------------- */

/**
 * Lean randomized Warnsdorff DFS for a Hamiltonian path over allowed cells.
 * Hard node cap + a few random starts keep generation bounded and instant;
 * the caller progressively reduces rocks and finally uses a guaranteed
 * serpentine fallback, so level generation never fails or hangs.
 */
function hamiltonianPath(
  rows: number,
  cols: number,
  blocked: Set<number>,
  rng: Rng,
  nodeCap = 60000,
  maxStarts = 6,
): number[] | null {
  const allowed: number[] = [];
  for (let i = 0; i < rows * cols; i++) if (!blocked.has(i)) allowed.push(i);
  if (allowed.length < 2) return null;

  const starts = shuffle(rng, allowed).slice(0, maxStarts);
  for (const start of starts) {
    const path: number[] = [start];
    const seen = new Set<number>([start]);
    let nodes = 0;
    const NODE_CAP = nodeCap;

    const onward = (x: number): number => {
      let d = 0;
      for (const y of neighbors4(x, rows, cols)) if (!blocked.has(y) && !seen.has(y)) d++;
      return d;
    };

    const dfs = (cur: number): boolean => {
      if (path.length === allowed.length) return true;
      if (++nodes > NODE_CAP) return false;
      const cand = neighbors4(cur, rows, cols).filter((y) => !blocked.has(y) && !seen.has(y));
      cand.sort((a, b) => onward(a) - onward(b) + (rng() - 0.5) * 1.6);
      for (const y of cand) {
        seen.add(y);
        path.push(y);
        if (dfs(y)) return true;
        path.pop();
        seen.delete(y);
      }
      return false;
    };

    if (dfs(start)) return path;
  }
  return null;
}

/** Deterministic guaranteed Hamiltonian serpentine (fallback / variety). */
function snakePath(rows: number, cols: number, rng: Rng): number[] {
  const path: number[] = [];
  const horizontal = rng() < 0.72;
  const revA = rng() < 0.5;
  const revB = rng() < 0.5;
  if (horizontal) {
    const rs = Array.from({ length: rows }, (_, i) => i);
    if (revA) rs.reverse();
    rs.forEach((r, ri) => {
      const cs = Array.from({ length: cols }, (_, i) => i);
      const leftToRight = ri % 2 === 0 ? !revB : revB;
      if (!leftToRight) cs.reverse();
      for (const c of cs) path.push(r * cols + c);
    });
  } else {
    const cs = Array.from({ length: cols }, (_, i) => i);
    if (revA) cs.reverse();
    cs.forEach((c, ci) => {
      const rs = Array.from({ length: rows }, (_, i) => i);
      const topToBottom = ci % 2 === 0 ? !revB : revB;
      if (!topToBottom) rs.reverse();
      for (const r of rs) path.push(r * cols + c);
    });
  }
  return path;
}

function buildLengths(rng: Rng, total: number, k: number): number[] {
  const lens = new Array<number>(k).fill(2);
  let rem = total - 2 * k;
  while (rem > 0) {
    const min = Math.min(...lens);
    const shortest: number[] = [];
    for (let i = 0; i < k; i++) if (lens[i] <= min) shortest.push(i);
    const i = rng() < 0.74 ? shortest[Math.floor(rng() * shortest.length)] : Math.floor(rng() * k);
    lens[i]++;
    rem--;
  }
  return shuffle(rng, lens);
}

export function generateBoard(cfg: LevelConfig): Board {
  const rows = cfg.size;
  const cols = cfg.size;
  const rng = mulberry32(cfg.seed);

  // Fast master ordering of the whole board (randomized Warnsdorff on a full
  // grid, with a guaranteed serpentine fallback). Rocks are taken as a
  // contiguous SUFFIX of that ordering: dropping the suffix leaves a valid
  // path over every playable cell, so every board is guaranteed solvable and
  // generation stays O(N) with no search over holes.
  const master =
    hamiltonianPath(rows, cols, new Set<number>(), rng, 5000, 4) ?? snakePath(rows, cols, rng);
  const wantedRocks = Math.max(0, Math.min(cfg.rocks, master.length - 6));
  const rocks = master.slice(master.length - wantedRocks);
  const path = master.slice(0, master.length - wantedRocks);

  const playable = path.length;
  let k = Math.min(cfg.pairs, Math.floor(playable / 2), PALETTE.length);
  k = Math.max(2, k);
  const lengths = buildLengths(rng, playable, k);

  const solution: Record<string, number[]> = {};
  const pairs: PairDef[] = [];
  let cursor = 0;
  for (let i = 0; i < k; i++) {
    const len = lengths[i];
    const seg = path.slice(cursor, cursor + len);
    cursor += len;
    const id = String.fromCharCode(65 + i);
    const meta = PALETTE[i % PALETTE.length];
    solution[id] = seg;
    pairs.push({
      id,
      index: i,
      color: meta.color,
      glow: meta.glow,
      shape: meta.shape,
      freq: meta.freq,
      a: seg[0],
      b: seg[seg.length - 1],
    });
  }

  return {
    id: cfg.key,
    key: cfg.key,
    depth: cfg.depth,
    zone: cfg.zone,
    stage: cfg.stage,
    zoneName: cfg.zoneName,
    title: cfg.title,
    rows,
    cols,
    rocks,
    pairs,
    parMs: cfg.parMs,
    seed: cfg.seed,
    endless: cfg.endless,
    limitMs: cfg.limitMs,
    solution,
  };
}

/* ---------------- Rule engine (classic mode) ---------------- */

export interface InspectResult {
  ok: boolean;
  complete: boolean;
  reason?: string;
}

/** Validate a single pair's drawn path (orientation-agnostic, classic rules). */
export function inspectPath(board: Board, id: string, p: number[]): InspectResult {
  const pair = board.pairs.find((q) => q.id === id);
  if (!pair) return { ok: false, complete: false, reason: "Unknown signal." };
  if (!p || p.length === 0) return { ok: true, complete: false };

  let to: number;
  if (p[0] === pair.a) to = pair.b;
  else if (p[0] === pair.b) to = pair.a;
  else return { ok: false, complete: false, reason: "Start at a glowing endpoint." };

  const seen = new Set<number>();
  for (let i = 0; i < p.length; i++) {
    const x = p[i];
    if (!Number.isInteger(x) || x < 0 || x >= board.rows * board.cols)
      return { ok: false, complete: false, reason: "Outside the grid." };
    if (board.rocks.includes(x)) return { ok: false, complete: false, reason: "Blocked square." };
    if (i > 0 && !adjacent(p[i - 1], x, board.cols))
      return { ok: false, complete: false, reason: "Move one square at a time." };
    if (seen.has(x)) return { ok: false, complete: false, reason: "A link cannot revisit a square." };
    seen.add(x);

    const foreign = board.pairs.find((q) => q.id !== id && (q.a === x || q.b === x));
    if (foreign) return { ok: false, complete: false, reason: "That endpoint belongs to another signal." };

    if (x === to && i !== p.length - 1)
      return { ok: false, complete: false, reason: "A link stops at its matching endpoint." };
  }

  const complete = p.length >= 2 && p[p.length - 1] === to;
  return { ok: true, complete };
}

export function isEndpoint(board: Board, x: number): PairDef | undefined {
  return board.pairs.find((p) => p.a === x || p.b === x);
}

export function endpointOfPairAt(board: Board, id: string, x: number): boolean {
  const p = board.pairs.find((q) => q.id === id);
  return !!p && (p.a === x || p.b === x);
}

export interface WinState {
  win: boolean;
  linked: number;
  totalPairs: number;
  covered: number;
  total: number;
}

export function evaluateBoard(board: Board, paths: Record<string, number[]>): WinState {
  const total = board.rows * board.cols - board.rocks.length;
  let linked = 0;
  const union = new Set<number>();
  let sumLen = 0;

  for (const pair of board.pairs) {
    const p = paths[pair.id] ?? [];
    const res = inspectPath(board, pair.id, p);
    if (res.complete) linked++;
    for (const x of p) {
      union.add(x);
      sumLen++;
    }
  }
  const noOverlap = union.size === sumLen;
  const win = linked === board.pairs.length && union.size === total && noOverlap;
  return { win, linked, totalPairs: board.pairs.length, covered: union.size, total };
}

/* ---------------- Scoring & stars ---------------- */

export interface LevelResult {
  score: number;
  stars: 1 | 2 | 3;
  pairScore: number;
  completion: number;
  timeBonus: number;
  noHintBonus: number;
  hintPenalty: number;
  hintsUsed: number;
  elapsedMs: number;
  maxCombo: number;
  mistakes?: number;
  steps?: number;
  /** Final link paths, sent to the server for verification. */
  paths?: Record<string, number[]>;
}

export function pairAward(combo: number): number {
  // combo is 1-based consecutive link count
  return 100 * Math.max(1, combo);
}

export function computeResult(
  board: Board,
  elapsedMs: number,
  hintsUsed: number,
  pairScore: number,
  maxCombo: number,
): LevelResult {
  const timeBonus = Math.max(0, Math.round((board.parMs * 1.15 - elapsedMs) / 1000) * 15);
  const noHintBonus = hintsUsed === 0 ? 300 : 0;
  const hintPenalty = hintsUsed * 60;
  const completion = 500 + board.zone * 150 + board.stage * 60;
  const score = Math.max(50, pairScore + completion + timeBonus + noHintBonus - hintPenalty);

  let stars: 1 | 2 | 3 = 1;
  if (hintsUsed === 0 && elapsedMs <= board.parMs) stars = 3;
  else if (hintsUsed <= 1 && elapsedMs <= board.parMs * 1.9) stars = 2;

  return {
    score,
    stars,
    pairScore,
    completion,
    timeBonus,
    noHintBonus,
    hintPenalty,
    hintsUsed,
    elapsedMs,
    maxCombo,
  };
}

export function fmtTime(ms: number): string {
  const totalSec = Math.max(0, ms) / 1000;
  const m = Math.floor(totalSec / 60);
  const s = Math.floor(totalSec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function fmtCountdown(ms: number): string {
  const v = Math.max(0, ms);
  if (v < 10000) return (v / 1000).toFixed(1);
  return fmtTime(v);
}

/* ---------------- Persistence ---------------- */

const SAVE_KEY = "tavibee-neon-link-v1";

export interface Settings {
  sound: boolean;
  music: boolean;
  crt: boolean;
}

export interface SaveData {
  unlocked: number;
  stars: Record<string, number>;
  best: Record<string, number>;
  campaignBest: number;
  endlessBest: number;
  endlessRuns: number;
  settings: Settings;
  seenHow: boolean;
}

export function defaultSave(): SaveData {
  return {
    unlocked: 0,
    stars: {},
    best: {},
    campaignBest: 0,
    endlessBest: 0,
    endlessRuns: 0,
    settings: { sound: true, music: true, crt: true },
    seenHow: false,
  };
}

export function loadSave(): SaveData {
  const base = defaultSave();
  try {
    if (typeof localStorage === "undefined") return base;
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<SaveData>;
    return {
      unlocked: typeof p.unlocked === "number" ? p.unlocked : 0,
      stars: p.stars && typeof p.stars === "object" ? p.stars : {},
      best: p.best && typeof p.best === "object" ? p.best : {},
      campaignBest: typeof p.campaignBest === "number" ? p.campaignBest : 0,
      endlessBest: typeof p.endlessBest === "number" ? p.endlessBest : 0,
      endlessRuns: typeof p.endlessRuns === "number" ? p.endlessRuns : 0,
      settings: { ...base.settings, ...(p.settings ?? {}) },
      seenHow: !!p.seenHow,
    };
  } catch {
    return base;
  }
}

export function persistSave(data: SaveData): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* storage unavailable — session only */
  }
}

/** Hex (#rrggbb) -> rgba string with alpha. */
export function hexA(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}
