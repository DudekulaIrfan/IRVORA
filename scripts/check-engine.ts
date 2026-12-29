/* Verifies the unlimited engine: canonical medium/mixed 1..20 stays identical
   to the legacy generator, and every mode/track produces a valid challenge. */
import { buildLevel } from "../src/lib/generators";
import { buildChallenge, validateChallenge, MODES, TRACKS } from "../src/lib/challenges";

let failures = 0;
const ok = (c: boolean, m: string, extra?: unknown) => {
  if (c) console.log("PASS", m);
  else { failures++; console.log("FAIL", m, extra ?? ""); }
};

for (let n = 1; n <= 20; n++) {
  const legacy = await buildLevel(n);
  const modern = await buildChallenge("medium", "mixed", n);
  ok(modern.checksum === legacy.checksum, `medium/mixed #${n} checksum matches legacy`);
  ok(JSON.stringify(modern.config) === JSON.stringify(legacy.config), `medium/mixed #${n} config identical`);
  ok(JSON.stringify(modern.secret) === JSON.stringify(legacy.secret), `medium/mixed #${n} secret identical`);
}

let generated = 0;
for (const mode of MODES) {
  for (const track of TRACKS) {
    for (const n of [1, 2, 7, 25, 60]) {
      const c = await buildChallenge(mode.id, track.id, n);
      const issues = validateChallenge(c);
      ok(issues.length === 0, `${mode.id}/${track.id}/#${n} valid (${c.level.name})`, issues);
      ok(!!c.payload?.checksum && c.payload.mode === mode.id && c.payload.track === track.id, "ensure payload complete");
      generated++;
    }
  }
}
console.log(`generated/validated ${generated} sample challenges`);

// Determinism across rebuilds
const a = await buildChallenge("hard", "speed", 33);
const b = await buildChallenge("hard", "speed", 33);
ok(a.checksum === b.checksum && JSON.stringify(a.config) === JSON.stringify(b.config), "same coordinates rebuild identical challenge");

// Difficulty ordering: hard rewards > medium > easy for the same slot
const e = await buildChallenge("easy", "logic", 12);
const m = await buildChallenge("medium", "logic", 12);
const h = await buildChallenge("hard", "logic", 12);
ok(h.level.maxScore > m.level.maxScore && m.level.maxScore > e.level.maxScore, "score opportunity scales with difficulty",
  { easy: e.level.maxScore, medium: m.level.maxScore, hard: h.level.maxScore });

console.log(failures ? `\n${failures} FAILURES` : "\nENGINE CHECKS PASSED");
process.exit(failures ? 1 : 0);
