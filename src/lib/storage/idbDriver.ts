/* ============================================================
   IRVORA · IndexedDB Storage Driver (Desktop, Laptop, Mobile & iOS Browsers)
   Database: IRVORA_LOCAL_DATABASE
   Atomic multi-store transactions, persistent storage request,
   and graceful quota / private-mode error handling.
   ============================================================ */

import {
  DB_NAME,
  DB_VERSION,
  STORE_NAMES,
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
  type StoreName,
} from "./types";

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

export class IndexedDbDriver implements IrvoraStorageDriver {
  readonly engine = "indexeddb" as const;
  readonly databaseName = DB_NAME;
  private dbPromise: Promise<IDBDatabase> | null = null;
  private persistent: boolean | null = null;

  private async openDb(): Promise<IDBDatabase> {
    if (typeof indexedDB === "undefined") {
      throw new Error("IndexedDB is not supported or is disabled in this browser environment.");
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = () => {
        const db = req.result;

        if (!db.objectStoreNames.contains("PLAYER_PROFILES")) {
          const s = db.createObjectStore("PLAYER_PROFILES", { keyPath: "playerId" });
          s.createIndex("normalizedName", "normalizedName", { unique: true });
          s.createIndex("displayName", "displayName", { unique: false });
          s.createIndex("lastActiveAt", "lastActiveAt", { unique: false });
        }

        if (!db.objectStoreNames.contains("PLAYER_SETTINGS")) {
          db.createObjectStore("PLAYER_SETTINGS", { keyPath: "playerId" });
        }

        if (!db.objectStoreNames.contains("GAME_SESSIONS")) {
          const s = db.createObjectStore("GAME_SESSIONS", { keyPath: "sessionId" });
          s.createIndex("playerId", "playerId", { unique: false });
          s.createIndex("startedAt", "startedAt", { unique: false });
        }

        if (!db.objectStoreNames.contains("LEVEL_ATTEMPTS")) {
          const s = db.createObjectStore("LEVEL_ATTEMPTS", { keyPath: "attemptId" });
          s.createIndex("playerId", "playerId", { unique: false });
          s.createIndex("mode", "mode", { unique: false });
          s.createIndex("category", "category", { unique: false });
          s.createIndex("levelId", "levelId", { unique: false });
          s.createIndex("completedAt", "completedAt", { unique: false });
          s.createIndex("score", "score", { unique: false });
        }

        if (!db.objectStoreNames.contains("LEVEL_COMPLETIONS")) {
          const s = db.createObjectStore("LEVEL_COMPLETIONS", { keyPath: "completionId" });
          s.createIndex("playerId", "playerId", { unique: false });
          s.createIndex("mode", "mode", { unique: false });
          s.createIndex("category", "category", { unique: false });
          s.createIndex("levelId", "levelId", { unique: false });
          s.createIndex("completedAt", "completedAt", { unique: false });
          s.createIndex("score", "score", { unique: false });
        }

        if (!db.objectStoreNames.contains("BEST_SCORES")) {
          const s = db.createObjectStore("BEST_SCORES", { keyPath: "key" });
          s.createIndex("playerId", "playerId", { unique: false });
          s.createIndex("mode", "mode", { unique: false });
          s.createIndex("category", "category", { unique: false });
          s.createIndex("levelId", "levelId", { unique: false });
          s.createIndex("score", "bestScore", { unique: false });
        }

        if (!db.objectStoreNames.contains("PLAYER_ACHIEVEMENTS")) {
          const s = db.createObjectStore("PLAYER_ACHIEVEMENTS", { keyPath: "key" });
          s.createIndex("playerId", "playerId", { unique: false });
          s.createIndex("earnedAt", "earnedAt", { unique: false });
        }

        if (!db.objectStoreNames.contains("PLAYER_STATISTICS")) {
          db.createObjectStore("PLAYER_STATISTICS", { keyPath: "playerId" });
        }

        if (!db.objectStoreNames.contains("PLAYER_PROGRESSION")) {
          const s = db.createObjectStore("PLAYER_PROGRESSION", { keyPath: "key" });
          s.createIndex("playerId", "playerId", { unique: false });
          s.createIndex("mode", "mode", { unique: false });
        }

        if (!db.objectStoreNames.contains("GAME_HISTORY")) {
          const s = db.createObjectStore("GAME_HISTORY", { keyPath: "historyId" });
          s.createIndex("playerId", "playerId", { unique: false });
          s.createIndex("timestamp", "timestamp", { unique: false });
          s.createIndex("score", "score", { unique: false });
        }

        if (!db.objectStoreNames.contains("DATABASE_METADATA")) {
          db.createObjectStore("DATABASE_METADATA", { keyPath: "key" });
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        this.dbPromise = null;
        reject(req.error ?? new Error("Unable to open local IndexedDB database."));
      };

      req.onblocked = () => {
        this.dbPromise = null;
        reject(new Error("Local database upgrade is blocked by another open tab. Please close extra tabs and reload."));
      };
    });

    return this.dbPromise;
  }

  async init(): Promise<StorageHealth> {
    const db = await this.openDb();
    let persistent: boolean | null = this.persistent;
    let quotaBytes: number | null = null;
    let usageBytes: number | null = null;
    let warning: string | null = null;

    try {
      if (typeof navigator !== "undefined" && navigator.storage) {
        if (typeof navigator.storage.persisted === "function") {
          persistent = await navigator.storage.persisted();
        }
        if (!persistent && typeof navigator.storage.persist === "function") {
          persistent = await navigator.storage.persist();
        }
        this.persistent = persistent;
        if (typeof navigator.storage.estimate === "function") {
          const est = await navigator.storage.estimate();
          quotaBytes = typeof est.quota === "number" ? est.quota : null;
          usageBytes = typeof est.usage === "number" ? est.usage : null;
          if (quotaBytes && usageBytes && usageBytes / quotaBytes > 0.9) {
            warning = "Browser storage is nearly full. Export a JSON backup in Settings or Profile.";
          }
        }
      }
    } catch {
      // Feature-detected fallback: storage estimate/persist may throw in restricted contexts.
    }

    const profiles = await this.getAllFromStore<PlayerProfile>(db, "PLAYER_PROFILES");
    return {
      engine: "indexeddb",
      databaseName: DB_NAME,
      persistent,
      quotaBytes,
      usageBytes,
      playerCount: profiles.length,
      healthy: true,
      warning,
    };
  }

  private async getAllFromStore<T>(db: IDBDatabase, store: StoreName): Promise<T[]> {
    const tx = db.transaction(store, "readonly");
    return reqToPromise(tx.objectStore(store).getAll()) as Promise<T[]>;
  }

  private async getByIndex<T>(store: StoreName, indexName: string, key: IDBValidKey): Promise<T[]> {
    const db = await this.openDb();
    const tx = db.transaction(store, "readonly");
    return reqToPromise(tx.objectStore(store).index(indexName).getAll(key)) as Promise<T[]>;
  }

  async getMetadata(key: string): Promise<DatabaseMetadata | null> {
    const db = await this.openDb();
    const tx = db.transaction("DATABASE_METADATA", "readonly");
    const row = await reqToPromise(tx.objectStore("DATABASE_METADATA").get(key));
    return (row as DatabaseMetadata | undefined) ?? null;
  }

  async setMetadata(key: string, value: unknown): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction("DATABASE_METADATA", "readwrite");
    tx.objectStore("DATABASE_METADATA").put({ key, value, updatedAt: new Date().toISOString() } satisfies DatabaseMetadata);
    await txDone(tx);
  }

  async listProfiles(): Promise<PlayerProfile[]> {
    const db = await this.openDb();
    const all = await this.getAllFromStore<PlayerProfile>(db, "PLAYER_PROFILES");
    return all.sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
  }

  async getProfileById(playerId: string): Promise<PlayerProfile | null> {
    const db = await this.openDb();
    const tx = db.transaction("PLAYER_PROFILES", "readonly");
    const row = await reqToPromise(tx.objectStore("PLAYER_PROFILES").get(playerId));
    return (row as PlayerProfile | undefined) ?? null;
  }

  async getProfileByNormalizedName(normalizedName: string): Promise<PlayerProfile | null> {
    const db = await this.openDb();
    const tx = db.transaction("PLAYER_PROFILES", "readonly");
    const row = await reqToPromise(tx.objectStore("PLAYER_PROFILES").index("normalizedName").get(normalizedName));
    return (row as PlayerProfile | undefined) ?? null;
  }

  async createPlayer(
    profile: PlayerProfile,
    settings: PlayerSettings,
    initialProgression: PlayerProgression[],
    initialStats: PlayerStatistics,
  ): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction(["PLAYER_PROFILES", "PLAYER_SETTINGS", "PLAYER_PROGRESSION", "PLAYER_STATISTICS"], "readwrite");
    tx.objectStore("PLAYER_PROFILES").add(profile);
    tx.objectStore("PLAYER_SETTINGS").put(settings);
    tx.objectStore("PLAYER_STATISTICS").put(initialStats);
    const progStore = tx.objectStore("PLAYER_PROGRESSION");
    for (const p of initialProgression) progStore.put(p);
    await txDone(tx);
  }

  async updateProfile(player: PlayerProfile): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction("PLAYER_PROFILES", "readwrite");
    tx.objectStore("PLAYER_PROFILES").put(player);
    await txDone(tx);
  }

  async getSettings(playerId: string): Promise<PlayerSettings | null> {
    const db = await this.openDb();
    const tx = db.transaction("PLAYER_SETTINGS", "readonly");
    const row = await reqToPromise(tx.objectStore("PLAYER_SETTINGS").get(playerId));
    return (row as PlayerSettings | undefined) ?? null;
  }

  async saveSettings(settings: PlayerSettings): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction("PLAYER_SETTINGS", "readwrite");
    tx.objectStore("PLAYER_SETTINGS").put(settings);
    await txDone(tx);
  }

  async saveSession(session: GameSession): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction("GAME_SESSIONS", "readwrite");
    tx.objectStore("GAME_SESSIONS").put(session);
    await txDone(tx);
  }

  async getPlayerProgression(playerId: string): Promise<PlayerProgression[]> {
    return this.getByIndex<PlayerProgression>("PLAYER_PROGRESSION", "playerId", playerId);
  }

  async getBestScores(playerId: string): Promise<BestScoreRecord[]> {
    return this.getByIndex<BestScoreRecord>("BEST_SCORES", "playerId", playerId);
  }

  async getAttempts(playerId: string, limit = 300): Promise<LevelAttempt[]> {
    const rows = await this.getByIndex<LevelAttempt>("LEVEL_ATTEMPTS", "playerId", playerId);
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }

  async getCompletions(playerId: string): Promise<LevelCompletion[]> {
    const rows = await this.getByIndex<LevelCompletion>("LEVEL_COMPLETIONS", "playerId", playerId);
    return rows.sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  }

  async getAchievements(playerId: string): Promise<PlayerAchievementRecord[]> {
    return this.getByIndex<PlayerAchievementRecord>("PLAYER_ACHIEVEMENTS", "playerId", playerId);
  }

  async getStatistics(playerId: string): Promise<PlayerStatistics | null> {
    const db = await this.openDb();
    const tx = db.transaction("PLAYER_STATISTICS", "readonly");
    const row = await reqToPromise(tx.objectStore("PLAYER_STATISTICS").get(playerId));
    return (row as PlayerStatistics | undefined) ?? null;
  }

  async getHistory(playerId: string, limit = 300): Promise<GameHistoryEntry[]> {
    const rows = await this.getByIndex<GameHistoryEntry>("GAME_HISTORY", "playerId", playerId);
    return rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, limit);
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
    const db = await this.openDb();
    const stores: StoreName[] = [
      "LEVEL_ATTEMPTS",
      "LEVEL_COMPLETIONS",
      "BEST_SCORES",
      "PLAYER_PROGRESSION",
      "PLAYER_STATISTICS",
      "PLAYER_ACHIEVEMENTS",
      "GAME_HISTORY",
      "GAME_SESSIONS",
      "PLAYER_PROFILES",
    ];
    const tx = db.transaction(stores, "readwrite");
    tx.objectStore("LEVEL_ATTEMPTS").put(args.attempt);
    if (args.completion) tx.objectStore("LEVEL_COMPLETIONS").put(args.completion);
    tx.objectStore("BEST_SCORES").put(args.bestScore);
    tx.objectStore("PLAYER_PROGRESSION").put(args.progression);
    tx.objectStore("PLAYER_STATISTICS").put(args.statistics);
    const achStore = tx.objectStore("PLAYER_ACHIEVEMENTS");
    for (const a of args.newAchievements) achStore.put(a);
    tx.objectStore("GAME_HISTORY").put(args.history);
    tx.objectStore("GAME_SESSIONS").put(args.session);
    tx.objectStore("PLAYER_PROFILES").put(args.profile);
    await txDone(tx);
  }

  async getAllBestScores(): Promise<BestScoreRecord[]> {
    const db = await this.openDb();
    return this.getAllFromStore<BestScoreRecord>(db, "BEST_SCORES");
  }

  async getAllCompletions(): Promise<LevelCompletion[]> {
    const db = await this.openDb();
    return this.getAllFromStore<LevelCompletion>(db, "LEVEL_COMPLETIONS");
  }

  async getAllAchievements(): Promise<PlayerAchievementRecord[]> {
    const db = await this.openDb();
    return this.getAllFromStore<PlayerAchievementRecord>(db, "PLAYER_ACHIEVEMENTS");
  }

  async getAllStatistics(): Promise<PlayerStatistics[]> {
    const db = await this.openDb();
    return this.getAllFromStore<PlayerStatistics>(db, "PLAYER_STATISTICS");
  }

  async exportAll(): Promise<BackupBundle> {
    const db = await this.openDb();
    const tx = db.transaction([...STORE_NAMES], "readonly");
    const [profiles, settings, sessions, attempts, completions, bestScores, achievements, statistics, progression, history, metadata] = await Promise.all([
      reqToPromise(tx.objectStore("PLAYER_PROFILES").getAll()),
      reqToPromise(tx.objectStore("PLAYER_SETTINGS").getAll()),
      reqToPromise(tx.objectStore("GAME_SESSIONS").getAll()),
      reqToPromise(tx.objectStore("LEVEL_ATTEMPTS").getAll()),
      reqToPromise(tx.objectStore("LEVEL_COMPLETIONS").getAll()),
      reqToPromise(tx.objectStore("BEST_SCORES").getAll()),
      reqToPromise(tx.objectStore("PLAYER_ACHIEVEMENTS").getAll()),
      reqToPromise(tx.objectStore("PLAYER_STATISTICS").getAll()),
      reqToPromise(tx.objectStore("PLAYER_PROGRESSION").getAll()),
      reqToPromise(tx.objectStore("GAME_HISTORY").getAll()),
      reqToPromise(tx.objectStore("DATABASE_METADATA").getAll()),
    ]);
    return {
      format: "irvora-backup-v1",
      exportedAt: new Date().toISOString(),
      databaseName: DB_NAME,
      databaseVersion: DB_VERSION,
      scope: "all",
      profiles,
      settings,
      sessions,
      attempts,
      completions,
      bestScores,
      achievements,
      statistics,
      progression,
      history,
      metadata,
    };
  }

  async exportPlayer(playerId: string): Promise<BackupBundle> {
    const db = await this.openDb();
    const [profile, settings, sessions, attempts, completions, bestScores, achievements, statistics, progression, history, metadata] = await Promise.all([
      this.getProfileById(playerId),
      this.getSettings(playerId),
      this.getByIndex<GameSession>("GAME_SESSIONS", "playerId", playerId),
      this.getAttempts(playerId, 10000),
      this.getCompletions(playerId),
      this.getBestScores(playerId),
      this.getAchievements(playerId),
      this.getStatistics(playerId),
      this.getPlayerProgression(playerId),
      this.getHistory(playerId, 10000),
      this.getAllFromStore<DatabaseMetadata>(db, "DATABASE_METADATA"),
    ]);
    return {
      format: "irvora-backup-v1",
      exportedAt: new Date().toISOString(),
      databaseName: DB_NAME,
      databaseVersion: DB_VERSION,
      scope: "player",
      profiles: profile ? [profile] : [],
      settings: settings ? [settings] : [],
      sessions,
      attempts,
      completions,
      bestScores,
      achievements,
      statistics: statistics ? [statistics] : [],
      progression,
      history,
      metadata,
    };
  }

  async importBundle(bundle: BackupBundle, strategy: "merge" | "skip-existing"): Promise<{ importedProfiles: number; skippedProfiles: number; importedRecords: number }> {
    const db = await this.openDb();
    const existingProfiles = await this.getAllFromStore<PlayerProfile>(db, "PLAYER_PROFILES");
    const byId = new Map(existingProfiles.map((p) => [p.playerId, p]));
    const byName = new Map(existingProfiles.map((p) => [p.normalizedName, p]));

    const allowedIds = new Set<string>();
    const idRemap = new Map<string, string>();
    let importedProfiles = 0;
    let skippedProfiles = 0;

    for (const p of bundle.profiles) {
      const existingByName = byName.get(p.normalizedName);
      if (existingByName) {
        if (strategy === "skip-existing") {
          skippedProfiles++;
          continue;
        }
        idRemap.set(p.playerId, existingByName.playerId);
        allowedIds.add(existingByName.playerId);
        importedProfiles++;
      } else if (byId.has(p.playerId)) {
        if (strategy === "skip-existing") {
          skippedProfiles++;
          continue;
        }
        allowedIds.add(p.playerId);
        importedProfiles++;
      } else {
        allowedIds.add(p.playerId);
        importedProfiles++;
      }
    }

    if (allowedIds.size === 0) {
      return { importedProfiles: 0, skippedProfiles, importedRecords: 0 };
    }

    const mapPid = (pid: string) => idRemap.get(pid) ?? pid;
    const tx = db.transaction([...STORE_NAMES], "readwrite");
    let importedRecords = 0;

    const profStore = tx.objectStore("PLAYER_PROFILES");
    for (const p of bundle.profiles) {
      const targetId = mapPid(p.playerId);
      if (!allowedIds.has(targetId)) continue;
      const prev = byId.get(targetId);
      profStore.put(
        prev
          ? {
              ...prev,
              lastActiveAt: p.lastActiveAt > prev.lastActiveAt ? p.lastActiveAt : prev.lastActiveAt,
              endlessBest: Math.max(prev.endlessBest ?? 0, p.endlessBest ?? 0),
            }
          : { ...p, playerId: targetId },
      );
      importedRecords++;
    }

    const setStore = tx.objectStore("PLAYER_SETTINGS");
    for (const s of bundle.settings) {
      const targetId = mapPid(s.playerId);
      if (!allowedIds.has(targetId)) continue;
      setStore.put({ ...s, playerId: targetId });
      importedRecords++;
    }

    const sesStore = tx.objectStore("GAME_SESSIONS");
    for (const s of bundle.sessions) {
      const targetId = mapPid(s.playerId);
      if (!allowedIds.has(targetId)) continue;
      sesStore.put({ ...s, playerId: targetId });
      importedRecords++;
    }

    const attStore = tx.objectStore("LEVEL_ATTEMPTS");
    for (const a of bundle.attempts) {
      const targetId = mapPid(a.playerId);
      if (!allowedIds.has(targetId)) continue;
      attStore.put({ ...a, playerId: targetId });
      importedRecords++;
    }

    const compStore = tx.objectStore("LEVEL_COMPLETIONS");
    for (const c of bundle.completions) {
      const targetId = mapPid(c.playerId);
      if (!allowedIds.has(targetId)) continue;
      compStore.put({ ...c, playerId: targetId });
      importedRecords++;
    }

    const existingBest = new Map(
      (await this.getAllFromStore<BestScoreRecord>(db, "BEST_SCORES")).map((b) => [b.key, b]),
    );
    const bestStore = tx.objectStore("BEST_SCORES");
    for (const b of bundle.bestScores) {
      const targetId = mapPid(b.playerId);
      if (!allowedIds.has(targetId)) continue;
      const key = `${targetId}:${b.mode}:${b.track}:${b.levelNumber}`;
      const prev = existingBest.get(key);
      if (!prev || b.bestScore > prev.bestScore) {
        bestStore.put({
          ...b,
          key,
          playerId: targetId,
          attempts: Math.max(b.attempts, prev?.attempts ?? 0),
          completions: Math.max(b.completions, prev?.completions ?? 0),
          bestStars: Math.max(b.bestStars, prev?.bestStars ?? 0),
        });
      }
      importedRecords++;
    }

    const achStore = tx.objectStore("PLAYER_ACHIEVEMENTS");
    for (const a of bundle.achievements) {
      const targetId = mapPid(a.playerId);
      if (!allowedIds.has(targetId)) continue;
      achStore.put({ ...a, key: `${targetId}:${a.achievementId}`, playerId: targetId });
      importedRecords++;
    }

    const existingProg = new Map(
      (await this.getAllFromStore<PlayerProgression>(db, "PLAYER_PROGRESSION")).map((pr) => [pr.key, pr]),
    );
    const progStore = tx.objectStore("PLAYER_PROGRESSION");
    for (const pr of bundle.progression) {
      const targetId = mapPid(pr.playerId);
      if (!allowedIds.has(targetId)) continue;
      const key = `${targetId}:${pr.mode}:${pr.track}`;
      const prev = existingProg.get(key);
      const mergedCompleted = Array.from(new Set([...(prev?.completedLevels ?? []), ...pr.completedLevels])).sort((a, b) => a - b);
      const highestCompleted = Math.max(prev?.highestCompleted ?? 0, pr.highestCompleted, mergedCompleted[mergedCompleted.length - 1] ?? 0);
      const highestUnlocked = Math.max(1, prev?.highestUnlocked ?? 1, pr.highestUnlocked, highestCompleted + 1);
      progStore.put({
        ...pr,
        key,
        playerId: targetId,
        completedLevels: mergedCompleted,
        highestCompleted,
        highestUnlocked,
        currentLevel: highestUnlocked,
      });
      importedRecords++;
    }

    const histStore = tx.objectStore("GAME_HISTORY");
    for (const h of bundle.history) {
      const targetId = mapPid(h.playerId);
      if (!allowedIds.has(targetId)) continue;
      histStore.put({ ...h, playerId: targetId });
      importedRecords++;
    }

    const statStore = tx.objectStore("PLAYER_STATISTICS");
    for (const st of bundle.statistics) {
      const targetId = mapPid(st.playerId);
      if (!allowedIds.has(targetId)) continue;
      statStore.put({ ...st, playerId: targetId });
      importedRecords++;
    }

    await txDone(tx);
    return { importedProfiles, skippedProfiles, importedRecords };
  }
}
