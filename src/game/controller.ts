/* ============================================================
   TAVIBEE · NEON LINK — GameController
   Framework-agnostic mutable game state + interaction rules.
   The React layer hosts a canvas + rAF and calls these methods.
   Coordinates for particles/floaters live in GRID units so the
   renderer can stay resolution independent.
   ============================================================ */

import {
  Board,
  LevelResult,
  PALETTE,
  computeResult,
  evaluateBoard,
  inspectPath,
  isEndpoint,
  pairAward,
  rowOf,
  colOf,
} from "./core";
import { audio, haptic } from "./audio";

export type GameStatus = "playing" | "won" | "over";

export interface HudState {
  linked: number;
  total: number;
  covered: number;
  totalCells: number;
  score: number;
  combo: number;
  hints: number;
  elapsedMs: number;
  remainingMs: number;
  endless: boolean;
  status: GameStatus;
  paused: boolean;
  autoplay: boolean;
  needsFill: boolean;
  notice: string | null;
  noticeAt: number;
  zoneName: string;
  title: string;
  depth: number;
  moves: number;
  mistakes: number;
}

export interface Particle {
  kind: "spark" | "square" | "ring";
  gx: number;
  gy: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number; // grid units (fraction of a cell)
  rot: number;
  vr: number;
  grav: number;
}

export interface Floater {
  gx: number;
  gy: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
}

export interface DragState {
  pointerId: number;
  pairId: string;
  downCell: number;
  engaged: boolean;
  done: boolean;
  grabHead: boolean;
  redraw: boolean;
  lastCell: number;
  x: number;
  y: number;
}

interface AutoPlayState {
  queue: string[];
  qi: number;
  ci: number;
  acc: number;
  stepMs: number;
}

export interface ControllerHooks {
  onHud: (h: HudState) => void;
  onWin: (r: LevelResult) => void;
  onTimeout: (depth: number) => void;
}

export class GameController {
  board: Board;
  private hooks: ControllerHooks;

  paths: Record<string, number[]> = {};
  activeId: string | null = null;
  cursor = 0;
  cursorVisible = false;
  hoverCell = -1;
  pointerPos: { x: number; y: number } | null = null;

  status: GameStatus = "playing";
  paused = false;
  winPending = false;

  hintsUsed = 0;
  mistakes = 0;
  steps = 0;
  assist = false;
  combo = 0;
  maxCombo = 0;
  pairScore = 0;
  solvedOrder: string[] = [];
  private awardById: Record<string, number> = {};

  particles: Particle[] = [];
  floaters: Floater[] = [];
  shake = 0;

  hint: { pairId: string; start: number; until: number; segment?: number[] } | null = null;
  invalid: { cell: number; until: number } | null = null;
  justLinked: { id: string; at: number } | null = null;

  autoplay: AutoPlayState | null = null;

  notice: string | null = null;
  noticeAt = 0;
  hudNeedsFill = false;
  private lastRejectAt = 0;
  private lastExtendSfx = 0;
  private fillNoticed = false;

  now = 0;
  private elapsedBase = 0;
  private clockStart = 0;
  private winAt = 0;
  private frozenElapsed: number | null = null;
  private lastHudEmit = 0;

  drag: DragState | null = null;
  private pointerId: number | null = null;

  constructor(board: Board, hooks: ControllerHooks) {
    this.board = board;
    this.hooks = hooks;
    this.now = typeof performance !== "undefined" ? performance.now() : 0;
    this.clockStart = this.now;
    this.cursor = board.pairs[0]?.a ?? 0;
  }

  /* ---------------- Clock ---------------- */

  elapsedMs(): number {
    if (this.frozenElapsed !== null) return this.frozenElapsed;
    if (this.paused) return this.elapsedBase;
    return this.elapsedBase + Math.max(0, this.now - this.clockStart);
  }

  remainingMs(): number {
    return Math.max(0, this.board.limitMs - this.elapsedMs());
  }

  setPaused(p: boolean): void {
    if (this.paused === p) return;
    if (p) {
      this.elapsedBase = this.elapsedMs();
      this.paused = true;
    } else {
      this.paused = false;
      this.clockStart = performance.now();
    }
    this.emitHud();
  }

  /* ---------------- HUD snapshot ---------------- */

  emitHud(): void {
    const ws = evaluateBoard(this.board, this.paths);
    const needsFill = ws.linked === ws.totalPairs && ws.covered < ws.total && !this.winPending;
    this.hudNeedsFill = needsFill;
    const h: HudState = {
      linked: ws.linked,
      total: ws.totalPairs,
      covered: ws.covered,
      totalCells: ws.total,
      score: this.pairScore,
      combo: this.combo,
      hints: this.hintsUsed,
      elapsedMs: this.elapsedMs(),
      remainingMs: this.board.endless ? this.remainingMs() : 0,
      endless: this.board.endless,
      status: this.status,
      paused: this.paused,
      autoplay: !!this.autoplay,
      needsFill,
      notice: this.notice,
      noticeAt: this.noticeAt,
      zoneName: this.board.zoneName,
      title: this.board.title,
      depth: this.board.depth,
      moves: this.steps,
      mistakes: this.mistakes,
    };
    this.hooks.onHud(h);
  }

  /* ---------------- Lifecycle ---------------- */

  reset(): void {
    this.paths = {};
    this.activeId = null;
    this.drag = null;
    this.pointerId = null;
    this.pointerPos = null;
    this.status = "playing";
    this.paused = false;
    this.winPending = false;
    this.hintsUsed = 0;
    this.mistakes = 0;
    this.steps = 0;
    this.assist = false;
    this.combo = 0;
    this.maxCombo = 0;
    this.pairScore = 0;
    this.solvedOrder = [];
    this.awardById = {};
    this.particles = [];
    this.floaters = [];
    this.shake = 0;
    this.hint = null;
    this.invalid = null;
    this.justLinked = null;
    this.autoplay = null;
    this.notice = null;
    this.fillNoticed = false;
    this.frozenElapsed = null;
    this.elapsedBase = 0;
    this.clockStart = performance.now();
    this.now = performance.now();
    this.emitHud();
  }

  destroy(): void {
    this.drag = null;
    this.autoplay = null;
  }

  /* ---------------- Helpers ---------------- */

  private pairColor(id: string): string {
    return this.board.pairs.find((p) => p.id === id)?.color ?? "#25e5ff";
  }

  private cellCenter(cell: number): { gx: number; gy: number } {
    return { gx: colOf(cell, this.board.cols) + 0.5, gy: rowOf(cell, this.board.cols) + 0.5 };
  }

  private ownerOfCell(cell: number): string | null {
    for (const [id, p] of Object.entries(this.paths)) {
      if (p.includes(cell)) return id;
    }
    return null;
  }

  private rejectAt(cell: number, msg: string): void {
    const now = performance.now();
    this.invalid = { cell, until: now + 420 };
    this.shake = Math.max(this.shake, 4.5);
    if (now - this.lastRejectAt > 220) {
      this.lastRejectAt = now;
      this.mistakes++;
      audio.invalid();
      haptic(16);
      this.notice = msg;
      this.noticeAt = now;
    }
  }

  /* ---------------- Pointer / touch ---------------- */

  pointerDown(cell: number, px: number, py: number, pointerId: number): void {
    audio.unlock();
    this.now = performance.now();
    if (this.status !== "playing" || this.paused || this.winPending) return;
    if (this.autoplay) {
      this.cancelAutoSolve();
      return;
    }
    this.pointerPos = { x: px, y: py };
    if (cell < 0) return;
    this.cursor = cell;
    this.cursorVisible = true;

    const ep = isEndpoint(this.board, cell);
    if (ep) {
      this.beginEndpointGesture(ep.id, cell, pointerId, px, py);
      return;
    }

    if (this.activeId) {
      const k = this.activeId;
      this.drag = {
        pointerId,
        pairId: k,
        downCell: cell,
        engaged: true,
        done: false,
        grabHead: false,
        redraw: false,
        lastCell: cell,
        x: px,
        y: py,
      };
      this.pointerId = pointerId;
      this.extendToward(k, cell);
      this.emitHud();
      return;
    }

    const owner = this.ownerOfCell(cell);
    if (owner) {
      this.activeId = owner;
      const p = this.paths[owner] ?? [];
      const j = p.indexOf(cell);
      if (j >= 0 && j < p.length - 1) this.paths[owner] = p.slice(0, j + 1);
      audio.retrace();
      this.drag = {
        pointerId,
        pairId: owner,
        downCell: cell,
        engaged: true,
        done: false,
        grabHead: false,
        redraw: false,
        lastCell: cell,
        x: px,
        y: py,
      };
      this.pointerId = pointerId;
      this.emitHud();
    } else {
      this.rejectAt(cell, "Start on a glowing endpoint");
      this.emitHud();
    }
  }

  private beginEndpointGesture(k: string, cell: number, pointerId: number, px: number, py: number): void {
    this.activeId = k;
    const cur = this.paths[k] ? this.paths[k]!.slice() : [];
    let grabHead = false;
    let redraw = false;

    if (cur.length === 0) {
      this.paths[k] = [cell];
      audio.pickup();
      this.spawnPulseCell(cell, this.pairColor(k));
    } else if (cur[cur.length - 1] === cell) {
      redraw = inspectPath(this.board, k, cur).complete;
      audio.click();
    } else if (cur[0] === cell) {
      grabHead = true;
      redraw = inspectPath(this.board, k, cur).complete;
      audio.click();
    } else {
      this.paths[k] = [cell];
      audio.pickup();
      this.spawnPulseCell(cell, this.pairColor(k));
    }

    this.drag = {
      pointerId,
      pairId: k,
      downCell: cell,
      engaged: false,
      done: false,
      grabHead,
      redraw,
      lastCell: cell,
      x: px,
      y: py,
    };
    this.pointerId = pointerId;
    this.emitHud();
  }

  pointerMove(cell: number, px: number, py: number, pointerId: number): void {
    this.pointerPos = { x: px, y: py };
    this.hoverCell = cell;
    const d = this.drag;
    if (!d || d.pointerId !== pointerId) return;
    d.x = px;
    d.y = py;
    if (this.status !== "playing" || this.paused || this.winPending || d.done) return;
    if (cell < 0) return;

    if (!d.engaged) {
      if (cell === d.downCell) return;
      d.engaged = true;
      if (d.grabHead || d.redraw) {
        this.paths[d.pairId] = [d.downCell];
        d.redraw = false;
        d.grabHead = false;
      }
    }
    this.extendToward(d.pairId, cell);
    const tail = this.paths[d.pairId]?.[this.paths[d.pairId].length - 1];
    d.lastCell = tail ?? cell;
  }

  pointerUp(pointerId: number): void {
    if (this.drag && this.drag.pointerId === pointerId) this.drag = null;
    if (this.pointerId === pointerId) this.pointerId = null;
    this.pointerPos = null;
  }

  /* ---------------- Keyboard / D-pad intent ---------------- */

  moveCursor(dx: number, dy: number): void {
    audio.unlock();
    this.now = performance.now();
    if (this.status !== "playing" || this.paused || this.winPending || this.autoplay) return;

    const cols = this.board.cols;
    const rows = this.board.rows;
    let origin = this.cursor;
    if (this.activeId) {
      const p = this.paths[this.activeId];
      if (p && p.length) {
        origin = p[p.length - 1];
        if (inspectPath(this.board, this.activeId, p).complete) {
          this.paths[this.activeId] = [origin]; // begin a reroute from the endpoint
        }
      }
    }

    let target = origin;
    let guard = 0;
    while (guard++ < Math.max(rows, cols)) {
      const r = rowOf(target, cols);
      const c = colOf(target, cols);
      const nr = r + dy;
      const nc = c + dx;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) break;
      target = nr * cols + nc;
      if (!this.board.rocks.includes(target)) break;
    }

    this.cursor = target;
    this.cursorVisible = true;
    if (this.activeId) this.extendToward(this.activeId, target);
    this.emitHud();
  }

  activate(): void {
    audio.unlock();
    this.now = performance.now();
    if (this.status !== "playing" || this.paused || this.winPending) return;
    if (this.autoplay) {
      this.cancelAutoSolve();
      return;
    }
    const cell = this.cursor;
    const ep = isEndpoint(this.board, cell);
    if (ep) {
      this.beginEndpointGesture(ep.id, cell, -1, 0, 0);
      this.drag = null;
      this.pointerId = null;
      this.pointerPos = null;
      return;
    }
    if (this.activeId) {
      this.extendToward(this.activeId, cell);
      this.emitHud();
      return;
    }
    const owner = this.ownerOfCell(cell);
    if (owner) {
      this.activeId = owner;
      const p = this.paths[owner] ?? [];
      const j = p.indexOf(cell);
      if (j >= 0) this.paths[owner] = p.slice(0, j + 1);
      audio.retrace();
      this.emitHud();
    } else {
      this.rejectAt(cell, "Pick a glowing endpoint, then press ENTER");
      this.emitHud();
    }
  }

  undo(): void {
    audio.unlock();
    this.now = performance.now();
    if (this.status !== "playing" || this.paused || this.winPending) return;
    if (this.autoplay) {
      this.cancelAutoSolve();
      return;
    }
    if (this.activeId) {
      const p = this.paths[this.activeId];
      if (p && p.length > 1) {
        p.pop();
        audio.undo();
        this.emitHud();
        return;
      }
      this.activeId = null;
    }
    for (let i = this.solvedOrder.length - 1; i >= 0; i--) {
      const id = this.solvedOrder[i];
      const p = this.paths[id];
      if (p && p.length) {
        this.pairScore = Math.max(0, this.pairScore - (this.awardById[id] ?? 0));
        delete this.awardById[id];
        this.solvedOrder.splice(i, 1);
        delete this.paths[id];
        this.combo = Math.max(0, this.combo - 1);
        audio.undo();
        this.emitHud();
        return;
      }
    }
    const ids = Object.keys(this.paths).filter((id) => (this.paths[id]?.length ?? 0) > 0);
    if (ids.length) {
      delete this.paths[ids[ids.length - 1]];
      audio.undo();
      this.emitHud();
    }
  }

  showHint(): void {
    audio.unlock();
    this.now = performance.now();
    if (this.status !== "playing" || this.paused || this.winPending) return;
    if (this.autoplay) return;
    this.hintsUsed++;
    let id = this.activeId && this.solvedOrder.includes(this.activeId) === false ? this.activeId : null;
    if (!id) {
      id = this.board.pairs.find((p) => !inspectPath(this.board, p.id, this.paths[p.id] ?? []).complete)?.id ?? null;
    }
    if (!id) return;
    this.hint = { pairId: id, start: this.now, until: this.now + 2800 };
    audio.hint();
    this.notice = "Trace the glowing ghost route";
    this.noticeAt = this.now;
    this.spawnPulseCell(this.board.pairs.find((p) => p.id === id)!.a, this.pairColor(id));
    this.emitHud();
  }

  /** The unfinished pair a hint would reveal (null when every pair is linked). */
  pendingHintPair(): string | null {
    if (this.activeId && !this.solvedOrder.includes(this.activeId)) return this.activeId;
    return this.board.pairs.find((p) => !inspectPath(this.board, p.id, this.paths[p.id] ?? []).complete)?.id ?? null;
  }

  /** Show a hint whose route was fetched from the server (cloud levels). */
  applyServerHint(pairId: string, segment: number[]): void {
    this.now = performance.now();
    if (this.status !== "playing" || this.paused || this.winPending) return;
    this.hintsUsed++;
    this.hint = { pairId, start: this.now, until: this.now + 2800, segment };
    audio.hint();
    this.notice = "Trace the glowing ghost route";
    this.noticeAt = this.now;
    const pair = this.board.pairs.find((p) => p.id === pairId);
    if (pair) this.spawnPulseCell(pair.a, pair.color);
    this.emitHud();
  }

  startAutoSolve(): void {
    audio.unlock();
    if (this.status !== "playing" || this.winPending) return;
    this.paths = {};
    this.solvedOrder = [];
    this.awardById = {};
    this.combo = 0;
    this.pairScore = 0;
    this.activeId = null;
    this.drag = null;
    this.hint = null;
    this.hintsUsed += 5;
    this.assist = true;
    this.autoplay = {
      queue: this.board.pairs.map((p) => p.id),
      qi: 0,
      ci: 0,
      acc: 0,
      stepMs: 22,
    };
    audio.click();
    this.emitHud();
  }

  cancelAutoSolve(): void {
    this.autoplay = null;
    audio.click();
    this.emitHud();
  }

  /* ---------------- Path mutation ---------------- */

  private extendToward(k: string, target: number): void {
    const board = this.board;
    if (!this.paths[k]) return;
    let guard = 0;
    while (guard++ < board.rows + board.cols + 2) {
      const cur = this.paths[k]!;
      const last = cur[cur.length - 1];
      if (last === target) break;

      const j = cur.indexOf(target);
      if (j >= 0) {
        if (j < cur.length - 1) {
          this.paths[k] = cur.slice(0, j + 1);
          audio.retrace();
        }
        break;
      }

      const lr = rowOf(last, board.cols);
      const lc = colOf(last, board.cols);
      const tr = rowOf(target, board.cols);
      const tc = colOf(target, board.cols);
      let next: number;
      if (lr === tr) next = lc < tc ? last + 1 : last - 1;
      else if (lc === tc) next = lr < tr ? last + board.cols : last - board.cols;
      else if (Math.abs(tr - lr) >= Math.abs(tc - lc)) next = lr < tr ? last + board.cols : last - board.cols;
      else next = lc < tc ? last + 1 : last - 1;

      if (!this.tryAppend(k, next)) break;
    }
  }

  private tryAppend(k: string, x: number): boolean {
    const board = this.board;
    const cur = this.paths[k]!;
    const last = cur[cur.length - 1];
    if (last === x) return true;

    if (cur.includes(x)) {
      const j = cur.indexOf(x);
      this.paths[k] = cur.slice(0, j + 1);
      audio.retrace();
      return true;
    }
    if (board.rocks.includes(x)) {
      this.rejectAt(x, "Blocked square");
      return false;
    }
    if (Math.abs(rowOf(last, board.cols) - rowOf(x, board.cols)) + Math.abs(colOf(last, board.cols) - colOf(x, board.cols)) !== 1)
      return false;

    const foreign = isEndpoint(board, x);
    if (foreign && foreign.id !== k) {
      this.rejectAt(x, "That endpoint belongs to another signal");
      return false;
    }
    for (const [oid, p] of Object.entries(this.paths)) {
      if (oid === k) continue;
      if (p.includes(x)) {
        this.rejectAt(x, "Another link already uses that square");
        return false;
      }
    }

    cur.push(x);
    this.steps++;
    if (this.now - this.lastExtendSfx > 42) {
      this.lastExtendSfx = this.now;
      audio.extend();
    }
    if (cur.length % 1 === 0) this.spawnTrailSpark(x, this.pairColor(k));

    const res = inspectPath(board, k, cur);
    if (res.complete) this.completePair(k, false);
    return true;
  }

  private completePair(k: string, assist: boolean): void {
    const pair = this.board.pairs.find((p) => p.id === k);
    if (!pair) return;
    if (!this.solvedOrder.includes(k)) this.solvedOrder.push(k);
    this.justLinked = { id: k, at: this.now };

    this.spawnBurst(pair.b, pair.color, assist ? 10 : 24);
    this.spawnRing(pair.b, pair.color);

    if (!assist) {
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      const award = pairAward(this.combo);
      this.awardById[k] = award;
      this.pairScore += award;
      const c = this.cellCenter(pair.b);
      this.addFloater(c.gx, c.gy - 0.4, `+${award}`, pair.color, 22);
      audio.link(pair.freq);
      haptic([10, 35, 12]);
    } else {
      audio.link(pair.freq);
    }

    if (this.activeId === k) this.activeId = null;
    if (this.drag && this.drag.pairId === k) this.drag.done = true;

    const ws = evaluateBoard(this.board, this.paths);
    if (ws.win && !this.winPending) {
      this.winPending = true;
      this.winAt = this.now + 820;
      this.shake = Math.max(this.shake, 6);
    }
    this.emitHud();
  }

  private finalizeWin(): void {
    this.frozenElapsed = this.elapsedMs();
    this.status = "won";
    this.winPending = false;
    const result: LevelResult = {
      ...computeResult(this.board, this.frozenElapsed, this.hintsUsed, this.pairScore, this.maxCombo),
      mistakes: this.mistakes,
      steps: this.steps,
      paths: { ...this.paths },
    };
    this.spawnWinCelebration();
    audio.win();
    haptic([28, 50, 28, 50, 90]);
    this.hooks.onWin(result);
    this.emitHud();
  }

  /* ---------------- Particles & floaters ---------------- */

  private spawnTrailSpark(cell: number, color: string): void {
    const c = this.cellCenter(cell);
    this.particles.push({
      kind: "spark",
      gx: c.gx + (Math.random() - 0.5) * 0.2,
      gy: c.gy + (Math.random() - 0.5) * 0.2,
      vx: (Math.random() - 0.5) * 0.002,
      vy: -0.0015 - Math.random() * 0.002,
      life: 260 + Math.random() * 180,
      max: 440,
      color,
      size: 0.05 + Math.random() * 0.05,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.02,
      grav: 0.000004,
    });
    if (this.particles.length > 420) this.particles.splice(0, this.particles.length - 420);
  }

  private spawnPulseCell(cell: number, color: string): void {
    const c = this.cellCenter(cell);
    this.particles.push({
      kind: "ring",
      gx: c.gx,
      gy: c.gy,
      vx: 0,
      vy: 0,
      life: 420,
      max: 420,
      color,
      size: 0.24,
      rot: 0,
      vr: 0,
      grav: 0,
    });
  }

  private spawnRing(cell: number, color: string): void {
    const c = this.cellCenter(cell);
    this.particles.push({
      kind: "ring",
      gx: c.gx,
      gy: c.gy,
      vx: 0,
      vy: 0,
      life: 560,
      max: 560,
      color,
      size: 0.2,
      rot: 0,
      vr: 0,
      grav: 0,
    });
  }

  private spawnBurst(cell: number, color: string, count: number): void {
    const c = this.cellCenter(cell);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.002 + Math.random() * 0.0085;
      this.particles.push({
        kind: Math.random() < 0.4 ? "square" : "spark",
        gx: c.gx,
        gy: c.gy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 0.0015,
        life: 480 + Math.random() * 520,
        max: 1000,
        color: Math.random() < 0.25 ? "#ffffff" : color,
        size: 0.07 + Math.random() * 0.12,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.03,
        grav: 0.000006,
      });
    }
    if (this.particles.length > 460) this.particles.splice(0, this.particles.length - 460);
  }

  private addFloater(gx: number, gy: number, text: string, color: string, size: number): void {
    this.floaters.push({ gx, gy, text, color, life: 950, max: 950, size });
    if (this.floaters.length > 24) this.floaters.shift();
  }

  private spawnWinCelebration(): void {
    for (const p of this.board.pairs) this.spawnBurst(p.a, p.color, 16);
    for (let i = 0; i < 6; i++) {
      const cell = Math.floor(Math.random() * this.board.rows * this.board.cols);
      if (!this.board.rocks.includes(cell)) this.spawnBurst(cell, PALETTE[i % PALETTE.length].color, 14);
    }
  }

  /* ---------------- Frame update ---------------- */

  update(dt: number, now: number): void {
    this.now = now;

    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.gx += p.vx * dt;
      p.gy += p.vy * dt;
      p.vy += p.grav * dt;
      p.rot += p.vr * dt;
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      f.gy -= 0.0016 * dt;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 0.028);
    if (this.invalid && now > this.invalid.until) this.invalid = null;
    if (this.hint && now > this.hint.until) this.hint = null;
    if (this.justLinked && now - this.justLinked.at > 700) this.justLinked = null;
    if (this.notice && now - this.noticeAt > 1900) this.notice = null;

    if (this.paused) return;

    // autoplay sequencing
    if (this.autoplay) {
      const a = this.autoplay;
      a.acc += dt;
      let guard = 0;
      while (a.acc >= a.stepMs && guard++ < 10) {
        a.acc -= a.stepMs;
        const id = a.queue[a.qi];
        if (id == null) {
          this.autoplay = null;
          break;
        }
        const sol = this.board.solution[id];
        if (a.ci === 0) {
          this.paths[id] = [sol[0]];
          a.ci = 1;
        } else if (a.ci < sol.length) {
          const cell = sol[a.ci];
          this.paths[id]!.push(cell);
          this.spawnTrailSpark(cell, this.pairColor(id));
          a.ci++;
          if (a.ci >= sol.length) {
            this.completePair(id, true);
            a.qi++;
            a.ci = 0;
            if (a.qi >= a.queue.length) this.autoplay = null;
          }
        }
      }
    }

    // win schedule
    if (this.winPending && now >= this.winAt) this.finalizeWin();

    // endless countdown
    if (this.board.endless && this.status === "playing" && !this.winPending && !this.autoplay) {
      if (this.remainingMs() <= 0) {
        this.frozenElapsed = this.board.limitMs;
        this.status = "over";
        audio.timeout();
        haptic([90, 50, 140]);
        this.hooks.onTimeout(this.board.depth);
        this.emitHud();
      }
    }

    // gentle reminder when all signals are linked but board not full
    const ws = evaluateBoard(this.board, this.paths);
    if (ws.linked === ws.totalPairs && ws.covered < ws.total && !this.winPending) {
      if (!this.fillNoticed) {
        this.fillNoticed = true;
        this.notice = "All linked — fill every square!";
        this.noticeAt = now;
      }
    } else if (ws.covered < ws.total) {
      this.fillNoticed = false;
    }

    if (now - this.lastHudEmit > 130) {
      this.lastHudEmit = now;
      this.emitHud();
    }
  }
}
