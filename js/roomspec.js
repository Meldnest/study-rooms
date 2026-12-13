import { checkActivity } from "./activities.js";
import { checkFigure } from "./figures.js";
import { checkScenario } from "./scenarios.js";
// Room pack specification "studyroom/1": validator, normaliser and the plain-text spec used in
// LLM prompts and docs. Human-readable version: docs/ROOM-SPEC.md. JSON Schema: rooms/room.schema.json.
export const SPEC = "studyroom/1";
const ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
const isStr = v => typeof v === "string" && v.trim().length > 0;
const isArr = Array.isArray;
// Lifelong-learning chapter sections (docs/LIFELONG-LEARNING.md). All optional; kept by normalizeRoom.
export const LIFELONG_FIELDS = ["concepts", "principles", "underTheHood", "practice", "challenges", "developments", "transfer", "deeper", "ai"];
// Kinds of point in a chapter's "How AI changes this" section, in the order the Learn page shows them.
export const AI_KINDS = ["use", "risk", "check", "workload"];
// Interactive chapter sections (docs/ENGAGEMENT.md). Optional; kept by normalizeRoom.
export const ENGAGE_FIELDS = ["activities", "figures", "scenarios"];
export const QUESTION_KINDS = ["recall", "explain", "predict", "diagnose", "design"];
const CONCEPT_ID = /^[a-z0-9]+(\.[a-z0-9]+(-[a-z0-9]+)*)+$/;

export const SPEC_TEXT = `STUDY ROOM PACK SPECIFICATION (studyroom/1)
A room pack is ONE JSON object describing a study room for one exam, certification or subject.

Top level (required unless marked optional):
- spec: "studyroom/1"
- id: lowercase slug, 2-41 chars [a-z0-9-], e.g. "togaf-10"
- title: short name shown in the app, e.g. "TOGAF 10 Study Room"
- subtitle (optional): one line, e.g. "Foundation and Practitioner"
- description (optional): 1-3 sentences
- language (optional): BCP-47, default "en"
- theme (optional): { color: "#RRGGBB" }
- exam (optional but recommended): { name, shortName, provider, format, durationMin, passPct, url, notes }
- course (optional): { name, url } the course this room follows
- examLens (optional): "optional" for lifelong rooms: concepts lead, and exam weights, emphasised topics and practice exams show only for learners whose goal is to pass the exam
- currentAsOf (optional): "YYYY-MM-DD", when the dated sections (developments, challenges) were last checked
- labels (optional): wording overrides { lab, examples, cheats, cheatsShort, cheatsIntro, papers, papersIntro, hot, hotTag }
- domains: 2-8 items { id: "A".."Z" or short code, name, weight: number, competencies: [string] }. Weights are % of the exam and should sum to 100.
- chapters: 4-30 items { n: 1..N in order, title, domains: [domain ids], summary: 2-4 sentences, points: [3-8 key facts], examples: [optional code, commands or worked examples as plain text] }
  Interactive sections (optional; ids unique across the room, lowercase a-z 0-9 -):
    activities: [{ id, type, title, task?, explain?: why it matters, shown after an attempt, ... }] short exercises played with H5P. Mark gaps as [[answer]], with a hint [[answer::hint]].
      type "dragwords": text with 2-10 [[gaps]], distractors?: [wrong words]. type "blanks": lines: [1-8 sentences with [[answer|alternative]] blanks the learner types].
      type "markwords": task saying what to mark, text with 1-8 [[single-word]] answers to click. type "sequence": steps: [3-8 items in the right order].
      type "summary": sets: [2-6 lists of 2-4 statements, the true one first].
    figures: [{ id, kind, title, caption?, ... }] diagrams the app draws; any node may have note (tap to explain), sub (a second line), tone: accent|ok|warn|bad|muted.
      kind "flow": nodes: [{ label }] 2-8, edges?: [labels], loop?: label. "cycle": nodes 3-6, center?. "stack": layers 2-9 top to bottom, boundary?: { after: n, label }, side?: { top, bottom }.
      "tree": root: { label, children: [...] } up to 4 levels. "sequence": actors: [2-5 names], messages: [{ from, to, label, reply?: true }]. "segments": segments: [{ label, size }], scale?: { start, end }. "compare": columns: [{ title, items: [{ label }] }] 2-3.
    scenarios: [{ id, title, brief, start, nodes: { stepId: { text, choices: [{ label, to, feedback? }] } or { text, end: "good"|"ok"|"bad", debrief } } }] branching incidents with no loops and at least one good ending.
  Lifelong-learning sections (optional, recommended): concepts: [ids from the shared concept map, e.g. "linux.processes"], principles: [2-4 first principles], underTheHood: [2-4 short paragraphs on how it works], practice: [{ title, predict, steps, explain }] experiments where the learner predicts before running, challenges: [{ title, body, sources?: [{ title, url }] }] today's operational challenges, developments: [{ title, date: "YYYY-MM", body, sources: [{ title, url }] }] what is changing, transfer: [where the same idea applies elsewhere], deeper: [{ title, url, note? }] primary sources,
    ai: { summary?, points: [{ kind: "use"|"risk"|"check"|"workload", title, body, sources?: [{ title, url }] }] 2-4, try?: { title, ask, check } } "How AI changes this", only in chapters where AI really changes the work: how people use AI for it (use), new risks it brings (risk, with sources), what a person must still check and why the fundamentals make that possible (check), and how AI workloads change the technology itself (workload, with sources). try: something to ask an AI assistant, and how to verify its answer from first principles
- cards: flashcards { id: unique, chapter: n, front: question or term, back: answer, hot?: true for topics newly added or emphasised }
- questions: multiple choice { id: unique, chapter: n, question, options: [3-5 strings], answer: index of the correct option (0-based), explanation: why it is right, hot?: true, kind?: "recall"|"explain"|"predict"|"diagnose"|"design", domain?: the domain id it tests (default: its chapter's first domain), form?: e.g. "A" to hold it back for timed exam form A (it then appears only in that exam, never in quizzes) }
- papers (optional): practice exams of two kinds.
  Hands-on or written tasks: { id, title, description, durationMin, passPct, contextTemplate?: e.g. "kubectl config use-context {context}", tasks: [{ domain, weight, context?, prompt, solution }] }. Task weights in a paper should sum to 100 and follow the domain weights.
  Timed multiple choice (scored automatically, feedback only at the end): { id, kind: "mcq", title, description, durationMin, passPct, form: "A" (uses every question with form "A") OR count: 60 (draws that many practice questions, spread by domain weight) }. A form should match the real exam's length and domain weights.
- cheats (optional): quick-reference sheets { title, lines: [string] }
- hotTopics (optional): { title, note, items: [{ topic, ableTo, signal, chapters }] }
- plan (optional): { setupChapter?: n, reviewChapter?: n, briefingAudio?: audio id, hotChapters: [n], labChapters: [n] }
- audio (optional): [{ id, title, file (relative to the room folder) or url, durationSec, kind: "lesson"|"drill", domain, chapters: [n], transcript }]
- resources (optional): [{ id, title, provider, type: course|video|book|podcast|docs|lab|pdf, url, domains: [ids or "ALL"], chapters: [n], free: boolean, level: new|experienced|expert|all, notes }]
- source (optional): { type: "repo"|"generated"|"imported"|"edited", reviewed: boolean, generatedBy?: { provider, model, at } }

Text fields may use \`backticks\` for inline code. Use plain text, not HTML or Markdown headings.
Content rules: be factually accurate and current; prefer the official syllabus; every chapter needs cards and questions;
questions need exactly one correct option and plausible distractors; never invent URLs (omit url if unsure);
never reproduce real exam questions or copyrighted text; write original practice material.`;

// The optional lifelong-learning sections of one chapter.
function checkLifelong(c, err, warn) {
  const at = `Chapter ${c.n}`;
  const list = (k, f) => { if (c[k] == null) return; if (!isArr(c[k])) return err(`${at}: ${k} must be a list.`); c[k].forEach((x, j) => f(x || {}, j)); };
  const sources = (xs, what, need) => {
    if (xs == null) { if (need) warn(`${at}: ${what} has no source.`); return; }
    if (!isArr(xs) || (need && !xs.length)) return need ? warn(`${at}: ${what} has no source.`) : err(`${at}: ${what}: sources must be a list.`);
    xs.forEach(s => { if (!s || !isStr(s.title) || !/^https:\/\//.test(s.url || "")) err(`${at}: ${what}: each source needs a title and an https url.`); });
  };
  list("concepts", (id, j) => { if (!CONCEPT_ID.test(c.concepts[j])) err(`${at}: "${c.concepts[j]}" is not a concept id like "linux.processes".`); });
  for (const k of ["principles", "underTheHood", "transfer"]) list(k, (x, j) => { if (!isStr(c[k][j])) err(`${at}: ${k} must be a list of text.`); });
  list("practice", (x, j) => {
    if (!isStr(x.title) || !(isStr(x.steps) || isStr(x.explain))) err(`${at}: practice[${j}] needs a title and steps or an explanation.`);
    else if (!isStr(x.predict)) warn(`${at}: practice "${x.title}" asks for no prediction first.`);
  });
  list("challenges", (x, j) => { if (!isStr(x.title) || !isStr(x.body)) err(`${at}: challenges[${j}] needs a title and a body.`); else sources(x.sources, `challenge "${x.title}"`, false); });
  list("developments", (x, j) => {
    if (!isStr(x.title) || !isStr(x.body)) return err(`${at}: developments[${j}] needs a title and a body.`);
    if (!/^\d{4}-\d{2}(-\d{2})?$/.test(x.date || "")) err(`${at}: development "${x.title}" needs a date like 2026-05.`);
    sources(x.sources, `development "${x.title}"`, true);
  });
  list("deeper", (x, j) => { if (!isStr(x.title) || !/^https:\/\//.test(x.url || "")) err(`${at}: deeper[${j}] needs a title and an https url.`); });
  if (c.ai != null) checkAI(c.ai, at, err, warn, sources);
}

// "How AI changes this": { summary?, points: [{ kind, title, body, sources? }], try?: { title, ask, check } }.
// Risks and AI workloads are about real tools and incidents, so they should say where the facts come from.
function checkAI(a, at, err, warn, sources) {
  if (!a || typeof a !== "object" || isArr(a)) return err(`${at}: ai must be an object { summary?, points, try? }.`);
  if (a.summary != null && !isStr(a.summary)) err(`${at}: ai.summary must be text.`);
  if (!isArr(a.points) || !a.points.length) err(`${at}: ai needs points: [{ kind, title, body, sources? }].`);
  else a.points.forEach((x, j) => {
    x = x || {};
    if (!isStr(x.title) || !isStr(x.body)) return err(`${at}: ai.points[${j}] needs a title and a body.`);
    if (!AI_KINDS.includes(x.kind)) err(`${at}: ai point "${x.title}": kind must be one of ${AI_KINDS.join(", ")}.`);
    sources(x.sources, `ai point "${x.title}"`, x.kind === "risk" || x.kind === "workload");
  });
  if (a.try != null && (!isStr(a.try?.title) || !isStr(a.try?.ask) || !isStr(a.try?.check))) err(`${at}: ai.try needs a title, ask (what to ask an assistant) and check (how to verify the answer).`);
}

// Activities, figures and scenarios of one chapter. ids: every id used so far in the room.
function checkEngage(c, err, warn, ids) {
  const at = `Chapter ${c.n}`;
  const list = (k, f) => { if (c[k] == null) return; if (!isArr(c[k])) return err(`${at}: ${k} must be a list.`); c[k].forEach(x => f(x, at, err, warn, ids)); };
  list("activities", checkActivity); list("figures", checkFigure); list("scenarios", checkScenario);
}

// Returns { errors: [...], warnings: [...] }. A pack with errors must not be saved.
export function validateRoom(p) {
  const E = [], W = [];
  const err = m => E.push(m), warn = m => W.push(m);
  if (!p || typeof p !== "object" || isArr(p)) return { errors: ["The pack must be a JSON object."], warnings: [] };
  if (p.spec !== SPEC) warn(`spec should be "${SPEC}".`);
  if (!ID.test(p.id || "")) err(`id must be a lowercase slug like "togaf-10" (got ${JSON.stringify(p.id)}).`);
  if (!isStr(p.title)) err("title is required.");
  if (p.examLens != null && p.examLens !== "optional") err('examLens must be "optional" when it is set.');
  if (p.currentAsOf != null && !/^\d{4}-\d{2}-\d{2}$/.test(p.currentAsOf)) err("currentAsOf must be a date like 2026-12-09.");
  const structural = E.length;
  if (!isArr(p.domains) || !p.domains.length) err("domains must be a non-empty list.");
  if (!isArr(p.chapters) || !p.chapters.length) err("chapters must be a non-empty list.");
  if (!isArr(p.cards)) err("cards must be a list.");
  if (!isArr(p.questions)) err("questions must be a list.");
  if (E.length > structural) return { errors: E, warnings: W };   // can't check further without these lists

  const dom = new Set();
  p.domains.forEach((d, i) => {
    if (!isStr(d.id)) err(`domains[${i}].id is required.`); else if (dom.has(d.id)) err(`Duplicate domain id ${d.id}.`); else dom.add(d.id);
    if (!isStr(d.name)) err(`domains[${i}].name is required.`);
    if (typeof d.weight !== "number" || d.weight < 0) err(`domains[${i}].weight must be a number ≥ 0.`);
  });
  const sum = p.domains.reduce((s, d) => s + (+d.weight || 0), 0);
  if (Math.abs(sum - 100) > 1) warn(`Domain weights add up to ${sum}, not 100. They will be scaled to 100.`);

  const chs = new Set(), engageIds = new Set();
  p.chapters.forEach((c, i) => {
    if (!Number.isInteger(c.n) || c.n < 1) err(`chapters[${i}].n must be a whole number ≥ 1.`); else if (chs.has(c.n)) err(`Duplicate chapter number ${c.n}.`); else chs.add(c.n);
    if (!isStr(c.title)) err(`Chapter ${c.n ?? i}: title is required.`);
    (c.domains || []).forEach(d => { if (!dom.has(d)) err(`Chapter ${c.n}: unknown domain "${d}".`); });
    if (!isArr(c.points) || !c.points.length) warn(`Chapter ${c.n}: no key points.`);
    checkLifelong(c, err, warn);
    checkEngage(c, err, warn, engageIds);
  });
  const ids = new Set();
  const uniq = (id, what) => { if (!isStr(id)) err(`${what} needs an id.`); else if (ids.has(id)) err(`Duplicate id ${id}.`); else ids.add(id); };
  p.cards.forEach((c, i) => {
    uniq(c.id, `cards[${i}]`);
    if (!chs.has(c.chapter)) err(`Card ${c.id}: chapter ${c.chapter} does not exist.`);
    if (!isStr(c.front) || !isStr(c.back)) err(`Card ${c.id}: front and back are required.`);
  });
  const mcqForms = new Set((p.papers || []).filter(pp => pp?.kind === "mcq" && pp.form != null).map(pp => String(pp.form)));
  const heldForms = new Set();
  p.questions.forEach((q, i) => {
    uniq(q.id, `questions[${i}]`);
    if (q.domain != null && !dom.has(q.domain)) err(`Question ${q.id}: unknown domain "${q.domain}".`);
    if (q.form != null) { if (!isStr(String(q.form))) err(`Question ${q.id}: form must be a short name like "A".`); else heldForms.add(String(q.form)); }
    if (!chs.has(q.chapter)) err(`Question ${q.id}: chapter ${q.chapter} does not exist.`);
    if (!isStr(q.question)) err(`Question ${q.id}: question text is required.`);
    if (!isArr(q.options) || q.options.length < 2) err(`Question ${q.id}: needs at least 2 options.`);
    else {
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) err(`Question ${q.id}: answer must be an option index 0..${q.options.length - 1}.`);
      if (new Set(q.options.map(o => String(o).trim().toLowerCase())).size !== q.options.length) warn(`Question ${q.id}: has duplicate options.`);
    }
    if (!isStr(q.explanation)) warn(`Question ${q.id}: no explanation.`);
    if (q.kind != null && !QUESTION_KINDS.includes(q.kind)) err(`Question ${q.id}: kind must be one of ${QUESTION_KINDS.join(", ")}.`);
  });
  for (const n of chs) {
    if (!p.cards.some(c => c.chapter === n) && !p.questions.some(q => q.chapter === n) && n !== p.plan?.setupChapter) warn(`Chapter ${n} has no flashcards or questions.`);
  }
  for (const f of heldForms) if (!mcqForms.has(f)) warn(`Questions held back for exam form "${f}" are not used by any timed exam paper.`);
  const practice = p.questions.filter(q => q.form == null).length;
  (p.papers || []).forEach((pp, i) => {
    if (!isStr(pp.id)) err(`papers[${i}].id is required.`);
    if (pp.kind != null && pp.kind !== "tasks" && pp.kind !== "mcq") { err(`Paper ${pp.id}: kind must be "tasks" or "mcq".`); return; }
    if (pp.kind === "mcq") {
      if (pp.durationMin != null && !(pp.durationMin > 0)) err(`Paper ${pp.id}: durationMin must be more than 0.`);
      if (pp.form != null) { if (!p.questions.some(q => q.form != null && String(q.form) === String(pp.form))) err(`Paper ${pp.id}: no questions have form "${pp.form}".`); }
      else if (Number.isInteger(pp.count) && pp.count > 0) { if (pp.count > practice) warn(`Paper ${pp.id}: asks for ${pp.count} questions but the room has ${practice} practice questions, so attempts will be shorter.`); }
      else err(`Paper ${pp.id}: a timed multiple-choice paper needs a form or a count.`);
      return;
    }
    if (!isArr(pp.tasks) || !pp.tasks.length) { err(`Paper ${pp.id}: needs tasks.`); return; }
    pp.tasks.forEach((t, j) => {
      if (!dom.has(t.domain)) err(`Paper ${pp.id} task ${j + 1}: unknown domain "${t.domain}".`);
      if (!isStr(t.prompt)) err(`Paper ${pp.id} task ${j + 1}: prompt is required.`);
      if (typeof t.weight !== "number" || t.weight <= 0) err(`Paper ${pp.id} task ${j + 1}: weight must be > 0.`);
      if (!isStr(t.solution)) warn(`Paper ${pp.id} task ${j + 1}: no model solution.`);
    });
    const w = pp.tasks.reduce((s, t) => s + (+t.weight || 0), 0);
    if (Math.abs(w - 100) > 1) warn(`Paper ${pp.id}: task weights add up to ${w}, not 100. Scores are scaled.`);
  });
  for (const k of ["hotChapters", "labChapters"]) (p.plan?.[k] || []).forEach(n => { if (!chs.has(n)) warn(`plan.${k}: chapter ${n} does not exist.`); });
  (p.resources || []).forEach(r => { if (r.url && !/^https:\/\//.test(r.url)) warn(`Resource "${r.title}": URL should start with https://.`); });
  (p.audio || []).forEach(a => { if (!a.file && !a.url) warn(`Audio "${a.title}": no file or url.`); });
  if (p.source?.type === "generated" && !p.source?.reviewed) warn("Generated content has not been reviewed yet: check facts against official sources before relying on it.");
  return { errors: E, warnings: W };
}

// Fills defaults and fixes harmless inconsistencies. Call before validateRoom on generated/imported packs.
export function normalizeRoom(p) {
  const r = structuredClone(p);
  r.spec = SPEC;
  r.id = String(r.id || r.title || "room").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 41) || "room";
  r.language ||= "en";
  r.domains = (r.domains || []).map(d => ({ ...d, weight: +d.weight || 0, competencies: d.competencies || [] }));
  const sum = r.domains.reduce((s, d) => s + d.weight, 0);
  if (sum > 0 && Math.abs(sum - 100) > 1) r.domains.forEach(d => d.weight = Math.round(d.weight * 1000 / sum) / 10);
  r.chapters = (r.chapters || []).map((c, i) => ({ n: Number.isInteger(c.n) ? c.n : i + 1, title: c.title, domains: c.domains || [], summary: c.summary || "", points: c.points || [], examples: c.examples || [],
    ...Object.fromEntries([...LIFELONG_FIELDS, ...ENGAGE_FIELDS].filter(k => c[k] != null).map(k => [k, c[k]])) }));
  const seen = new Set();
  const fixId = (x, prefix, i) => { let id = x.id && !seen.has(x.id) ? String(x.id) : `${prefix}${x.chapter}-${i}`; while (seen.has(id)) id += "x"; seen.add(id); return id; };
  r.cards = (r.cards || []).map((c, i) => ({ ...c, id: fixId(c, "c", i), chapter: +c.chapter }));
  r.questions = (r.questions || []).map((q, i) => ({ ...q, id: fixId(q, "q", i), chapter: +q.chapter, answer: typeof q.answer === "string" && /^\d+$/.test(q.answer) ? +q.answer : q.answer, ...(q.form != null ? { form: String(q.form) } : {}) }));
  r.papers = (r.papers || []).map((pp, i) => {
    const L = String.fromCharCode(65 + i), mcq = pp.kind === "mcq";
    const base = { id: pp.id || L, title: pp.title || `${mcq ? "Practice exam" : "Practice paper"} ${L}`, description: pp.description || "", durationMin: pp.durationMin || r.exam?.durationMin || 90, passPct: pp.passPct || r.exam?.passPct || 70 };
    if (mcq) return { ...base, kind: "mcq", ...(pp.form != null ? { form: String(pp.form) } : {}), ...(pp.count != null ? { count: +pp.count } : {}) };
    return { ...base, ...(pp.contextTemplate ? { contextTemplate: pp.contextTemplate } : {}), tasks: (pp.tasks || []).map(t => ({ ...t, weight: +t.weight || 1 })) };
  });
  r.cheats ||= []; r.audio ||= []; r.resources ||= [];
  r.plan = { hotChapters: [], labChapters: [], ...(r.plan || {}) };
  return r;
}

// Short summary for previews.
export const roomStats = p => ({ chapters: p.chapters?.length || 0, cards: p.cards?.length || 0, questions: p.questions?.length || 0, examQuestions: (p.questions || []).filter(q => q.form != null).length, exams: (p.papers || []).filter(x => x.kind === "mcq").length, tasks: (p.papers || []).reduce((s, x) => s + (x.tasks?.length || 0), 0), audio: p.audio?.length || 0, resources: p.resources?.length || 0 });
