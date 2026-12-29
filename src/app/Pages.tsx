/* ============================================================
   IRVORA · My Scores · Achievements · Leaderboard · Profile & Backup · Settings
   All local, strictly scoped per player (with local multi-player leaderboard).
   ============================================================ */

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  Award, BarChart3, Crown, Database, Download, FolderOpen, Gamepad2, History, Maximize,
  Medal, Moon, Music, Palette, RefreshCw, Save, Settings as Cog, Smartphone, Sparkles,
  Sun, Trophy, Upload, User, Users, Volume2,
} from "lucide-react";
import { ACHIEVEMENTS, CATEGORY_META } from "../lib/levels";
import { MODES, MODE_MAP, type ModeId } from "../lib/challenges";
import { storageService, validatePlayerName } from "../lib/storage/service";
import {
  downloadJsonFile, getSelectedFolderName, selectIrvoraDataFolder,
  supportsDirectoryPicker, syncBackupToSelectedFolder,
} from "../lib/storage/backupFolder";
import type { LeaderboardPeriod, LocalLeaderRow } from "../lib/storage/types";
import {
  AVATARS, AchievementIcon, Avatar, CATEGORY_ICON, EmptyState, Field,
  PageHeader, Spinner, Stars, StorageBadge, fmtDate, fmtDateTime, fmtSeconds,
} from "./ui";
import { useStore } from "./store";

/* ---------------- My Scores ---------------- */
export function ScoresPage() {
  const { profile, statistics, modeOverview, bestScores, attempts, navigate } = useStore();
  const [tab, setTab] = useState<"modes" | "best" | "history">("modes");
  const [modeFilter, setModeFilter] = useState<"all" | ModeId>("all");

  const filteredBest = [...bestScores]
    .filter((b) => modeFilter === "all" || b.mode === modeFilter)
    .sort((a, b) => b.lastPlayedAt.localeCompare(a.lastPlayedAt));
  const filteredAttempts = attempts.filter((a) => modeFilter === "all" || a.mode === modeFilter);

  return (
    <div>
      <PageHeader
        title="My Scores"
        subtitle={`${profile?.displayName} · ${(statistics?.totalScore ?? 0).toLocaleString()} total points · ${statistics?.totalAttempts ?? 0} attempts`}
        icon={<BarChart3 size={20} />}
      />

      <div className="mb-4 inline-grid grid-cols-3 rounded-xl bg-[var(--surface-2)] p-1">
        {([["modes", "By difficulty"], ["best", "Best scores"], ["history", "Attempt history"]] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold sm:text-sm ${tab === id ? "bg-gradient-to-r from-blue-600 to-violet-600 text-white" : "text-[var(--muted)]"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "modes" ? (
        <div className="grid gap-4 md:grid-cols-3">
          {MODES.map((m) => {
            const o = modeOverview.find((x) => x.mode === m.id);
            const cur = Math.max(o?.currentMixed ?? 1, (o?.completedMixed ?? 0) + 1);
            return (
              <div key={m.id} className="card space-y-3 p-5" style={{ borderColor: `${m.color}44` }}>
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-black" style={{ color: m.color }}>{m.label}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(`track/${m.id}/mixed`)}>Open</button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-xl bg-[var(--surface-2)] p-2.5"><div className="text-[10px] uppercase text-[var(--muted)]">Total score</div><div className="font-display text-lg font-bold text-amber-400">{(o?.totalScore ?? 0).toLocaleString()}</div></div>
                  <div className="rounded-xl bg-[var(--surface-2)] p-2.5"><div className="text-[10px] uppercase text-[var(--muted)]">Best score</div><div className="font-display text-lg font-bold text-cyan-300">{(o?.bestScore ?? 0).toLocaleString()}</div></div>
                  <div className="rounded-xl bg-[var(--surface-2)] p-2.5"><div className="text-[10px] uppercase text-[var(--muted)]">Completed</div><div className="font-display text-lg font-bold text-emerald-400">{o?.completedAll ?? 0}</div></div>
                  <div className="rounded-xl bg-[var(--surface-2)] p-2.5"><div className="text-[10px] uppercase text-[var(--muted)]">Current Lv</div><div className="font-display text-lg font-bold" style={{ color: m.color }}>Lv {cur}</div></div>
                </div>
                {o?.byTrack && (
                  <div className="space-y-1 border-t border-[var(--border)] pt-2 text-xs">
                    {(["mixed", "puzzle", "memory", "logic", "speed"] as const).map((t) => {
                      const ts = o.byTrack[t];
                      return (
                        <div key={t} className="flex justify-between text-[var(--muted)]">
                          <span className="capitalize">{t}</span>
                          <span>{ts?.completed ?? 0} done · Lv {ts?.current ?? 1} · <b className="text-[var(--text)]">{(ts?.totalScore ?? 0).toLocaleString()}</b></span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            {(["all", "easy", "medium", "hard"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setModeFilter(m)} className={`chip uppercase ${modeFilter === m ? "is-active" : ""}`}>
                {m === "all" ? "All modes" : MODE_MAP[m].label}
              </button>
            ))}
          </div>

          {tab === "best" ? (
            filteredBest.length === 0 ? (
              <EmptyState icon={<Trophy size={32} />} title="No best scores yet" text="Complete any level to record your personal best." action={<button type="button" className="btn btn-primary btn-sm" onClick={() => navigate("levels")}>Play now</button>} />
            ) : (
              <div className="card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-sm">
                    <thead className="bg-[var(--surface-2)] text-left text-[11px] uppercase tracking-wider text-[var(--muted)]">
                      <tr>{["Level", "Mode", "Stars", "Best", "Latest", "Attempts", "Best time", "Accuracy", ""].map((h) => <th key={h} className="px-3 py-2.5 font-semibold">{h}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {filteredBest.map((b) => {
                        const I = CATEGORY_ICON[b.category];
                        return (
                          <tr key={b.key} className="hover:bg-[var(--surface-2)]/60">
                            <td className="px-3 py-2.5">
                              <span className="flex items-center gap-2 font-semibold">
                                <I size={15} style={{ color: CATEGORY_META[b.category].color }} />
                                Lv {b.levelNumber} · {b.levelName}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-xs font-bold uppercase" style={{ color: MODE_MAP[b.mode].color }}>{MODE_MAP[b.mode].label}</td>
                            <td className="px-3 py-2.5"><Stars n={b.bestStars} size={12} /></td>
                            <td className="px-3 py-2.5 font-display font-bold text-amber-400">{b.bestScore.toLocaleString()}</td>
                            <td className="px-3 py-2.5">{b.latestScore.toLocaleString()}</td>
                            <td className="px-3 py-2.5">{b.attempts}</td>
                            <td className="px-3 py-2.5">{fmtSeconds(b.bestTime)}</td>
                            <td className="px-3 py-2.5">{b.bestAccuracy}%</td>
                            <td className="px-3 py-2.5 text-right">
                              <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(`play2/${b.mode}/${b.track}/${b.levelNumber}`)}>Play</button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : filteredAttempts.length === 0 ? (
            <EmptyState icon={<History size={32} />} title="No attempts yet" text="Every attempt you finish is saved here permanently." action={<button type="button" className="btn btn-primary btn-sm" onClick={() => navigate("levels")}>Play now</button>} />
          ) : (
            <div className="space-y-2">
              {filteredAttempts.map((a) => {
                const I = CATEGORY_ICON[a.category];
                return (
                  <div key={a.attemptId} className="card flex flex-wrap items-center gap-3 p-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: `${CATEGORY_META[a.category].color}1f`, color: CATEGORY_META[a.category].color }}><I size={18} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">
                        <span className="mr-2 rounded px-1.5 py-0.5 text-[10px] font-black uppercase" style={{ color: MODE_MAP[a.mode].color, background: `${MODE_MAP[a.mode].color}1a` }}>{MODE_MAP[a.mode].label}</span>
                        {a.track === "mixed" ? "Mixed" : CATEGORY_META[a.category].label} Lv {a.levelNumber} · {a.levelName}
                      </div>
                      <div className="text-xs text-[var(--muted)]">{fmtDateTime(a.createdAt)} · {fmtSeconds(a.timeTaken)} · {a.accuracy}% accuracy · {a.mistakes} mistakes · {a.hintsUsed} hints</div>
                    </div>
                    {a.success ? (
                      <div className="text-right"><div className="font-display font-bold text-amber-400">{a.score.toLocaleString()}</div><Stars n={a.stars} size={12} /></div>
                    ) : <span className="rounded-full bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-400">Failed</span>}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ---------------- Achievements ---------------- */
export function AchievementsPage() {
  const { achievements, profile } = useStore();
  const earned = new Map(achievements.map((a) => [a.achievementId, a.earnedAt]));
  return (
    <div>
      <PageHeader title="Achievements" subtitle={`${profile?.displayName} · ${earned.size} of ${ACHIEVEMENTS.length} unlocked locally`} icon={<Award size={20} />} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ACHIEVEMENTS.map((a, i) => {
          const at = earned.get(a.id);
          return (
            <motion.div
              key={a.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              className={`card flex items-center gap-4 p-4 ${at ? "border-amber-500/40" : "opacity-70"}`}
            >
              <span className={`flex h-14 w-14 flex-none items-center justify-center rounded-2xl ${at ? "bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_0_22px_rgba(255,159,28,.45)]" : "bg-[var(--surface-2)] text-[var(--track-strong)]"}`}>
                <AchievementIcon icon={a.icon} size={26} />
              </span>
              <div className="min-w-0">
                <div className="font-semibold">{a.name}</div>
                <div className="text-sm text-[var(--muted)]">{a.description}</div>
                <div className={`mt-1 text-xs font-semibold ${at ? "text-amber-400" : "text-[var(--muted)]"}`}>{at ? `Earned ${fmtDate(at)}` : "Locked"}</div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Local Device Leaderboard ---------------- */
export function LeaderboardPage() {
  const { profile } = useStore();
  const [period, setPeriod] = useState<LeaderboardPeriod>("overall");
  const [rows, setRows] = useState<LocalLeaderRow[] | null>(null);

  const load = () => {
    setRows(null);
    void storageService.getLocalLeaderboard(period, profile?.playerId ?? null).then(setRows);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [period, profile?.playerId]);

  const me = rows?.find((r) => r.isMe);
  const top = rows?.filter((r) => r.rank <= 3).slice(0, 3) ?? [];
  const medal = (rank: number) => (rank === 1 ? "#fbbf24" : rank === 2 ? "#cbd5e1" : rank === 3 ? "#f59e0b" : undefined);

  return (
    <div>
      <PageHeader
        title="Device Leaderboard"
        subtitle="Rankings of local player profiles stored on this device"
        icon={<Trophy size={20} />}
        right={<button type="button" className="btn btn-ghost btn-sm" onClick={load}><RefreshCw size={15} /> Refresh</button>}
      />
      <div className="mb-5 flex gap-2">
        {(["overall", "weekly", "monthly"] as const).map((p) => (
          <button key={p} type="button" onClick={() => setPeriod(p)} className={`chip capitalize ${period === p ? "is-active" : ""}`}>{p}</button>
        ))}
      </div>

      {!rows ? (
        <div className="flex justify-center py-16"><Spinner label="Loading local rankings…" /></div>
      ) : rows.length === 0 ? (
        <EmptyState icon={<Trophy size={32} />} title="No scores recorded yet" text="Complete any level to appear on the device leaderboard!" />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-3 items-end gap-2 sm:gap-4">
            {[top[1], top[0], top[2]].map((r, i) =>
              r ? (
                <motion.div
                  key={r.playerId}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  className={`card flex flex-col items-center p-3 text-center sm:p-4 ${r.rank === 1 ? "pb-6 sm:pb-8" : ""} ${r.isMe ? "ring-2 ring-cyan-400" : ""}`}
                >
                  {r.rank === 1 ? <Crown size={22} className="text-amber-400" /> : <Medal size={20} style={{ color: medal(r.rank) }} />}
                  <div className="my-2"><Avatar value={r.avatarId} name={r.displayName} size={r.rank === 1 ? 60 : 46} /></div>
                  <div className="max-w-full truncate text-sm font-semibold">{r.displayName}</div>
                  <div className="font-display text-base font-bold text-amber-400 sm:text-lg">{r.totalScore.toLocaleString()}</div>
                  <div className="text-[11px] text-[var(--muted)]">#{r.rank} · {r.levelsCompleted} levels</div>
                </motion.div>
              ) : (
                <div key={i} />
              ),
            )}
          </div>

          {me && (
            <div className="card mb-3 flex items-center gap-3 border-cyan-400/50 p-3">
              <span className="font-display text-lg font-bold text-cyan-400">#{me.rank}</span>
              <Avatar value={me.avatarId} name={me.displayName} size={36} />
              <div className="flex-1"><div className="text-sm font-semibold">{me.displayName} (active)</div><div className="text-xs text-[var(--muted)]">{me.levelsCompleted} levels · {me.achievements} awards · {me.stars}★</div></div>
              <span className="font-display font-bold text-amber-400">{me.totalScore.toLocaleString()}</span>
            </div>
          )}

          <div className="card overflow-hidden">
            <div className="grid grid-cols-[3rem_1fr_auto] gap-2 bg-[var(--surface-2)] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] sm:grid-cols-[3.5rem_1fr_6rem_6rem_7rem]">
              <span>Rank</span><span>Player</span><span className="hidden sm:block">Levels</span><span className="hidden sm:block">Awards</span><span className="text-right">Score</span>
            </div>
            <ul className="divide-y divide-[var(--border)]">
              {rows.map((r) => (
                <li key={r.playerId} className={`grid grid-cols-[3rem_1fr_auto] items-center gap-2 px-4 py-2.5 sm:grid-cols-[3.5rem_1fr_6rem_6rem_7rem] ${r.isMe ? "bg-cyan-400/10" : ""}`}>
                  <span className="font-display font-bold" style={{ color: medal(r.rank) }}>#{r.rank}</span>
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Avatar value={r.avatarId} name={r.displayName} size={30} />
                    <span className="truncate text-sm font-semibold">{r.displayName}{r.isMe && <span className="ml-1.5 text-xs text-cyan-400">(you)</span>}</span>
                  </span>
                  <span className="hidden text-sm sm:block">{r.levelsCompleted}</span>
                  <span className="hidden text-sm sm:block">{r.achievements}</span>
                  <span className="text-right font-display font-bold text-amber-400">{r.totalScore.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- Profile, Switch Player & Local Backups ---------------- */
export function ProfilePage() {
  const {
    profile, statistics, achievements, storageHealth, knownProfiles,
    updateProfile, switchToPlayerPrompt, enterArena, refreshWorkspace, toast,
  } = useStore();

  const [name, setName] = useState(profile?.displayName ?? "");
  const [avatar, setAvatar] = useState(profile?.avatarId ?? "preset:a1");
  const [busy, setBusy] = useState(false);
  const [folderName, setFolderName] = useState<string | null>(() => getSelectedFolderName());
  const [importStrategy, setImportStrategy] = useState<"skip-existing" | "merge">("skip-existing");
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (profile) {
      setName(profile.displayName);
      setAvatar(profile.avatarId);
    }
  }, [profile]);

  if (!profile) return null;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const err = validatePlayerName(name);
    if (err) {
      toast(err, "error");
      return;
    }
    setBusy(true);
    try {
      await updateProfile({ displayName: name, avatarId: avatar });
      toast("Player profile updated.", "success");
    } catch (e2) {
      toast(e2 instanceof Error ? e2.message : "Could not update profile.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSelectFolderAndSync = async () => {
    setBusy(true);
    try {
      const fName = await selectIrvoraDataFolder();
      setFolderName(fName);
      const bundle = await storageService.driver.exportAll();
      const res = await syncBackupToSelectedFolder(bundle);
      toast(`Synced ${res.filesWritten} backup files into folder "${res.folderName}".`, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not write to folder.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleSyncExistingFolder = async () => {
    setBusy(true);
    try {
      const bundle = await storageService.driver.exportAll();
      const res = await syncBackupToSelectedFolder(bundle);
      setFolderName(res.folderName);
      toast(`Updated ${res.filesWritten} files in "${res.folderName}".`, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Folder write needs permission.", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleExportPlayer = async () => {
    const bundle = await storageService.driver.exportPlayer(profile.playerId);
    const slug = profile.displayName.toLowerCase().replace(/[^a-z0-9]+/g, "_") || "player";
    downloadJsonFile(`irvora_player_${slug}.json`, bundle);
    toast(`Exported ${profile.displayName}'s backup JSON.`, "success");
  };

  const handleExportAll = async () => {
    const bundle = await storageService.driver.exportAll();
    downloadJsonFile(`irvora_all_players_backup.json`, bundle);
    toast("Exported full IRVORA local database JSON.", "success");
  };

  const handleImportFile = async (file: File) => {
    setBusy(true);
    try {
      const parsed = JSON.parse(await file.text());
      const bundle = storageService.validateBackupBundle(parsed);
      const res = await storageService.driver.importBundle(bundle, importStrategy);
      await refreshWorkspace();
      toast(`Imported ${res.importedProfiles} profile(s) (${res.importedRecords} records). Skipped ${res.skippedProfiles}.`, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Invalid backup file.", "error");
    } finally {
      setBusy(false);
    }
  };

  const canPickFolder = supportsDirectoryPicker();

  return (
    <div className="space-y-6">
      <PageHeader title="Player Profile & Backup" subtitle="Manage your local profile, switch players, or back up your IRVORA data" icon={<User size={20} />} />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.45fr]">
        {/* Left card: identity + quick player switcher */}
        <div className="space-y-5">
          <div className="card p-6 text-center">
            <div className="flex justify-center"><Avatar value={avatar} name={profile.displayName} size={96} /></div>
            <h2 className="mt-3 font-display text-xl font-bold">{profile.displayName}</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">Joined {fmtDate(profile.createdAt)}</p>
            <div className="mt-3 flex justify-center"><StorageBadge engine={storageHealth?.engine ?? "indexeddb"} /></div>

            <div className="mt-5 grid grid-cols-3 gap-2 text-center">
              <div><div className="font-display text-lg font-bold text-amber-400">{(statistics?.totalScore ?? 0).toLocaleString()}</div><div className="text-[11px] text-[var(--muted)]">Score</div></div>
              <div><div className="font-display text-lg font-bold text-emerald-400">{statistics?.totalCompletedLevels ?? 0}</div><div className="text-[11px] text-[var(--muted)]">Levels</div></div>
              <div><div className="font-display text-lg font-bold text-violet-400">{achievements.length}</div><div className="text-[11px] text-[var(--muted)]">Awards</div></div>
            </div>

            <button type="button" className="btn btn-primary mt-6 w-full" onClick={() => void switchToPlayerPrompt()}>
              <Users size={16} /> Switch / Change Player
            </button>
          </div>

          {knownProfiles.length > 1 && (
            <div className="card p-5">
              <h3 className="mb-2.5 text-sm font-semibold">Quick Switch ({knownProfiles.length} local profiles)</h3>
              <div className="space-y-2">
                {knownProfiles.map((p) => {
                  const active = p.playerId === profile.playerId;
                  return (
                    <button
                      key={p.playerId}
                      type="button"
                      disabled={active || busy}
                      onClick={() => void enterArena(p.displayName)}
                      className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition ${active ? "border-cyan-400 bg-cyan-400/10" : "border-[var(--border)] bg-[var(--surface-2)]/60 hover:border-cyan-400/40"}`}
                    >
                      <Avatar value={p.avatarId} name={p.displayName} size={32} />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.displayName}</span>
                      <span className="text-xs text-cyan-400">{active ? "Active" : "Switch ›"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right column: edit profile + Documents backup / JSON export & restore */}
        <div className="space-y-6">
          <form onSubmit={save} className="card space-y-4 p-6">
            <h3 className="font-semibold">Player Identity</h3>
            <div>
              <span className="mb-2 block text-xs font-semibold text-[var(--muted)]">Avatar</span>
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-12 lg:grid-cols-6 xl:grid-cols-12">
                {AVATARS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setAvatar(`preset:${a.id}`)}
                    aria-label={`Avatar: ${a.label}`}
                    aria-pressed={avatar === `preset:${a.id}`}
                    className={`rounded-full p-0.5 transition ${avatar === `preset:${a.id}` ? "ring-2 ring-cyan-400 ring-offset-2 ring-offset-[var(--surface)]" : "opacity-80 hover:opacity-100"}`}
                  >
                    <Avatar value={`preset:${a.id}`} size={38} />
                  </button>
                ))}
              </div>
            </div>
            <Field label="Player Name" value={name} onChange={setName} maxLength={24} error={validatePlayerName(name)} hint="Unique per profile on this device" />
            <button className="btn btn-primary" disabled={busy}>
              {busy ? <Spinner size={16} /> : <Save size={16} />} Save Profile
            </button>
          </form>

          {/* Local Backup & Documents/IRVORA Export */}
          <div className="card space-y-4 p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-semibold"><Database size={16} className="text-cyan-400" /> Local Database &amp; Documents Backup</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                  Live database: <code>{storageHealth?.databaseName ?? "IRVORA_LOCAL_DATABASE"}</code> ({storageHealth?.engine ?? "indexeddb"})
                  {storageHealth?.persistent != null && ` · Persistent storage: ${storageHealth.persistent ? "granted" : "best-effort"}`}.
                </p>
              </div>
            </div>

            {/* Desktop Documents/IRVORA Folder Picker */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/70 p-4">
              <div className="text-sm font-semibold">Desktop Documents Folder Sync</div>
              {canPickFolder ? (
                <>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                    Select or create an <b>IRVORA</b> folder inside your <b>Documents</b> folder. IRVORA writes organized JSON files into
                    <code> Database/</code>, <code>Players/</code>, <code>Scores/</code>, <code>Progress/</code>, and <code>Backups/</code> with your explicit permission.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void handleSelectFolderAndSync()}>
                      <FolderOpen size={15} /> SELECT IRVORA DATA FOLDER
                    </button>
                    {folderName && (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void handleSyncExistingFolder()}>
                        <RefreshCw size={15} /> Update &quot;{folderName}&quot;
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                  This browser (such as Safari on iOS/iPadOS, Firefox, or mobile Chrome) restricts direct folder access. Use the JSON download and restore options below instead.
                </p>
              )}
            </div>

            {/* Universal Download & Restore */}
            <div className="flex flex-wrap gap-2.5">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void handleExportPlayer()}>
                <Download size={15} /> Export My Profile JSON
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void handleExportAll()}>
                <Download size={15} /> Export All Players JSON
              </button>
            </div>

            <div className="space-y-2.5 border-t border-[var(--border)] pt-3">
              <div className="text-xs font-semibold text-[var(--muted)]">Restore / Import Backup JSON</div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input type="radio" name="impStrat" checked={importStrategy === "skip-existing"} onChange={() => setImportStrategy("skip-existing")} />
                  Keep existing profiles untouched (safe)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input type="radio" name="impStrat" checked={importStrategy === "merge"} onChange={() => setImportStrategy("merge")} />
                  Merge higher scores &amp; completions
                </label>
              </div>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportFile(file);
                  e.target.value = "";
                }}
              />
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => importInputRef.current?.click()}>
                <Upload size={15} /> Import Backup File
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Settings ---------------- */
function Toggle({ icon, label, desc, on, onChange, disabled }: { icon: ReactNode; label: string; desc: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className={`flex items-center gap-4 py-3.5 ${disabled ? "opacity-50" : ""}`}>
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-[var(--surface-2)] text-cyan-400">{icon}</span>
      <div className="min-w-0 flex-1"><div className="font-semibold">{label}</div><div className="text-xs text-[var(--muted)]">{desc}</div></div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={`switch ${on ? "is-on" : ""}`}><span /></button>
    </div>
  );
}

export function SettingsPage() {
  const { settings, updateSettings, profile } = useStore();
  const [fs, setFs] = useState(typeof document !== "undefined" ? !!document.fullscreenElement : false);
  const fsSupported = typeof document !== "undefined" && !!document.documentElement.requestFullscreen;
  const vibSupported = typeof navigator !== "undefined" && "vibrate" in navigator;

  useEffect(() => {
    const on = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const toggleFs = async (v: boolean) => {
    try {
      if (v) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch { /* blocked */ }
  };

  return (
    <div>
      <PageHeader title="Game Settings" subtitle={`Saved independently for ${profile?.displayName ?? "active player"}`} icon={<Cog size={20} />} />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card divide-y divide-[var(--border)] px-5">
          <Toggle icon={<Volume2 size={18} />} label="Sound effects" desc="Clicks, matches and feedback sounds" on={settings.sound} onChange={(v) => void updateSettings({ sound: v })} />
          <Toggle icon={<Music size={18} />} label="Music" desc="Background chiptune loop" on={settings.music} onChange={(v) => void updateSettings({ music: v })} />
          <Toggle icon={<Sparkles size={18} />} label="Background animation" desc="Animated arena background" on={settings.bgAnim} onChange={(v) => void updateSettings({ bgAnim: v })} />
          <Toggle icon={<Smartphone size={18} />} label="Vibration" desc={vibSupported ? "Haptic feedback on supported devices" : "Not supported on this device"} on={settings.vibration} onChange={(v) => void updateSettings({ vibration: v })} disabled={!vibSupported} />
          <Toggle icon={<Maximize size={18} />} label="Fullscreen" desc={fsSupported ? "Immersive fullscreen mode" : "Not supported in this browser"} on={fs} onChange={(v) => void toggleFs(v)} disabled={!fsSupported} />
        </div>

        <div className="space-y-6">
          <div className="card p-5">
            <h3 className="mb-3 flex items-center gap-2 font-semibold"><Palette size={17} /> Appearance</h3>
            <div className="grid grid-cols-2 gap-2">
              {(["dark", "light"] as const).map((t) => (
                <button key={t} type="button" onClick={() => void updateSettings({ theme: t })} className={`chip justify-center py-3 capitalize ${settings.theme === t ? "is-active" : ""}`}>
                  {t === "dark" ? <Moon size={16} /> : <Sun size={16} />} {t}
                </button>
              ))}
            </div>
          </div>
          <div className="card p-5">
            <h3 className="mb-1 flex items-center gap-2 font-semibold"><Gamepad2 size={17} /> Control preferences</h3>
            <p className="mb-3 text-xs text-[var(--muted)]">On-screen D-pad for Puzzle levels (keyboard, mouse and touch always work).</p>
            <div className="grid grid-cols-3 gap-2">
              {(["auto", "on", "off"] as const).map((t) => (
                <button key={t} type="button" onClick={() => void updateSettings({ touchPad: t })} className={`chip justify-center capitalize ${settings.touchPad === t ? "is-active" : ""}`}>
                  {t === "auto" ? "Auto" : t === "on" ? "Always" : "Never"}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
