// Room spec, LLM connectors and the room generator (with a stand-in LLM). Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateRoom, normalizeRoom, roomStats } from "../js/roomspec.js";
import { loadRoom, CH, CARDS, PAPER_LIST } from "../js/room.js";
import { Store } from "../js/store.js";
import { buildPlan, sessionPlan } from "../js/learnwith.js";
import { readiness } from "../js/mastery.js";

// Browser storage stand-ins for Node.
const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
globalThis.localStorage ??= mem(); globalThis.sessionStorage ??= mem();
const { LLM, parseJSON } = await import("../js/llm.js");
const { generateRoom, chatbotPrompt } = await import("../js/generator.js");

const cka = JSON.parse(readFileSync(new URL("../rooms/cka/room.json", import.meta.url)));

test("the built-in CKA room passes the spec with no errors or warnings", () => {
  const v = validateRoom(cka); assert.deepEqual(v.errors, []); assert.deepEqual(v.warnings, []);
  assert.deepEqual(roomStats(cka), { chapters: 17, cards: 135, questions: 110, examQuestions: 0, exams: 0, tasks: 34, audio: 14, resources: 21 });
});

test("the CKA room doesn't keep the right answer in one place", () => {
  const spread = qs => { const at = qs.map(q => q.answer); return Math.max(...[0, 1, 2, 3].map(i => at.filter(a => a === i).length)) / at.length; };
  assert.ok(spread(cka.questions) < 0.4, "too many answers share one position");
  assert.ok(spread(cka.questions.filter(q => q.kind !== "recall")) < 0.5, "reasoning questions' answers share one position");
});

test("validator catches broken packs with clear messages", () => {
  const bad = structuredClone(cka);
  bad.id = "Bad Id"; bad.cards[0].chapter = 99; bad.questions[0].answer = 9; bad.cards[1].id = bad.cards[2].id; bad.papers[0].tasks[0].domain = "ZZ";
  const { errors } = validateRoom(bad);
  assert.ok(errors.some(e => /id must be a lowercase slug/.test(e)));
  assert.ok(errors.some(e => /chapter 99 does not exist/.test(e)));
  assert.ok(errors.some(e => /answer must be an option index/.test(e)));
  assert.ok(errors.some(e => /Duplicate id/.test(e)));
  assert.ok(errors.some(e => /unknown domain "ZZ"/.test(e)));
});

test("normalizer fixes weights, ids and slugs", () => {
  const n = normalizeRoom({ title: "My New Exam!", domains: [{ id: "A", name: "a", weight: 3 }, { id: "B", name: "b", weight: 1 }], chapters: [{ title: "x", domains: ["A"] }], cards: [{ chapter: 1, front: "f", back: "b" }, { chapter: 1, front: "g", back: "h" }], questions: [{ chapter: 1, question: "q", options: ["a", "b"], answer: "1", explanation: "e" }] });
  assert.equal(n.id, "my-new-exam"); assert.equal(n.domains[0].weight, 75); assert.equal(n.chapters[0].n, 1);
  assert.notEqual(n.cards[0].id, n.cards[1].id); assert.equal(n.questions[0].answer, 1);
  assert.deepEqual(validateRoom(n).errors, []);
});

test("parseJSON copes with fences and chatter", () => {
  assert.deepEqual(parseJSON('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJSON('Here you go: {"a":2} hope that helps'), { a: 2 });
  assert.throws(() => parseJSON("no json here"));
});

// ---- stand-in LLM: answers each generation step with valid JSON (and one broken reply to test retries) ----
function fakeProvider() {
  const calls = []; let brokeOnce = false;
  globalThis.fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : {};
    calls.push({ url, headers: init.headers, body });
    const prompt = body.messages?.at(-1)?.content || body.contents?.[0]?.parts?.[0]?.text || "";
    let out;
    if (/room OUTLINE/.test(prompt)) out = { id: "togaf-10", title: "TOGAF 10 Study Room", exam: { name: "TOGAF 10 Foundation", shortName: "TOGAF F", durationMin: 60, passPct: 60 },
      labels: { lab: "Scenario exercise", papers: "Practice exams" },
      domains: [{ id: "ADM", name: "Architecture Development Method", weight: 60, competencies: ["Phases A–H"] }, { id: "CF", name: "Content Framework", weight: 40, competencies: ["Artifacts"] }],
      chapters: [{ n: 1, title: "Introduction", domains: ["ADM"], summary: "s" }, { n: 2, title: "ADM phases", domains: ["ADM"], summary: "s" }, { n: 3, title: "Content", domains: ["CF"], summary: "s" }],
      plan: { hotChapters: [2], labChapters: [2, 3] } };
    else if (/Write the content for chapter (\d+)/.test(prompt)) {
      const n = +prompt.match(/chapter (\d+)/)[1];
      if (n === 2 && !brokeOnce) { brokeOnce = true; out = { points: ["p"], cards: [{ front: "f", back: "b" }], questions: [{ question: "q", options: ["a", "b"], answer: 7 }] }; }
      else out = { points: ["Key fact one.", "Key fact two."], examples: [], cards: [{ front: `Term ${n}`, back: "Meaning" }, { front: `Term ${n}b`, back: "Meaning b", hot: true }],
        questions: [{ question: `Q${n}?`, options: ["w", "r", "x", "y"], answer: 1, explanation: "Because." }] };
    }
    else if (/practice paper/.test(prompt)) out = { title: "Practice exam A", description: "d", tasks: [{ domain: "ADM", weight: 60, prompt: "Scenario 1", solution: "Answer 1" }, { domain: "CF", weight: 40, prompt: "Scenario 2", solution: "Answer 2" }] };
    else out = { cheats: [{ title: "ADM phases", lines: ["Preliminary", "A: Vision"] }], resources: [{ title: "The Open Group", type: "docs", url: "https://www.opengroup.org/", free: true }] };
    const text = JSON.stringify(out);
    const payload = /anthropic/.test(url) ? { content: [{ type: "text", text }], stop_reason: "end_turn" }
      : /generativelanguage/.test(url) ? { candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] }
      : { choices: [{ message: { content: text }, finish_reason: "stop" }] };
    return { ok: true, status: 200, text: async () => JSON.stringify(payload) };
  };
  return calls;
}

for (const provider of ["openai", "anthropic", "gemini"]) {
  test(`generates a valid room end to end via ${provider}`, async () => {
    const calls = fakeProvider();
    LLM.save({ provider, model: "test-model", keys: { [provider]: "k-test" }, remember: false });
    const log = [];
    const { pack, check } = await generateRoom({ examName: "TOGAF 10 Foundation", chapters: 3, cardsPer: 2, questionsPer: 1, papers: 1, tasksPer: 2 }, { log: l => log.push(l) });
    assert.deepEqual(check.errors, []);
    assert.equal(pack.id, "togaf-10"); assert.equal(pack.chapters.length, 3); assert.equal(pack.cards.length, 6); assert.equal(pack.papers[0].tasks.length, 2);
    assert.equal(pack.source.type, "generated"); assert.equal(pack.source.reviewed, false);
    assert.ok(log.some(l => /Chapter 2: attempt 1 needs fixing/.test(l)), "bad reply was retried");
    if (provider === "anthropic") assert.equal(calls[0].headers["anthropic-dangerous-direct-browser-access"], "true");
    if (provider === "gemini") assert.equal(calls[0].headers["x-goog-api-key"], "k-test");
    if (provider === "openai") assert.equal(calls[0].headers.Authorization, "Bearer k-test");

    // the engine runs the generated room like any other
    loadRoom(pack); Store.load("test-togaf");
    assert.equal(CH.length, 3); assert.equal(PAPER_LIST[0].title, "Practice exam A"); assert.equal(CARDS.filter(c => c[3]).length, 3);
    const plan = buildPlan({ level: "experienced", objectives: ["pass", "labs"], sessionMin: 25 }, pack.audio);
    assert.ok(plan.some(i => i.id === "mock:A") && plan.some(i => i.id === "lab:2") && plan.some(i => i.id === "diag"));
    assert.ok(sessionPlan(plan, 25).items.length >= 1);
    assert.equal(readiness(), 0);
  });
}

test("chatbot prompt carries the spec and the brief", () => {
  const p = chatbotPrompt({ examName: "AWS SAA", chapters: 12 });
  assert.match(p, /studyroom\/1/); assert.match(p, /AWS SAA/); assert.match(p, /exactly 12 chapters/);
});

test("keys stay on the device and are not remembered unless asked", () => {
  LLM.save({ provider: "openai", keys: { openai: "sk-secret" }, remember: false });
  assert.equal(localStorage.getItem("sr3:llm"), null); assert.match(sessionStorage.getItem("sr3:llm"), /sk-secret/);
  LLM.save({ remember: true }); assert.match(localStorage.getItem("sr3:llm"), /sk-secret/);
  LLM.forget(); assert.equal(localStorage.getItem("sr3:llm"), null);
});
