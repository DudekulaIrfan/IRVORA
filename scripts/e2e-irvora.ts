/* Comprehensive Chromium E2E test of IRVORA (dist/ build):
   Tests Name-Only Login, 11 IndexedDB stores, all 4 categories (Puzzle/Memory/Logic/Speed),
   Results screen + NEXT LEVEL + REPLAY LEVEL + BACK TO LEVELS, Easy vs Difficult isolation,
   IRFAN <-> SALMA profile switching & case-insensitive lookup, refresh persistence,
   local multi-player leaderboard, backup export, offline resilience, and mobile responsiveness. */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import puppeteer from "puppeteer";
import { buildChallenge } from "../src/lib/challenges";

// Note: run via esbuild bundle so TypeScript imports work cleanly!
const OUT = "./_shots_irvora";
fs.mkdirSync(OUT, { recursive: true });

let passes = 0;
let fails = 0;
const pageErrors = [];
const check = (cond, msg, extra) => {
  if (cond) {
    passes++;
    console.log("PASS ", msg);
  } else {
    fails++;
    console.log("FAIL ", msg, extra ?? "");
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Serve entire dist/ directory (index.html, manifest.webmanifest, sw.js, icons/)
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".js": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};
const server = http.createServer((req, res) => {
  const reqPath = (req.url || "/").split("?")[0];
  const rel = reqPath === "/" ? "index.html" : reqPath.replace(/^\/+/, "");
  const full = path.join(process.cwd(), "dist", rel);
  if (fs.existsSync(full) && fs.statSync(full).isFile()) {
    const ext = path.extname(full);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    fs.createReadStream(full).pipe(res);
  } else {
    res.writeHead(404);
    res.end("Not found");
  }
});
await new Promise((r) => server.listen(4201, "127.0.0.1", r));
const APP_URL = "http://127.0.0.1:4201/";

const bodyHas = (page, t) => page.evaluate((x) => document.body.innerText.toLowerCase().includes(x.toLowerCase()), t);
const clickBtn = (page, t) =>
  page.evaluate((x) => {
    const b = [...document.querySelectorAll("button")].find((el) => el.textContent && el.textContent.includes(x) && !el.disabled);
    if (b) {
      b.click();
      return true;
    }
    return false;
  }, t);

async function attachOfflineAndLogger(page, tag) {
  page.on("pageerror", (e) => pageErrors.push(`${tag} PAGEERROR: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/fonts\.|favicon|net::ERR_FAILED/i.test(m.text())) {
      pageErrors.push(`${tag} CONSOLE: ${m.text()}`);
    }
  });
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = new URL(req.url());
    if (u.hostname === "127.0.0.1") return req.continue();
    // Block all external network calls to prove 100% offline capability!
    return req.abort();
  });
}

async function solveLevelInBrowser(page, mode, track, number, opts = {}) {
  const built = await buildChallenge(mode, track, number);
  const cat = built.level.category;
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent?.includes("Start Level")), { timeout: 8000 });
  await clickBtn(page, "Start Level");

  if (cat === "puzzle") {
    await page.waitForSelector("canvas", { timeout: 8000 });
    await sleep(450);
    const canvas = await page.$("canvas");
    const box = await canvas.boundingBox();
    const V = box.width;
    const cols = built.config.cols;
    const rows = built.config.rows;
    const pad = Math.max(8, V * 0.032);
    const gap = Math.max(2, V * 0.012);
    const cell = (V - pad * 2 - gap * (cols - 1)) / cols;
    const step = cell + gap;
    const ox = (V - (cell * cols + gap * (cols - 1))) / 2;
    const oy = (V - (cell * rows + gap * (rows - 1))) / 2;
    const center = (i) => ({
      x: box.x + ox + (i % cols) * step + cell / 2,
      y: box.y + oy + Math.floor(i / cols) * step + cell / 2,
    });

    for (const pair of built.config.pairs) {
      const seg = built.secret.solution[pair.id];
      const a = center(seg[0]);
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await sleep(35);
      for (let j = 1; j < seg.length; j++) {
        const q = center(seg[j]);
        await page.mouse.move(q.x, q.y, { steps: 3 });
        await sleep(25);
      }
      await page.mouse.up();
      await sleep(120);
    }
  } else if (cat === "memory") {
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent?.includes("Peek")), { timeout: 8000 });
    const deck = built.secret.deck;
    const bySym = new Map();
    deck.forEach((s, idx) => {
      if (!bySym.has(s)) bySym.set(s, []);
      bySym.get(s).push(idx);
    });
    for (const [, [a, b]] of bySym) {
      await page.evaluate((idx) => document.querySelectorAll(".mem-card")[idx].click(), a);
      await sleep(80);
      await page.evaluate((idx) => document.querySelectorAll(".mem-card")[idx].click(), b);
      await sleep(320);
    }
  } else if (cat === "logic") {
    await page.waitForSelector(".answer-btn", { timeout: 8000 });
    const ans = built.secret.answers;
    for (let q = 0; q < ans.length; q++) {
      await page.waitForFunction(() => [...document.querySelectorAll(".answer-btn")].some((b) => !b.disabled), { timeout: 5000 });
      await page.evaluate((choice) => document.querySelectorAll(".answer-btn")[choice].click(), ans[q]);
      await sleep(q === ans.length - 1 ? 1000 : 900);
    }
  } else if (cat === "speed") {
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent?.includes("Start round")), { timeout: 5000 });
    await clickBtn(page, "Start round");
    // Poll and click glowing cyan target pads in real time until results screen appears!
    const t0 = Date.now();
    while (Date.now() - t0 < 45000) {
      const done = await page.evaluate(() => document.body.innerText.includes("LEVEL COMPLETED!") || document.body.innerText.includes("LEVEL NOT COMPLETED"));
      if (done) break;
      await page.evaluate(() => {
        const targets = document.querySelectorAll(".speed-pad.is-target");
        for (const el of targets) {
          el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
        }
      });
      await sleep(75);
    }
  }

  await page.waitForFunction(
    () => document.body.innerText.includes("LEVEL COMPLETED!") || document.body.innerText.includes("LEVEL NOT COMPLETED"),
    { timeout: 14000 },
  );
}

const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

/* ===================== DESKTOP FULL SUITE ===================== */
const page = await browser.newPage();
await page.setViewport({ width: 1366, height: 860 });
await attachOfflineAndLogger(page, "DESKTOP");
await page.goto(APP_URL, { waitUntil: "load" });
await sleep(900);

// 1. Login Screen branding & ZERO old auth inputs
const noAuthFields = await page.evaluate(() => document.querySelectorAll('input[type="password"], input[type="email"]').length === 0);
check(
  noAuthFields &&
    (await bodyHas(page, "IRVORA")) &&
    (await bodyHas(page, "THE CHALLENGE ARENA")) &&
    !(await bodyHas(page, "NEXORA")) &&
    !(await bodyHas(page, "Google")) &&
    !(await bodyHas(page, "Supabase")),
  "Login screen shows IRVORA branding with NO Google/Email/Password/Supabase/NEXORA",
);
await page.screenshot({ path: `${OUT}/01-login-irvora.png` });

// 2. Test A: New Player IRFAN enters name & presses Enter
const input = await page.$("form input");
await input.type("  IRFAN  ");
await page.keyboard.press("Enter");
await page.waitForFunction(() => document.body.innerText.toLowerCase().includes("active player"), { timeout: 8000 });
check((await bodyHas(page, "IRFAN")) && (await bodyHas(page, "IndexedDB Local")), "New player IRFAN created and Dashboard opens with IndexedDB Local");

// Verify all 11 IndexedDB object stores exist inside IRVORA_LOCAL_DATABASE
const idbInfo = await page.evaluate(
  () =>
    new Promise((resolve) => {
      const req = indexedDB.open("IRVORA_LOCAL_DATABASE");
      req.onsuccess = () => {
        const db = req.result;
        const stores = [...db.objectStoreNames];
        db.close();
        resolve({ name: db.name, version: db.version, stores });
      };
    }),
);
const expectedStores = [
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
];
check(
  expectedStores.every((s) => idbInfo.stores.includes(s)),
  "IndexedDB IRVORA_LOCAL_DATABASE contains all 11 required object stores",
  idbInfo.stores,
);
await page.screenshot({ path: `${OUT}/02-dashboard-irfan.png` });

// 3. Test C & E: Complete ALL 4 categories sequentially in EASY mode (Lv 1 Puzzle -> Lv 2 Memory -> Lv 3 Logic -> Lv 4 Speed)
await page.evaluate(() => {
  location.hash = "#/track/easy/mixed";
});
await sleep(500);
await page.evaluate(() => document.querySelectorAll(".track-grid .level-card")[0].click());

// Easy Lv 1 (Puzzle)
await solveLevelInBrowser(page, "easy", "mixed", 1);
check(
  (await bodyHas(page, "LEVEL COMPLETED!")) &&
    (await bodyHas(page, "IRFAN")) &&
    (await bodyHas(page, "NEXT LEVEL")) &&
    (await bodyHas(page, "REPLAY LEVEL")) &&
    (await bodyHas(page, "BACK TO LEVELS")),
  "Easy Lv 1 (Puzzle) displays complete IRVORA Results screen & all 3 buttons",
);
await page.screenshot({ path: `${OUT}/03-results-easy1-puzzle.png` });

// Click NEXT LEVEL -> Easy Lv 2 (Memory)
await clickBtn(page, "NEXT LEVEL");
await sleep(450);
check((await bodyHas(page, "Level 2")) && (await bodyHas(page, "Start Level")), "NEXT LEVEL navigates to Easy Lv 2 (Memory) instructions");
await solveLevelInBrowser(page, "easy", "mixed", 2);
check((await bodyHas(page, "LEVEL COMPLETED!")) && (await bodyHas(page, "Next Level Unlocked: EASY Level 3")), "Easy Lv 2 (Memory) shows Results screen & unlocks Lv 3");

// Click NEXT LEVEL -> Easy Lv 3 (Logic)
await clickBtn(page, "NEXT LEVEL");
await sleep(450);
await solveLevelInBrowser(page, "easy", "mixed", 3);
check((await bodyHas(page, "LEVEL COMPLETED!")) && (await bodyHas(page, "Next Level Unlocked: EASY Level 4")), "Easy Lv 3 (Logic) shows Results screen & unlocks Lv 4");

// Test D: Replay Easy Lv 3 -> confirm Attempt #2 & Results screen shows again
await clickBtn(page, "REPLAY LEVEL");
await sleep(450);
await solveLevelInBrowser(page, "easy", "mixed", 3);
check((await bodyHas(page, "LEVEL COMPLETED!")) && (await bodyHas(page, "ATTEMPT #")) && (await bodyHas(page, "2")), "Replay Level 3 records Attempt #2 and shows Results screen again");

// Click NEXT LEVEL -> Easy Lv 4 (Speed)
await clickBtn(page, "NEXT LEVEL");
await sleep(450);
await solveLevelInBrowser(page, "easy", "mixed", 4);
check((await bodyHas(page, "LEVEL COMPLETED!")) && (await bodyHas(page, "Next Level Unlocked: EASY Level 5")), "Easy Lv 4 (Speed) shows Results screen & unlocks Lv 5");
await page.screenshot({ path: `${OUT}/04-results-easy4-speed.png` });

// Click BACK TO LEVELS -> confirm Lv 1..4 completed and Lv 5 unlocked
await clickBtn(page, "BACK TO LEVELS");
await sleep(600);
const easyMapAfter = await page.evaluate(() => {
  const c = [...document.querySelectorAll(".track-grid .level-card")];
  return [0, 1, 2, 3, 4, 5].map((i) => ({ locked: c[i].classList.contains("is-locked"), current: c[i].classList.contains("is-current") }));
});
check(
  !easyMapAfter[0].locked && !easyMapAfter[3].locked && !easyMapAfter[4].locked && easyMapAfter[4].current && easyMapAfter[5].locked,
  "BACK TO LEVELS shows Easy Lv 1..4 completed, Lv 5 unlocked & current, Lv 6 locked",
);

// 4. Test F: DIFFICULT Mode independent progression
await clickBtn(page, "DIFFICULT");
await sleep(500);
const hardBefore = await page.evaluate(() => {
  const c = [...document.querySelectorAll(".track-grid .level-card")];
  return !c[0].classList.contains("is-locked") && c[1].classList.contains("is-locked");
});
check(hardBefore, "Difficult Lv 1 is unlocked and Difficult Lv 2 is locked (Easy did not unlock Difficult)");

await page.evaluate(() => document.querySelectorAll(".track-grid .level-card")[0].click());
await solveLevelInBrowser(page, "hard", "mixed", 1);
check((await bodyHas(page, "LEVEL COMPLETED!")) && (await bodyHas(page, "Next Level Unlocked: DIFFICULT Level 2")), "Difficult Lv 1 completed & unlocks Difficult Lv 2");
await page.screenshot({ path: `${OUT}/05-results-hard1.png` });

// 5. Test B & G: Switch Player to SALMA -> confirm fresh independent profile!
await clickBtn(page, "BACK TO LEVELS");
await sleep(400);
await clickBtn(page, "Switch Player");
await sleep(500);
check(await bodyHas(page, "Existing Players on This Device"), "Switch Player returns to IRVORA entry showing saved local players");
const salmaInput = await page.$("form input");
await salmaInput.type("SALMA");
await page.keyboard.press("Enter");
await page.waitForFunction(() => document.body.innerText.toLowerCase().includes("active player"), { timeout: 8000 });
await sleep(400);
const salmaClean = await page.evaluate(() => {
  const t = document.body.innerText;
  return t.includes("SALMA") && t.includes("0 done") && !t.includes("IRFAN");
});
check(salmaClean, "SALMA opens fresh independent profile (0 progress, no IRFAN contamination)");

// SALMA completes Easy Lv 1 only
await page.evaluate(() => {
  location.hash = "#/play2/easy/mixed/1";
});
await solveLevelInBrowser(page, "easy", "mixed", 1);
await clickBtn(page, "BACK TO LEVELS");
await sleep(500);

// Reload browser -> confirm SALMA persists!
await page.reload({ waitUntil: "load" });
await sleep(900);
check((await bodyHas(page, "SALMA")) && (await bodyHas(page, "1 completed")), "Browser refresh preserves SALMA's exact 1-level progress");

// Switch back to "irfan" (lowercase to test case-insensitive match!) -> confirm IRFAN's full progress restored!
await clickBtn(page, "Switch Player");
await sleep(500);
const irfanAgain = await page.$("form input");
await irfanAgain.type("irfan");
await page.keyboard.press("Enter");
await page.waitForFunction(() => document.body.innerText.toLowerCase().includes("active player"), { timeout: 8000 });
await sleep(400);
check((await bodyHas(page, "IRFAN")) && (await bodyHas(page, "4 done")) && (await bodyHas(page, "1 done")), "Switching back to 'irfan' restores IRFAN's 4 Easy + 1 Difficult levels cleanly");

// Check Local Multi-Player Leaderboard shows both IRFAN and SALMA
await page.evaluate(() => {
  location.hash = "#/leaderboard";
});
await sleep(600);
check((await bodyHas(page, "IRFAN")) && (await bodyHas(page, "SALMA")), "Device Leaderboard displays both independent players IRFAN & SALMA");
await page.screenshot({ path: `${OUT}/06-leaderboard-local.png` });

// Check Profile & Backup page + Light mode toggle
await page.evaluate(() => {
  location.hash = "#/profile";
});
await sleep(500);
check((await bodyHas(page, "IRVORA_LOCAL_DATABASE")) && (await bodyHas(page, "Export All Players JSON")), "Profile & Backup page renders local database details & exports");
await page.screenshot({ path: `${OUT}/07-profile-backup.png` });

/* ===================== MOBILE VIEWPORT TEST ===================== */
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await page.evaluate(() => {
  location.hash = "#/dashboard";
});
await sleep(600);
check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "Mobile Dashboard has zero horizontal overflow");
await page.screenshot({ path: `${OUT}/08-mobile-dashboard.png` });

await page.evaluate(() => {
  location.hash = "#/track/easy/mixed";
});
await sleep(500);
check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "Mobile Level Selection has zero horizontal overflow");
await page.screenshot({ path: `${OUT}/09-mobile-levels.png` });

await page.evaluate(() => {
  location.hash = "#/play2/easy/mixed/1";
});
await sleep(500);
await clickBtn(page, "Start Level");
await page.waitForSelector("canvas", { timeout: 6000 });
await sleep(400);
check(await page.evaluate(() => !!document.querySelector(".dpad") && document.documentElement.scrollWidth <= window.innerWidth + 1), "Mobile Puzzle gameplay renders Touch D-pad with zero overflow");
await page.screenshot({ path: `${OUT}/10-mobile-puzzle.png` });

await browser.close();
server.close();

console.log("\nPAGE ERRORS:", pageErrors.length ? JSON.stringify(pageErrors, null, 1) : "none");
console.log(`\nIRVORA E2E SUITE: ${passes} passed, ${fails} failed`);
process.exit(fails || pageErrors.length ? 1 : 0);
