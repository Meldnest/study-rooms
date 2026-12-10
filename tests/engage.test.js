// Activities (H5P), figures and incident scenarios: checks, compiling, drawing, merging and the vendored player.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ACTIVITY_TYPES, checkActivity, compileActivity, fallbackHTML, h5pPackage, parseMarked, activityText } from "../js/activities.js";
import { checkFigure, figureHTML, describeFigure } from "../js/figures.js";
import { checkScenario, scenarioHTML } from "../js/scenarios.js";
import { mergeState } from "../js/merge.js";
import { validateRoom, normalizeRoom } from "../js/roomspec.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const run = (fn, x) => { const errors = [], warnings = []; fn(x, "Chapter 1", m => errors.push(m), m => warnings.push(m), new Set()); return { errors, warnings }; };

test("parseMarked splits text, answers, alternatives and hints", () => {
  assert.deepEqual(parseMarked("A [[b|c::hint here]] d [[e]]"), [{ text: "A " }, { answers: ["b", "c"], hint: "hint here" }, { text: " d " }, { answers: ["e"], hint: "" }]);
});

test("activities: good ones pass, broken ones are named", () => {
  const ok = [
    { id: "a1", type: "dragwords", title: "T", text: "The kernel keeps [[dirty pages]] in memory until [[writeback]] runs or fsync asks.", distractors: ["swap"] },
    { id: "a2", type: "blanks", title: "T", lines: ["Mounts at boot live in [[/etc/fstab]].", "The unit is [[sshd.service|ssh.service::Debian names it ssh]]."] },
    { id: "a3", type: "markwords", title: "T", task: "Mark the cause.", text: "kernel: Out of memory: [[Killed]] process 4121 (postgres), then systemd saw signal [[KILL]]." },
    { id: "a4", type: "sequence", title: "T", steps: ["firmware", "boot loader", "kernel", "systemd"] },
    { id: "a5", type: "summary", title: "T", sets: [["true", "false"], ["also true", "nope", "no"]] },
  ];
  for (const a of ok) assert.deepEqual(run(checkActivity, a).errors, [], a.id);
  const bad = (a, re) => assert.ok(run(checkActivity, a).errors.some(e => re.test(e)), `${a.id}: expected ${re}`);
  bad({ id: "b1", type: "dragwords", title: "T", text: "Only one [[gap]] in this text, which is long enough to pass." }, /2-10/);
  bad({ id: "b2", type: "markwords", title: "T", task: "Mark it.", text: "The path /var/log/[[syslog]] is not a word on its own at all here." }, /on its own/);
  bad({ id: "b3", type: "markwords", title: "T", task: "Mark it.", text: "Two words [[out of]] memory is not allowed as one marked item here." }, /single word/);
  bad({ id: "b4", type: "dragwords", title: "T", text: "Alternatives [[a|b]] are only for blanks, and [[c]] is the second gap." }, /only for blanks/);
  bad({ id: "b5", type: "blanks", title: "T", lines: ["No blank in this line."] }, /no \[\[blank\]\]/);
  bad({ id: "b6", type: "summary", title: "T", sets: [["only one"]] }, /2-6|2-4/);
  bad({ id: "Bad id", type: "sequence", title: "T", steps: ["a", "b", "c"] }, /id must be/);
  bad({ id: "b7", type: "markwords", title: "T", text: "No task given so the learner can't know what to [[mark]] in this." }, /say what to mark/);
});

test("activities compile to H5P markup with marker characters escaped", () => {
  const d = compileActivity({ id: "a", type: "dragwords", title: "T", text: "Glob `*.conf` then [[a:b/c\\d*e::tip: x*y]] and [[two words]].", distractors: ["x/y"] });
  assert.equal(d.library, "H5P.DragText 1.10");
  assert.equal(d.params.textField, "Glob &#42;.conf then *a&#58;b&#47;c&#92;d&#42;e:tip&#58; x&#42;y* and *two words*.");
  assert.equal(d.params.distractors, "*x&#47;y*");
  const b = compileActivity({ id: "b", type: "blanks", title: "T", lines: ["See [[/etc/fstab|/etc/fstab.d::a file]] for <mounts> & `mount -a`, 2 * 3."] });
  assert.equal(b.params.questions[0], "<p>See *&#47;etc&#47;fstab/&#47;etc&#47;fstab.d:a file* for &lt;mounts&gt; &amp; <code>mount -a</code>, 2 &#42; 3.</p>");
  assert.equal(b.params.behaviour.caseSensitive, true);
  const c = compileActivity({ id: "c", type: "blanks", title: "T", lines: ["Run `chmod [[640]] f` now."] });
  assert.equal(c.params.questions[0], "<p>Run <code>chmod *640* f</code> now.</p>", "a code span may hold a blank");
  assert.match(fallbackHTML({ id: "c", type: "blanks", title: "T", lines: ["Run `chmod [[640]] f` now."] }), /<code>chmod <span class="gap">\(1\)&nbsp;______<\/span> f<\/code>/);
  const m = compileActivity({ id: "m", type: "markwords", title: "T", task: "Mark", text: "a <b> [[KILL]] c\nnext line\n\nnew para" });
  assert.equal(m.params.textField, "<p>a &lt;b&gt; *KILL* c<br>next line</p><p>new para</p>");
  const s = compileActivity({ id: "s", type: "sequence", title: "T", steps: ["one `x`", "two", "three"] });
  assert.deepEqual(s.params.paragraphs, ["<p>one <code>x</code></p>", "<p>two</p>", "<p>three</p>"]);
  assert.equal(s.params.behaviour.scoringMode, "transitions");
  const u = compileActivity({ id: "u", type: "summary", title: "T", sets: [["yes", "no"]] });
  assert.deepEqual(u.params.summaries, [{ summary: ["<p>yes</p>", "<p>no</p>"], tip: "" }]);
  assert.deepEqual(h5pPackage({ type: "summary", title: "`T`" }).preloadedDependencies, [{ machineName: "H5P.Summary", majorVersion: 1, minorVersion: 10 }]);
});

test("the text version hides answers until asked and keeps a stable order", () => {
  const a = { id: "seq-1", type: "sequence", title: "T", steps: ["first", "second", "third", "fourth"] };
  const h = fallbackHTML(a);
  assert.equal(h, fallbackHTML(a));
  assert.ok(h.indexOf("<details>") > h.indexOf("<ul>"));
  assert.notEqual(h.slice(0, h.indexOf("<details>")).match(/<li>(.*?)<\/li>/g).join(), a.steps.map(s => `<li>${s}</li>`).join());
  const t = fallbackHTML({ id: "x", type: "dragwords", title: "T", text: "a [[<b>]] c [[d]]" });
  assert.ok(t.includes("<code>&lt;b&gt;</code>") && !t.includes("<code><b>"), "answers are escaped");
  assert.match(activityText({ id: "x", type: "blanks", title: "T", lines: ["A [[b|c]] d."] }), /A b d\./);
});

test("figures: every kind checks and draws, labels are escaped, notes are numbered in order", () => {
  const figs = [
    { id: "f1", kind: "flow", title: "Write path", nodes: [{ label: "write()", note: "a" }, { label: "page cache" }, { label: "disk", note: "b", tone: "ok" }], edges: ["copy", ""], loop: "" },
    { id: "f2", kind: "cycle", title: "Control loop", center: "reconcile", nodes: [{ label: "observe", note: "x" }, { label: "diff" }, { label: "act", note: "y" }] },
    { id: "f3", kind: "stack", title: "Layers", layers: [{ label: "app" }, { label: "libc" }, { label: "kernel" }], boundary: { after: 2, label: "system calls" }, side: { top: "user", bottom: "hardware" } },
    { id: "f4", kind: "tree", title: "cgroups", root: { label: "/", children: [{ label: "system.slice", children: [{ label: "sshd.service", note: "n" }] }, { label: "user.slice" }] } },
    { id: "f5", kind: "sequence", title: "Create a pod", actors: ["kubectl", "API server", "etcd"], messages: [{ from: 0, to: 1, label: "POST pod", note: "n1" }, { from: "API server", to: "etcd", label: "write" }, { from: 2, to: 1, label: "ok", reply: true }, { from: 1, to: 1, label: "admission" }] },
    { id: "f6", kind: "segments", title: "Disk", segments: [{ label: "EFI", size: 1 }, { label: "root", size: 8, note: "n" }], scale: { start: "0", end: "512 GB" } },
    { id: "f7", kind: "compare", title: "Links", columns: [{ title: "Hard", items: [{ label: "same inode" }] }, { title: "Soft", items: [{ label: "a path", note: "n" }] }] },
  ];
  for (const f of figs) {
    assert.deepEqual(run(checkFigure, f).errors, [], f.id);
    const h = figureHTML(f);
    assert.match(h, new RegExp(`data-fig="${f.id}"`));
    const idx = [...h.matchAll(/data-fi="(\d+)"/g)].map(m => +m[1]);
    assert.deepEqual(idx, idx.map((_, i) => i), `${f.id} notes in order`);
    assert.ok(describeFigure(f).length > 5);
  }
  assert.match(figureHTML(figs[0]), /Tap a box, or step through/);
  const x = figureHTML({ id: "f9", kind: "flow", title: "<script>alert(1)</script>", nodes: [{ label: "<img src=x onerror=alert(1)>" }, { label: "b", note: "\"><script>" }] });
  assert.ok(!/<script>|<img/.test(x), "no raw markup from the room");
  const bad = (f, re) => assert.ok(run(checkFigure, f).errors.some(e => re.test(e)), `${f.id}: expected ${re}`);
  bad({ id: "g1", kind: "flow", title: "T", nodes: [{ label: "one" }] }, /2-8/);
  bad({ id: "g2", kind: "sequence", title: "T", actors: ["a", "b"], messages: [{ from: 0, to: "c", label: "x" }] }, /actor/);
  bad({ id: "g3", kind: "stack", title: "T", layers: [{ label: "a" }, { label: "b" }], boundary: { after: 2, label: "x" } }, /boundary/);
  bad({ id: "g4", kind: "tree", title: "T", root: { label: "1", children: [{ label: "2", children: [{ label: "3", children: [{ label: "4", children: [{ label: "5" }] }] }] }] } }, /deeper than 4/);
  bad({ id: "g5", kind: "flow", title: "T", nodes: [{ label: "a", tone: "pink" }, { label: "b" }] }, /tone/);
  bad({ id: "g6", kind: "pie", title: "T" }, /kind must be/);
});

test("scenarios: paths must end, loops and missing endings are caught", () => {
  const s = { id: "s1", title: "Disk full", brief: "/var is at 100%.", start: "a", nodes: {
    a: { text: "What first?", choices: [{ label: "Find what grew", to: "b", feedback: "Good: measure first." }, { label: "Delete logs", to: "bad" }] },
    b: { text: "A deleted file is still open.", choices: [{ label: "Restart the writer", to: "good" }, { label: "Reboot", to: "ok" }] },
    good: { text: "Space is back.", end: "good", debrief: "Open files hold space." },
    ok: { text: "It works.", end: "ok", debrief: "A reboot hid the cause." },
    bad: { text: "Audit logs gone.", end: "bad", debrief: "Never delete blind." } } };
  assert.deepEqual(run(checkScenario, s).errors, []);
  const loop = structuredClone(s); loop.nodes.b.choices[1].to = "a";
  assert.ok(run(checkScenario, loop).errors.some(e => /loops/.test(e)));
  const noGood = structuredClone(s); noGood.nodes.good.end = "ok";
  assert.ok(run(checkScenario, noGood).errors.some(e => /good ending/.test(e)));
  const orphan = structuredClone(s); orphan.nodes.extra = { text: "x", end: "bad", debrief: "y" };
  assert.ok(run(checkScenario, orphan).warnings.some(w => /never reached/.test(w)));
  assert.ok(!scenarioHTML({ ...s, title: "<b>x</b>" }).includes("<b>x</b>"));
});

test("a room with all three validates, keeps them when normalised, and rejects a reused id", () => {
  const p = JSON.parse(readFileSync(join(root, "rooms/cka/room.json"), "utf8"));
  p.chapters[0].activities = [{ id: "a1", type: "sequence", title: "T", steps: ["a", "b", "c"] }];
  p.chapters[0].figures = [{ id: "f1", kind: "flow", title: "F", nodes: [{ label: "a" }, { label: "b" }] }];
  p.chapters[1].scenarios = [{ id: "a1", title: "S", brief: "B", start: "a", nodes: { a: { text: "t", choices: [{ label: "x", to: "b" }, { label: "y", to: "c" }] }, b: { text: "t", end: "good", debrief: "d" }, c: { text: "t", end: "bad", debrief: "d" } } }];
  const r = validateRoom(p);
  assert.deepEqual(r.errors, ['Chapter 2: scenario "a1": id is used twice in this room.']);
  const n = normalizeRoom(p);
  assert.ok(n.chapters[0].activities && n.chapters[0].figures && n.chapters[1].scenarios);
});

test("results merge across devices: newest result, best score kept", () => {
  const a = { acts: { x: { score: 1, max: 3, at: 10, best: 3 }, y: { score: 2, max: 2, at: 5, best: 2 } } };
  const b = { acts: { x: { score: 2, max: 3, at: 20, best: 2 }, z: { end: "ok", score: 1, max: 2, at: 7, best: 1 } } };
  const m = mergeState(a, b).acts;
  assert.deepEqual(m.x, { score: 2, max: 3, at: 20, best: 3 });
  assert.deepEqual(m.y, { score: 2, max: 2, at: 5, best: 2 });
  assert.equal(m.z.end, "ok");
});

test("the vendored H5P player has every content type, its dependencies and default labels", () => {
  const vendor = join(root, "vendor/h5p"), defaults = JSON.parse(readFileSync(join(vendor, "content-defaults.json"), "utf8"));
  for (const f of ["player/main.bundle.js", "player/frame.bundle.js", "player/styles/h5p.css", "study-rooms.css", "README.md"]) assert.ok(existsSync(join(vendor, f)), f);
  const seen = new Set();
  const walk = name => {
    if (seen.has(name)) return; seen.add(name);
    const dir = join(vendor, "libraries", name), lib = JSON.parse(readFileSync(join(dir, "library.json"), "utf8"));
    for (const x of [...(lib.preloadedJs || []), ...(lib.preloadedCss || [])]) assert.ok(existsSync(join(dir, x.path)), `${name}/${x.path}`);
    for (const d of lib.preloadedDependencies || []) walk(`${d.machineName}-${d.majorVersion}.${d.minorVersion}`);
  };
  for (const t of Object.values(ACTIVITY_TYPES)) {
    const [m, v] = t.library.split(" ");
    walk(`${m}-${v}`);
    assert.ok(defaults[t.library], `defaults for ${t.library}`);
  }
});
