// Timed multiple-choice exams: room spec rules, held-back forms, drawing, shuffling and scoring. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { validateRoom, normalizeRoom, roomStats } from "../js/roomspec.js";
import { apportion, drawExam, scoreExam, examSize, questionDomain } from "../js/exam.js";

const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
globalThis.localStorage ??= mem(); globalThis.sessionStorage ??= mem();
const R = await import("../js/room.js");       // namespace: its exports are live bindings
const { Store } = await import("../js/store.js");
const { buildPlan } = await import("../js/learnwith.js");
const { mergeState } = await import("../js/merge.js");

// A small room: two domains (60/40), two chapters, 6 practice questions, a 4-question form "A", a task paper.
const q = (id, chapter, extra = {}) => ({ id, chapter, question: `Question ${id}?`, options: ["right", "wrong 1", "wrong 2", "wrong 3"], answer: 0, explanation: "Because.", ...extra });
const room = () => ({
  spec: "studyroom/1", id: "mini", title: "Mini room",
  domains: [{ id: "WF", name: "Workflows", weight: 60 }, { id: "CD", name: "Delivery", weight: 40 }],
  chapters: [{ n: 1, title: "Workflows", domains: ["WF"], points: ["p"] }, { n: 2, title: "Delivery", domains: ["CD"], points: ["p"] }],
  cards: [{ id: "c1", chapter: 1, front: "f", back: "b" }, { id: "c2", chapter: 2, front: "f", back: "b" }],
  questions: [q("p1", 1), q("p2", 1), q("p3", 1), q("p4", 2), q("p5", 2), q("p6", 2),
    q("x1", 1, { form: "A" }), q("x2", 1, { form: "A" }), q("x3", 2, { form: "A", domain: "WF" }), q("x4", 2, { form: "A" })],
  papers: [
    { id: "exam-a", kind: "mcq", title: "Practice exam A", durationMin: 6, passPct: 75, form: "A" },
    { id: "exam-r", kind: "mcq", title: "Random 5", durationMin: 8, passPct: 75, count: 5 },
    { id: "T", title: "Hands-on", durationMin: 30, passPct: 70, tasks: [{ domain: "WF", weight: 100, prompt: "Do it", solution: "Done" }] }],
});

test("a room with timed exams passes the spec", () => {
  const v = validateRoom(room());
  assert.deepEqual(v.errors, []); assert.deepEqual(v.warnings, []);
  assert.deepEqual(roomStats(room()), { chapters: 2, cards: 2, questions: 10, examQuestions: 4, exams: 2, tasks: 1, audio: 0, resources: 0 });
});

test("the validator explains broken timed exams", () => {
  const r = room();
  r.papers[0].form = "Z";                    // no questions in form Z, and form A is now unused
  r.papers[1] = { id: "exam-r", kind: "mcq" }; // neither form nor count
  r.papers.push({ id: "odd", kind: "essay" });
  r.questions[0].domain = "NOPE";
  const { errors, warnings } = validateRoom(r);
  assert.ok(errors.some(e => /exam-a: no questions have form "Z"/.test(e)));
  assert.ok(errors.some(e => /exam-r: a timed multiple-choice paper needs a form or a count/.test(e)));
  assert.ok(errors.some(e => /odd: kind must be "tasks" or "mcq"/.test(e)));
  assert.ok(errors.some(e => /p1: unknown domain "NOPE"/.test(e)));
  assert.ok(warnings.some(w => /form "A" are not used by any timed exam/.test(w)));
  const big = room(); big.papers[1].count = 50;
  assert.ok(validateRoom(big).warnings.some(w => /asks for 50 questions but the room has 6 practice questions/.test(w)));
});

test("the normaliser keeps exam fields and gives timed exams no tasks", () => {
  const n = normalizeRoom({ ...room(), papers: [{ kind: "mcq", form: 1 }, { kind: "mcq", count: "5" }] });
  assert.deepEqual(n.papers[0], { id: "A", title: "Practice exam A", description: "", durationMin: 90, passPct: 70, kind: "mcq", form: "1" });
  assert.equal(n.papers[1].count, 5); assert.equal(n.papers[1].tasks, undefined);
  assert.equal(n.questions.find(x => x.id === "x1").form, "A");
});

test("apportion splits by weight with largest remainders", () => {
  assert.deepEqual(apportion(60, [{ id: "WF", weight: 36 }, { id: "CD", weight: 34 }, { id: "RO", weight: 18 }, { id: "EV", weight: 12 }]), { WF: 22, CD: 20, RO: 11, EV: 7 });
  assert.deepEqual(apportion(60, [{ id: "T", weight: 20 }, { id: "P", weight: 30 }, { id: "R", weight: 16 }, { id: "A", weight: 20 }, { id: "O", weight: 14 }]), { T: 12, P: 18, R: 10, A: 12, O: 8 });
  assert.deepEqual(apportion(3, [{ id: "a", weight: 0 }, { id: "b", weight: 0 }]), { a: 0, b: 0 });
});

test("a form uses exactly its held-back questions; options are shuffled per attempt", () => {
  const r = room(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { order, perm } = drawExam(r.papers[0], r, rnd);
  assert.deepEqual([...order].sort(), ["x1", "x2", "x3", "x4"]);
  for (const id of order) assert.deepEqual([...perm[id]].sort(), [0, 1, 2, 3]);
  assert.equal(examSize(r.papers[0], r.questions), 4);
});

test("a count paper draws practice questions only, spread by domain weight", () => {
  const r = room(), { order } = drawExam(r.papers[1], r);
  assert.equal(order.length, 5);
  assert.ok(order.every(id => id.startsWith("p")), "never uses held-back questions");
  const wf = order.filter(id => questionDomain(r.questions.find(x => x.id === id), r.chapters) === "WF").length;
  assert.equal(wf, 3, "60% of 5 = 3 from Workflows");
});

test("scoring counts unanswered as wrong and splits by domain (own domain beats chapter)", () => {
  const r = room(), order = ["x1", "x2", "x3", "x4"];
  const s = scoreExam(order, { x1: 0, x2: 2, x3: 0 }, r);
  assert.equal(s.correct, 2); assert.equal(s.total, 4); assert.equal(s.pct, 50);
  assert.deepEqual(s.byDomain, { WF: { correct: 2, total: 3 }, CD: { correct: 0, total: 1 } });
  assert.equal(scoreExam(["gone", "x1"], { x1: 0 }, r).total, 1, "questions no longer in the room are skipped");
});

test("the engine keeps forms out of quizzes and lists timed exams in the plan", () => {
  R.loadRoom(normalizeRoom(room())); Store.load("test-mini");
  assert.deepEqual(R.QS.map(x => x.id), ["p1", "p2", "p3", "p4", "p5", "p6"]);
  assert.deepEqual(R.PAPER_LIST.map(p => [p.id, p.kind, p.size]), [["exam-a", "mcq", 4], ["exam-r", "mcq", 5], ["T", "tasks", 1]]);
  assert.deepEqual(R.PAPERS["exam-a"], []);
  const plan = buildPlan({ level: "experienced", objectives: ["pass"], sessionMin: 25 }, []);
  assert.ok(plan.some(i => i.id === "mock:exam-a") && plan.some(i => i.id === "mock:exam-r"));
});

test("the last timed exam survives a merge between devices (newest wins)", () => {
  const a = { ...Store.s, lastExam: { p: "exam-a", at: 10, order: ["x1"], ans: {}, flag: {}, minutes: 1 } };
  const b = { ...Store.s, lastExam: { p: "exam-r", at: 20, order: ["p1"], ans: {}, flag: {}, minutes: 2 } };
  assert.equal(mergeState(a, b).lastExam.p, "exam-r");
  assert.equal(mergeState(a, { ...b, lastExam: null }).lastExam.p, "exam-a");
});
