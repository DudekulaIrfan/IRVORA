/* ============================================================
   IRVORA · Native Android SQLite Storage Driver (Capacitor APK)
   Uses the native Java Capacitor plugin `IrvoraSqlite` backed by
   Android's private SQLite database file `irvora.db` (`SQLiteOpenHelper`).
   ============================================================ */

import { registerPlugin } from "@capacitor/core";
import {
  SQLITE_DB_NAME,
  type BackupBundle,
  type BestScoreRecord,
  type DatabaseMetadata,
  type GameHistoryEntry,
  type GameSession,
  type IrvoraStorageDriver,
  type LevelAttempt,
  type LevelCompletion,
  type PlayerAchievementRecord,
  type PlayerProfile,
  type PlayerProgression,
  type PlayerSettings,
  type PlayerStatistics,
  type StorageHealth,
} from "./types";

interface IrvoraSqlitePlugin {
  init(): Promise<{ databaseName: string; version: number; playerCount: number; dbPath: string }>;
  getMetadata(args: { key: string }): Promise<{ row: DatabaseMetadata | null }>;
  setMetadata(args: { key: string; valueJson: string; updatedAt: string }): Promise<void>;
  listProfiles(): Promise<{ rows: PlayerProfile[] }>;
  getProfileById(args: { playerId: string }): Promise<{ row: PlayerProfile | null }>;
  getProfileByNormalizedName(args: { normalizedName: string }): Promise<{ row: PlayerProfile | null }>;
  createPlayer(args: {
    profileJson: string;
    settingsJson: string;
    progressionJson: string;
    statisticsJson: string;
  }): Promise<void>;
  updateProfile(args: { profileJson: string }): Promise<void>;
  getSettings(args: { playerId: string }): Promise<{ row: PlayerSettings | null }>;
  saveSettings(args: { settingsJson: string }): Promise<void>;
  saveSession(args: { sessionJson: string }): Promise<void>;
  getPlayerProgression(args: { playerId: string }): Promise<{ rows: PlayerProgression[] }>;
  getBestScores(args: { playerId: string }): Promise<{ rows: BestScoreRecord[] }>;
  getAttempts(args: { playerId: string; limit: number }): Promise<{ rows: LevelAttempt[] }>;
  getCompletions(args: { playerId: string }): Promise<{ rows: LevelCompletion[] }>;
  getAchievements(args: { playerId: string }): Promise<{ rows: PlayerAchievementRecord[] }>;
  getStatistics(args: { playerId: string }): Promise<{ row: PlayerStatistics | null }>;
  getHistory(args: { playerId: string; limit: number }): Promise<{ rows: GameHistoryEntry[] }>;
  commitAttemptTransaction(args: { payloadJson: string }): Promise<void>;
  getAllBestScores(): Promise<{ rows: BestScoreRecord[] }>;
  getAllCompletions(): Promise<{ rows: LevelCompletion[] }>;
  getAllAchievements(): Promise<{ rows: PlayerAchievementRecord[] }>;
  getAllStatistics(): Promise<{ rows: PlayerStatistics[] }>;
  exportAll(): Promise<{ bundle: BackupBundle }>;
  exportPlayer(args: { playerId: string }): Promise<{ bundle: BackupBundle }>;
  importBundle(args: { bundleJson: string; strategy: "merge" | "skip-existing" }): Promise<{
    importedProfiles: number;
    skippedProfiles: number;
    importedRecords: number;
  }>;
}

const NativeSqlite = registerPlugin<IrvoraSqlitePlugin>("IrvoraSqlite");

export class NativeSqliteDriver implements IrvoraStorageDriver {
  readonly engine = "sqlite" as const;
  readonly databaseName = SQLITE_DB_NAME;

  async init(): Promise<StorageHealth> {
    const res = await NativeSqlite.init();
    return {
      engine: "sqlite",
      databaseName: res.databaseName || SQLITE_DB_NAME,
      persistent: true,
      quotaBytes: null,
      usageBytes: null,
      playerCount: res.playerCount ?? 0,
      healthy: true,
      warning: null,
    };
  }

  async getMetadata(key: string): Promise<DatabaseMetadata | null> {
    const r = await NativeSqlite.getMetadata({ key });
    return r.row ?? null;
  }

  async setMetadata(key: string, value: unknown): Promise<void> {
    await NativeSqlite.setMetadata({
      key,
      valueJson: JSON.stringify(value),
      updatedAt: new Date().toISOString(),
    });
  }

  async listProfiles(): Promise<PlayerProfile[]> {
    const r = await NativeSqlite.listProfiles();
    return r.rows ?? [];
  }

  async getProfileById(playerId: string): Promise<PlayerProfile | null> {
    const r = await NativeSqlite.getProfileById({ playerId });
    return r.row ?? null;
  }

  async getProfileByNormalizedName(normalizedName: string): Promise<PlayerProfile | null> {
    const r = await NativeSqlite.getProfileByNormalizedName({ normalizedName });
    return r.row ?? null;
  }

  async createPlayer(
    profile: PlayerProfile,
    settings: PlayerSettings,
    initialProgression: PlayerProgression[],
    initialStats: PlayerStatistics,
  ): Promise<void> {
    await NativeSqlite.createPlayer({
      profileJson: JSON.stringify(profile),
      settingsJson: JSON.stringify(settings),
      progressionJson: JSON.stringify(initialProgression),
      statisticsJson: JSON.stringify(initialStats),
    });
  }

  async updateProfile(player: PlayerProfile): Promise<void> {
    await NativeSqlite.updateProfile({ profileJson: JSON.stringify(player) });
  }

  async getSettings(playerId: string): Promise<PlayerSettings | null> {
    const r = await NativeSqlite.getSettings({ playerId });
    return r.row ?? null;
  }

  async saveSettings(settings: PlayerSettings): Promise<void> {
    await NativeSqlite.saveSettings({ settingsJson: JSON.stringify(settings) });
  }

  async saveSession(session: GameSession): Promise<void> {
    await NativeSqlite.saveSession({ sessionJson: JSON.stringify(session) });
  }

  async getPlayerProgression(playerId: string): Promise<PlayerProgression[]> {
    const r = await NativeSqlite.getPlayerProgression({ playerId });
    return r.rows ?? [];
  }

  async getBestScores(playerId: string): Promise<BestScoreRecord[]> {
    const r = await NativeSqlite.getBestScores({ playerId });
    return r.rows ?? [];
  }

  async getAttempts(playerId: string, limit = 300): Promise<LevelAttempt[]> {
    const r = await NativeSqlite.getAttempts({ playerId, limit });
    return r.rows ?? [];
  }

  async getCompletions(playerId: string): Promise<LevelCompletion[]> {
    const r = await NativeSqlite.getCompletions({ playerId });
    return r.rows ?? [];
  }

  async getAchievements(playerId: string): Promise<PlayerAchievementRecord[]> {
    const r = await NativeSqlite.getAchievements({ playerId });
    return r.rows ?? [];
  }

  async getStatistics(playerId: string): Promise<PlayerStatistics | null> {
    const r = await NativeSqlite.getStatistics({ playerId });
    return r.row ?? null;
  }

  async getHistory(playerId: string, limit = 300): Promise<GameHistoryEntry[]> {
    const r = await NativeSqlite.getHistory({ playerId, limit });
    return r.rows ?? [];
  }

  async commitAttemptTransaction(args: {
    attempt: LevelAttempt;
    completion: LevelCompletion | null;
    bestScore: BestScoreRecord;
    progression: PlayerProgression;
    statistics: PlayerStatistics;
    newAchievements: PlayerAchievementRecord[];
    history: GameHistoryEntry;
    session: GameSession;
    profile: PlayerProfile;
  }): Promise<void> {
    await NativeSqlite.commitAttemptTransaction({ payloadJson: JSON.stringify(args) });
  }

  async getAllBestScores(): Promise<BestScoreRecord[]> {
    const r = await NativeSqlite.getAllBestScores();
    return r.rows ?? [];
  }

  async getAllCompletions(): Promise<LevelCompletion[]> {
    const r = await NativeSqlite.getAllCompletions();
    return r.rows ?? [];
  }

  async getAllAchievements(): Promise<PlayerAchievementRecord[]> {
    const r = await NativeSqlite.getAllAchievements();
    return r.rows ?? [];
  }

  async getAllStatistics(): Promise<PlayerStatistics[]> {
    const r = await NativeSqlite.getAllStatistics();
    return r.rows ?? [];
  }

  async exportAll(): Promise<BackupBundle> {
    const r = await NativeSqlite.exportAll();
    return r.bundle;
  }

  async exportPlayer(playerId: string): Promise<BackupBundle> {
    const r = await NativeSqlite.exportPlayer({ playerId });
    return r.bundle;
  }

  async importBundle(
    bundle: BackupBundle,
    strategy: "merge" | "skip-existing",
  ): Promise<{ importedProfiles: number; skippedProfiles: number; importedRecords: number }> {
    return NativeSqlite.importBundle({ bundleJson: JSON.stringify(bundle), strategy });
  }
}
