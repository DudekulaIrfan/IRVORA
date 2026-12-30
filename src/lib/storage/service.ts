/* ============================================================
   IRVORA · Unified Local Storage & Progression Service
   • Browser (Desktop/Laptop/Android Chrome/iOS Safari) -> IndexedDB (IRVORA_LOCAL_DATABASE)
   • Android APK (Capacitor) -> Native SQLite (irvora.db)
   • Complete per-player isolation via internal UUID playerId
   • Safe legacy migration, backup validation & local leaderboard
   ============================================================ */

import { Capacitor } from "@capacitor/core";
import { MODES, TRACKS, type ModeId, type TrackId } from "../challenges";
import type { Category } from "../generators";
import { ACHIEVEMENTS } from "../levels";
import { computeScore } from "../scoring";
import { IndexedDbDriver } from "./idbDriver";
import { LocalFallbackDriver } from "./localFallbackDriver";
import { NativeSqliteDriver } from "./sqliteDriver";
import {
  DB_VERSION,
  type BackupBundle,
  type BestScoreRecord,
  type CommitAttemptInput,
  type GameHistoryEntry,
  type GameSession,
  type IrvoraStorageDriver,
  type LeaderboardPeriod,
  type LevelAttempt,
  type LevelCompletion,
  type LocalLeaderRow,
  type ModeOverview,
  type PlayerAchievementRecord,
  type PlayerProfile,
  type PlayerProgression,
  type PlayerSettings,
  type PlayerStatistics,
  type ResultSnapshot,
  type StorageHealth,
  type TrackLevelStatus,
  type TrackSummary,
} from "./types";

const ACTIVE_PLAYER_PREF = "irvora-active-player-id";

export function normalizePlayerName(raw: string): { displayName: string; normalizedName: string } {
  const displayName = raw.trim().replace(/\s+/g, " ");
  return {
    displayName,
    normalizedName: displayName.toLowerCase(),
  };
}

export function validatePlayerName(raw: string): string | null {
  const { displayName } = normalizePlayerName(raw);
  if (displayName.length < 2) return "Enter a player name (at least 2 characters).";
  if (displayName.length > 24) return "Player name must be 24 characters or fewer.";
  return null;
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 3) | 8).toString(16);
  });
}

export function defaultPlayerSettings(playerId: string): PlayerSettings {
  return {
    playerId,
    sound: true,
    music: false,
    bgAnim: true,
    vibration: true,
    theme: "dark",
    touchPad: "auto",
    updatedAt: new Date().toISOString(),
  };
}

function initialProgressionRows(playerId: string, now: string): PlayerProgression[] {
  const rows: PlayerProgression[] = [];
  for (const m of MODES) {
    for (const t of TRACKS) {
      rows.push({
        key: `${playerId}:${m.id}:${t.id}`,
        playerId,
        mode: m.id,
        track: t.id,
        highestUnlocked: 1,
        highestCompleted: 0,
        currentLevel: 1,
        completedLevels: [],
        updatedAt: now,
      });
    }
  }
  return rows;
}

function initialStatsRow(playerId: string, now: string): PlayerStatistics {
  return {
    playerId,
    totalScore: 0,
    bestSingleScore: 0,
    totalCompletedLevels: 0,
    totalAttempts: 0,
    totalWins: 0,
    totalStars: 0,
    totalTimeSeconds: 0,
    achievementsCount: 0,
    updatedAt: now,
  };
}

export interface PlayerWorkspace {
  profile: PlayerProfile;
  settings: PlayerSettings;
  progression: PlayerProgression[];
  bestScores: BestScoreRecord[];
  attempts: LevelAttempt[];
  completions: LevelCompletion[];
  achievements: PlayerAchievementRecord[];
  statistics: PlayerStatistics;
  history: GameHistoryEntry[];
}

export class IrvoraStorageService {
  driver: IrvoraStorageDriver;
  private initialized = false;
  private writeChain: Promise<unknown> = Promise.resolve();

  constructor(driver?: IrvoraStorageDriver) {
    if (driver) {
      this.driver = driver;
    } else if (typeof window !== "undefined") {
      try {
        if (Capacitor.isNativePlatform()) {
          this.driver = new NativeSqliteDriver();
        } else {
          this.driver = new IndexedDbDriver();
        }
      } catch {
        this.driver = new IndexedDbDriver();
      }
    } else {
      this.driver = new LocalFallbackDriver();
    }
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.writeChain.then(fn, fn);
    this.writeChain = next.catch(() => {});
    return next;
  }

  /** Wait for any pending write operation before switching players cleanly. */
  async flushPendingWrites(): Promise<void> {
    await this.writeChain.catch(() => {});
  }

  async init(): Promise<StorageHealth> {
    // Primary engine first; on ANY failure fall back so the app always opens.
    try {
      const health = await this.driver.init();
      if (!this.initialized) {
        await this.runSafeMigrations();
        this.initialized = true;
      }
      return health;
    } catch (primaryErr) {
      if (this.driver.engine === "localstorage" || this.driver.engine === "memory") {
        throw primaryErr;
      }
      try {
        this.driver = new LocalFallbackDriver();
        const health = await this.driver.init();
        if (!this.initialized) {
          await this.runSafeMigrations();
          this.initialized = true;
        }
        return {
          ...health,
          warning:
            health.engine === "memory"
              ? "Browser storage is blocked (private mode?). Progress will last for this session only."
              : "IndexedDB is unavailable in this browser — using on-device backup storage instead.",
        };
      } catch {
        throw primaryErr;
      }
    }
  }

  private async runSafeMigrations(): Promise<void> {
    const existingMeta = await this.driver.getMetadata("schema_version");
    if (!existingMeta) {
      await this.driver.setMetadata("schema_version", DB_VERSION);
      await this.driver.setMetadata("created_at", new Date().toISOString());
      await this.driver.setMetadata("engine", this.driver.engine);
    }

    // Safe non-destructive inspection & migration of any pre-IRVORA local records.
    const migrated = await this.driver.getMetadata("legacy_migrated_v1");
    if (migrated) return;

    try {
      if (typeof localStorage !== "undefined") {
        const legacyEndless = Number(localStorage.getItem("nexora-endless-best") || localStorage.getItem("irvora-endless-best") || 0);
        const legacySettingsRaw = localStorage.getItem("nexora-settings-v1");
        const legacyDbRaw = localStorage.getItem("nexora-local-db-v1");

        if (legacyDbRaw) {
          const parsed = JSON.parse(legacyDbRaw) as {
            users?: Array<{ id?: string; username?: string; full_name?: string; avatar_url?: string; created_at?: string }>;
          };
          if (Array.isArray(parsed?.users)) {
            for (const u of parsed.users) {
              const candidateName = (u.full_name || u.username || "").trim();
              if (!candidateName) continue;
              const { displayName, normalizedName } = normalizePlayerName(candidateName);
              const existing = await this.driver.getProfileByNormalizedName(normalizedName);
              if (!existing) {
                const pid = u.id || makeUuid();
                const now = new Date().toISOString();
                await this.driver.createPlayer(
                  {
                    playerId: pid,
                    displayName,
                    normalizedName,
                    avatarId: u.avatar_url || "preset:a1",
                    createdAt: u.created_at || now,
                    lastActiveAt: now,
                    lastMode: "easy",
                    lastTrack: "mixed",
                    lastLevelNumber: 1,
                    endlessBest: Number.isFinite(legacyEndless) ? legacyEndless : 0,
                  },
                  defaultPlayerSettings(pid),
                  initialProgressionRows(pid, now),
                  initialStatsRow(pid, now),
                );
              }
            }
          }
          await this.driver.setMetadata("legacy_backup_snapshot", legacyDbRaw);
        }

        if (legacySettingsRaw) {
          await this.driver.setMetadata("legacy_settings_snapshot", legacySettingsRaw);
        }
        if (legacyEndless > 0) {
          await this.driver.setMetadata("legacy_endless_best", legacyEndless);
        }
      }
      await this.driver.setMetadata("legacy_migrated_v1", true);
    } catch {
      // Never delete or fail boot on malformed legacy browser data.
    }
  }

  getActivePlayerIdPreference(): string | null {
    try {
      return typeof localStorage !== "undefined" ? localStorage.getItem(ACTIVE_PLAYER_PREF) : null;
    } catch {
      return null;
    }
  }

  setActivePlayerIdPreference(playerId: string | null): void {
    try {
      if (typeof localStorage === "undefined") return;
      if (playerId) localStorage.setItem(ACTIVE_PLAYER_PREF, playerId);
      else localStorage.removeItem(ACTIVE_PLAYER_PREF);
    } catch {
      // private mode
    }
  }

  async restoreLastSession(): Promise<PlayerWorkspace | null> {
    await this.init();
    const id = this.getActivePlayerIdPreference();
    if (!id) return null;
    const p = await this.driver.getProfileById(id);
    if (!p) {
      this.setActivePlayerIdPreference(null);
      return null;
    }
    return this.loadPlayerWorkspace(p.playerId);
  }

  async listProfiles(): Promise<PlayerProfile[]> {
    await this.init();
    return this.driver.listProfiles();
  }

  /** Name-only login: loads existing profile by normalized name or creates a fresh independent one. */
  async enterArena(rawName: string, avatarId = "preset:a1"): Promise<{ workspace: PlayerWorkspace; isNew: boolean }> {
    return this.enqueue(async () => {
      await this.init();
      const err = validatePlayerName(rawName);
      if (err) throw new Error(err);

      const { displayName, normalizedName } = normalizePlayerName(rawName);
      const existing = await this.driver.getProfileByNormalizedName(normalizedName);
      if (existing) {
        const updated: PlayerProfile = {
          ...existing,
          lastActiveAt: new Date().toISOString(),
        };
        await this.driver.updateProfile(updated);
        this.setActivePlayerIdPreference(updated.playerId);
        const workspace = await this.loadPlayerWorkspace(updated.playerId);
        return { workspace, isNew: false };
      }

      const playerId = makeUuid();
      const now = new Date().toISOString();
      const legacyBestMeta = await this.driver.getMetadata("legacy_endless_best");
      const allProfiles = await this.driver.listProfiles();
      const seededEndless = allProfiles.length === 0 && typeof legacyBestMeta?.value === "number" ? legacyBestMeta.value : 0;

      const profile: PlayerProfile = {
        playerId,
        displayName,
        normalizedName,
        avatarId,
        createdAt: now,
        lastActiveAt: now,
        lastMode: "easy",
        lastTrack: "mixed",
        lastLevelNumber: 1,
        endlessBest: seededEndless,
      };
      const settings = defaultPlayerSettings(playerId);
      const progression = initialProgressionRows(playerId, now);
      const stats = initialStatsRow(playerId, now);

      await this.driver.createPlayer(profile, settings, progression, stats);
      this.setActivePlayerIdPreference(playerId);
      const workspace = await this.loadPlayerWorkspace(playerId);
      return { workspace, isNew: true };
    });
  }

  async loadPlayerWorkspace(playerId: string): Promise<PlayerWorkspace> {
    const profile = await this.driver.getProfileById(playerId);
    if (!profile) throw new Error("Player profile not found in local storage.");
    const now = new Date().toISOString();
    const [settings, progression, bestScores, attempts, completions, achievements, statistics, history] = await Promise.all([
      this.driver.getSettings(playerId),
      this.driver.getPlayerProgression(playerId),
      this.driver.getBestScores(playerId),
      this.driver.getAttempts(playerId, 400),
      this.driver.getCompletions(playerId),
      this.driver.getAchievements(playerId),
      this.driver.getStatistics(playerId),
      this.driver.getHistory(playerId, 400),
    ]);

    return {
      profile,
      settings: settings ?? defaultPlayerSettings(playerId),
      progression: progression.length ? progression : initialProgressionRows(playerId, now),
      bestScores,
      attempts,
      completions,
      achievements,
      statistics: statistics ?? initialStatsRow(playerId, now),
      history,
    };
  }

  async updatePlayerProfile(playerId: string, patch: { displayName?: string; avatarId?: string; endlessBest?: number }): Promise<PlayerProfile> {
    return this.enqueue(async () => {
      const current = await this.driver.getProfileById(playerId);
      if (!current) throw new Error("Player profile not found.");

      let nextDisplay = current.displayName;
      let nextNormalized = current.normalizedName;
      if (patch.displayName !== undefined) {
        const err = validatePlayerName(patch.displayName);
        if (err) throw new Error(err);
        const norm = normalizePlayerName(patch.displayName);
        if (norm.normalizedName !== current.normalizedName) {
          const collision = await this.driver.getProfileByNormalizedName(norm.normalizedName);
          if (collision && collision.playerId !== playerId) {
            throw new Error(`A local profile named "${collision.displayName}" already exists.`);
          }
        }
        nextDisplay = norm.displayName;
        nextNormalized = norm.normalizedName;
      }

      const updated: PlayerProfile = {
        ...current,
        displayName: nextDisplay,
        normalizedName: nextNormalized,
        avatarId: patch.avatarId ?? current.avatarId,
        endlessBest: patch.endlessBest !== undefined ? Math.max(current.endlessBest ?? 0, patch.endlessBest) : current.endlessBest,
        lastActiveAt: new Date().toISOString(),
      };
      await this.driver.updateProfile(updated);
      return updated;
    });
  }

  async savePlayerSettings(settings: PlayerSettings): Promise<void> {
    return this.enqueue(() => this.driver.saveSettings({ ...settings, updatedAt: new Date().toISOString() }));
  }

  async startSession(args: {
    playerId: string;
    mode: ModeId;
    track: TrackId;
    category: Category;
    levelNumber: number;
    levelName: string;
  }): Promise<GameSession> {
    return this.enqueue(async () => {
      const unlocked = await this.isLevelUnlocked(args.playerId, args.mode, args.track, args.levelNumber);
      if (!unlocked) {
        throw new Error("Complete the previous level to unlock this challenge.");
      }
      const session: GameSession = {
        sessionId: makeUuid(),
        playerId: args.playerId,
        mode: args.mode,
        track: args.track,
        category: args.category,
        levelNumber: args.levelNumber,
        levelName: args.levelName,
        startedAt: new Date().toISOString(),
        endedAt: null,
        status: "active",
      };
      await this.driver.saveSession(session);
      return session;
    });
  }

  async isLevelUnlocked(playerId: string, mode: ModeId, track: TrackId, levelNumber: number): Promise<boolean> {
    if (levelNumber <= 1) return true;
    const allProg = await this.driver.getPlayerProgression(playerId);
    const prog = allProg.find((p) => p.mode === mode && p.track === track);
    if (!prog) return levelNumber === 1;
    return levelNumber <= prog.highestUnlocked || prog.completedLevels.includes(levelNumber - 1);
  }

  getModeOverviewFromWorkspace(ws: PlayerWorkspace): ModeOverview[] {
    return MODES.map((m) => {
      const byTrack = {} as Record<TrackId, TrackSummary>;
      let completedAll = 0;
      let totalScore = 0;
      let bestScore = 0;
      let stars = 0;
      let attempts = 0;

      for (const t of TRACKS) {
        const prog = ws.progression.find((p) => p.mode === m.id && p.track === t.id);
        const scores = ws.bestScores.filter((b) => b.mode === m.id && b.track === t.id);
        const completed = prog?.completedLevels.length ?? 0;
        const highestUnlocked = Math.max(1, prog?.highestUnlocked ?? 1, (prog?.highestCompleted ?? 0) + 1);
        const trackTotalScore = scores.reduce((s, x) => s + x.bestScore, 0);
        const trackBestScore = scores.reduce((mx, x) => Math.max(mx, x.bestScore), 0);
        const trackStars = scores.reduce((s, x) => s + x.bestStars, 0);
        const trackAttempts = scores.reduce((s, x) => s + x.attempts, 0);

        byTrack[t.id] = {
          completed,
          current: highestUnlocked,
          highestUnlocked,
          totalScore: trackTotalScore,
          bestScore: trackBestScore,
          stars: trackStars,
        };
        completedAll += completed;
        totalScore += trackTotalScore;
        bestScore = Math.max(bestScore, trackBestScore);
        stars += trackStars;
        attempts += trackAttempts;
      }

      const mixed = byTrack.mixed;
      return {
        mode: m.id,
        completedAll,
        completedMixed: mixed.completed,
        currentMixed: mixed.current,
        highestUnlockedMixed: mixed.highestUnlocked,
        totalScore,
        bestScore,
        stars,
        attempts,
        byTrack,
      };
    });
  }

  getTrackStatusesFromWorkspace(ws: PlayerWorkspace, mode: ModeId, track: TrackId, windowSize: number): TrackLevelStatus[] {
    const prog = ws.progression.find((p) => p.mode === mode && p.track === track);
    const completedSet = new Set(prog?.completedLevels ?? []);
    const scoreByNum = new Map<number, BestScoreRecord>();
    for (const b of ws.bestScores) {
      if (b.mode === mode && b.track === track) {
        scoreByNum.set(b.levelNumber, b);
      }
    }

    const total = Math.max(windowSize, (prog?.highestUnlocked ?? 1) + 8);
    const out: TrackLevelStatus[] = [];
    for (let n = 1; n <= total; n++) {
      const rec = scoreByNum.get(n);
      const completed = completedSet.has(n) || Boolean(rec && rec.completions > 0);
      const prevCompleted = n > 1 && (completedSet.has(n - 1) || Boolean((scoreByNum.get(n - 1)?.completions ?? 0) > 0));
      const unlocked = n === 1 || prevCompleted || n <= (prog?.highestUnlocked ?? 1);
      const isCurrent = unlocked && !completed;
      out.push({
        number: n,
        unlocked,
        completed,
        isCurrent,
        stars: rec?.bestStars ?? 0,
        bestScore: rec?.bestScore ?? 0,
        latestScore: rec?.latestScore ?? 0,
        attempts: rec?.attempts ?? 0,
        bestTime: rec?.bestTime ?? null,
        rating: rec?.rating ?? null,
        completedAt: rec?.firstCompletedAt ?? null,
      });
    }
    return out;
  }

  /** Atomic completion commit for ANY game category (Puzzle, Memory, Logic, Speed).
      Guarantees sequential unlocking, best-score preservation, achievements, and an immutable ResultSnapshot. */
  async recordAttemptOutcome(
    input: Omit<CommitAttemptInput, "breakdown"> & {
      parSeconds: number;
      difficulty: 1 | 2 | 3 | 4 | 5;
      basePoints: number;
      maxScore: number;
    },
  ): Promise<{ snapshot: ResultSnapshot; workspace: PlayerWorkspace }> {
    return this.enqueue(async () => {
      const ws = await this.loadPlayerWorkspace(input.playerId);
      const now = new Date().toISOString();
      const attemptId = makeUuid();

      const breakdown = computeScore(
        {
          category: input.category,
          parSeconds: input.parSeconds,
          difficulty: input.difficulty,
          basePoints: input.basePoints,
          maxScore: input.maxScore,
        },
        {
          success: input.success,
          timeSeconds: input.timeSeconds,
          accuracy: input.accuracy,
          mistakes: input.mistakes,
          hints: input.hintsUsed,
          reactionMs: input.reactionMs,
        },
      );

      const finalScore = breakdown.total;
      const stars = breakdown.stars;
      const rating = breakdown.rating;

      const bestKey = `${input.playerId}:${input.mode}:${input.track}:${input.levelNumber}`;
      const prevBestRec = ws.bestScores.find((b) => b.key === bestKey);
      const previousBestScore = prevBestRec?.bestScore ?? 0;
      const isNewPersonalBest = input.success && finalScore > previousBestScore;
      const nextBestScore = Math.max(previousBestScore, finalScore);
      const nextBestStars = Math.max(prevBestRec?.bestStars ?? 0, stars);
      const attemptNumber = (prevBestRec?.attempts ?? 0) + 1;

      const bestScore: BestScoreRecord = {
        key: bestKey,
        playerId: input.playerId,
        mode: input.mode,
        track: input.track,
        category: input.category,
        levelId: input.levelId,
        levelNumber: input.levelNumber,
        levelName: input.levelName,
        bestScore: nextBestScore,
        latestScore: finalScore,
        bestStars: nextBestStars,
        bestTime: input.success
          ? prevBestRec?.bestTime != null
            ? Math.min(prevBestRec.bestTime, +input.timeSeconds.toFixed(2))
            : +input.timeSeconds.toFixed(2)
          : prevBestRec?.bestTime ?? null,
        bestAccuracy: Math.max(prevBestRec?.bestAccuracy ?? 0, +input.accuracy.toFixed(1)),
        attempts: attemptNumber,
        completions: (prevBestRec?.completions ?? 0) + (input.success ? 1 : 0),
        rating: input.success && finalScore >= previousBestScore ? rating : prevBestRec?.rating ?? rating,
        firstCompletedAt: prevBestRec?.firstCompletedAt ?? (input.success ? now : null),
        lastPlayedAt: now,
      };

      const progKey = `${input.playerId}:${input.mode}:${input.track}`;
      const prevProg = ws.progression.find((p) => p.key === progKey);
      const completedSet = new Set<number>(prevProg?.completedLevels ?? []);
      if (input.success) completedSet.add(input.levelNumber);
      const completedLevels = [...completedSet].sort((a, b) => a - b);
      const highestCompleted = completedLevels.length ? completedLevels[completedLevels.length - 1] : 0;
      const highestUnlocked = Math.max(1, prevProg?.highestUnlocked ?? 1, input.success ? input.levelNumber + 1 : 1, highestCompleted + 1);
      const nextLevelNumber = input.levelNumber + 1;
      const nextLevelUnlocked = input.success && highestUnlocked >= nextLevelNumber;

      const progression: PlayerProgression = {
        key: progKey,
        playerId: input.playerId,
        mode: input.mode,
        track: input.track,
        highestUnlocked,
        highestCompleted,
        currentLevel: highestUnlocked,
        completedLevels,
        updatedAt: now,
      };

      // Recompute player totals strictly from this player's records
      const mergedBestScores = [...ws.bestScores.filter((b) => b.key !== bestKey), bestScore];
      const totalPlayerScore = mergedBestScores.reduce((s, b) => s + b.bestScore, 0);
      const bestSingleScore = mergedBestScores.reduce((mx, b) => Math.max(mx, b.bestScore), 0);
      const totalStars = mergedBestScores.reduce((s, b) => s + b.bestStars, 0);

      const mergedProg = [...ws.progression.filter((p) => p.key !== progKey), progression];
      const totalCompletedLevels = mergedProg.reduce((s, p) => s + p.completedLevels.length, 0);

      // Evaluate newly earned achievements for THIS player only
      const alreadyEarned = new Set(ws.achievements.map((a) => a.achievementId));
      const newAchievements: PlayerAchievementRecord[] = [];
      if (input.success) {
        const candidates: string[] = [];
        const threeStarLevels = mergedBestScores.filter((b) => b.bestStars >= 3).length;
        const catCompletedCount = mergedBestScores.filter((b) => b.category === input.category && b.completions > 0).length;

        if (totalCompletedLevels >= 1) candidates.push("first_victory");
        if (totalCompletedLevels >= 5) candidates.push("five_levels");
        if (totalCompletedLevels >= 10) candidates.push("ten_levels");
        if (totalCompletedLevels >= 20) candidates.push("arena_champion");
        if (threeStarLevels >= 5) candidates.push("three_star_player");
        if (breakdown.perfect) candidates.push("perfect_score");
        if (input.category === "speed" && stars === 3) candidates.push("speed_champion");
        if (catCompletedCount >= 5) {
          candidates.push(input.category === "speed" ? "speed_master" : `${input.category}_master`);
        }

        for (const id of candidates) {
          if (!ACHIEVEMENTS.some((a) => a.id === id) || alreadyEarned.has(id)) continue;
          alreadyEarned.add(id);
          newAchievements.push({
            key: `${input.playerId}:${id}`,
            playerId: input.playerId,
            achievementId: id,
            earnedAt: now,
            sourceAttemptId: attemptId,
          });
        }
      }

      const statistics: PlayerStatistics = {
        playerId: input.playerId,
        totalScore: totalPlayerScore,
        bestSingleScore,
        totalCompletedLevels,
        totalAttempts: ws.statistics.totalAttempts + 1,
        totalWins: ws.statistics.totalWins + (input.success ? 1 : 0),
        totalStars,
        totalTimeSeconds: +(ws.statistics.totalTimeSeconds + input.timeSeconds).toFixed(2),
        achievementsCount: alreadyEarned.size,
        updatedAt: now,
      };

      const attempt: LevelAttempt = {
        attemptId,
        sessionId: input.sessionId,
        playerId: input.playerId,
        mode: input.mode,
        track: input.track,
        category: input.category,
        levelId: input.levelId,
        levelNumber: input.levelNumber,
        levelName: input.levelName,
        seed: input.seed,
        generatorVersion: input.generatorVersion,
        score: finalScore,
        stars,
        rating,
        accuracy: +input.accuracy.toFixed(1),
        timeTaken: +input.timeSeconds.toFixed(2),
        mistakes: input.mistakes,
        hintsUsed: input.hintsUsed,
        reactionMs: input.reactionMs,
        success: input.success,
        reason: input.reason,
        breakdown,
        stats: input.stats,
        createdAt: now,
        completedAt: now,
      };

      const completion: LevelCompletion | null = input.success
        ? {
            completionId: makeUuid(),
            attemptId,
            playerId: input.playerId,
            mode: input.mode,
            track: input.track,
            category: input.category,
            levelId: input.levelId,
            levelNumber: input.levelNumber,
            levelName: input.levelName,
            score: finalScore,
            stars: Math.max(1, stars),
            accuracy: +input.accuracy.toFixed(1),
            timeTaken: +input.timeSeconds.toFixed(2),
            completedAt: now,
          }
        : null;

      const history: GameHistoryEntry = {
        historyId: makeUuid(),
        playerId: input.playerId,
        attemptId,
        mode: input.mode,
        track: input.track,
        category: input.category,
        levelNumber: input.levelNumber,
        levelName: input.levelName,
        score: finalScore,
        stars,
        accuracy: +input.accuracy.toFixed(1),
        timeTaken: +input.timeSeconds.toFixed(2),
        mistakes: input.mistakes,
        hintsUsed: input.hintsUsed,
        success: input.success,
        timestamp: now,
      };

      const session: GameSession = {
        sessionId: input.sessionId,
        playerId: input.playerId,
        mode: input.mode,
        track: input.track,
        category: input.category,
        levelNumber: input.levelNumber,
        levelName: input.levelName,
        startedAt: now,
        endedAt: now,
        status: input.success ? "completed" : "failed",
      };

      const profile: PlayerProfile = {
        ...ws.profile,
        lastActiveAt: now,
        lastMode: input.mode,
        lastTrack: input.track,
        lastLevelNumber: input.success ? nextLevelNumber : input.levelNumber,
      };

      await this.driver.commitAttemptTransaction({
        attempt,
        completion,
        bestScore,
        progression,
        statistics,
        newAchievements,
        history,
        session,
        profile,
      });

      const updatedWorkspace = await this.loadPlayerWorkspace(input.playerId);

      const snapshot: ResultSnapshot = {
        attemptId,
        playerId: input.playerId,
        playerName: ws.profile.displayName,
        mode: input.mode,
        track: input.track,
        category: input.category,
        levelNumber: input.levelNumber,
        levelName: input.levelName,
        success: input.success,
        reason: input.reason,
        finalScore,
        bestScore: nextBestScore,
        previousBestScore,
        isNewPersonalBest,
        accuracy: +input.accuracy.toFixed(1),
        timeTaken: +input.timeSeconds.toFixed(2),
        mistakes: input.mistakes,
        hintsUsed: input.hintsUsed,
        stars,
        rating,
        attemptNumber,
        totalCompletedLevels,
        totalPlayerScore,
        nextLevelUnlocked,
        nextLevelNumber,
        newAchievements: newAchievements.map((a) => a.achievementId),
        breakdown,
        stats: input.stats,
        savedAt: now,
      };

      return { snapshot, workspace: updatedWorkspace };
    });
  }

  async getLocalLeaderboard(period: LeaderboardPeriod, activePlayerId: string | null): Promise<LocalLeaderRow[]> {
    const [profiles, allBest, allCompletions, allAch] = await Promise.all([
      this.driver.listProfiles(),
      this.driver.getAllBestScores(),
      this.driver.getAllCompletions(),
      this.driver.getAllAchievements(),
    ]);

    const sinceMs =
      period === "weekly"
        ? Date.now() - 7 * 86400_000
        : period === "monthly"
          ? Date.now() - 30 * 86400_000
          : -Infinity;

    const achByPlayer = new Map<string, number>();
    for (const a of allAch) {
      achByPlayer.set(a.playerId, (achByPlayer.get(a.playerId) ?? 0) + 1);
    }

    const rows = profiles.map((p) => {
      if (period === "overall") {
        const mine = allBest.filter((b) => b.playerId === p.playerId);
        const totalScore = mine.reduce((s, b) => s + b.bestScore, 0);
        const levelsCompleted = mine.filter((b) => b.completions > 0).length;
        const stars = mine.reduce((s, b) => s + b.bestStars, 0);
        return {
          playerId: p.playerId,
          displayName: p.displayName,
          avatarId: p.avatarId,
          totalScore,
          levelsCompleted,
          achievements: achByPlayer.get(p.playerId) ?? 0,
          stars,
          isMe: p.playerId === activePlayerId,
        };
      }

      const mine = allCompletions.filter((c) => c.playerId === p.playerId && Date.parse(c.completedAt) >= sinceMs);
      const bestMap = new Map<string, { score: number; stars: number }>();
      for (const c of mine) {
        const k = `${c.mode}:${c.track}:${c.levelNumber}`;
        const prev = bestMap.get(k);
        if (!prev || c.score > prev.score) bestMap.set(k, { score: c.score, stars: Math.max(prev?.stars ?? 0, c.stars) });
      }
      const totalScore = [...bestMap.values()].reduce((s, v) => s + v.score, 0);
      const stars = [...bestMap.values()].reduce((s, v) => s + v.stars, 0);
      return {
        playerId: p.playerId,
        displayName: p.displayName,
        avatarId: p.avatarId,
        totalScore,
        levelsCompleted: bestMap.size,
        achievements: achByPlayer.get(p.playerId) ?? 0,
        stars,
        isMe: p.playerId === activePlayerId,
      };
    }).filter((r) => r.totalScore > 0 || r.levelsCompleted > 0 || r.isMe);

    rows.sort((a, b) => b.totalScore - a.totalScore || b.levelsCompleted - a.levelsCompleted || a.displayName.localeCompare(b.displayName));
    let rank = 0;
    let prevScore: number | null = null;
    return rows.map((r, i) => {
      if (prevScore === null || r.totalScore !== prevScore) rank = i + 1;
      prevScore = r.totalScore;
      return { rank, ...r };
    });
  }

  validateBackupBundle(raw: unknown): BackupBundle {
    if (!raw || typeof raw !== "object") throw new Error("Invalid backup file: expected JSON object.");
    const b = raw as Partial<BackupBundle>;
    if (b.format !== "irvora-backup-v1") {
      throw new Error("Unsupported backup format. Please select a valid IRVORA backup JSON file.");
    }
    if (!Array.isArray(b.profiles) || b.profiles.length === 0) {
      throw new Error("Backup file does not contain any player profiles.");
    }
    for (const p of b.profiles) {
      if (!p.playerId || !p.displayName || !p.normalizedName) {
        throw new Error("Backup file has a malformed player profile record.");
      }
    }
    return {
      format: "irvora-backup-v1",
      exportedAt: b.exportedAt || new Date().toISOString(),
      databaseName: b.databaseName || this.driver.databaseName,
      databaseVersion: b.databaseVersion || DB_VERSION,
      scope: b.scope || "all",
      profiles: b.profiles,
      settings: Array.isArray(b.settings) ? b.settings : [],
      sessions: Array.isArray(b.sessions) ? b.sessions : [],
      attempts: Array.isArray(b.attempts) ? b.attempts : [],
      completions: Array.isArray(b.completions) ? b.completions : [],
      bestScores: Array.isArray(b.bestScores) ? b.bestScores : [],
      achievements: Array.isArray(b.achievements) ? b.achievements : [],
      statistics: Array.isArray(b.statistics) ? b.statistics : [],
      progression: Array.isArray(b.progression) ? b.progression : [],
      history: Array.isArray(b.history) ? b.history : [],
      metadata: Array.isArray(b.metadata) ? b.metadata : [],
    };
  }
}

export const storageService = new IrvoraStorageService();
