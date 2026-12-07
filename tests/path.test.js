// Path rules: ticks, merging two copies, evidence from rooms, exam timing, stages. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { isDone, mark, mergePath, evidence, autoMarks, siteStatus, examPhase, fmtLeft, currentStage, nextStep, overdue, progress, setPortal, coreChapters, shortPaper, dateIn, fmtWhen } from "../js/path.js";

const pack = {
  chapters: [1, 2, 3, 4, 5].map(n => ({ n })), plan: { setupChapter: 1, reviewChapter: 5 },
  papers: [{ id: "exam-a", title: "Practice exam A" }, { id: "A", title: "Mock exam A: core administration" }],
};

test("a tick counts until a later untick, and a later tick wins it back", () => {
  let p = mark({}, "s1", true, "site", 100);
  assert.equal(isDone(p, "s1"), true);
  p = mark(p, "s1", false, "site", 200); assert.equal(isDone(p, "s1"), false);
  p = mark(p, "s1", true, "doc", 300); assert.equal(isDone(p, "s1"), true); assert.equal(p.done.s1.by, "doc");
  assert.equal(isDone(null, "s1"), false);
});

test("merging keeps the newer definition, the latest tick per step and the portal status set last", () => {
  const cloud = { defAt: 10, title: "old", stages: [], done: { a: { at: 50, by: "site" } }, undone: { b: 70 }, courses: [{ code: "LFS256", portal: "In progress", checkedAt: 40 }], docSyncedAt: 5 };
  const fresh = { defAt: 20, title: "new", stages: [], done: { b: { at: 60, by: "doc" }, c: { at: 5, by: "doc" } }, undone: {}, courses: [{ code: "LFS256", portal: "Not started", checkedAt: 30 }] };
  const m = mergePath(cloud, fresh);
  assert.equal(m.title, "new");
  assert.equal(isDone(m, "a"), true); assert.equal(isDone(m, "b"), false); assert.equal(isDone(m, "c"), true);
  assert.equal(m.courses[0].portal, "In progress");
  assert.equal(m.docSyncedAt, 5);
  assert.equal(mergePath(null, fresh), fresh);
  assert.deepEqual(mergePath(cloud, fresh), mergePath(fresh, cloud));
});

test("evidence: papers count once sat, minScore applies, chapters need every core chapter", () => {
  const prog = { mocks: [{ paper: "exam-a", score: 62, at: 100 }, { paper: "exam-a", score: 84, at: 300 }], chapters: { 2: { done: true, doneAt: 50 }, 3: { done: true, doneAt: 400 } } };
  const sat = evidence({ papers: ["exam-a"] }, prog, pack);
  assert.deepEqual(sat, { done: true, at: 300, score: 84, note: "Practice exam A: 84%" });
  assert.equal(evidence({ papers: ["exam-a"], minScore: 90 }, prog, pack).done, false);
  assert.deepEqual(evidence({ papers: ["A"] }, prog, pack), { done: false, note: "Mock exam A: not sat" });
  assert.deepEqual(evidence({ chapters: "all" }, prog, pack), { done: false, note: "2 of 3 chapters" });
  prog.chapters[4] = { done: true, doneAt: 500 };
  const all = evidence({ chapters: "all", papers: ["exam-a"] }, prog, pack);
  assert.equal(all.done, true); assert.equal(all.at, 500); assert.equal(all.note, "3 of 3 chapters · Practice exam A: 84%");
  assert.equal(evidence(null, prog, pack), null);
  assert.equal(evidence({ papers: ["exam-a"] }, null, pack).done, false);
  assert.equal(evidence({ chapters: "all" }, prog, null).done, false);
});

test("automatic ticks respect an untick made after the evidence arrived", () => {
  const ev = { s1: { done: true, at: 100, score: 80 }, s2: { done: true, at: 100 }, s3: { done: false } };
  assert.deepEqual(autoMarks({ done: {}, undone: { s2: 150 } }, ev).map(([id]) => id), ["s1"]);
  assert.deepEqual(autoMarks({ undone: { s2: 50 } }, ev).map(([id]) => id), ["s1", "s2"]);
  assert.deepEqual(autoMarks(mark({}, "s1", true, "site", 10), ev).map(([id]) => id), ["s2"]);
});

test("site status counts core chapters and the best score on each paper", () => {
  const s = siteStatus({ chapters: { 2: { done: true } }, mocks: [{ paper: "A", score: 70 }, { paper: "A", score: 76 }] }, pack);
  assert.deepEqual(s, { chapters: 1, of: 3, papers: [{ id: "exam-a", name: "Practice exam A", best: null }, { id: "A", name: "Mock exam A", best: 76 }] });
  assert.deepEqual(coreChapters(pack), [2, 3, 4]);
  assert.equal(shortPaper("Practical check A: from commit to image"), "Practical check A");
});

test("exam phases: before, check-in from 30 minutes out, under way, finished", () => {
  const ex = { at: "2026-12-07T17:00:00+03:00", minutes: 90 }, start = Date.parse(ex.at), M = 6e4;
  assert.equal(examPhase(ex, start - 31 * M).phase, "before");
  assert.equal(examPhase(ex, start - 30 * M).phase, "checkin");
  assert.equal(examPhase(ex, start).phase, "live");
  assert.deepEqual(examPhase(ex, start + 90 * M), { phase: "after", ms: 0 });
  assert.equal(fmtLeft(6.5 * 36e5), "6 h 30 min"); assert.equal(fmtLeft(25 * 36e5), "1 d 1 h"); assert.equal(fmtLeft(61e3), "2 min");
  assert.equal(fmtWhen(start, "Africa/Nairobi"), "Mon 7 Dec, 5:00 PM");
});

test("stages follow the plan's time zone; the next step and earlier steps still open", () => {
  const path = { tz: "Africa/Nairobi", done: { a: { at: 1 }, c: { at: 1 } }, stages: [
    { id: "sun", date: "2026-12-06", steps: [{ id: "a" }, { id: "b" }] },
    { id: "mon", date: "2026-12-07", steps: [{ id: "c" }, { id: "d" }] },
    { id: "w1", date: "2026-12-14", until: "2026-12-20", steps: [{ id: "e" }] }] };
  const monMorning = Date.parse("2026-12-07T08:00:00+03:00");
  assert.equal(dateIn("Africa/Nairobi", Date.parse("2026-12-06T22:30:00Z")), "2026-12-07");   // already Monday in Nairobi
  assert.equal(currentStage(path, monMorning).id, "mon");
  assert.equal(currentStage(path, Date.parse("2026-12-16T12:00:00+03:00")).id, "w1");
  assert.equal(currentStage(path, Date.parse("2026-12-10T12:00:00+03:00")).id, "w1");          // between stages: the next one
  assert.equal(nextStep(path, monMorning).id, "d");
  assert.deepEqual(overdue(path, monMorning).map(s => s.id), ["b"]);
  assert.deepEqual(progress(path), { done: 2, total: 5, ratio: 0.4 });
  assert.equal(setPortal({ courses: [{ code: "X", portal: "Not started" }] }, "X", "Completed", 9).courses[0].checkedAt, 9);
});
