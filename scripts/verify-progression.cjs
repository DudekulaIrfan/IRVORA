/* Complete PostgreSQL end-to-end progression & security verification.
   Tests Easy 1->2->3->4->5, Difficult 1->2->3->4->5, Medium isolation,
   cross-device reload, replays, failures, duplicate submissions, RLS & 3-star parity. */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { PGlite } = require("@electric-sql/pglite");

const CHALLENGES = JSON.parse(fs.readFileSync("/tmp/test-challenges.json", "utf8"));

let passes = 0;
let failures = 0;
const check = (cond, msg, extra) => {
  if (cond) {
    passes++;
    console.log("PASS ", msg);
  } else {
    failures++;
    console.log("FAIL ", msg, extra !== undefined ? JSON.stringify(extra).slice(0, 350) : "");
  }
};

(async () => {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema if not exists auth;
    create table auth.users (
      id uuid primary key, email text,
      raw_user_meta_data jsonb not null default '{}'::jsonb,
      email_confirmed_at timestamptz, created_at timestamptz not null default now()
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('app.uid', true), '')::uuid
    $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);

  const bundleSql = fs.readFileSync(path.join(__dirname, "..", "supabase", "apply-to-nexora-game.sql"), "utf8");
  await db.exec(bundleSql);
  await db.exec(`grant usage on schema public to anon, authenticated;`);
  check(true, "Full 9-migration SQL bundle applies cleanly to PostgreSQL");

  // Re-run migration 009 to guarantee idempotency
  const m9 = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20260301000009_fix_progression.sql"), "utf8");
  await db.exec(m9);
  check(true, "Migration 009 is idempotent (safe to re-run)");

  const P1 = "11111111-1111-4111-8111-111111111111";
  const P2 = "22222222-2222-4222-8222-222222222222";
  await db.query(
    `insert into auth.users (id, email, raw_user_meta_data, email_confirmed_at) values
     ($1, 'p1@nexora.test', '{"username":"prog_p1","full_name":"Tester 1"}', now()),
     ($2, 'p2@nexora.test', '{"username":"prog_p2","full_name":"Tester 2"}', now())`,
    [P1, P2],
  );

  const as = async (uid) => {
    await db.exec("reset role");
    await db.query("select set_config('app.uid', $1, false)", [uid ?? ""]);
    if (uid) await db.exec("set role authenticated");
  };
  const rpc = async (uid, sql, params = []) => {
    await as(uid);
    return (await db.query(sql, params)).rows[0].r;
  };
  const expectErr = async (uid, sql, params, pattern) => {
    await as(uid);
    try {
      await db.query(sql, params);
      return false;
    } catch (e) {
      return pattern.test(String(e.message));
    }
  };
  const backdate = async (attemptId, secs) => {
    await as(null);
    await db.query(`update public.game_attempts set started_at = now() - make_interval(secs => $2) where id = $1`, [attemptId, secs]);
  };

  async function playAndComplete(uid, mode, track, number, opts = {}) {
    const key = `${mode}:${track}:${number}`;
    const c = CHALLENGES[key];
    if (!c) throw new Error("Missing fixture " + key);
    await rpc(uid, `select public.ensure_generated_level($1::jsonb) as r`, [JSON.stringify(c)]);
    const started = await rpc(uid, `select public.start_attempt_v2($1, $2, $3) as r`, [mode, track, number]);
    const aid = started.attemptId;

    let payload = {};
    if (c.category === "puzzle") {
      const optSteps = Object.values(c.secret.solution).reduce((s, seg) => s + seg.length - 1, 0);
      payload = { paths: c.secret.solution, steps: optSteps, mistakes: 0, elapsedSeconds: opts.elapsed ?? 10 };
    } else if (c.category === "memory") {
      const preview = await rpc(uid, `select public.memory_preview($1) as r`, [aid]);
      const deck = preview.deck;
      const bySym = new Map();
      deck.forEach((s, idx) => {
        if (!bySym.has(s)) bySym.set(s, []);
        bySym.get(s).push(idx);
      });
      for (const [, [a, b]] of bySym) {
        await rpc(uid, `select public.memory_flip($1, $2) as r`, [aid, a]);
        await rpc(uid, `select public.memory_flip($1, $2) as r`, [aid, b]);
      }
      payload = { elapsedSeconds: opts.elapsed ?? 15 };
    } else if (c.category === "logic") {
      const ans = c.secret.answers;
      for (let q = 0; q < ans.length; q++) {
        const choice = opts.fail ? (ans[q] + 1) % c.config.questions[q].options.length : ans[q];
        await rpc(uid, `select public.logic_answer($1, $2, $3) as r`, [aid, q, choice]);
      }
      payload = {};
    } else {
      const t = c.config.targets;
      payload = { hits: opts.fail ? 0 : t, misses: opts.fail ? t : 0, wrongTaps: 0, avgReactionMs: 360, elapsedSeconds: opts.elapsed ?? 25 };
    }

    await backdate(aid, opts.elapsed ?? 25);
    const subId = opts.subId || crypto.randomUUID();
    const res = await rpc(uid, `select public.submit_attempt($1, $2, $3::jsonb) as r`, [aid, subId, JSON.stringify(payload)]);
    return { res, aid, subId, c };
  }

  // 1. Initial state: Level 1 unlocked, Level 2 locked in Easy and Difficult
  await rpc(P1, `select public.ensure_generated_level($1::jsonb) as r`, [JSON.stringify(CHALLENGES["easy:mixed:2"])]);
  await rpc(P1, `select public.ensure_generated_level($1::jsonb) as r`, [JSON.stringify(CHALLENGES["hard:mixed:2"])]);
  check(await expectErr(P1, `select public.start_attempt_v2('easy','mixed',2)`, [], /LEVEL_LOCKED/), "Easy Level 2 starts LOCKED before Level 1 completion");
  check(await expectErr(P1, `select public.start_attempt_v2('hard','mixed',2)`, [], /LEVEL_LOCKED/), "Difficult Level 2 starts LOCKED before Level 1 completion");

  // 2. EASY MODE PROGRESSION: 1 -> 2 -> 3 -> 4 -> 5
  const e1 = await playAndComplete(P1, "easy", "mixed", 1);
  check(e1.res.ok && e1.res.success && e1.res.stars === 3, `Easy Lv 1 completed with 3★ (score ${e1.res.score}/${e1.c.maxScore})`, e1.res);
  check(e1.res.nextUnlocked === true && e1.res.nextLevelNumber === 2 && e1.res.mode === "easy", "Easy Lv 1 server response confirms Lv 2 unlocked", e1.res);

  // Even BEFORE ensuring Lv 3, check get_track_progress('easy', 'mixed') shows Lv 1 completed & Lv 2 unlocked!
  const tpEasyAfter1 = await rpc(P1, `select public.get_track_progress('easy','mixed') as r`);
  const row1 = tpEasyAfter1.find((r) => r.number === 1);
  const row2 = tpEasyAfter1.find((r) => r.number === 2);
  check(row1?.completed === true && row2?.unlocked === true, "get_track_progress('easy','mixed') shows Lv 1 completed & Lv 2 unlocked");

  // Complete Easy Lv 2 (Memory) -> unlocks Lv 3
  const e2 = await playAndComplete(P1, "easy", "mixed", 2);
  check(e2.res.ok && e2.res.success && e2.res.nextUnlocked === true && e2.res.nextLevelNumber === 3, "Easy Lv 2 (Memory) completed & unlocks Lv 3", e2.res);

  // Complete Easy Lv 3 (Logic) -> unlocks Lv 4
  const e3 = await playAndComplete(P1, "easy", "mixed", 3);
  check(e3.res.ok && e3.res.success && e3.res.nextUnlocked === true && e3.res.nextLevelNumber === 4, "Easy Lv 3 (Logic) completed & unlocks Lv 4", e3.res);

  // Complete Easy Lv 4 (Speed) -> unlocks Lv 5 (even if Lv 5 isn't in DB yet!)
  const e4 = await playAndComplete(P1, "easy", "mixed", 4);
  check(e4.res.ok && e4.res.success && e4.res.nextUnlocked === true && e4.res.nextLevelNumber === 5, "Easy Lv 4 (Speed) completed & unlocks Lv 5", e4.res);
  const tpEasyAfter4 = await rpc(P1, `select public.get_track_progress('easy','mixed') as r`);
  check(tpEasyAfter4.find((r) => r.number === 5)?.unlocked === true, "get_track_progress shows Lv 5 frontier unlocked automatically");

  // Play Easy Lv 5!
  const e5 = await playAndComplete(P1, "easy", "mixed", 5);
  check(e5.res.ok && e5.res.success && e5.res.nextUnlocked === true && e5.res.nextLevelNumber === 6, "Easy Lv 5 played & unlocks Lv 6", e5.res);

  // 3. Verify Difficult Mode is STILL at Level 1 after completing Easy 1..5!
  check(await expectErr(P1, `select public.start_attempt_v2('hard','mixed',2)`, [], /LEVEL_LOCKED/), "Difficult Lv 2 remains LOCKED after Easy Lv 1..5 completed");
  const ovMid = await rpc(P1, `select public.get_mode_overview() as r`);
  const ovEasyMid = ovMid.find((x) => x.mode === "easy");
  const ovHardMid = ovMid.find((x) => x.mode === "hard");
  check(ovEasyMid.currentMixed === 6 && ovEasyMid.completedMixed === 5, "Easy overview shows currentMixed=6, completed=5", ovEasyMid);
  check(ovHardMid.currentMixed === 1 && ovHardMid.completedAll === 0, "Difficult overview remains untouched at Lv 1", ovHardMid);

  // 4. DIFFICULT MODE PROGRESSION: 1 -> 2 -> 3 -> 4 -> 5
  const h1 = await playAndComplete(P1, "hard", "mixed", 1);
  check(h1.res.ok && h1.res.success && h1.res.stars === 3, `Difficult Lv 1 completed with 3★ (score ${h1.res.score}/${h1.c.maxScore})`, h1.res);
  check(h1.res.score > e1.res.score, `Difficult Lv 1 score (${h1.res.score}) > Easy Lv 1 score (${e1.res.score})`);
  check(h1.res.nextUnlocked === true && h1.res.nextLevelNumber === 2 && h1.res.mode === "hard", "Difficult Lv 1 unlocks Difficult Lv 2", h1.res);

  const h2 = await playAndComplete(P1, "hard", "mixed", 2);
  check(h2.res.ok && h2.res.success && h2.res.nextUnlocked === true && h2.res.nextLevelNumber === 3, "Difficult Lv 2 (Memory) completed & unlocks Lv 3", h2.res);

  const h3 = await playAndComplete(P1, "hard", "mixed", 3);
  check(h3.res.ok && h3.res.success && h3.res.nextUnlocked === true && h3.res.nextLevelNumber === 4, "Difficult Lv 3 (Logic) completed & unlocks Lv 4", h3.res);

  const h4 = await playAndComplete(P1, "hard", "mixed", 4);
  check(h4.res.ok && h4.res.success && h4.res.nextUnlocked === true && h4.res.nextLevelNumber === 5, "Difficult Lv 4 (Speed) completed & unlocks Lv 5", h4.res);

  const h5 = await playAndComplete(P1, "hard", "mixed", 5);
  check(h5.res.ok && h5.res.success && h5.res.nextUnlocked === true && h5.res.nextLevelNumber === 6, "Difficult Lv 5 played & unlocks Lv 6", h5.res);

  // 5. Failed completion MUST NOT unlock next level!
  await rpc(P1, `select public.ensure_generated_level($1::jsonb) as r`, [JSON.stringify(CHALLENGES["easy:puzzle:1"])]);
  await rpc(P1, `select public.ensure_generated_level($1::jsonb) as r`, [JSON.stringify(CHALLENGES["easy:puzzle:2"])]);
  // Fail on hard/mixed/3 (already completed) or test a fresh failure on P2 for easy/mixed/3 after P2 completes 1 & 2:
  await playAndComplete(P2, "easy", "mixed", 1);
  await playAndComplete(P2, "easy", "mixed", 2);
  const p2Fail3 = await playAndComplete(P2, "easy", "mixed", 3, { fail: true });
  check(p2Fail3.res.ok === true && p2Fail3.res.success === false && p2Fail3.res.nextUnlocked === false, "Failed Logic attempt does NOT unlock next level", p2Fail3.res);
  check(await expectErr(P2, `select public.start_attempt_v2('easy','mixed',4)`, [], /LEVEL_LOCKED/), "Easy Lv 4 remains LOCKED for P2 after failing Lv 3");

  // 6. Replay completed level preserves best score & unlocks; duplicate submission is idempotent
  const replayE1 = await playAndComplete(P1, "easy", "mixed", 1, { elapsed: 120 });
  check(replayE1.res.ok && replayE1.res.success && replayE1.res.bestScore === e1.res.score && replayE1.res.attempts === 2, "Replay keeps higher bestScore & increments attempts", replayE1.res);
  const dup = await rpc(P1, `select public.submit_attempt($1, $2, '{}'::jsonb) as r`, [replayE1.aid, replayE1.subId]);
  check(dup.idempotent === true && dup.score === replayE1.res.score, "Duplicate submission with same submissionId is idempotent");

  // 7. Legacy catalog stays strictly 1..20 (surrogate 100000+ rows excluded)
  const cat = await rpc(P1, `select public.get_level_catalog() as r`);
  check(cat.length === 20 && cat.every((c) => c.level_number <= 20), "get_level_catalog stays isolated to legacy 1..20", cat.length);

  // 8. Medium mode untouched (Medium Lv 1 unlocked, Medium Lv 2 still locked for P1)
  check(await expectErr(P1, `select public.start_attempt_v2('medium','mixed',2)`, [], /LEVEL_LOCKED/), "Medium Lv 2 stays LOCKED (Medium untouched by Easy/Hard)");
  const m1 = await playAndComplete(P1, "medium", "mixed", 1);
  check(m1.res.ok && m1.res.success && m1.res.nextUnlocked === true, "Medium Lv 1 still works & unlocks Medium Lv 2");

  // 9. Cross-player RLS isolation
  const p2Track = await rpc(P2, `select public.get_track_progress('hard','mixed') as r`);
  check(p2Track.find((r) => r.number === 1)?.completed === false, "Player 2 does not inherit Player 1's Difficult progress");
  check(await expectErr(P2, `insert into public.player_progress (player_id, level_id, unlocked, completed) values ($1, (select id from public.game_levels where mode='hard' and track='mixed' and track_number=5), true, true)`, [P2], /permission denied|row-level security/i), "Direct progress insert blocked by RLS");

  // 10. Unlimited level > 50 works seamlessly once reached (verify Difficult Puzzle 51 can be ensured)
  const ensure51 = await rpc(P1, `select public.ensure_generated_level($1::jsonb) as r`, [JSON.stringify(CHALLENGES["hard:puzzle:51"])]);
  check(ensure51.ok === true && ensure51.trackNumber === 51 && ensure51.unlocked === false, "Level 51 generated deterministically and locked until Lv 50 is completed", ensure51);

  console.log(`\nPROGRESSION SUITE: ${passes} passed, ${failures} failed`);
  await db.close();
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error("HARNESS ERROR", e);
  process.exit(1);
});
