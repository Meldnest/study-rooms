// Run: npm test   (Node 18+, no dependencies)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildPlan, nextItems, sessionPlan, isDone } from "../js/learnwith.js";
import { Store, blank } from "../js/store.js";
import { Review, INTERVALS } from "../js/review.js";
import { CARDS, QS, loadRoom } from "../js/room.js";

const pack = loadRoom(JSON.parse(readFileSync(new URL("../rooms/cka/room.json", import.meta.url))));
const audio = pack.audio;
Store.load("test-cka");
const fresh = () => Store.replace(blank());
const ids = p => p.map(i => i.id);

test("content is intact", () => { assert.equal(CARDS.length, 135); assert.ok(QS.length >= 90); assert.equal(audio.length, 14); });

test("new learner starts with the briefing then chapter 1, in course order", () => {
  fresh();
  const p = ids(buildPlan({ level: "new", objectives: ["fundamentals"], sessionMin: 25 }, audio));
  assert.deepEqual(p.slice(0, 2), ["audio:a00", "lesson:1"]);
  assert.ok(p.indexOf("lesson:2") < p.indexOf("lesson:3") && p.indexOf("lesson:3") < p.indexOf("lesson:13"));
  assert.ok(!p.includes("mock:A"), "fundamentals-only has no mock");
});

test("experienced + pass: diagnostic first, hot topics, both mocks, troubleshooting early", () => {
  fresh();
  const p = ids(buildPlan({ level: "experienced", objectives: ["pass"], sessionMin: 45 }, audio));
  assert.equal(p[1], "diag");
  assert.ok(p.includes("hot:cards") && p.includes("mock:A") && p.includes("mock:B"));
  assert.ok(p.indexOf("quiz:13") < p.indexOf("quiz:9"), "Troubleshooting (30%) before Storage (10%)");
});

test("expert sits paper B cold and skips lessons it doesn't need", () => {
  fresh();
  const p = ids(buildPlan({ level: "expert", objectives: ["pass"], sessionMin: 90 }, audio));
  assert.equal(p[1], "mock:B");
  assert.ok(p.filter(x => x.startsWith("lesson:")).length < 8);
});

test("labs objective adds per-chapter labs and the cheat sheet; papers come with the exam lens", () => {
  fresh();
  const p = ids(buildPlan({ level: "new", objectives: ["labs"], sessionMin: 45 }, audio));
  assert.ok(p.includes("lab:3") && p.includes("cheats"));
  assert.ok(!p.includes("mock:A"), "CKA is a lifelong room: without the 'pass' goal there are no exam papers");
  const q = ids(buildPlan({ level: "new", objectives: ["labs", "pass"], sessionMin: 45 }, audio));
  assert.ok(q.includes("lab:3") && q.includes("cheats") && q.includes("mock:A"));
});

test("session plan fits the chosen length", () => {
  fresh();
  const plan = buildPlan({ level: "new", objectives: ["pass"], sessionMin: 25 }, audio);
  const s = sessionPlan(plan, 25);
  assert.ok(s.items.length >= 1 && s.minutes <= 25 * 1.1 + 15);
});

test("completed items drop out of recommendations", () => {
  fresh();
  const plan = buildPlan({ level: "new", objectives: ["pass"], sessionMin: 25 }, audio);
  Store.s.audio.a00 = { done: true };
  assert.ok(isDone(plan[0]));
  assert.notEqual(nextItems(plan)[0].id, "audio:a00");
});

test("spaced review for life: 1, 3, 7, 21, 60, 180, 365 days, then yearly; nothing retires", () => {
  fresh();
  const t0 = Date.parse("2026-12-01T09:00:00Z"), D = 864e5;
  assert.deepEqual(INTERVALS, [1, 3, 7, 21, 60, 180, 365]);
  Review.schedule("ch:3", "Ch 3", t0);
  assert.equal(Review.due(t0 + 0.5 * D).length, 0);
  assert.equal(Review.due(t0 + 1 * D).length, 1);
  let t = t0 + D;
  for (let i = 1; i < INTERVALS.length; i++) { Review.pass("ch:3", t); assert.equal(Store.s.reviews["ch:3"].due, t + INTERVALS[i] * D); t += INTERVALS[i] * D; }
  Review.pass("ch:3", t); assert.equal(Store.s.reviews["ch:3"].due, t + 365 * D, "after the last step it comes back every year");
  assert.ok(!Store.s.reviews["ch:3"].retired);
  assert.equal(Review.stepLabel(Store.s.reviews["ch:3"]), "Yearly");
  Review.again("ch:3", t); assert.equal(Store.s.reviews["ch:3"].stage, 0);
});

test("reviews retired by older versions come back a year after they were done", () => {
  fresh();
  const t0 = Date.parse("2025-06-01T09:00:00Z"), D = 864e5;
  Store.s.reviews["ch:9"] = { label: "Ch 9", stage: 3, doneAt: t0, due: null, retired: true };
  assert.equal(Review.due(t0 + 300 * D).length, 0);
  assert.equal(Review.due(t0 + 366 * D)[0].id, "ch:9");
  Review.pass("ch:9", t0 + 366 * D);
  assert.ok(!Store.s.reviews["ch:9"].retired); assert.equal(Store.s.reviews["ch:9"].due, t0 + 366 * D + 365 * D);
});

test("review mode recommends only due reviews", () => {
  fresh();
  const plan = buildPlan({ level: "new", objectives: ["pass"], sessionMin: 25 }, audio);
  assert.equal(nextItems(plan, { mode: "review" }).length, 0);
  Review.schedule("ch:2", "Ch 2", Date.now() - 2 * 864e5);
  assert.equal(nextItems(plan, { mode: "review" })[0].kind, "review");
});

test("flashcard boxes follow the lifelong schedule", () => {
  fresh(); const now = Date.now(), D = 864e5;
  Review.card("c0", true, now); assert.equal(Store.s.cards.c0.box, 1); assert.ok(!Review.cardDue("c0", now + 1000));
  Review.card("c0", false, now); assert.equal(Store.s.cards.c0.box, 0); assert.ok(Review.cardDue("c0", now));
  for (let i = 0; i < 9; i++) Review.card("c1", true, now);
  assert.equal(Store.s.cards.c1.box, INTERVALS.length, "boxes stop at the last step");
  assert.equal(Store.s.cards.c1.due, now + 365 * D);
});
