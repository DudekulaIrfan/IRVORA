/* ============================================================
   TAVIBEE · NEON LINK — Canvas 2D renderer
   Draws the board, neon links, shape tokens, cursor, particles.
   ============================================================ */

import { Board, ShapeKind, colOf, hexA, rowOf } from "./core";
import { GameController } from "./controller";

export interface Layout {
  view: number;
  pad: number;
  cell: number;
  gap: number;
  step: number;
  ox: number;
  oy: number;
}

export function computeLayout(board: Board, view: number): Layout {
  const pad = Math.max(8, view * 0.032);
  const gap = Math.max(2, view * 0.012);
  const inner = view - pad * 2;
  const cell = (inner - gap * (board.cols - 1)) / board.cols;
  const step = cell + gap;
  const gridW = cell * board.cols + gap * (board.cols - 1);
  const gridH = cell * board.rows + gap * (board.rows - 1);
  const ox = (view - gridW) / 2;
  const oy = (view - gridH) / 2;
  return { view, pad, cell, gap, step, ox, oy };
}

export function cellAt(L: Layout, cols: number, rows: number, px: number, py: number, clamp = false): number {
  let c = Math.floor((px - L.ox) / L.step);
  let r = Math.floor((py - L.oy) / L.step);
  if (clamp) {
    c = Math.max(0, Math.min(cols - 1, c));
    r = Math.max(0, Math.min(rows - 1, r));
  }
  if (c < 0 || c >= cols || r < 0 || r >= rows) return -1;
  return r * cols + c;
}

const gxToX = (L: Layout, gx: number) => L.ox + gx * L.step - L.gap / 2;
const gyToY = (L: Layout, gy: number) => L.oy + gy * L.step - L.gap / 2;

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Draw one of the eight matching glyphs, centered at (cx,cy) with extent ~s. */
export function drawShape(
  ctx: CanvasRenderingContext2D,
  shape: ShapeKind,
  cx: number,
  cy: number,
  s: number,
): void {
  ctx.beginPath();
  switch (shape) {
    case "circle":
      ctx.arc(cx, cy, s, 0, Math.PI * 2);
      break;
    case "square":
      roundRectPath(ctx, cx - s * 0.82, cy - s * 0.82, s * 1.64, s * 1.64, s * 0.3);
      break;
    case "diamond":
      ctx.moveTo(cx, cy - s);
      ctx.lineTo(cx + s * 0.82, cy);
      ctx.lineTo(cx, cy + s);
      ctx.lineTo(cx - s * 0.82, cy);
      ctx.closePath();
      break;
    case "triangle":
      ctx.moveTo(cx, cy - s * 0.95);
      ctx.lineTo(cx + s * 0.92, cy + s * 0.72);
      ctx.lineTo(cx - s * 0.92, cy + s * 0.72);
      ctx.closePath();
      break;
    case "star": {
      const outer = s;
      const inner = s * 0.45;
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? outer : inner;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const x = cx + Math.cos(a) * rad;
        const y = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    }
    case "hex":
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 3;
        const x = cx + Math.cos(a) * s;
        const y = cy + Math.sin(a) * s;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      break;
    case "bolt":
      ctx.moveTo(cx + s * 0.28, cy - s);
      ctx.lineTo(cx - s * 0.58, cy + s * 0.16);
      ctx.lineTo(cx - s * 0.06, cy + s * 0.16);
      ctx.lineTo(cx - s * 0.28, cy + s);
      ctx.lineTo(cx + s * 0.62, cy - s * 0.22);
      ctx.lineTo(cx + s * 0.08, cy - s * 0.22);
      ctx.closePath();
      break;
    case "heart":
      ctx.moveTo(cx, cy + s * 0.82);
      ctx.bezierCurveTo(cx - s * 1.28, cy - s * 0.05, cx - s * 0.58, cy - s * 1.02, cx, cy - s * 0.34);
      ctx.bezierCurveTo(cx + s * 0.58, cy - s * 1.02, cx + s * 1.28, cy - s * 0.05, cx, cy + s * 0.82);
      ctx.closePath();
      break;
  }
}

function tracePoints(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]): void {
  if (pts.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  ctrl: GameController,
  L: Layout,
  t: number,
): void {
  const { board } = ctrl;
  const cols = board.cols;
  const rows = board.rows;
  const cell = L.cell;

  ctx.clearRect(0, 0, L.view, L.view);
  ctx.save();
  if (ctrl.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * ctrl.shake, (Math.random() - 0.5) * ctrl.shake);
  }

  /* ---- Board cabinet ---- */
  roundRectPath(ctx, 1, 1, L.view - 2, L.view - 2, 20);
  const bg = ctx.createLinearGradient(0, 0, 0, L.view);
  bg.addColorStop(0, "#111c46");
  bg.addColorStop(0.5, "#0b1435");
  bg.addColorStop(1, "#070d26");
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.save();
  ctx.shadowColor = "rgba(34,211,238,0.45)";
  ctx.shadowBlur = 22;
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(59,130,246,0.85)";
  ctx.stroke();
  ctx.restore();

  // corner screws
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  for (const [sx, sy] of [
    [16, 16],
    [L.view - 16, 16],
    [16, L.view - 16],
    [L.view - 16, L.view - 16],
  ]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const covered = new Set<number>();
  for (const p of Object.values(ctrl.paths)) for (const x of p) covered.add(x);

  /* ---- Cells ---- */
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const x = L.ox + c * L.step;
      const y = L.oy + r * L.step;
      if (board.rocks.includes(i)) {
        // Retro blocker block
        roundRectPath(ctx, x, y, cell, cell, cell * 0.2);
        const rg = ctx.createLinearGradient(x, y, x, y + cell);
        rg.addColorStop(0, "#3a2c72");
        rg.addColorStop(1, "#190f3f");
        ctx.fillStyle = rg;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#05010f";
        ctx.stroke();
        // hazard chevrons
        ctx.save();
        roundRectPath(ctx, x + cell * 0.16, y + cell * 0.16, cell * 0.68, cell * 0.68, cell * 0.14);
        ctx.clip();
        ctx.strokeStyle = "rgba(255,177,59,0.55)";
        ctx.lineWidth = cell * 0.12;
        for (let k = -2; k < 4; k++) {
          ctx.beginPath();
          ctx.moveTo(x + k * cell * 0.34, y + cell * 0.9);
          ctx.lineTo(x + (k + 1.4) * cell * 0.34, y + cell * 0.1);
          ctx.stroke();
        }
        ctx.restore();
        // rivets
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        for (const [rx, ry] of [
          [x + cell * 0.2, y + cell * 0.2],
          [x + cell * 0.8, y + cell * 0.2],
          [x + cell * 0.2, y + cell * 0.8],
          [x + cell * 0.8, y + cell * 0.8],
        ]) {
          ctx.beginPath();
          ctx.arc(rx, ry, Math.max(1.6, cell * 0.05), 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }

      roundRectPath(ctx, x, y, cell, cell, cell * 0.22);
      ctx.fillStyle = (r + c) % 2 === 0 ? "rgba(255,255,255,0.045)" : "rgba(255,255,255,0.02)";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(150,120,255,0.16)";
      ctx.stroke();

      // fill reminder for uncovered cells once every pair is linked
      if (ctrl.hudNeedsFill && !covered.has(i)) {
        const a = 0.1 + 0.09 * (0.5 + 0.5 * Math.sin(t / 200 + i));
        roundRectPath(ctx, x + 1.5, y + 1.5, cell - 3, cell - 3, cell * 0.2);
        ctx.fillStyle = `rgba(255,226,61,${a})`;
        ctx.fill();
        ctx.setLineDash([cell * 0.16, cell * 0.14]);
        ctx.lineDashOffset = -t / 60;
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(255,226,61,0.7)";
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  /* ---- Hint ghost route ---- */
  if (ctrl.hint && t < ctrl.hint.until) {
    const id = ctrl.hint.pairId;
    const pair = board.pairs.find((p) => p.id === id);
    const sol = ctrl.hint.segment ?? board.solution[id];
    if (pair && sol) {
      const pts = sol.map((x) => ({ x: gxToX(L, colOf(x, cols) + 0.5), y: gyToY(L, rowOf(x, cols) + 0.5) }));
      const fade = Math.min(1, (ctrl.hint.until - t) / 500);
      const pulse = 0.55 + 0.35 * Math.sin(t / 130);
      ctx.save();
      ctx.globalAlpha = fade * pulse;
      tracePoints(ctx, pts);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = cell * 0.5;
      ctx.strokeStyle = hexA(pair.color, 0.22);
      ctx.shadowColor = pair.glow;
      ctx.shadowBlur = 22;
      ctx.stroke();
      ctx.setLineDash([cell * 0.2, cell * 0.22]);
      ctx.lineDashOffset = -t / 40;
      ctx.lineWidth = cell * 0.16;
      ctx.strokeStyle = "#ffffff";
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.restore();
    }
  }

  /* ---- Links ---- */
  for (const pair of board.pairs) {
    const p = ctrl.paths[pair.id];
    if (!p || p.length < 2) continue;
    const pts = p.map((x) => ({ x: gxToX(L, colOf(x, cols) + 0.5), y: gyToY(L, rowOf(x, cols) + 0.5) }));
    const isActive = ctrl.activeId === pair.id;
    const linked = ctrl.solvedOrder.includes(pair.id);

    // outer glow
    ctx.save();
    tracePoints(ctx, pts);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = cell * 0.62;
    ctx.strokeStyle = hexA(pair.color, linked ? 0.2 : 0.16);
    ctx.shadowColor = pair.glow;
    ctx.shadowBlur = isActive ? 26 : 16;
    ctx.stroke();
    ctx.restore();

    // main tube
    ctx.save();
    tracePoints(ctx, pts);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = cell * 0.44;
    const tg = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y);
    tg.addColorStop(0, hexA(pair.color, 0.82));
    tg.addColorStop(0.5, pair.color);
    tg.addColorStop(1, hexA(pair.color, 0.92));
    ctx.strokeStyle = tg;
    ctx.shadowColor = pair.glow;
    ctx.shadowBlur = isActive ? 18 : 10;
    ctx.stroke();
    ctx.restore();

    // bright core
    ctx.save();
    tracePoints(ctx, pts);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = cell * 0.16;
    ctx.strokeStyle = "rgba(255,255,255,0.78)";
    ctx.stroke();
    ctx.restore();

    // flowing energy dashes
    ctx.save();
    tracePoints(ctx, pts);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash([cell * 0.16, cell * 0.3]);
    ctx.lineDashOffset = -t / 26;
    ctx.lineWidth = cell * 0.08;
    ctx.strokeStyle = hexA("#ffffff", 0.55);
    ctx.stroke();
    ctx.restore();
  }

  /* ---- Rubber tail while dragging ---- */
  const drag = ctrl.drag;
  if (drag && ctrl.pointerPos && ctrl.status === "playing") {
    const pair = board.pairs.find((p) => p.id === drag.pairId);
    const p = ctrl.paths[drag.pairId];
    if (pair && p && p.length) {
      const last = p[p.length - 1];
      const lx = gxToX(L, colOf(last, cols) + 0.5);
      const ly = gyToY(L, rowOf(last, cols) + 0.5);
      const px = ctrl.pointerPos.x;
      const py = ctrl.pointerPos.y;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowColor = pair.glow;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = hexA(pair.color, 0.55);
      ctx.lineWidth = cell * 0.4;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(px, py, cell * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ---- Endpoint tokens (shape + colour) ---- */
  for (const pair of board.pairs) {
    for (const endpoint of [pair.a, pair.b]) {
      const cx = gxToX(L, colOf(endpoint, cols) + 0.5);
      const cy = gyToY(L, rowOf(endpoint, cols) + 0.5);
      const R = cell * 0.4;
      const isActive = ctrl.activeId === pair.id;
      const isHint = ctrl.hint?.pairId === pair.id;
      const just = ctrl.justLinked?.id === pair.id;
      const pulse = 0.5 + 0.5 * Math.sin(t / 170 + endpoint);

      // halo
      const haloR = R * (1.35 + (isActive || isHint ? 0.22 * pulse : 0.08 * pulse));
      const hg = ctx.createRadialGradient(cx, cy, R * 0.4, cx, cy, haloR * 1.5);
      hg.addColorStop(0, hexA(pair.color, isActive || isHint ? 0.5 : 0.32));
      hg.addColorStop(1, hexA(pair.color, 0));
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // active / hint orbit ring
      if (isActive || isHint || just) {
        ctx.save();
        ctx.setLineDash([R * 0.5, R * 0.34]);
        ctx.lineDashOffset = -t / 30;
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = hexA("#ffffff", 0.85);
        ctx.beginPath();
        ctx.arc(cx, cy, R * 1.18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // bright chip
      ctx.save();
      ctx.shadowColor = pair.glow;
      ctx.shadowBlur = 18;
      const cg = ctx.createLinearGradient(cx, cy - R, cx, cy + R);
      cg.addColorStop(0, "#ffffff");
      cg.addColorStop(0.25, pair.color);
      cg.addColorStop(1, hexA(pair.color, 0.75));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // dark core
      ctx.fillStyle = "#0a0420";
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.62, 0, Math.PI * 2);
      ctx.fill();

      // matching glyph
      ctx.save();
      ctx.shadowColor = pair.glow;
      ctx.shadowBlur = 10;
      ctx.fillStyle = pair.color;
      drawShape(ctx, pair.shape, cx, cy + R * 0.04, R * 0.52);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ---- Keyboard cursor ---- */
  if (ctrl.cursorVisible && ctrl.status === "playing" && !ctrl.drag) {
    const c = ctrl.cursor;
    const x = L.ox + colOf(c, cols) * L.step;
    const y = L.oy + rowOf(c, cols) * L.step;
    const a = 0.55 + 0.35 * Math.sin(t / 120);
    ctx.save();
    roundRectPath(ctx, x + cell * 0.05, y + cell * 0.05, cell * 0.9, cell * 0.9, cell * 0.24);
    ctx.fillStyle = "rgba(255,255,255,0.07)";
    ctx.fill();
    ctx.setLineDash([cell * 0.2, cell * 0.15]);
    ctx.lineDashOffset = -t / 42;
    ctx.lineWidth = 3;
    ctx.strokeStyle = `rgba(255,255,255,${a})`;
    ctx.shadowColor = "#25e5ff";
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.restore();
  }

  /* ---- Invalid marker ---- */
  if (ctrl.invalid && t < ctrl.invalid.until) {
    const c = ctrl.invalid.cell;
    const x = L.ox + colOf(c, cols) * L.step;
    const y = L.oy + rowOf(c, cols) * L.step;
    const k = (ctrl.invalid.until - t) / 420;
    ctx.save();
    roundRectPath(ctx, x + 2, y + 2, cell - 4, cell - 4, cell * 0.22);
    ctx.fillStyle = `rgba(255,84,112,${0.22 * k})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255,84,112,${0.9 * k})`;
    ctx.lineWidth = cell * 0.1;
    ctx.lineCap = "round";
    const p = cell * 0.28;
    ctx.beginPath();
    ctx.moveTo(x + p, y + p);
    ctx.lineTo(x + cell - p, y + cell - p);
    ctx.moveTo(x + cell - p, y + p);
    ctx.lineTo(x + p, y + cell - p);
    ctx.stroke();
    ctx.restore();
  }

  /* ---- Particles ---- */
  for (const p of ctrl.particles) {
    const x = gxToX(L, p.gx);
    const y = gyToY(L, p.gy);
    const a = Math.max(0, Math.min(1, p.life / p.max));
    ctx.save();
    ctx.globalAlpha = a;
    if (p.kind === "ring") {
      const prog = 1 - p.life / p.max;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2 + 3 * (1 - prog);
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(x, y, p.size * cell + prog * cell * 1.15, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === "square") {
      const s = p.size * cell;
      ctx.translate(x, y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.fillRect(-s / 2, -s / 2, s, s);
    } else {
      const s = p.size * cell;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, s / 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---- Floating score text ---- */
  for (const f of ctrl.floaters) {
    const x = gxToX(L, f.gx);
    const y = gyToY(L, f.gy);
    const a = Math.max(0, Math.min(1, f.life / 320));
    const px = Math.max(12, f.size * (cell / 46));
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `${px}px "Press Start 2P", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(4,1,15,0.95)";
    ctx.strokeText(f.text, x, y);
    ctx.fillStyle = f.color;
    ctx.shadowColor = f.color;
    ctx.shadowBlur = 14;
    ctx.fillText(f.text, x, y);
    ctx.restore();
  }

  ctx.restore();
}
