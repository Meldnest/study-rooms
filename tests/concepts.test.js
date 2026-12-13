// The shared concept map, the exam lens and the lifelong chapter sections (docs/LIFELONG-LEARNING.md). Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateConcepts, learningOrder, whereTaught, chapterMastery, conceptMastery, nextUp, prerequisitesOf, dependentsOf, MASTERED } from "../js/concepts.js";
import { validateRoom, normalizeRoom } from "../js/roomspec.js";
import { examLensOn, isLifelong, defaultObjectives } from "../js/lens.js";

const REG = JSON.parse(readFileSync(new URL("../rooms/concepts.json", import.meta.url)));
const reg = (concepts, areas = [{ id: "x", title: "X" }]) => ({ spec: "concepts/1", areas, concepts });
const c = (id, requires = []) => ({ id, area: "x", title: id, summary: id, requires });

test("the published concept map is valid: unique ids, known prerequisites, no cycles", () => {
  const { errors } = validateConcepts(REG);
  assert.deepEqual(errors, []);
  assert.ok(REG.concepts.length >= 60, "Linux foundations and operating principles are complete");
  const ids = REG.concepts.map(x => x.id);
  for (const id of ["linux.processes", "linux.namespaces", "linux.cgroups", "ops.persistence", "containers.images", "gitops.principles"]) assert.ok(ids.includes(id), id);
});

test("the validator catches bad maps", () => {
  assert.match(validateConcepts(reg([c("x.a", ["x.b"]), c("x.b", ["x.a"])])).errors.join(), /cycle/);
  assert.match(validateConcepts(reg([c("x.a", ["x.nope"])])).errors.join(), /unknown prerequisite/);
  assert.match(validateConcepts(reg([c("x.a"), c("x.a")])).errors.join(), /Duplicate/);
  assert.match(validateConcepts(reg([c("X.Bad")])).errors.join(), /not an id/);
  assert.match(validateConcepts(reg([{ ...c("x.a"), area: "y" }])).errors.join(), /unknown area/);
});

test("learning order puts every prerequisite first", () => {
  const order = learningOrder(REG).map(x => x.id), at = new Map(order.map((id, i) => [id, i]));
  assert.equal(order.length, REG.concepts.length);
  for (const x of REG.concepts) for (const r of x.requires) assert.ok(at.get(r) < at.get(x.id), `${r} before ${x.id}`);
});

// Two rooms teach the same concept; mastery carries across them.
const roomA = { id: "a", title: "A", pack: { chapters: [{ n: 1, title: "Processes", concepts: ["x.a"] }, { n: 2, title: "Next", concepts: ["x.b"] }],
  cards: [{ id: "a1", chapter: 1 }, { id: "a2", chapter: 1 }, { id: "a3", chapter: 2 }], questions: [{ id: "qa1", chapter: 1 }, { id: "qa2", chapter: 1, form: "A" }] } };
const roomB = { id: "b", title: "B", pack: { chapters: [{ n: 4, title: "Processes again", concepts: ["x.a"] }], cards: [{ id: "b1", chapter: 4 }], questions: [{ id: "qb1", chapter: 4 }] } };

test("chapter mastery: half cards known, half quiz right, timed-exam questions left out", () => {
  assert.equal(chapterMastery(roomA.pack, { cards: { a1: { box: 2 } }, quiz: { qa1: 1 } }, 1), 0.75);
  assert.equal(chapterMastery(roomA.pack, { quiz: { qa2: 1 } }, 1), 0, "form questions don't count");
  assert.equal(chapterMastery({ chapters: [{ n: 9 }], cards: [], questions: [] }, { chapters: { 9: { done: true } } }, 9), 1);
});

test("a concept learned in one room counts in every room that teaches it", () => {
  const m = conceptMastery([roomA, roomB], { a: {}, b: { cards: { b1: { box: 1 } }, quiz: { qb1: 1 } } });
  assert.equal(m.get("x.a").m, 1); assert.deepEqual(m.get("x.a").from, { roomId: "b", n: 4 });
  const taught = whereTaught([roomA, roomB]);
  assert.deepEqual(taught.get("x.a").map(t => t.roomId), ["a", "b"]);
  const r = reg([c("x.a"), c("x.b", ["x.a"]), c("x.c", ["x.b"])]);
  assert.deepEqual(nextUp(r, m, taught), ["x.b"], "x.b is ready (x.a mastered); x.c is not taught");
  assert.deepEqual(prerequisitesOf(r, ["x.c"]), ["x.b"]);
  assert.deepEqual(dependentsOf(r, ["x.a"]), ["x.b"]);
  assert.ok(MASTERED > 0.5 && MASTERED < 1);
});

test("the exam lens: lifelong rooms show exam material only to learners going for the exam", () => {
  const lifelong = { examLens: "optional", exam: { name: "LFCS" } }, classic = { exam: { name: "CKA" } };
  assert.ok(isLifelong(lifelong) && !isLifelong(classic));
  assert.deepEqual(defaultObjectives(lifelong), ["fundamentals"]); assert.deepEqual(defaultObjectives(classic), ["pass"]);
  assert.equal(examLensOn(lifelong, { objectives: ["fundamentals", "labs"] }), false);
  assert.equal(examLensOn(lifelong, { objectives: ["pass"] }), true);
  assert.equal(examLensOn(lifelong, null), false, "a new learner in a lifelong room starts with concepts");
  assert.equal(examLensOn(classic, { objectives: ["fundamentals"] }), true, "other rooms keep the lens on");
  assert.equal(examLensOn({ examLens: "optional" }, { objectives: ["pass"] }), false, "no exam, no lens");
});

test("lifelong chapter sections validate and survive normalising", () => {
  const p = { spec: "studyroom/1", id: "life", title: "Life", examLens: "optional", currentAsOf: "2026-12-09", domains: [{ id: "A", name: "A", weight: 100 }],
    chapters: [{ n: 1, title: "One", domains: ["A"], summary: "s", points: ["p"], concepts: ["linux.processes"], principles: ["P"], underTheHood: ["U"], transfer: ["T"],
      practice: [{ title: "Try", predict: "What happens?", steps: "sleep 1 &", explain: "It runs in the background." }],
      challenges: [{ title: "C", body: "B", sources: [{ title: "S", url: "https://example.org" }] }],
      developments: [{ title: "D", date: "2026-05", body: "B", sources: [{ title: "S", url: "https://example.org" }] }],
      deeper: [{ title: "man 7 credentials", url: "https://man7.org/linux/man-pages/man7/credentials.7.html" }] }],
    cards: [{ id: "c1", chapter: 1, front: "f", back: "b" }], questions: [{ id: "q1", chapter: 1, question: "q", options: ["a", "b"], answer: 0, explanation: "e", kind: "predict" }] };
  assert.deepEqual(validateRoom(p).errors, []);
  const n = normalizeRoom(p);
  for (const k of ["concepts", "principles", "underTheHood", "practice", "challenges", "developments", "transfer", "deeper"]) assert.deepEqual(n.chapters[0][k], p.chapters[0][k], k);
  const bad = structuredClone(p); bad.chapters[0].developments[0].date = "May"; bad.questions[0].kind = "guess"; bad.examLens = "on";
  assert.equal(validateRoom(bad).errors.length, 3);
});

test("How AI changes this: validates, survives normalising and is drawn grouped by kind", async () => {
  const { aiHTML } = await import("../js/aisection.js");
  const src = [{ title: "S", url: "https://example.org" }];
  const ai = { summary: "AI drafts; you check.", points: [
    { kind: "risk", title: "Invented packages", body: "Models name packages that don't exist.", sources: src },
    { kind: "use", title: "Drafting commands", body: "Ask for a `find` command." },
    { kind: "check", title: "Run it somewhere safe", body: "Read it first." }],
    try: { title: "A cron line", ask: "Write a cron line for 02:30 daily.", check: "Read the five fields left to right." } };
  const p = { spec: "studyroom/1", id: "ai", title: "AI", currentAsOf: "2026-12-13", domains: [{ id: "A", name: "A", weight: 100 }],
    chapters: [{ n: 1, title: "One", domains: ["A"], summary: "s", points: ["p"], concepts: ["ai.verification"], ai }],
    cards: [{ id: "c1", chapter: 1, front: "f", back: "b" }], questions: [{ id: "q1", chapter: 1, question: "q", options: ["a", "b"], answer: 0, explanation: "e" }] };
  assert.deepEqual(validateRoom(p).errors, []);
  assert.deepEqual(validateRoom(p).warnings.filter(w => /ai point/.test(w)), []);
  assert.deepEqual(normalizeRoom(p).chapters[0].ai, ai, "normalizeRoom keeps the section");
  const bad = structuredClone(p), b = bad.chapters[0].ai;
  b.points[0].kind = "maybe"; b.try = { title: "T", ask: "A" }; b.points.push({ kind: "workload", title: "GPUs", body: "Need sources." });
  const r = validateRoom(bad);
  assert.equal(r.errors.length, 2, r.errors.join(" | "));
  assert.ok(r.warnings.some(w => /ai point "GPUs" has no source/.test(w)), "risks and workloads should cite sources");
  assert.match(validateRoom({ ...p, chapters: [{ ...p.chapters[0], ai: { points: [] } }] }).errors.join(), /ai needs points/);
  assert.match(validateRoom({ ...p, chapters: [{ ...p.chapters[0], ai: ["not", "an object"] }] }).errors.join(), /ai must be an object/);
  const html = aiHTML(ai, "2026-12-13");
  assert.ok(html.indexOf("Where AI helps") < html.indexOf("New risk") && html.indexOf("New risk") < html.indexOf("What you still check"), "grouped in kind order");
  assert.match(html, /<code>find<\/code>/); assert.match(html, /Try it with an assistant: A cron line/); assert.match(html, /Checked 13 December 2026/);
  assert.match(aiHTML({ points: [{ kind: "use", title: "<b>x</b>", body: "y" }] }), /&lt;b&gt;x&lt;\/b&gt;/, "escapes text");
  assert.equal(aiHTML(null), ""); assert.equal(aiHTML({ points: [] }), "");
});

test("the concept map has an AI area that builds on the operating principles", () => {
  assert.ok(REG.areas.some(a => a.id === "ai"));
  const ai = REG.concepts.filter(x => x.area === "ai").map(x => x.id);
  for (const id of ["ai.assistants", "ai.verification", "ai.agents", "ai.prompt-injection", "ai.supply-chain", "ai.data-exposure", "ai.workloads", "ai.model-artifacts"]) assert.ok(ai.includes(id), id);
  const byId = new Map(REG.concepts.map(x => [x.id, x]));
  assert.ok(byId.get("ai.agents").requires.includes("ops.least-privilege"));
  assert.ok(byId.get("ai.supply-chain").requires.includes("ops.supply-chain-trust"));
});
