/* Logic category — seeded question generator (difficulty 1–5).
   Every random choice comes from the supplied RNG, so the same seed always
   produces the same questions. Pure: no React, no Math.random(). */

import { PALETTE, type Rng, type ShapeKind } from "../game/core";

export interface ShapeToken { shape: ShapeKind; color: string }
export interface Option { label?: string; token?: ShapeToken }
export interface Question {
  kind: string;
  title: string;
  prompt: string;
  text?: string;
  tokens?: ShapeToken[];
  options: Option[];
  answer: number;
  explain: string;
}

type Gen = (r: Rng, d: number) => Question;

const ri = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T,>(r: Rng, arr: readonly T[]): T => arr[Math.floor(r() * arr.length)];
function shuffleR<T>(r: Rng, arr: readonly T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function numeric(r: Rng, ans: number, near: number[]): { options: Option[]; answer: number } {
  const set = new Set<number>([ans]);
  for (const n of shuffleR(r, near)) if (set.size < 4 && Number.isFinite(n) && n !== ans) set.add(n);
  let k = 1;
  while (set.size < 4) {
    set.add(ans + (k % 2 ? k : -k));
    k++;
  }
  const arr = shuffleR(r, [...set]);
  return { options: arr.map((v) => ({ label: String(v) })), answer: arr.indexOf(ans) };
}

function seq(r: Rng, title: string, terms: number[], ans: number, near: number[], explain: string): Question {
  return { kind: "sequence", title, prompt: "What number comes next?", text: `${terms.join(",  ")},  ?`, ...numeric(r, ans, near), explain };
}

const GENS: Record<string, Gen> = {
  arith(r, d) {
    const step = ri(r, 2, 2 + d * 2) * (d >= 3 && r() < 0.3 ? -1 : 1);
    const a = ri(r, step < 0 ? 40 : 1, step < 0 ? 70 : 5 + d * 4);
    const t = [0, 1, 2, 3].map((i) => a + i * step);
    const ans = a + 4 * step;
    return seq(r, "Number sequence", t, ans, [ans + step, ans + 1, ans - 1, ans + 2], `Each term changes by ${step > 0 ? "+" : ""}${step}.`);
  },
  geom(r) {
    const ratio = ri(r, 2, 3);
    const a = ri(r, 1, 4);
    const t = [0, 1, 2, 3].map((i) => a * ratio ** i);
    const ans = a * ratio ** 4;
    return seq(r, "Growth sequence", t, ans, [ans + t[3], ans - ratio, t[3] * (ratio + 1), ans + ratio], `Each term is multiplied by ${ratio}.`);
  },
  alt(r) {
    const p = ri(r, 2, 6);
    let q = ri(r, 1, 9);
    if (q === p) q++;
    const t = [ri(r, 1, 9)];
    for (let i = 1; i < 6; i++) t.push(t[i - 1] + (i % 2 ? p : q));
    const ans = t.pop()!;
    return seq(r, "Alternating sequence", t, ans, [ans + p, ans - q + p, ans + 1, ans - 1], `The steps alternate +${p}, +${q}.`);
  },
  square(r) {
    const n = ri(r, 1, 5);
    const off = pick(r, [0, 1, -1]);
    const t = [0, 1, 2, 3].map((i) => (n + i) ** 2 + off);
    const ans = (n + 4) ** 2 + off;
    return seq(r, "Square numbers", t, ans, [ans + 2, ans - 1, (n + 4) * 2 + off, ans + n], `Squares ${n}², ${n + 1}², …${off ? ` ${off > 0 ? "plus" : "minus"} 1` : ""}.`);
  },
  fib(r) {
    const t = [ri(r, 1, 3), ri(r, 2, 5)];
    for (let i = 2; i < 6; i++) t.push(t[i - 1] + t[i - 2]);
    const ans = t.pop()!;
    return seq(r, "Fibonacci-style", t, ans, [ans + 1, ans - 2, t[4] * 2, ans + t[0]], "Each term is the sum of the previous two.");
  },
  math(r, d) {
    let text = "";
    let ans = 0;
    if (d === 1) {
      const a = ri(r, 10, 40), b = ri(r, 3, 25);
      if (r() < 0.5) { text = `${a} + ${b}`; ans = a + b; } else { text = `${a + b} − ${b}`; ans = a; }
    } else if (d === 2) {
      const a = ri(r, 3, 9), b = ri(r, 3, 9); text = `${a} × ${b}`; ans = a * b;
    } else if (d === 3) {
      const a = ri(r, 4, 9), b = ri(r, 4, 9), c = ri(r, 2, 15); text = `${a} × ${b} − ${c}`; ans = a * b - c;
    } else if (d === 4) {
      const a = ri(r, 3, 9), b = ri(r, 2, 8), c = ri(r, 3, 7); text = `(${a} + ${b}) × ${c}`; ans = (a + b) * c;
    } else {
      const a = ri(r, 4, 9), b = ri(r, 4, 9), c = ri(r, 3, 8), e = ri(r, 2, 6); text = `${a} × ${b} − ${c} × ${e}`; ans = a * b - c * e;
    }
    return { kind: "math", title: "Quick maths", prompt: "Solve the expression.", text: `${text} = ?`, ...numeric(r, ans, [ans + 10, ans - 10, ans + 1, ans - 2, ans + 2]), explain: `${text} = ${ans}` };
  },
  odd(r, d) {
    const pal = shuffleR(r, PALETTE);
    let tokens: ShapeToken[];
    let explain: string;
    if (d <= 2) {
      const base = pal[0].shape;
      const other = pal.find((p) => p.shape !== base)!.shape;
      tokens = [0, 1, 2].map((i) => ({ shape: base, color: pal[i + 1].color }));
      tokens.push({ shape: other, color: pal[4].color });
      explain = `Three are ${base}s — one is a ${other}.`;
    } else {
      const color = pal[0].color;
      tokens = [1, 2, 3].map((i) => ({ shape: pal[i].shape, color }));
      tokens.push({ shape: pal[4].shape, color: pal[5].color });
      explain = "Three share the same colour — one does not.";
    }
    const odd = tokens[3];
    const order = shuffleR(r, tokens);
    return { kind: "odd", title: "Odd one out", prompt: "Which one does not belong?", options: order.map((t) => ({ token: t })), answer: order.indexOf(odd), explain };
  },
  pattern(r, d) {
    const pal = shuffleR(r, PALETTE);
    const unit = pal.slice(0, d >= 3 ? 3 : 2).map((p) => ({ shape: p.shape, color: p.color }));
    const len = unit.length === 3 ? 7 : 6;
    const seqTokens = Array.from({ length: len }, (_, i) => unit[i % unit.length]);
    const ans = unit[len % unit.length];
    const distract = [...unit.filter((u) => u !== ans), { shape: pal[4].shape, color: pal[4].color }, { shape: ans.shape, color: pal[5].color }].slice(0, 3);
    const order = shuffleR(r, [ans, ...distract]);
    return { kind: "pattern", title: "Pattern completion", prompt: "Which symbol continues the pattern?", tokens: seqTokens, options: order.map((t) => ({ token: t })), answer: order.indexOf(ans), explain: `The pattern repeats every ${unit.length} symbols.` };
  },
  compare(r, d) {
    const fr: [number, number][] = [];
    while (fr.length < 4) {
      const den = ri(r, 3, 12), n = ri(r, 1, den - 1);
      if (!fr.some(([a, b]) => Math.abs(a / b - n / den) < 0.01)) fr.push([n, den]);
    }
    const smallest = d >= 5 && r() < 0.5;
    const vals = fr.map(([a, b]) => a / b);
    const target = smallest ? Math.min(...vals) : Math.max(...vals);
    const idx = vals.indexOf(target);
    return { kind: "compare", title: "Compare values", prompt: `Which fraction is the ${smallest ? "smallest" : "largest"}?`, options: fr.map(([a, b]) => ({ label: `${a}/${b}` })), answer: idx, explain: `${fr[idx][0]}/${fr[idx][1]} ≈ ${target.toFixed(3)}` };
  },
};

const POOLS: string[][] = [
  ["arith", "math", "odd", "pattern"],
  ["arith", "geom", "math", "odd", "pattern"],
  ["alt", "geom", "math", "odd", "pattern", "compare"],
  ["alt", "square", "fib", "math", "pattern", "compare", "odd"],
  ["square", "fib", "alt", "geom", "math", "compare", "pattern", "odd"],
];

/** Deterministic question set: the same RNG state always yields the same questions. */
export function generateQuestionsSeeded(difficulty: number, count: number, rng: Rng): Question[] {
  const pool = POOLS[Math.max(0, Math.min(4, difficulty - 1))];
  const out: Question[] = [];
  let bag: string[] = [];
  while (out.length < count) {
    if (!bag.length) bag = shuffleR(rng, pool);
    out.push(GENS[bag.pop()!](rng, difficulty));
  }
  return out;
}
