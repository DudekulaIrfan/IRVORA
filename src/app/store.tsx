/* ============================================================
   IRVORA · App Store & Isolated Player State
   Completely local (IndexedDB on browsers, SQLite on Android APK).
   No online auth, no Supabase, zero cross-player contamination.
   ============================================================ */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { audio, setHapticsEnabled } from "../game/audio";
import type { Category, ModeId, TrackId } from "../lib/challenges";
import { storageService, type PlayerWorkspace } from "../lib/storage/service";
import type {
  BestScoreRecord,
  GameHistoryEntry,
  GameSession,
  LevelAttempt,
  ModeOverview,
  PlayerAchievementRecord,
  PlayerProfile,
  PlayerProgression,
  PlayerSettings,
  PlayerStatistics,
  ResultSnapshot,
  StorageHealth,
  TrackLevelStatus,
} from "../lib/storage/types";
import type { ScoreBreakdown } from "../lib/scoring";

export interface Toast {
  id: number;
  msg: string;
  kind: "info" | "success" | "error" | "achievement";
}

export interface ContinueTarget {
  mode: ModeId;
  track: TrackId;
  number: number;
}

interface StoreCtx {
  booting: boolean;
  dbError: string | null;
  storageHealth: StorageHealth | null;
  knownProfiles: PlayerProfile[];
  workspace: PlayerWorkspace | null;
  profile: PlayerProfile | null;
  settings: PlayerSettings;
  progression: PlayerProgression[];
  bestScores: BestScoreRecord[];
  attempts: LevelAttempt[];
  achievements: PlayerAchievementRecord[];
  statistics: PlayerStatistics | null;
  history: GameHistoryEntry[];
  modeOverview: ModeOverview[];
  continueTarget: ContinueTarget;
  toasts: Toast[];
  toast: (msg: string, kind?: Toast["kind"]) => void;
  route: string[];
  navigate: (path: string) => void;

  enterArena: (name: string, avatarId?: string) => Promise<{ isNew: boolean }>;
  switchToPlayerPrompt: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  retryInit: () => Promise<void>;
  updateProfile: (patch: { displayName?: string; avatarId?: string; endlessBest?: number }) => Promise<void>;
  updateSettings: (patch: Partial<Omit<PlayerSettings, "playerId" | "updatedAt">>) => Promise<void>;
  getTrackStatuses: (mode: ModeId, track: TrackId, windowSize: number) => TrackLevelStatus[];
  isUnlocked: (mode: ModeId, track: TrackId, number: number) => boolean;
  startSession: (args: { mode: ModeId; track: TrackId; category: Category; levelNumber: number; levelName: string }) => Promise<GameSession>;
  commitAttempt: (args: {
    sessionId: string;
    mode: ModeId;
    track: TrackId;
    category: Category;
    levelId: string;
    levelNumber: number;
    levelName: string;
    seed: number;
    generatorVersion: number;
    success: boolean;
    reason: string | null;
    timeSeconds: number;
    accuracy: number;
    mistakes: number;
    hintsUsed: number;
    reactionMs: number | null;
    parSeconds: number;
    difficulty: 1 | 2 | 3 | 4 | 5;
    basePoints: number;
    maxScore: number;
    stats: { label: string; value: string }[];
  }) => Promise<ResultSnapshot>;
}

const Ctx = createContext<StoreCtx | null>(null);
export const useStore = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useStore outside provider");
  return c;
};

const FALLBACK_SETTINGS: PlayerSettings = {
  playerId: "",
  sound: true,
  music: false,
  bgAnim: true,
  vibration: true,
  theme: "dark",
  touchPad: "auto",
  updatedAt: "",
};

const parseHash = () => (window.location.hash.replace(/^#\/?/, "") || "dashboard").split("/").filter(Boolean);

export type { ScoreBreakdown };

export function StoreProvider({ children }: { children: ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  const [storageHealth, setStorageHealth] = useState<StorageHealth | null>(null);
  const [knownProfiles, setKnownProfiles] = useState<PlayerProfile[]>([]);
  const [workspace, setWorkspace] = useState<PlayerWorkspace | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [route, setRoute] = useState<string[]>(parseHash);

  const toastId = useRef(0);
  const activePlayerIdRef = useRef<string | null>(null);
  activePlayerIdRef.current = workspace?.profile.playerId ?? null;

  const toast = useCallback((msg: string, k: Toast["kind"] = "info") => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, msg, kind: k }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), k === "achievement" ? 4200 : 3200);
  }, []);

  // Routing
  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const navigate = useCallback((path: string) => {
    const h = `#/${path.replace(/^\/+/, "")}`;
    if (window.location.hash !== h) window.location.hash = h;
    else setRoute(parseHash());
    window.scrollTo({ top: 0 });
  }, []);

  // Settings side effects (theme, audio, haptics, bgAnim)
  const settings = workspace?.settings ?? FALLBACK_SETTINGS;
  useEffect(() => {
    audio.configure({ sound: settings.sound, music: settings.music });
    setHapticsEnabled(settings.vibration);
    document.documentElement.classList.toggle("light", settings.theme === "light");
    document.documentElement.classList.toggle("no-bg-anim", !settings.bgAnim);
  }, [settings]);

  // Boot local DB and restore last active player if present
  const boot = useCallback(async () => {
    setBooting(true);
    setDbError(null);
    try {
      const health = await storageService.init();
      setStorageHealth(health);
      if (health.warning) toast(health.warning, "info");
      const profiles = await storageService.listProfiles();
      setKnownProfiles(profiles);
      const restored = await storageService.restoreLastSession();
      setWorkspace(restored);
    } catch (e) {
      setDbError(e instanceof Error ? e.message : "Failed to initialize IRVORA local database.");
    } finally {
      setBooting(false);
    }
  }, [toast]);

  useEffect(() => {
    void boot();
  }, [boot]);

  const refreshWorkspace = useCallback(async () => {
    const pid = activePlayerIdRef.current;
    const profiles = await storageService.listProfiles();
    setKnownProfiles(profiles);
    if (!pid) return;
    const ws = await storageService.loadPlayerWorkspace(pid);
    setWorkspace(ws);
  }, []);

  const enterArena = useCallback(async (rawName: string, avatarId?: string) => {
    // Finish any pending write, clear current memory state, load independent profile
    await storageService.flushPendingWrites();
    setWorkspace(null);
    const res = await storageService.enterArena(rawName, avatarId);
    setWorkspace(res.workspace);
    const profiles = await storageService.listProfiles();
    setKnownProfiles(profiles);
    navigate("dashboard");
    return { isNew: res.isNew };
  }, [navigate]);

  const switchToPlayerPrompt = useCallback(async () => {
    await storageService.flushPendingWrites();
    storageService.setActivePlayerIdPreference(null);
    setWorkspace(null);
    navigate("dashboard");
  }, [navigate]);

  const updateProfile = useCallback(
    async (patch: { displayName?: string; avatarId?: string; endlessBest?: number }) => {
      const pid = activePlayerIdRef.current;
      if (!pid) return;
      const updated = await storageService.updatePlayerProfile(pid, patch);
      setWorkspace((prev) => (prev && prev.profile.playerId === pid ? { ...prev, profile: updated } : prev));
      setKnownProfiles(await storageService.listProfiles());
    },
    [],
  );

  const updateSettings = useCallback(async (patch: Partial<Omit<PlayerSettings, "playerId" | "updatedAt">>) => {
    const pid = activePlayerIdRef.current;
    if (!pid) return;
    const cur = workspace?.settings ?? FALLBACK_SETTINGS;
    const next: PlayerSettings = {
      ...cur,
      ...patch,
      playerId: pid,
      updatedAt: new Date().toISOString(),
    };
    setWorkspace((prev) => (prev && prev.profile.playerId === pid ? { ...prev, settings: next } : prev));
    await storageService.savePlayerSettings(next);
  }, [workspace?.settings]);

  const modeOverview = useMemo<ModeOverview[]>(
    () => (workspace ? storageService.getModeOverviewFromWorkspace(workspace) : []),
    [workspace],
  );

  const continueTarget = useMemo<ContinueTarget>(() => {
    if (!workspace) return { mode: "easy", track: "mixed", number: 1 };
    const mode = workspace.profile.lastMode ?? "easy";
    const track = workspace.profile.lastTrack ?? "mixed";
    const prog = workspace.progression.find((p) => p.mode === mode && p.track === track);
    const num = Math.max(1, prog?.highestUnlocked ?? 1);
    return { mode, track, number: num };
  }, [workspace]);

  const getTrackStatuses = useCallback(
    (mode: ModeId, track: TrackId, windowSize: number) => {
      if (!workspace) return [];
      return storageService.getTrackStatusesFromWorkspace(workspace, mode, track, windowSize);
    },
    [workspace],
  );

  const isUnlocked = useCallback(
    (mode: ModeId, track: TrackId, number: number) => {
      if (number <= 1) return true;
      if (!workspace) return false;
      const prog = workspace.progression.find((p) => p.mode === mode && p.track === track);
      if (!prog) return number === 1;
      return number <= prog.highestUnlocked || prog.completedLevels.includes(number - 1);
    },
    [workspace],
  );

  const startSession = useCallback(
    async (args: { mode: ModeId; track: TrackId; category: Category; levelNumber: number; levelName: string }) => {
      const pid = activePlayerIdRef.current;
      if (!pid) throw new Error("No active player profile.");
      return storageService.startSession({ playerId: pid, ...args });
    },
    [],
  );

  const commitAttempt = useCallback<StoreCtx["commitAttempt"]>(async (args) => {
    const pid = activePlayerIdRef.current;
    if (!pid) throw new Error("No active player profile.");
    const { snapshot, workspace: updatedWs } = await storageService.recordAttemptOutcome({
      ...args,
      playerId: pid,
    });
    // Only update if same player is still active
    if (activePlayerIdRef.current === pid) {
      setWorkspace(updatedWs);
      const profiles = await storageService.listProfiles();
      setKnownProfiles(profiles);
    }
    return snapshot;
  }, []);

  const value: StoreCtx = {
    booting,
    dbError,
    storageHealth,
    knownProfiles,
    workspace,
    profile: workspace?.profile ?? null,
    settings,
    progression: workspace?.progression ?? [],
    bestScores: workspace?.bestScores ?? [],
    attempts: workspace?.attempts ?? [],
    achievements: workspace?.achievements ?? [],
    statistics: workspace?.statistics ?? null,
    history: workspace?.history ?? [],
    modeOverview,
    continueTarget,
    toasts,
    toast,
    route,
    navigate,
    enterArena,
    switchToPlayerPrompt,
    refreshWorkspace,
    retryInit: boot,
    updateProfile,
    updateSettings,
    getTrackStatuses,
    isUnlocked,
    startSession,
    commitAttempt,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
