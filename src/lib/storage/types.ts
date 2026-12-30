/* ============================================================
   IRVORA · THE CHALLENGE ARENA
   Local Database Schema & Unified Storage Driver Types
   Shared identically by Browser IndexedDB (IRVORA_LOCAL_DATABASE)
   and Android APK Native SQLite (irvora.db).
   ============================================================ */

import type { Category } from "../generators";
import type { ModeId, TrackId } from "../challenges";
import type { ScoreBreakdown } from "../scoring";

export const DB_NAME = "IRVORA_LOCAL_DATABASE";
export const SQLITE_DB_NAME = "irvora.db";
export const DB_VERSION = 1;

export const STORE_NAMES = [
  "PLAYER_PROFILES",
  "PLAYER_SETTINGS",
  "GAME_SESSIONS",
  "LEVEL_ATTEMPTS",
  "LEVEL_COMPLETIONS",
  "BEST_SCORES",
  "PLAYER_ACHIEVEMENTS",
  "PLAYER_STATISTICS",
  "PLAYER_PROGRESSION",
  "GAME_HISTORY",
  "DATABASE_METADATA",
] as const;

export type StoreName = (typeof STORE_NAMES)[number];

export interface PlayerProfile {
  playerId: string;
  displayName: string;
  normalizedName: string;
  avatarId: string;
  createdAt: string;
  lastActiveAt: string;
  lastMode: ModeId;
  lastTrack: TrackId;
  lastLevelNumber: number;
  endlessBest: number;
}

export interface PlayerSettings {
  playerId: string;
  sound: boolean;
  music: boolean;
  bgAnim: boolean;
  vibration: boolean;
  theme: "dark" | "light";
  touchPad: "auto" | "on" | "off";
  updatedAt: string;
}

export interface GameSession {
  sessionId: string;
  playerId: string;
  mode: ModeId;
  track: TrackId;
  category: Category;
  levelNumber: number;
  levelName: string;
  startedAt: string;
  endedAt: string | null;
  status: "active" | "completed" | "failed" | "abandoned";
}

export interface LevelAttempt {
  attemptId: string;
  sessionId: string;
  playerId: string;
  mode: ModeId;
  track: TrackId;
  category: Category;
  levelId: string;
  levelNumber: number;
  levelName: string;
  seed: number;
  generatorVersion: number;
  score: number;
  stars: number;
  rating: string;
  accuracy: number;
  timeTaken: number;
  mistakes: number;
  hintsUsed: number;
  reactionMs: number | null;
  success: boolean;
  reason: string | null;
  breakdown: ScoreBreakdown;
  stats: { label: string; value: string }[];
  createdAt: string;
  completedAt: string;
}

export interface LevelCompletion {
  completionId: string;
  attemptId: string;
  playerId: string;
  mode: ModeId;
  track: TrackId;
  category: Category;
  levelId: string;
  levelNumber: number;
  levelName: string;
  score: number;
  stars: number;
  accuracy: number;
  timeTaken: number;
  completedAt: string;
}

export interface BestScoreRecord {
  key: string; // `${playerId}:${mode}:${track}:${levelNumber}`
  playerId: string;
  mode: ModeId;
  track: TrackId;
  category: Category;
  levelId: string;
  levelNumber: number;
  levelName: string;
  bestScore: number;
  latestScore: number;
  bestStars: number;
  bestTime: number | null;
  bestAccuracy: number;
  attempts: number;
  completions: number;
  rating: string;
  firstCompletedAt: string | null;
  lastPlayedAt: string;
}

export interface PlayerAchievementRecord {
  key: string; // `${playerId}:${achievementId}`
  playerId: string;
  achievementId: string;
  earnedAt: string;
  sourceAttemptId: string | null;
}

export interface PlayerStatistics {
  playerId: string;
  totalScore: number;
  bestSingleScore: number;
  totalCompletedLevels: number;
  totalAttempts: number;
  totalWins: number;
  totalStars: number;
  totalTimeSeconds: number;
  achievementsCount: number;
  updatedAt: string;
}

export interface PlayerProgression {
  key: string; // `${playerId}:${mode}:${track}`
  playerId: string;
  mode: ModeId;
  track: TrackId;
  highestUnlocked: number;
  highestCompleted: number;
  currentLevel: number;
  completedLevels: number[];
  updatedAt: string;
}

export interface GameHistoryEntry {
  historyId: string;
  playerId: string;
  attemptId: string;
  mode: ModeId;
  track: TrackId;
  category: Category;
  levelNumber: number;
  levelName: string;
  score: number;
  stars: number;
  accuracy: number;
  timeTaken: number;
  mistakes: number;
  hintsUsed: number;
  success: boolean;
  timestamp: string;
}

export interface DatabaseMetadata {
  key: string;
  value: unknown;
  updatedAt: string;
}

export interface TrackLevelStatus {
  number: number;
  unlocked: boolean;
  completed: boolean;
  isCurrent: boolean;
  stars: number;
  bestScore: number;
  latestScore: number;
  attempts: number;
  bestTime: number | null;
  rating: string | null;
  completedAt: string | null;
}

export interface TrackSummary {
  completed: number;
  current: number;
  highestUnlocked: number;
  totalScore: number;
  bestScore: number;
  stars: number;
}

export interface ModeOverview {
  mode: ModeId;
  completedAll: number;
  completedMixed: number;
  currentMixed: number;
  highestUnlockedMixed: number;
  totalScore: number;
  bestScore: number;
  stars: number;
  attempts: number;
  byTrack: Record<TrackId, TrackSummary>;
}

export interface LocalLeaderRow {
  rank: number;
  playerId: string;
  displayName: string;
  avatarId: string;
  totalScore: number;
  levelsCompleted: number;
  achievements: number;
  stars: number;
  isMe: boolean;
}

export type LeaderboardPeriod = "overall" | "weekly" | "monthly";

/** Immutable snapshot passed straight to the RESULTS screen and preserved across unmounts. */
export interface ResultSnapshot {
  attemptId: string;
  playerId: string;
  playerName: string;
  mode: ModeId;
  track: TrackId;
  category: Category;
  levelNumber: number;
  levelName: string;
  success: boolean;
  reason: string | null;
  finalScore: number;
  bestScore: number;
  previousBestScore: number;
  isNewPersonalBest: boolean;
  accuracy: number;
  timeTaken: number;
  mistakes: number;
  hintsUsed: number;
  stars: number;
  rating: string;
  attemptNumber: number;
  totalCompletedLevels: number;
  totalPlayerScore: number;
  nextLevelUnlocked: boolean;
  nextLevelNumber: number;
  newAchievements: string[];
  breakdown: ScoreBreakdown;
  stats: { label: string; value: string }[];
  savedAt: string;
}

export interface BackupBundle {
  format: "irvora-backup-v1";
  exportedAt: string;
  databaseName: string;
  databaseVersion: number;
  scope: "all" | "player";
  profiles: PlayerProfile[];
  settings: PlayerSettings[];
  sessions: GameSession[];
  attempts: LevelAttempt[];
  completions: LevelCompletion[];
  bestScores: BestScoreRecord[];
  achievements: PlayerAchievementRecord[];
  statistics: PlayerStatistics[];
  progression: PlayerProgression[];
  history: GameHistoryEntry[];
  metadata: DatabaseMetadata[];
}

export type StorageEngine = "indexeddb" | "sqlite" | "localstorage" | "memory";

export interface StorageHealth {
  engine: StorageEngine;
  databaseName: string;
  persistent: boolean | null;
  quotaBytes: number | null;
  usageBytes: number | null;
  playerCount: number;
  healthy: boolean;
  warning: string | null;
}

export interface CommitAttemptInput {
  sessionId: string;
  playerId: string;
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
  breakdown: ScoreBreakdown;
  stats: { label: string; value: string }[];
  allPublishedCategoryCheck?: number;
}

/** Common interface implemented identically by IndexedDB (browser) and Native SQLite (Android APK). */
export interface IrvoraStorageDriver {
  readonly engine: StorageEngine;
  readonly databaseName: string;
  init(): Promise<StorageHealth>;

  getMetadata(key: string): Promise<DatabaseMetadata | null>;
  setMetadata(key: string, value: unknown): Promise<void>;

  listProfiles(): Promise<PlayerProfile[]>;
  getProfileById(playerId: string): Promise<PlayerProfile | null>;
  getProfileByNormalizedName(normalizedName: string): Promise<PlayerProfile | null>;
  createPlayer(profile: PlayerProfile, settings: PlayerSettings, initialProgression: PlayerProgression[], initialStats: PlayerStatistics): Promise<void>;
  updateProfile(player: PlayerProfile): Promise<void>;

  getSettings(playerId: string): Promise<PlayerSettings | null>;
  saveSettings(settings: PlayerSettings): Promise<void>;

  saveSession(session: GameSession): Promise<void>;

  getPlayerProgression(playerId: string): Promise<PlayerProgression[]>;
  getBestScores(playerId: string): Promise<BestScoreRecord[]>;
  getAttempts(playerId: string, limit?: number): Promise<LevelAttempt[]>;
  getCompletions(playerId: string): Promise<LevelCompletion[]>;
  getAchievements(playerId: string): Promise<PlayerAchievementRecord[]>;
  getStatistics(playerId: string): Promise<PlayerStatistics | null>;
  getHistory(playerId: string, limit?: number): Promise<GameHistoryEntry[]>;

  /** Atomic transaction committing attempt, completion (if won), best score, progression unlock, achievements, stats & history. */
  commitAttemptTransaction(args: {
    attempt: LevelAttempt;
    completion: LevelCompletion | null;
    bestScore: BestScoreRecord;
    progression: PlayerProgression;
    statistics: PlayerStatistics;
    newAchievements: PlayerAchievementRecord[];
    history: GameHistoryEntry;
    session: GameSession;
    profile: PlayerProfile;
  }): Promise<void>;

  /** Cross-player local queries for the device leaderboard & full backup. */
  getAllBestScores(): Promise<BestScoreRecord[]>;
  getAllCompletions(): Promise<LevelCompletion[]>;
  getAllAchievements(): Promise<PlayerAchievementRecord[]>;
  getAllStatistics(): Promise<PlayerStatistics[]>;

  exportAll(): Promise<BackupBundle>;
  exportPlayer(playerId: string): Promise<BackupBundle>;
  importBundle(bundle: BackupBundle, strategy: "merge" | "skip-existing"): Promise<{ importedProfiles: number; skippedProfiles: number; importedRecords: number }>;
}
