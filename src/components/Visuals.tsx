/* ============================================================
   TAVIBEE · NEON LINK — shared visuals
   Icon set · pair ShapeIcon · animated Bee mascot ·
   synthwave RetroBackground · CRT overlay · StarRow
   ============================================================ */

import type { CSSProperties, ReactNode } from "react";
import type { ShapeKind } from "../game/core";

/* ---------------- Icon set (stroke/fill currentColor) ---------------- */

export type IconName =
  | "play"
  | "pause"
  | "soundOn"
  | "soundOff"
  | "music"
  | "crt"
  | "bulb"
  | "undo"
  | "reset"
  | "home"
  | "grid"
  | "help"
  | "close"
  | "lock"
  | "arrowRight"
  | "arrowLeft"
  | "trophy"
  | "bolt"
  | "check"
  | "target"
  | "keyboard"
  | "touch"
  | "star";

const P: Record<IconName, ReactNode> = {
  play: <polygon points="7 4 20 12 7 20 7 4" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="6" y="4" width="4.2" height="16" rx="1.2" fill="currentColor" stroke="none" />
      <rect x="13.8" y="4" width="4.2" height="16" rx="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  soundOn: (
    <>
      <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4z" fill="currentColor" stroke="none" />
      <path d="M16 9a4.5 4.5 0 0 1 0 6" />
      <path d="M18.4 6.6a8 8 0 0 1 0 10.8" />
    </>
  ),
  soundOff: (
    <>
      <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4z" fill="currentColor" stroke="none" />
      <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" />
    </>
  ),
  music: (
    <>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
    </>
  ),
  crt: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  bulb: (
    <>
      <path d="M9.2 18h5.6" />
      <path d="M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2.2h5.2c0-1 .4-1.7 1-2.2A6 6 0 0 0 12 3z" />
    </>
  ),
  undo: (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h11.5a5 5 0 0 1 0 10H10" />
    </>
  ),
  reset: (
    <>
      <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" />
      <path d="M3 3v5h5" />
    </>
  ),
  home: (
    <>
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5.5 10.5V20h13v-9.5" />
      <path d="M9.5 20v-5.5h5V20" />
    </>
  ),
  grid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.4 9.2a2.6 2.6 0 1 1 3.6 2.5c-.8.3-1 1-1 1.8" />
      <circle cx="12" cy="17" r="0.7" fill="currentColor" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.2" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  arrowRight: <path d="M4 12h15M13 5.5 19.5 12 13 18.5" />,
  arrowLeft: <path d="M20 12H5M11 5.5 4.5 12 11 18.5" />,
  trophy: (
    <>
      <path d="M8 21h8M12 17v4" />
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <path d="M7 6H4.2v.6A3.2 3.2 0 0 0 7 9.8M17 6h2.8v.6A3.2 3.2 0 0 1 17 9.8" />
    </>
  ),
  bolt: <path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5z" fill="currentColor" stroke="none" />,
  check: <path d="M4 12.5 9.5 18 20 6" />,
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="0.8" fill="currentColor" />
    </>
  ),
  keyboard: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2.2" />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6.5 14h.01M17.5 14h.01M9.5 14h5" />
    </>
  ),
  touch: (
    <>
      <path d="M9 11.5V6.2a2 2 0 0 1 4 0v5" />
      <path d="M13 11.2V4.5a2 2 0 0 1 4 0v9.2" />
      <path d="M17 10.6a2 2 0 0 1 4 0v3.6a7 7 0 0 1-7 7h-1.4a7 7 0 0 1-5.5-2.7L4 15.6a2 2 0 0 1 3-2.6l2 1.9" />
    </>
  ),
  star: (
    <path
      d="M12 2.2l2.95 6.2 6.8.85-5 4.66 1.3 6.74L12 17.3l-6.05 3.35 1.3-6.74-5-4.66 6.8-.85L12 2.2z"
      fill="currentColor"
      stroke="none"
    />
  ),
};

export function Icon({
  name,
  size = 22,
  className,
  style,
}: {
  name: IconName;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {P[name]}
    </svg>
  );
}

/* ---------------- Pair shape glyph (SVG, matches canvas) ---------------- */

export function ShapeIcon({
  shape,
  color,
  size = 26,
  className,
}: {
  shape: ShapeKind;
  color: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="-12 -12 24 24" className={className} aria-hidden="true">
      <g fill={color} style={{ filter: `drop-shadow(0 0 4px ${color})` }}>
        {shape === "circle" && <circle r="8.5" />}
        {shape === "square" && <rect x="-7.4" y="-7.4" width="14.8" height="14.8" rx="2.6" />}
        {shape === "diamond" && <path d="M0 -9.5 8 0 0 9.5 -8 0 Z" />}
        {shape === "triangle" && <path d="M0 -9.5 9 7 -9 7 Z" />}
        {shape === "star" && (
          <path d="M0 -10 L2.9 -3.2 L10 -2.6 L4.6 2.1 L6.2 9.2 L0 5.4 L-6.2 9.2 L-4.6 2.1 L-10 -2.6 L-2.9 -3.2 Z" />
        )}
        {shape === "hex" && <path d="M0 -9.5 8.2 -4.7 8.2 4.7 0 9.5 -8.2 4.7 -8.2 -4.7 Z" />}
        {shape === "bolt" && <path d="M2.6 -10 -5.6 1.6 -0.6 1.6 -2.6 10 6 -2.4 0.8 -2.4 Z" />}
        {shape === "heart" && (
          <path d="M0 8.4 C-9 1.4 -8.4 -6 -3.6 -6 C-1.4 -6 0 -4.4 0 -3.2 C0 -4.4 1.4 -6 3.6 -6 C8.4 -6 9 1.4 0 8.4 Z" />
        )}
      </g>
    </svg>
  );
}

/* ---------------- Star rating ---------------- */

export function StarRow({ n, size = 20, animate = false }: { n: number; size?: number; animate?: boolean }) {
  return (
    <div className="flex items-center justify-center gap-1.5">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`star-dot ${i < n ? "star-on" : "star-off"} ${animate && i < n ? "anim-star" : ""}`}
          style={animate ? { animationDelay: `${0.35 + i * 0.24}s`, fontSize: size } : { fontSize: size }}
        >
          ★
        </span>
      ))}
    </div>
  );
}

/* ---------------- Animated neon Bee mascot ---------------- */

export function BeeMascot({ size = 168, className = "" }: { size?: number; className?: string }) {
  return (
    <div className={`bee-float bee-glow inline-block ${className}`} style={{ width: size, height: size * 0.92 }}>
      <svg width={size} height={size * 0.92} viewBox="0 0 200 184" role="img" aria-label="Tavi the neon bee">
        <defs>
          <linearGradient id="beeBody" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff3a0" />
            <stop offset="0.45" stopColor="#ffd23d" />
            <stop offset="1" stopColor="#ff9d2e" />
          </linearGradient>
          <radialGradient id="beeCheek" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ff7aa8" stopOpacity="0.95" />
            <stop offset="1" stopColor="#ff7aa8" stopOpacity="0" />
          </radialGradient>
          <clipPath id="beeBodyClip">
            <ellipse cx="100" cy="106" rx="54" ry="48" />
          </clipPath>
        </defs>

        {/* wings */}
        <ellipse
          className="bee-wing-l"
          cx="66"
          cy="58"
          rx="30"
          ry="20"
          fill="rgba(196,244,255,0.72)"
          stroke="#bff7ff"
          strokeWidth="3"
          style={{ transformBox: "fill-box", transformOrigin: "80% 90%" }}
        />
        <ellipse
          className="bee-wing-r"
          cx="134"
          cy="58"
          rx="30"
          ry="20"
          fill="rgba(196,244,255,0.72)"
          stroke="#bff7ff"
          strokeWidth="3"
          style={{ transformBox: "fill-box", transformOrigin: "20% 90%" }}
        />

        {/* antennae */}
        <path d="M86 64 C80 48 74 42 68 36" fill="none" stroke="#2a1650" strokeWidth="5" strokeLinecap="round" />
        <circle cx="66" cy="34" r="7" fill="#25e5ff" stroke="#04010f" strokeWidth="3" />
        <path d="M114 64 C120 48 126 42 132 36" fill="none" stroke="#2a1650" strokeWidth="5" strokeLinecap="round" />
        <circle cx="134" cy="34" r="7" fill="#ff41d9" stroke="#04010f" strokeWidth="3" />

        {/* body */}
        <ellipse cx="100" cy="106" rx="54" ry="48" fill="url(#beeBody)" stroke="#04010f" strokeWidth="6" />
        <g clipPath="url(#beeBodyClip)">
          <rect x="60" y="70" width="15" height="80" rx="7" fill="#241159" transform="rotate(-6 67 110)" />
          <rect x="93" y="62" width="16" height="92" rx="8" fill="#241159" />
          <rect x="126" y="70" width="15" height="80" rx="7" fill="#241159" transform="rotate(6 133 110)" />
          <ellipse cx="80" cy="84" rx="20" ry="12" fill="#ffffff" opacity="0.28" />
        </g>

        {/* face */}
        <circle cx="82" cy="100" r="11" fill="#ffffff" stroke="#04010f" strokeWidth="3.5" />
        <circle cx="118" cy="100" r="11" fill="#ffffff" stroke="#04010f" strokeWidth="3.5" />
        <circle cx="84" cy="102" r="5.4" fill="#1a0b3d" />
        <circle cx="116" cy="102" r="5.4" fill="#1a0b3d" />
        <circle cx="86" cy="100" r="1.8" fill="#ffffff" />
        <circle cx="118" cy="100" r="1.8" fill="#ffffff" />
        <circle cx="72" cy="118" r="9" fill="url(#beeCheek)" />
        <circle cx="128" cy="118" r="9" fill="url(#beeCheek)" />
        <path d="M90 120 Q100 130 110 120" fill="none" stroke="#04010f" strokeWidth="4.5" strokeLinecap="round" />

        {/* stinger + feet */}
        <path d="M94 150 L100 166 L106 150 Z" fill="#04010f" />
        <ellipse cx="82" cy="153" rx="10" ry="5" fill="#04010f" />
        <ellipse cx="118" cy="153" rx="10" ry="5" fill="#04010f" />
      </svg>
    </div>
  );
}

/* ---------------- Animated retro background ---------------- */

export function RetroBackground() {
  return (
    <div className="retro-bg" aria-hidden="true">
      <div className="bg-sun" />
      <div className="bg-stars" />
      <div className="bg-stars-2" />
      <div className="bg-stars-3" />
      <div className="bg-grid-floor" />
      <div className="bg-orb" style={{ width: 280, height: 280, left: "6%", top: "16%", background: "#ff41d9" }} />
      <div
        className="bg-orb"
        style={{ width: 320, height: 320, right: "4%", top: "30%", background: "#25e5ff", animationDelay: "-4s" }}
      />
      <div
        className="bg-orb"
        style={{
          width: 240,
          height: 240,
          left: "42%",
          bottom: "2%",
          background: "#8dff3f",
          opacity: 0.2,
          animationDelay: "-7s",
        }}
      />
    </div>
  );
}

/* ---------------- CRT overlay ---------------- */

export function CrtOverlay({ on }: { on: boolean }) {
  if (!on) return null;
  return (
    <div className="crt-overlay" aria-hidden="true">
      <div className="crt-flicker" />
      <div className="crt-scanlines" />
      <div className="crt-bar" />
      <div className="crt-vignette" />
    </div>
  );
}
