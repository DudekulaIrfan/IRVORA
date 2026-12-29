/* ============================================================
   IRVORA · THE CHALLENGE ARENA
   "Think Fast. Play Smart. Reach the Next Level."
   Offline-capable local architecture (IndexedDB on browsers,
   Native SQLite on Android APK). Zero cloud/auth dependencies.
   ============================================================ */

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Award, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { initNativeBridge } from "./native/bridge";
import { StoreProvider, useStore } from "./app/store";
import { DatabaseRecoveryScreen, LoginScreen, Splash } from "./app/LoginScreen";
import { Shell } from "./app/Shell";
import { Dashboard } from "./app/Dashboard";
import { PracticeScreen } from "./app/Practice";
import { AchievementsPage, LeaderboardPage, ProfilePage, ScoresPage, SettingsPage } from "./app/Pages";
import { ChallengePlayScreen, ModesScreen, TrackScreen } from "./app/Modes";
import type { ModeId, TrackId } from "./lib/challenges";

function Background() {
  return (
    <div className="arena-bg" aria-hidden="true">
      <div className="arena-grid" />
      <div className="arena-orb" style={{ width: 420, height: 420, left: "-6%", top: "8%", background: "#2563eb" }} />
      <div className="arena-orb" style={{ width: 380, height: 380, right: "-4%", top: "30%", background: "#7c3aed", animationDelay: "-6s" }} />
      <div className="arena-orb" style={{ width: 300, height: 300, left: "40%", bottom: "-10%", background: "#0891b2", animationDelay: "-11s" }} />
    </div>
  );
}

function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(12px,env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} initial={{ opacity: 0, y: -14, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }} className={`toast ${t.kind}`}>
            {t.kind === "success" ? <CheckCircle2 size={17} className="text-emerald-400" /> : t.kind === "error" ? <TriangleAlert size={17} className="text-rose-400" /> : t.kind === "achievement" ? <Award size={17} className="text-amber-400" /> : <Info size={17} className="text-cyan-400" />}
            {t.msg}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function Routes() {
  const { route } = useStore();
  const [page, arg] = route;

  if (page === "play2" && route[1] && route[2] && route[3]) {
    return (
      <ChallengePlayScreen
        key={`${route[1]}:${route[2]}:${route[3]}`}
        mode={route[1] as ModeId}
        track={route[2] as TrackId}
        number={Math.max(1, Number(route[3]) || 1)}
      />
    );
  }
  if (page === "track" && arg) {
    return (
      <Shell>
        <TrackScreen mode={(arg as ModeId) || "easy"} initialTrack={(route[2] as TrackId) || "mixed"} />
      </Shell>
    );
  }
  if (page === "modes") return <Shell><ModesScreen /></Shell>;
  if (page === "practice") return <PracticeScreen />;

  const content =
    page === "levels" ? <ModesScreen /> :
    page === "scores" ? <ScoresPage /> :
    page === "achievements" ? <AchievementsPage /> :
    page === "leaderboard" ? <LeaderboardPage /> :
    page === "profile" ? <ProfilePage /> :
    page === "settings" ? <SettingsPage /> : <Dashboard />;

  return (
    <Shell>
      <AnimatePresence mode="wait">
        <motion.div key={page ?? "dashboard"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
          {content}
        </motion.div>
      </AnimatePresence>
    </Shell>
  );
}

function Root() {
  const { booting, dbError, profile, retryInit } = useStore();

  useEffect(() => initNativeBridge(), []);

  if (booting) {
    return (
      <>
        <Background />
        <Splash />
      </>
    );
  }

  if (dbError) {
    return (
      <>
        <Background />
        <DatabaseRecoveryScreen error={dbError} onRetry={() => void retryInit()} />
      </>
    );
  }

  return (
    <>
      <Background />
      {!profile ? <LoginScreen /> : <Routes />}
      <Toasts />
    </>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Root />
    </StoreProvider>
  );
}
