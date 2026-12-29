/* ============================================================
   IRVORA · Desktop Documents Folder Backup + JSON Download/Restore
   • On browsers supporting the File System Access API (Desktop Chrome/Edge),
     the player can explicitly select/create an IRVORA folder (e.g. inside Documents)
     and write the organized Database/Players/Scores/Progress/Backups tree.
   • On iOS Safari, Firefox, Android Chrome, and APK, gracefully falls back
     to clean downloadable JSON exports and file-picker restore.
   ============================================================ */

import type { BackupBundle } from "./types";

interface DirHandleLike {
  name: string;
  getDirectoryHandle(name: string, opts?: { create?: boolean }): Promise<DirHandleLike>;
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<{
    createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
  }>;
  queryPermission?(opts?: { mode?: "read" | "readwrite" }): Promise<"granted" | "denied" | "prompt">;
  requestPermission?(opts?: { mode?: "read" | "readwrite" }): Promise<"granted" | "denied" | "prompt">;
}

let cachedDirHandle: DirHandleLike | null = null;

export function supportsDirectoryPicker(): boolean {
  return typeof window !== "undefined" && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === "function";
}

export function getSelectedFolderName(): string | null {
  return cachedDirHandle?.name ?? null;
}

export async function selectIrvoraDataFolder(): Promise<string> {
  if (!supportsDirectoryPicker()) {
    throw new Error("Your browser does not support folder selection (File System Access API). Use JSON backup download instead.");
  }
  const picker = (window as unknown as {
    showDirectoryPicker: (opts?: { id?: string; mode?: "read" | "readwrite"; startIn?: string }) => Promise<DirHandleLike>;
  }).showDirectoryPicker;
  const picked = await picker({ id: "irvora-data-folder", mode: "readwrite", startIn: "documents" });
  const root = picked.name.toUpperCase() === "IRVORA" ? picked : await picked.getDirectoryHandle("IRVORA", { create: true });
  cachedDirHandle = root;
  return root.name;
}

async function ensureWritePermission(dir: DirHandleLike): Promise<void> {
  if (typeof dir.queryPermission === "function") {
    const state = await dir.queryPermission({ mode: "readwrite" });
    if (state === "granted") return;
  }
  if (typeof dir.requestPermission === "function") {
    const state = await dir.requestPermission({ mode: "readwrite" });
    if (state === "granted") return;
  }
  throw new Error("Folder write permission is needed. Please select or re-approve the IRVORA folder.");
}

async function writeJsonFile(dir: DirHandleLike, name: string, data: unknown): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(JSON.stringify(data, null, 2));
  await w.close();
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "player";
}

/** Writes the full organized Documents/IRVORA/ tree into the user-approved folder. */
export async function syncBackupToSelectedFolder(bundle: BackupBundle): Promise<{ folderName: string; filesWritten: number }> {
  if (!cachedDirHandle) {
    await selectIrvoraDataFolder();
  }
  const root = cachedDirHandle!;
  await ensureWritePermission(root);

  const [dbDir, playersDir, scoresDir, progressDir, backupsDir] = await Promise.all([
    root.getDirectoryHandle("Database", { create: true }),
    root.getDirectoryHandle("Players", { create: true }),
    root.getDirectoryHandle("Scores", { create: true }),
    root.getDirectoryHandle("Progress", { create: true }),
    root.getDirectoryHandle("Backups", { create: true }),
  ]);

  let filesWritten = 0;

  await writeJsonFile(dbDir, "irvora_backup.json", bundle);
  filesWritten++;
  await writeJsonFile(dbDir, "database_metadata.json", {
    databaseName: bundle.databaseName,
    databaseVersion: bundle.databaseVersion,
    exportedAt: bundle.exportedAt,
    playerCount: bundle.profiles.length,
    metadata: bundle.metadata,
  });
  filesWritten++;

  for (const p of bundle.profiles) {
    await writeJsonFile(playersDir, `player_${slug(p.displayName)}.json`, {
      profile: p,
      settings: bundle.settings.find((s) => s.playerId === p.playerId) ?? null,
      statistics: bundle.statistics.find((s) => s.playerId === p.playerId) ?? null,
      progression: bundle.progression.filter((pr) => pr.playerId === p.playerId),
      bestScores: bundle.bestScores.filter((b) => b.playerId === p.playerId),
      achievements: bundle.achievements.filter((a) => a.playerId === p.playerId),
    });
    filesWritten++;
  }

  await writeJsonFile(scoresDir, "level_attempts.json", bundle.attempts);
  await writeJsonFile(scoresDir, "best_scores.json", bundle.bestScores);
  await writeJsonFile(scoresDir, "score_history.json", bundle.history);
  filesWritten += 3;

  await writeJsonFile(progressDir, "completed_levels.json", bundle.completions);
  await writeJsonFile(progressDir, "unlocked_levels.json", bundle.progression);
  await writeJsonFile(progressDir, "achievements.json", bundle.achievements);
  filesWritten += 3;

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await writeJsonFile(backupsDir, `irvora_snapshot_${stamp}.json`, bundle);
  filesWritten++;

  return { folderName: root.name, filesWritten };
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
