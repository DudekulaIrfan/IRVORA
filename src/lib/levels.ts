/* IRVORA · presentation constants and category instructions.
   Level content and rules come from the deterministic generator (lib/generators.ts).
   All player progress and scores are stored locally and independently per player profile. */

import { levelPlan, TIER_NAMES, type Category, type LevelDef } from "./generators";

export { CATEGORY_LABEL, CATEGORY_ORDER, basePointsFor, maxScoreFor, levelPlan, type Category, type LevelDef } from "./generators";

/** Scoring constants. The same numbers live in the database function compute_score(). */
export const SCORE_RULES = {
  accuracyMax: 300,
  timeMax: 300,
  perDifficulty: 100,
  perfectBonus: 150,
  mistakeCost: 25,
  mistakeCap: 250,
  hintCost: 50,
  threeStarPct: 0.85,
  twoStarPct: 0.65,
  floorPct: 0.4,
};

export const TIERS = [
  { name: TIER_NAMES[0], subtitle: "Learn the arena", accent: "#22d3ee" },
  { name: TIER_NAMES[1], subtitle: "The challenge sharpens", accent: "#3b82f6" },
  { name: TIER_NAMES[2], subtitle: "Decoys and pressure", accent: "#8b5cf6" },
  { name: TIER_NAMES[3], subtitle: "Precision under stress", accent: "#ff9f1c" },
  { name: TIER_NAMES[4], subtitle: "Only legends remain", accent: "#22c55e" },
];

/** The 20 launch levels (the database seeds these; later levels are generated on demand). */
export const TOTAL_LAUNCH_LEVELS = 20;
export const LEVELS: LevelDef[] = Array.from({ length: TOTAL_LAUNCH_LEVELS }, (_, i) => levelPlan(i + 1));
export const TOTAL_LEVELS = TOTAL_LAUNCH_LEVELS;

/** Plan lookup for any level number (presentation only). */
export const getLevel = (n: number): LevelDef | undefined => (n >= 1 ? levelPlan(n) : undefined);

export interface CategoryMeta {
  label: string;
  tagline: string;
  color: string;
  color2: string;
  howTo: string[];
  keyboard: string[];
  mouse: string[];
  touch: string[];
  rules: string[];
  tips: string[];
  hints: string;
}

export const CATEGORY_META: Record<Category, CategoryMeta> = {
  puzzle: {
    label: "Puzzle",
    tagline: "Neon Link · connect & fill",
    color: "#22d3ee",
    color2: "#3b82f6",
    howTo: [
      "Each board holds pairs of signals that share the same colour and shape.",
      "Draw a path from one signal to its twin through neighbouring squares.",
      "Paths cannot cross, share a square or revisit a square.",
      "When every pair is linked, every playable square must be covered.",
    ],
    keyboard: ["Arrow keys / WASD — move cursor & extend the active link", "Enter / Space — pick a signal or place a step", "Z / Backspace — undo · H — hint · R — reset board", "P / Esc — pause"],
    mouse: ["Press on a signal and drag to its twin", "Drag back over a path to shorten it", "Click a finished signal and drag to re-route it"],
    touch: ["Touch a signal and slide your finger to its twin", "Use the on-screen D-pad and ⚡ button for precise steps", "Tap Hint or Undo below the board"],
    rules: ["Blocked squares (hazard tiles) cannot be used", "All pairs must link without crossing and cover every playable square", "Hints cost −50 points each"],
    tips: ["Start with signals near walls and corners", "Long empty corridors usually belong to a single link", "Watch the coverage bar — gaps mean you're not finished"],
    hints: "A hint reveals the route of one unfinished pair (−50 points each).",
  },
  memory: {
    label: "Memory",
    tagline: "Flip · remember · match",
    color: "#a855f7",
    color2: "#ec4899",
    howTo: [
      "All cards are shown briefly at the start — memorise them.",
      "Flip two cards per turn. Matching symbols stay revealed.",
      "Mismatched cards flip back face-down after a moment.",
      "Match every pair before the timer reaches zero.",
    ],
    keyboard: ["Arrow keys — move the focus", "Enter / Space — flip the focused card", "H — use a Peek hint · P / Esc — pause"],
    mouse: ["Click a card to flip it", "Click Peek to reveal all cards briefly"],
    touch: ["Tap a card to flip it", "Tap Peek to reveal all cards briefly"],
    rules: ["Every two flips count as one attempt", "Each mismatch counts as a mistake", "Running out of time ends the level"],
    tips: ["Work systematically row by row", "Say the symbols in your head: 'blue circle, pink diamond'", "Save Peeks for the final tricky pairs"],
    hints: "Peek reveals every hidden card for 1.2 seconds (−50 points each).",
  },
  logic: {
    label: "Logic",
    tagline: "Reason · deduce · decide",
    color: "#3b82f6",
    color2: "#6366f1",
    howTo: [
      "Each question is a sequence, calculation, pattern or odd-one-out.",
      "Choose one of four answers — get instant feedback and explanations.",
      "Answer every question before the total timer runs out.",
      "Reach the required percentage of correct answers to pass.",
    ],
    keyboard: ["1–4 or A–D — choose an answer", "H — use 50/50 · P / Esc — pause"],
    mouse: ["Click an answer card", "Click 50/50 to remove two wrong answers"],
    touch: ["Tap an answer card", "Tap 50/50 to remove two wrong answers"],
    rules: ["Each wrong answer counts as a mistake", "You cannot change an answer once chosen", "Running out of time ends the level"],
    tips: ["For sequences, check differences, then ratios", "Odd-one-out: compare shape first, then colour", "Don't rush — accuracy is worth more than time"],
    hints: "50/50 removes two wrong answers on the current question (−50 points each).",
  },
  speed: {
    label: "Speed",
    tagline: "React · strike · survive",
    color: "#ff9f1c",
    color2: "#f43f5e",
    howTo: [
      "Press Start — a 3-second countdown begins.",
      "Cyan targets light up on the grid. Hit them before they fade.",
      "Orange ✕ decoys are traps — never hit them.",
      "The round ends when every target has appeared.",
    ],
    keyboard: ["3×3 grid: Q W E / A S D / Z X C (or numpad 7-9, 4-6, 1-3)", "4×4 grid: 1 2 3 4 / Q W E R / A S D F / Z X C V", "Space — start · P / Esc — pause"],
    mouse: ["Click a lit target as fast as you can"],
    touch: ["Tap the lit targets — use both thumbs on bigger grids"],
    rules: ["Missed targets and wrong taps count as mistakes", "Hitting a decoy or an empty pad is a wrong tap", "Your time bonus comes from your average reaction time"],
    tips: ["Keep your eyes on the centre of the grid", "Don't spam — wrong taps hurt accuracy", "Rest your fingers on the keys before starting"],
    hints: "No hints in speed levels — pure reflexes.",
  },
};

export interface AchievementDef { id: string; name: string; description: string; icon: string }

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "first_victory", name: "First Victory", description: "Complete your first level.", icon: "trophy" },
  { id: "puzzle_master", name: "Puzzle Master", description: "Complete every Puzzle level.", icon: "puzzle" },
  { id: "memory_master", name: "Memory Master", description: "Complete every Memory level.", icon: "brain" },
  { id: "logic_master", name: "Logic Master", description: "Complete every Logic level.", icon: "lightbulb" },
  { id: "speed_master", name: "Reflex Master", description: "Complete every Speed level.", icon: "gauge" },
  { id: "speed_champion", name: "Speed Champion", description: "Earn 3 stars on a Speed level.", icon: "zap" },
  { id: "perfect_score", name: "Perfect Score", description: "Finish a level with 100% accuracy, no mistakes and no hints.", icon: "target" },
  { id: "five_levels", name: "Five Levels Completed", description: "Complete 5 levels.", icon: "flag" },
  { id: "ten_levels", name: "Ten Levels Completed", description: "Complete 10 levels.", icon: "medal" },
  { id: "three_star_player", name: "Three-Star Player", description: "Earn 3 stars on 5 different levels.", icon: "star" },
  { id: "arena_champion", name: "Arena Champion", description: "Complete every published level.", icon: "crown" },
];
export const getAchievement = (id: string) => ACHIEVEMENTS.find((a) => a.id === id);
