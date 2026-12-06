// Two-device merge rules for sync. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { mergeState, forCloud, same } from "../js/merge.js";
import { Store, blank } from "../js/store.js";
Store.load("test-merge");

const dev = (o) => Object.assign(blank(), o);
const laptop = dev({
  updatedAt: 200, profile: { level: "experienced", objectives: ["pass"], sessionMin: 45, mode: "mixed", createdAt: 1, updatedAt: 100 },
  cards: { c1: { box: 2, due: 900, at: 300 }, c2: { box: 1, due: 500, at: 100 } },
  quiz: { q1: 1, q2: 0 }, quizAt: { q1: 50, q2: 400 },
  chapters: { 3: { done: true, doneAt: 120 } },
  audio: { a01: { pos: 30, at: 100, listened: 140, done: true, doneAt: 90 } },
  timeDev: { laptop: { "2026-12-02": 1800, "2026-12-03": 600 } },
  days: { "2026-12-02": 1, "2026-12-03": 1 },
  mocks: [{ paper: "A", score: 70, at: 1000 }],
  reviews: { "ch:3": { label: "Ch 3", stage: 1, doneAt: 500, due: 800 } },
  timer: { running: true, remaining: 100 }, offline: { a01: true },
});
const phone = dev({
  updatedAt: 300, profile: { level: "experienced", objectives: ["pass", "labs"], sessionMin: 25, mode: "focus", createdAt: 1, updatedAt: 250 },
  cards: { c1: { box: 0, due: 260, at: 260 }, c2: { box: 2, due: 950, at: 350 }, c3: { box: 1, due: 400, at: 10 } },
  quiz: { q1: 0, q2: 1, q3: 1 }, quizAt: { q1: 40, q2: 300, q3: 5 },
  chapters: { 3: { lab: true, labAt: 130 }, 5: { done: true, doneAt: 140 } },
  audio: { a01: { pos: 75, at: 150, listened: 120, done: false }, a02: { pos: 10, at: 20, listened: 10 } },
  timeDev: { phone: { "2026-12-03": 900 } },
  days: { "2026-12-01": 1, "2026-12-03": 1 },
  mocks: [{ paper: "A", score: 70, at: 1000 }, { paper: "B", score: 55, at: 2000 }],
  reviews: { "ch:3": { label: "Ch 3", stage: 0, doneAt: 120, due: 200 }, "audio:a02": { label: "x", stage: 0, doneAt: 30, due: 90 } },
  timer: null, offline: {},
});
const m = mergeState(laptop, phone);

test("newest profile wins", () => assert.equal(m.profile.sessionMin, 25));
test("flashcards: newest change per card wins; new cards kept", () => {
  assert.equal(m.cards.c1.box, 2); assert.equal(m.cards.c2.box, 2); assert.ok(m.cards.c3);
});
test("quiz: newest answer per question wins", () => { assert.equal(m.quiz.q1, 1); assert.equal(m.quiz.q2, 0); assert.equal(m.quiz.q3, 1); });
test("chapters: completion and lab tick are merged", () => { assert.equal(m.chapters[3].done, true); assert.equal(m.chapters[3].lab, true); assert.equal(m.chapters[5].done, true); });
test("audio: done is kept, furthest listened, position from the newest device", () => {
  assert.equal(m.audio.a01.done, true); assert.equal(m.audio.a01.listened, 140); assert.equal(m.audio.a01.pos, 75); assert.ok(m.audio.a02);
});
test("study time is per device, so both devices count", () => {
  Store.replace(m, { touch: false });
  assert.equal(Store.timeOn("2026-12-03"), 1500); assert.equal(Store.timeOn("2026-12-02"), 1800);
});
test("streak days are unioned", () => { assert.deepEqual(Object.keys(m.days).sort(), ["2026-12-01", "2026-12-02", "2026-12-03"]); Store.replace(m, { touch: false }); assert.equal(Store.streakBest(), 3); });
test("mock results are unioned without duplicates", () => assert.deepEqual(m.mocks.map(x => x.paper), ["A", "B"]));
test("reviews: most recent completion wins", () => { assert.equal(m.reviews["ch:3"].stage, 1); assert.ok(m.reviews["audio:a02"]); });
test("device-only fields stay local", () => { assert.equal(m.timer.running, true); assert.equal(m.offline.a01, true); assert.ok(!("timer" in forCloud(m))); });
test("merge order doesn't matter for synced data, and merging again changes nothing", () => {
  assert.ok(same(forCloud(mergeState(laptop, phone)), forCloud(mergeState(phone, laptop))));
  assert.ok(same(forCloud(mergeState(m, phone)), forCloud(m)));
  assert.ok(same(forCloud(mergeState(m, forCloud(m))), forCloud(m)));
});
test("old v2.0 progress upgrades (time → this device, streak → days)", () => {
  Store.replace({ version: 2, time: { "2026-12-03": 400 }, streak: { current: 1, best: 1, last: "2026-12-03" } });
  assert.equal(Store.timeOn("2026-12-03"), 400); assert.equal(Store.s.days["2026-12-03"], 1); assert.ok(!("streak" in Store.s));
});

// An exam in progress is synced so it can be resumed on another device. Finishing it must not be undone
// when this device's copy (exam closed) is merged with the cloud's or another device's (exam still open).
test("finishing an exam retires the copy still open elsewhere", () => {
  const open = dev({ mock: { p: "exam-a", kind: "mcq", start: 1000, end: 999999, ans: { q1: 2 } } });
  const done = dev({ mock: null, mocks: [{ paper: "exam-a", kind: "mcq", score: 80, at: 2000 }] });
  assert.equal(mergeState(done, open).mock, null, "local finish, cloud still open");
  assert.equal(mergeState(open, done).mock, null, "local still open, other device finished");
  assert.equal(mergeState(done, open).mocks.length, 1);
});
test("a new attempt started after a finished one stays open", () => {
  const again = dev({ mock: { p: "exam-a", kind: "mcq", start: 3000, end: 999999 }, mocks: [{ paper: "exam-a", score: 80, at: 2000 }] });
  const old = dev({ mocks: [{ paper: "exam-a", score: 80, at: 2000 }] });
  assert.equal(mergeState(old, again).mock.start, 3000);
});
test("finishing one paper leaves an open attempt on another paper alone", () => {
  const open = dev({ mock: { p: "A", start: 1000, end: 999999 } });
  const done = dev({ mocks: [{ paper: "exam-a", score: 80, at: 2000 }] });
  assert.equal(mergeState(done, open).mock.p, "A");
});
