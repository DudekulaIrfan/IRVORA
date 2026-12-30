/* ============================================================
   IRVORA · Name-Only Player Entry & Local Profile Selector
   Zero email, zero password, zero Google login, zero cloud auth.
   Type any player name and press Enter to play independently.
   ============================================================ */

import { useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { Brain, Database, HardDrive, Lightbulb, Play, Puzzle, TriangleAlert, Upload, User, Users, Zap } from "lucide-react";
import { useStore } from "./store";
import { storageService, validatePlayerName } from "../lib/storage/service";
import { Avatar, Field, IrvoraLogo, IrvoraLogoMark, Spinner, StorageBadge, fmtDateTime } from "./ui";

function isCoarsePointerDevice(): boolean {
  try {
    if (typeof window === "undefined") return false;
    if (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) return true;
    return "ontouchstart" in window;
  } catch {
    return false;
  }
}

export function Splash({ label = "Initializing local arena…" }: { label?: string }) {
  return (
    <div className="flex app-min-h-screen flex-col items-center justify-center gap-6">
      <motion.div
        initial={{ scale: 0.6, opacity: 0, rotate: -18 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 160, damping: 14 }}
        className="drop-shadow-[0_0_30px_rgba(0,229,255,.45)]"
      >
        <IrvoraLogoMark size={96} />
      </motion.div>
      <div className="text-center">
        <div className="font-display text-3xl font-black tracking-[0.24em] text-gradient">IRVORA</div>
        <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.35em] text-[var(--muted)]">The Challenge Arena</div>
      </div>
      <div className="h-1.5 w-56 overflow-hidden rounded-full bg-[var(--track)]">
        <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-violet-500 [animation:loadbar_1.1s_ease-in-out_infinite]" />
      </div>
      <p className="text-sm text-[var(--muted)]">{label}</p>
    </div>
  );
}

export function DatabaseRecoveryScreen({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="mx-auto flex app-min-h-screen max-w-xl flex-col justify-center gap-4 px-5 py-10">
      <IrvoraLogo size={46} />
      <div className="card space-y-4 border-rose-500/40 p-6">
        <div className="flex items-center gap-3 text-rose-400">
          <TriangleAlert size={28} />
          <h1 className="font-display text-xl font-bold">Local Storage Recovery</h1>
        </div>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          IRVORA could not open its local database safely. Existing player data has <b>not</b> been wiped or reset.
          If you are in Private/Incognito browsing or another tab holds an older database version, close other tabs or switch to a standard browser window.
        </p>
        <div className="rounded-xl bg-[var(--surface-2)] p-3 font-mono text-xs text-rose-300">{error}</div>
        <button type="button" className="btn btn-primary w-fit" onClick={onRetry}>Retry Database Connection</button>
      </div>
    </div>
  );
}

export function LoginScreen() {
  const { enterArena, knownProfiles, storageHealth, refreshWorkspace, toast } = useStore();
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const submitName = async (targetName: string) => {
    const vErr = validatePlayerName(targetName);
    if (vErr) {
      setErr(vErr);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const cleanName = targetName.trim().replace(/\s+/g, " ");
      const { isNew } = await enterArena(cleanName);
      toast(
        isNew
          ? `Welcome to IRVORA, ${cleanName}! New local profile created.`
          : `Welcome back, ${cleanName}! Saved progress restored.`,
        "success",
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not load player profile.");
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitName(name);
  };

  const onImportBackup = async (file: File) => {
    setBusy(true);
    setErr(null);
    try {
      const text = await file.text();
      const raw = JSON.parse(text);
      const bundle = storageService.validateBackupBundle(raw);
      const res = await storageService.driver.importBundle(bundle, "skip-existing");
      await refreshWorkspace();
      toast(
        `Backup imported: ${res.importedProfiles} profile(s) restored, ${res.skippedProfiles} existing skipped.`,
        "success",
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Invalid backup file.");
    } finally {
      setBusy(false);
    }
  };

  const features = [
    { i: <Puzzle size={17} />, t: "Puzzle", c: "#22d3ee" },
    { i: <Brain size={17} />, t: "Memory", c: "#a855f7" },
    { i: <Lightbulb size={17} />, t: "Logic", c: "#3b82f6" },
    { i: <Zap size={17} />, t: "Speed", c: "#ff9f1c" },
  ];

  return (
    <div className="mx-auto grid app-min-h-screen w-full max-w-6xl items-center gap-8 px-4 py-8 lg:grid-cols-[1.08fr_1fr] lg:gap-14">
      {/* Hero branding */}
      <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-center lg:text-left">
        <div className="flex justify-center lg:justify-start">
          <IrvoraLogo size={58} />
        </div>
        <h1 className="mt-7 font-display text-3xl font-black leading-tight sm:text-5xl">
          Think Fast. <span className="text-gradient">Play Smart.</span>
          <br />
          Reach the Next Level.
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-[15px] leading-relaxed text-[var(--muted)] lg:mx-0">
          Unlimited procedurally generated challenges across <b>Easy</b>, <b>Medium</b>, and <b>Difficult</b> modes.
          Enter your name to create or resume your personal local profile — works completely offline with zero external accounts.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-2 lg:justify-start">
          {features.map((x) => (
            <span
              key={x.t}
              className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold"
              style={{ borderColor: `${x.c}44`, background: `${x.c}12`, color: x.c }}
            >
              {x.i} {x.t}
            </span>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 text-xs text-[var(--muted)] lg:justify-start">
          <StorageBadge engine={storageHealth?.engine ?? "indexeddb"} />
          <span className="inline-flex items-center gap-1.5">
            {storageHealth?.engine === "sqlite" ? <HardDrive size={13} /> : <Database size={13} />}
            Independent local profiles stored on this device
          </span>
        </div>
      </motion.section>

      {/* Name-only Player Entry Card */}
      <motion.section initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="card mx-auto w-full max-w-md p-5 sm:p-7">
        <div className="mb-5">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-cyan-400">IRVORA – THE CHALLENGE ARENA</p>
          <h2 className="mt-1 font-display text-2xl font-black">Player Entry</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Type your name to start fresh or continue your saved progress.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Field
            label="Player Name"
            value={name}
            onChange={(v) => {
              setName(v);
              if (err) setErr(null);
            }}
            placeholder="e.g. IRFAN or SALMA"
            autoComplete="nickname"
            maxLength={24}
            autoFocus={!isCoarsePointerDevice()}
            icon={<User size={17} />}
            error={err}
            hint="Case-insensitive matching · Each name has completely separate scores & levels"
          />

          <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
            {busy ? <Spinner size={18} /> : <Play size={18} />}
            {busy ? "Loading Profile…" : "ENTER ARENA"}
          </button>
        </form>

        {/* Quick profile switcher if existing players exist on this device */}
        {knownProfiles.length > 0 && (
          <div className="mt-6 border-t border-[var(--border)] pt-5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                <Users size={13} /> Existing Players on This Device
              </span>
              <span className="text-[11px] text-[var(--muted)]">{knownProfiles.length} saved</span>
            </div>
            <div className="grid max-h-48 gap-2 overflow-y-auto pr-1">
              {knownProfiles.map((p) => (
                <button
                  key={p.playerId}
                  type="button"
                  disabled={busy}
                  onClick={() => void submitName(p.displayName)}
                  className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-2.5 text-left transition hover:border-cyan-400/50"
                >
                  <Avatar value={p.avatarId} name={p.displayName} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{p.displayName}</div>
                    <div className="truncate text-[11px] text-[var(--muted)]">
                      Last active {fmtDateTime(p.lastActiveAt)} · {p.lastMode.toUpperCase()} Lv {p.lastLevelNumber}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-cyan-400">Play ›</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Restore backup option */}
        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onImportBackup(file);
              e.target.value = "";
            }}
          />
          <button type="button" className="btn btn-ghost btn-sm w-full" onClick={() => fileRef.current?.click()} disabled={busy}>
            <Upload size={15} /> Restore Backup JSON
          </button>
          <p className="mt-2.5 text-center text-[11px] leading-relaxed text-[var(--muted)]">
            Local name profiles store data on this device without passwords. Anyone using this device can switch to an existing name.
          </p>
        </div>
      </motion.section>
    </div>
  );
}
