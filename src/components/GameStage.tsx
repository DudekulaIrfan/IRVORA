/* ============================================================
   TAVIBEE · NEON LINK — GameStage
   Owns the square canvas, DPR resize, rAF loop and pointer
   capture. Exposes an imperative StageApi for keyboard /
   on-screen D-pad / toolbar actions.
   ============================================================ */

import { useEffect, useRef } from "react";
import type { Board, LevelResult } from "../game/core";
import { GameController, type HudState } from "../game/controller";
import { cellAt, computeLayout, renderGame } from "../game/render";

export interface StageApi {
  moveCursor: (dx: number, dy: number) => void;
  activate: () => void;
  undo: () => void;
  hint: () => void;
  reset: () => void;
  autoSolve: () => void;
  stopAuto: () => void;
  setPaused: (p: boolean) => void;
  pendingHintPair: () => string | null;
  hintWith: (pairId: string, segment: number[]) => void;
}

interface Props {
  board: Board;
  apiRef: { current: StageApi | null };
  onHud: (h: HudState) => void;
  onWin: (r: LevelResult) => void;
  onTimeout: (depth: number) => void;
}

export default function GameStage({ board, apiRef, onHud, onWin, onTimeout }: Props) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cbRef = useRef({ onHud, onWin, onTimeout });
  cbRef.current = { onHud, onWin, onTimeout };

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const ctrl = new GameController(board, {
      onHud: (h) => cbRef.current.onHud(h),
      onWin: (r) => cbRef.current.onWin(r),
      onTimeout: (d) => cbRef.current.onTimeout(d),
    });
    ctrl.emitHud();

    const api: StageApi = {
      moveCursor: (dx, dy) => ctrl.moveCursor(dx, dy),
      activate: () => ctrl.activate(),
      undo: () => ctrl.undo(),
      hint: () => ctrl.showHint(),
      reset: () => ctrl.reset(),
      autoSolve: () => ctrl.startAutoSolve(),
      stopAuto: () => ctrl.cancelAutoSolve(),
      setPaused: (p) => ctrl.setPaused(p),
      pendingHintPair: () => ctrl.pendingHintPair(),
      hintWith: (pairId, segment) => ctrl.applyServerHint(pairId, segment),
    };
    apiRef.current = api;

    let view = 320;
    let dpr = Math.min(2.5, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
    let layout = computeLayout(board, view);

    const resize = () => {
      const cs = window.getComputedStyle(wrap);
      const availW =
        wrap.clientWidth - parseFloat(cs.paddingLeft || "0") - parseFloat(cs.paddingRight || "0");
      const availH =
        wrap.clientHeight - parseFloat(cs.paddingTop || "0") - parseFloat(cs.paddingBottom || "0");
      const v = Math.max(224, Math.floor(Math.min(availW, availH, 680)));
      view = v;
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      canvas.style.width = `${v}px`;
      canvas.style.height = `${v}px`;
      canvas.width = Math.floor(v * dpr);
      canvas.height = Math.floor(v * dpr);
      layout = computeLayout(board, v);
    };
    resize();

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(wrap);
    else window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", resize);
    const vv = window.visualViewport;
    if (vv && typeof vv.addEventListener === "function") vv.addEventListener("resize", resize);

    const toLocal = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
      const { x, y } = toLocal(e);
      const cell = cellAt(layout, board.cols, board.rows, x, y, false);
      ctrl.pointerDown(cell, x, y, e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      const { x, y } = toLocal(e);
      const cell = cellAt(layout, board.cols, board.rows, x, y, true);
      ctrl.pointerMove(cell, x, y, e.pointerId);
    };
    const onUp = (e: PointerEvent) => {
      ctrl.pointerUp(e.pointerId);
    };
    const onCancel = (e: PointerEvent) => ctrl.pointerUp(e.pointerId);

    const hasPointerEvents = "PointerEvent" in window;
    if (hasPointerEvents) {
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerup", onUp);
      canvas.addEventListener("pointercancel", onCancel);
    } else {
      // Fallback for very old mobile browsers without PointerEvent support.
      const tLocal = (t: Touch) => {
        const r = canvas.getBoundingClientRect();
        return { x: t.clientX - r.left, y: t.clientY - r.top };
      };
      const tDown = (e: TouchEvent) => {
        e.preventDefault();
        const t = e.changedTouches[0];
        if (!t) return;
        const { x, y } = tLocal(t);
        ctrl.pointerDown(cellAt(layout, board.cols, board.rows, x, y, false), x, y, 1);
      };
      const tMove = (e: TouchEvent) => {
        e.preventDefault();
        const t = e.changedTouches[0];
        if (!t) return;
        const { x, y } = tLocal(t);
        ctrl.pointerMove(cellAt(layout, board.cols, board.rows, x, y, true), x, y, 1);
      };
      const tUp = (e: TouchEvent) => {
        e.preventDefault();
        ctrl.pointerUp(1);
      };
      canvas.addEventListener("touchstart", tDown, { passive: false });
      canvas.addEventListener("touchmove", tMove, { passive: false });
      canvas.addEventListener("touchend", tUp, { passive: false });
      canvas.addEventListener("touchcancel", tUp, { passive: false });
      (canvas as unknown as { __irvoraTouchCleanup?: () => void }).__irvoraTouchCleanup = () => {
        canvas.removeEventListener("touchstart", tDown);
        canvas.removeEventListener("touchmove", tMove);
        canvas.removeEventListener("touchend", tUp);
        canvas.removeEventListener("touchcancel", tUp);
      };
    }

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctrl.update(dt, now);
      renderGame(ctx, ctrl, layout, now);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      else window.removeEventListener("resize", resize);
      window.removeEventListener("orientationchange", resize);
      if (vv && typeof vv.removeEventListener === "function") vv.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      ctrl.destroy();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  return (
    <div ref={wrapRef} className="relative flex min-h-0 w-full flex-1 items-center justify-center p-1.5 sm:p-3">
      <canvas
        ref={canvasRef}
        className="block touch-none select-none rounded-[20px]"
        style={{ touchAction: "none", WebkitUserSelect: "none", userSelect: "none" }}
        aria-label="Link puzzle board. Drag or use arrow keys and Enter."
        role="application"
      />
    </div>
  );
}
