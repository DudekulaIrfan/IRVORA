/* ============================================================
   IRVORA · LocalStorage / In-Memory Fallback Storage Driver
   Used automatically when IndexedDB is unavailable, blocked, or
   throws (private browsing, disabled storage, very old browsers,
   restricted WebViews). Implements the full IrvoraStorageDriver
   interface so the app ALWAYS opens on any mobile browser.
   Persistence: localStorage JSON snapshot when writable,
   otherwise pure in-memory for the current session.
   ============================================================ */

import {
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

const LS_KEY = "irvora-fallback-db-v1";

interface FallbackDump {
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

function emptyDump(): FallbackDump {
  return {
    profiles: [],
    settings: [],
    sessions: [],
    attempts: [],
    completions: [],
    bestScores: [],
    achievements: [],
    statistics: [],
    progression: [],
    history: [],
    metadata: [],
  };
}

export class LocalFallbackDriver implements IrvoraStorageDriver {
  readonly engine: "localstorage" | "memory" = "localstorage";
  readonly databaseName = "IRVORA_LOCAL_FALLBACK";
  private data: FallbackDump = emptyDump();
  private writableLS = false;
  private loaded = false;

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (typeof localStorage === "undefined") {
        (this as { engine: string }).engine = "memory";
        return;
      }
      const testKey = "__irvora_ls_test__";
      localStorage.setItem(testKey, "1");
      localStorage.removeItem(testKey);
      this.writableLS = true;
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<FallbackDump>;
        this.data = { ...emptyDump(), ...parsed };
      }
    } catch {
      // localStorage denied (private mode etc.) -> memory-only session storage.
      (this as { engine: string }).engine = "memory";
      this.writableLS = false;
    }
  }

  private persist(): void {
    if (!this.writableLS) return;
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(this.data));
    } catch {
      // Quota exceeded -> keep running in memory for this session.
      this.writableLS = false;
      (this as { engine: string }).engine = "memory";
    }
  }

  async init(): Promise<StorageHealth> {
    this.load();
    const persistent = this.engine === "localstorage";
    return {
      engine: this.engine,
      databaseName: this.databaseName,
      persistent,
      quotaBytes: null,
      usageBytes: null,
      playerCount: this.data.profiles.length,
      healthy: true,
      warning:
        this.engine === "memory"
          ? "Browser storage is blocked (private mode?). Progress will last for this session only."
          : "IndexedDB is unavailable, using device backup storage. Progress is saved on this device.",
    };
  }

  async getMetadata(key: string): Promise<DatabaseMetadata | null> {
    this.load();
    return this.data.metadata.find((m) => m.key === key) ?? null;
  }

  async setMetadata(key: string, value: unknown): Promise<void> {
    this.load();
    const row: DatabaseMetadata = { key, value, updatedAt: new Date().toISOString() };
    const i = this.data.metadata.findIndex((m) => m.key === key);
    if (i >= 0) this.data.metadata[i] = row;
    else this.data.metadata.push(row);
    this.persist();
  }

  async listProfiles(): Promise<PlayerProfile[]> {
    this.load();
    return [...this.data.profiles].sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
  }

  async getProfileById(playerId: string): Promise<PlayerProfile | null> {
    this.load();
    return this.data.profiles.find((p) => p.playerId === playerId) ?? null;
  }

  async getProfileByNormalizedName(normalizedName: string): Promise<PlayerProfile | null> {
    this.load();
    return this.data.profiles.find((p) => p.normalizedName === normalizedName) ?? null;
  }

  async createPlayer(
    profile: PlayerProfile,
    settings: PlayerSettings,
    initialProgression: PlayerProgression[],
    initialStats: PlayerStatistics,
  ): Promise<void> {
    this.load();
    if (this.data.profiles.some((p) => p.normalizedName === profile.normalizedName)) {
      throw new Error("A local profile with that name already exists.");
    }
    this.data.profiles.push({ ...profile });
    this.data.settings.push({ ...settings });
    this.data.statistics.push({ ...initialStats });
    for (const p of initialProgression) this.data.progression.push({ ...p });
    this.persist();
  }

  async updateProfile(player: PlayerProfile): Promise<void> {
    this.load();
    const i = this.data.profiles.findIndex((p) => p.playerId === player.playerId);
    if (i >= 0) this.data.profiles[i] = { ...player };
    else this.data.profiles.push({ ...player });
    this.persist();
  }

  async getSettings(playerId: string): Promise<PlayerSettings | null> {
    this.load();
    return this.data.settings.find((s) => s.playerId === playerId) ?? null;
  }

  async saveSettings(settings: PlayerSettings): Promise<void> {
    this.load();
    const i = this.data.settings.findIndex((s) => s.playerId === settings.playerId);
    if (i >= 0) this.data.settings[i] = { ...settings };
    else this.data.settings.push({ ...settings });
    this.persist();
  }

  async saveSession(session: GameSession): Promise<void> {
    this.load();
    const i = this.data.sessions.findIndex((s) => s.sessionId === session.sessionId);
    if (i >= 0) this.data.sessions[i] = { ...session };
    else this.data.sessions.push({ ...session });
    this.persist();
  }

  async getPlayerProgression(playerId: string): Promise<PlayerProgression[]> {
    this.load();
    return this.data.progression.filter((p) => p.playerId === playerId).map((p) => ({ ...p }));
  }

  async getBestScores(playerId: string): Promise<BestScoreRecord[]> {
    this.load();
    return this.data.bestScores.filter((b) => b.playerId === playerId).map((b) => ({ ...b }));
  }

  async getAttempts(playerId: string, limit = 300): Promise<LevelAttempt[]> {
    this.load();
    return this.data.attempts
      .filter((a) => a.playerId === playerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((a) => ({ ...a }));
  }

  async getCompletions(playerId: string): Promise<LevelCompletion[]> {
    this.load();
    return this.data.completions
      .filter((c) => c.playerId === playerId)
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
      .map((c) => ({ ...c }));
  }

  async getAchievements(playerId: string): Promise<PlayerAchievementRecord[]> {
    this.load();
    return this.data.achievements.filter((a) => a.playerId === playerId).map((a) => ({ ...a }));
  }

  async getStatistics(playerId: string): Promise<PlayerStatistics | null> {
    this.load();
    return this.data.statistics.find((s) => s.playerId === playerId) ?? null;
  }

  async getHistory(playerId: string, limit = 300): Promise<GameHistoryEntry[]> {
    this.load();
    return this.data.history
      .filter((h) => h.playerId === playerId)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, limit)
      .map((h) => ({ ...h }));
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
    this.load();
    // Single synchronous in-memory commit + one persist = effectively atomic here.
    this.data.attempts.push({ ...args.attempt });
    if (args.completion) this.data.completions.push({ ...args.completion });

    const bi = this.data.bestScores.findIndex((b) => b.key === args.bestScore.key);
    if (bi >= 0) this.data.bestScores[bi] = { ...args.bestScore };
    else this.data.bestScores.push({ ...args.bestScore });

    const pi = this.data.progression.findIndex((p) => p.key === args.progression.key);
    if (pi >= 0) this.data.progression[pi] = { ...args.progression };
    else this.data.progression.push({ ...args.progression });

    const si = this.data.statistics.findIndex((s) => s.playerId === args.statistics.playerId);
    if (si >= 0) this.data.statistics[si] = { ...args.statistics };
    else this.data.statistics.push({ ...args.statistics });

    for (const a of args.newAchievements) {
      if (!this.data.achievements.some((x) => x.key === a.key)) {
        this.data.achievements.push({ ...a });
      }
    }
    this.data.history.push({ ...args.history });

    const sei = this.data.sessions.findIndex((s) => s.sessionId === args.session.sessionId);
    if (sei >= 0) this.data.sessions[sei] = { ...args.session };
    else this.data.sessions.push({ ...args.session });

    const pri = this.data.profiles.findIndex((p) => p.playerId === args.profile.playerId);
    if (pri >= 0) this.data.profiles[pri] = { ...args.profile };
    else this.data.profiles.push({ ...args.profile });

    this.persist();
  }

  async getAllBestScores(): Promise<BestScoreRecord[]> {
    this.load();
    return this.data.bestScores.map((b) => ({ ...b }));
  }

  async getAllCompletions(): Promise<LevelCompletion[]> {
    this.load();
    return this.data.completions.map((c) => ({ ...c }));
  }

  async getAllAchievements(): Promise<PlayerAchievementRecord[]> {
    this.load();
    return this.data.achievements.map((a) => ({ ...a }));
  }

  async getAllStatistics(): Promise<PlayerStatistics[]> {
    this.load();
    return this.data.statistics.map((s) => ({ ...s }));
  }

  async exportAll(): Promise<import("./types").BackupBundle> {
    this.load();
    const { DB_VERSION } = await import("./types");
    return {
      format: "irvora-backup-v1",
      exportedAt: new Date().toISOString(),
      databaseName: this.databaseName,
      databaseVersion: DB_VERSION,
      scope: "all",
      profiles: this.data.profiles.map((p) => ({ ...p })),
      settings: this.data.settings.map((s) => ({ ...s })),
      sessions: this.data.sessions.map((s) => ({ ...s })),
      attempts: this.data.attempts.map((a) => ({ ...a })),
      completions: this.data.completions.map((c) => ({ ...c })),
      bestScores: this.data.bestScores.map((b) => ({ ...b })),
      achievements: this.data.achievements.map((a) => ({ ...a })),
      statistics: this.data.statistics.map((s) => ({ ...s })),
      progression: this.data.progression.map((p) => ({ ...p })),
      history: this.data.history.map((h) => ({ ...h })),
      metadata: this.data.metadata.map((m) => ({ ...m })),
    };
  }

  async exportPlayer(playerId: string): Promise<import("./types").BackupBundle> {
    this.load();
    const full = await this.exportAll();
    const keep = <T extends { playerId: string }>(arr: T[]) => arr.filter((r) => r.playerId === playerId);
    return {
      ...full,
      scope: "player",
      profiles: full.profiles.filter((p) => p.playerId === playerId),
      settings: keep(full.settings),
      sessions: keep(full.sessions),
      attempts: keep(full.attempts),
      completions: keep(full.completions),
      bestScores: keep(full.bestScores),
      achievements: keep(full.achievements),
      statistics: keep(full.statistics),
      progression: keep(full.progression),
      history: keep(full.history),
    };
  }

  async importBundle(
    bundle: import("./types").BackupBundle,
    strategy: "merge" | "skip-existing",
  ): Promise<{ importedProfiles: number; skippedProfiles: number; importedRecords: number }> {
    this.load();
    let importedProfiles = 0;
    let skippedProfiles = 0;
    let importedRecords = 0;
    const remap = new Map<string, string>();
    const allowed = new Set<string>();

    for (const p of bundle.profiles) {
      const byName = this.data.profiles.find((x) => x.normalizedName === p.normalizedName);
      if (byName) {
        if (strategy === "skip-existing") {
          skippedProfiles++;
          continue;
        }
        remap.set(p.playerId, byName.playerId);
        allowed.add(byName.playerId);
        importedProfiles++;
      } else if (this.data.profiles.some((x) => x.playerId === p.playerId)) {
        if (strategy === "skip-existing") {
          skippedProfiles++;
          continue;
        }
        allowed.add(p.playerId);
        importedProfiles++;
      } else {
        allowed.add(p.playerId);
        importedProfiles++;
      }
    }
    if (allowed.size === 0) return { importedProfiles: 0, skippedProfiles, importedRecords: 0 };

    const mapPid = (pid: string) => remap.get(pid) ?? pid;
    const put = <T extends object>(arr: T[], row: T, match: (x: T) => boolean) => {
      const i = arr.findIndex(match);
      if (i >= 0) arr[i] = row;
      else arr.push(row);
      importedRecords++;
    };

    for (const p of bundle.profiles) {
      const pid = mapPid(p.playerId);
      if (!allowed.has(pid)) continue;
      const prev = this.data.profiles.find((x) => x.playerId === pid);
      put(this.data.profiles, prev ? { ...prev, lastActiveAt: p.lastActiveAt > prev.lastActiveAt ? p.lastActiveAt : prev.lastActiveAt, endlessBest: Math.max(prev.endlessBest ?? 0, p.endlessBest ?? 0) } : { ...p, playerId: pid }, (x) => x.playerId === pid);
    }
    for (const s of bundle.settings) {
      const pid = mapPid(s.playerId);
      if (allowed.has(pid)) put(this.data.settings, { ...s, playerId: pid }, (x) => x.playerId === pid);
    }
    for (const s of bundle.sessions) {
      const pid = mapPid(s.playerId);
      if (allowed.has(pid)) put(this.data.sessions, { ...s, playerId: pid }, (x) => x.sessionId === s.sessionId);
    }
    for (const a of bundle.attempts) {
      const pid = mapPid(a.playerId);
      if (allowed.has(pid)) put(this.data.attempts, { ...a, playerId: pid }, (x) => x.attemptId === a.attemptId);
    }
    for (const c of bundle.completions) {
      const pid = mapPid(c.playerId);
      if (allowed.has(pid)) put(this.data.completions, { ...c, playerId: pid }, (x) => x.completionId === c.completionId);
    }
    for (const b of bundle.bestScores) {
      const pid = mapPid(b.playerId);
      if (!allowed.has(pid)) continue;
      const key = `${pid}:${b.mode}:${b.track}:${b.levelNumber}`;
      const prev = this.data.bestScores.find((x) => x.key === key);
      if (!prev || b.bestScore > prev.bestScore) {
        put(this.data.bestScores, { ...b, key, playerId: pid, attempts: Math.max(b.attempts, prev?.attempts ?? 0), completions: Math.max(b.completions, prev?.completions ?? 0), bestStars: Math.max(b.bestStars, prev?.bestStars ?? 0) }, (x) => x.key === key);
      } else {
        importedRecords++;
      }
    }
    for (const a of bundle.achievements) {
      const pid = mapPid(a.playerId);
      if (allowed.has(pid)) put(this.data.achievements, { ...a, key: `${pid}:${a.achievementId}`, playerId: pid }, (x) => x.key === `${pid}:${a.achievementId}`);
    }
    for (const pr of bundle.progression) {
      const pid = mapPid(pr.playerId);
      if (!allowed.has(pid)) continue;
      const key = `${pid}:${pr.mode}:${pr.track}`;
      const prev = this.data.progression.find((x) => x.key === key);
      const merged = Array.from(new Set([...(prev?.completedLevels ?? []), ...pr.completedLevels])).sort((x, y) => x - y);
      const highestCompleted = Math.max(prev?.highestCompleted ?? 0, pr.highestCompleted, merged[merged.length - 1] ?? 0);
      put(
        this.data.progression,
        { ...pr, key, playerId: pid, completedLevels: merged, highestCompleted, highestUnlocked: Math.max(1, prev?.highestUnlocked ?? 1, pr.highestUnlocked, highestCompleted + 1), currentLevel: Math.max(1, prev?.highestUnlocked ?? 1, pr.highestUnlocked, highestCompleted + 1) },
        (x) => x.key === key,
      );
    }
    for (const h of bundle.history) {
      const pid = mapPid(h.playerId);
      if (allowed.has(pid)) put(this.data.history, { ...h, playerId: pid }, (x) => x.historyId === h.historyId);
    }
    for (const st of bundle.statistics) {
      const pid = mapPid(st.playerId);
      if (allowed.has(pid)) put(this.data.statistics, { ...st, playerId: pid }, (x) => x.playerId === pid);
    }
    this.persist();
    return { importedProfiles, skippedProfiles, importedRecords };
  }
}
