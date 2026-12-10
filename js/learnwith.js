// learnwith: turns the onboarding answers (level, objectives, session length) into an
// ordered study plan, then picks "recommended next" items and a timeboxed session.
// Pure functions over content + progress, so they are unit-testable in Node.
import { CH, DOM, CARDS, QS, HOT_CH, LAB_CH, SETUP_CH, REVIEW_CH, PAPER_LIST, CHEAT, label, isCoreChapter } from "./room.js";
import { Store } from "./store.js";
import { ROOM } from "./room.js";
const ROOMPLAN = () => ROOM?.plan || {};
import { Review } from "./review.js";
import { chMastery, cardsFor, qsFor, chOf } from "./mastery.js";
import { examLensOn, defaultObjectives } from "./lens.js";

export { HOT_CH };
// Exam weight of a chapter; with the lens off every chapter weighs the same. lens: for the profile being planned.
const chWeight = (n, lens = examLensOn()) => { if (!lens) return 1; const d = chOf(n).d.filter(k => DOM[k]); return d.length ? d.reduce((s, k) => s + DOM[k][1], 0) / d.length : 0; };

// ---------- items ----------
const mk = (o) => ({ minutes: 10, why: "", ...o });
export const Items = {
  lesson: n => mk({ id: `lesson:${n}`, kind: "lesson", ch: n, title: `Read: Ch ${n} ${chOf(n).t}`, minutes: n === 1 ? 5 : 12, route: "learn" }),
  cards: n => mk({ id: `cards:${n}`, kind: "cards", ch: n, title: `Flashcards: Ch ${n} ${chOf(n).t}`, minutes: Math.max(4, Math.ceil(cardsFor(n).length * 0.5)), route: "cards" }),
  quiz: n => mk({ id: `quiz:${n}`, kind: "quiz", ch: n, title: `Quiz: Ch ${n} ${chOf(n).t}`, minutes: Math.max(4, qsFor(n).length), route: "quiz" }),
  lab: n => mk({ id: `lab:${n}`, kind: "lab", ch: n, title: `Lab: ${label("lab", "Hands-on lab")}, Ch ${n}`, minutes: 45, route: "learn" }),
  audio: a => mk({ id: `audio:${a.id}`, kind: "audio", ref: a.id, title: `Listen: ${a.title}`, minutes: Math.ceil(a.durationSec / 60) + 1, route: "listen" }),
  mock: p => { const m = PAPER_LIST.find(x => x.id === p) || {}; return mk({ id: `mock:${p}`, kind: "mock", ref: p, title: `${m.title || "Practice paper " + p} (timed)`, minutes: m.durationMin || 120, route: "mock" }); },
  diag: () => mk({ id: "diag", kind: "diag", title: "Diagnostic quiz: 20 mixed questions", minutes: 15, route: "quiz" }),
  hotCards: () => mk({ id: "hot:cards", kind: "cards", ref: "hot", title: `Flashcards: ${label("hot", "emphasised topics")}`, minutes: 14, route: "cards" }),
  hotQuiz: () => mk({ id: "hot:quiz", kind: "quiz", ref: "hot", title: `Quiz: ${label("hot", "emphasised topics")}`, minutes: 15, route: "quiz" }),
  cheats: () => mk({ id: "cheats", kind: "cheats", title: `Drill: ${label("cheatsShort", "the cheat sheet")}`, minutes: 10, route: "cheats" }),
};

const ratio = (list, ok) => list.length ? list.filter(ok).length / list.length : 1;
export function isDone(it, S = Store.s) {
  switch (it.id.split(":")[0]) {
    case "lesson": return !!S.chapters[it.ch]?.done;
    case "lab": return !!S.chapters[it.ch]?.lab;
    case "audio": return !!S.audio[it.ref]?.done;
    case "cards": return ratio(it.ref === "hot" ? CARDS.filter(c => c[3]) : cardsFor(it.ch), c => (S.cards[c.id]?.box || 0) >= 1) >= 0.8;
    case "hot": return it.kind === "cards" ? ratio(CARDS.filter(c => c[3]), c => (S.cards[c.id]?.box || 0) >= 1) >= 0.8 : ratio(QS.filter(q => q[5]), q => S.quiz[q.id] === 1) >= 0.8;
    case "quiz": return ratio(qsFor(it.ch), q => S.quiz[q.id] === 1) >= 0.8;
    case "mock": return S.mocks.some(m => m.paper === it.ref);
    case "diag": return !!S.diag;
    case "cheats": return !!S.cheatsSeen;
    default: return false;
  }
}

// ---------- plan rules ----------
// Documented in docs/ARCHITECTURE.md ("learnwith mapping rules").
// Lifelong rooms with the exam lens off (docs/LIFELONG-LEARNING.md): course order, no exam papers, no emphasised-topic
// decks, no exam-day chapter. The goal "pass" turns the lens on.
export function buildPlan(profile, audio) {
  const L = profile?.level || "new", lens = examLensOn(undefined, profile);
  const O = new Set(profile?.objectives?.length ? profile.objectives : defaultObjectives());
  const pass = O.has("pass") && lens, fund = O.has("fundamentals"), labs = O.has("labs"), weak = O.has("weak");
  const HOT = lens ? HOT_CH : [];
  const A = Object.fromEntries(audio.map(a => [a.id, a]));
  const P = lens ? PAPER_LIST.map(x => x.id) : [], P1 = P[0], P2 = P[1] || P[0], hasHot = lens && (CARDS.some(c => c[3]) || QS.some(q => q[5]));
  const brief = A[ROOMPLAN().briefingAudio];
  const plan = [];
  const add = (it, why) => { if (it && !plan.some(p => p.id === it.id)) plan.push({ ...it, why: why || it.why }); };

  // 1. Start here
  if (brief) add(Items.audio(brief), "Start here: how the exam works and how to work during it");
  if (L === "new" && SETUP_CH) add(Items.lesson(SETUP_CH), "Set up before you start");
  if (L === "experienced") add(Items.diag(), "Find your gaps before you plan");
  if (L === "expert") (pass || labs) && P2 ? add(Items.mock(P2), "Diagnostic: sit a practice paper cold") : add(Items.diag(), "Find your gaps");
  if (labs && CHEAT.length) add(Items.cheats(), "Speed comes from knowing the essentials cold");

  // 2. Weak-topic objective: weakest three chapters first
  const scored = CH.filter(c => isCoreChapter(c.n)).map(c => ({ n: c.n, m: chMastery(c.n), w: chWeight(c.n, lens) }));
  if (weak) scored.slice().sort((a, b) => a.m - b.m || b.w - a.w).slice(0, 3)
    .forEach(c => { add(Items.quiz(c.n), "Weak topic"); add(Items.cards(c.n), "Weak topic"); });

  // 3. Chapter order: course order for fundamentals/new, otherwise exam-weighted gap
  const ordered = (fund || L === "new")
    ? scored.map(c => c.n)
    : scored.map(c => ({ ...c, p: c.w * (1 - c.m) * (pass && HOT.includes(c.n) ? 1.3 : 1) })).sort((a, b) => b.p - a.p).map(c => c.n);

  const lessonAudio = audio.filter(a => a.kind === "lesson" && a !== brief);
  const drills = audio.filter(a => a.kind === "drill");
  // Lessons for experienced/expert only where there is evidence of a gap (answered questions, low mastery).
  const tried = n => qsFor(n).some(q => Store.s.quiz[q.id] !== undefined);
  const wantLesson = n => L === "new" || fund || (L === "experienced" && (HOT.includes(n) || (tried(n) && chMastery(n) < 0.5))) || (tried(n) && chMastery(n) < 0.4);
  const wantAudio = a => L === "new" || fund || (L === "experienced" && a.chapters.some(n => HOT.includes(n)));
  const third = Math.ceil(ordered.length / 3);

  // Experts start with spoken drills for their weakest domains
  if (L === "expert") drills.slice().sort((a, b) => chMastery(a.chapters[0]) - chMastery(b.chapters[0])).slice(0, 2).forEach(d => add(Items.audio(d), "Fast recall check"));

  ordered.forEach((n, i) => {
    const t = HOT.includes(n) && pass ? "Emphasised exam topic" : "";
    if (wantLesson(n)) add(Items.lesson(n), t || "Core concept");
    lessonAudio.filter(a => a.chapters.includes(n) && wantAudio(a)).forEach(a => add(Items.audio(a), "Listen to lock it in"));
    add(Items.cards(n), t || "Recall"); add(Items.quiz(n), t || "Check understanding");
    if (labs && LAB_CH.includes(n)) add(Items.lab(n), "Hands-on practice");
    // drills once all their chapters are in the plan
    drills.filter(d => d.chapters.every(c => !isCoreChapter(c) || ordered.indexOf(c) <= i)).forEach(d => add(Items.audio(d), "Spoken recall drill"));
    if (pass && hasHot && i === third - 1) { add(Items.hotCards(), "Emphasised topics carry much of the exam"); add(Items.hotQuiz(), "Emphasised topics"); }
    if (labs && P1 && i === third - 1) add(Items.mock(P1), "Practise at exam speed early");
    if (pass && P1 && i === 2 * third - 1) add(Items.mock(P1), "Timed practice");
  });
  if (REVIEW_CH && lens) add(Items.lesson(REVIEW_CH), "Exam-day habits");
  if ((pass || labs) && P1) { add(Items.mock(P1), "Timed practice"); add(Items.mock(P2), "Final timed check"); }
  return plan;
}

// ---------- recommendations ----------
const PRACTICE = new Set(["cards", "quiz", "mock", "lab", "diag", "cheats"]);
export function reviewItems(now = Date.now()) {
  return Review.due(now).map(r => ({ id: "review:" + r.id, kind: "review", ref: r.id, title: `Review: ${r.label}`, minutes: 5, route: "review", why: `Spaced review (${Review.stepLabel(r).toLowerCase()})` }));
}
export function nextItems(plan, { mode = "mixed", n = 5, now = Date.now() } = {}) {
  const todo = plan.filter(it => !isDone(it));
  const reviews = reviewItems(now);
  if (mode === "review") return reviews.slice(0, n);
  const pool = mode === "practice" ? todo.filter(it => PRACTICE.has(it.kind)) : todo;
  return [...reviews.slice(0, 2), ...pool].slice(0, n);
}
// Fill a session of `minutes` in recommendation order; the first item always fits.
export function sessionPlan(plan, minutes, opts = {}) {
  const out = []; let used = 0;
  for (const it of nextItems(plan, { ...opts, n: 40 })) {
    if (out.length && used + it.minutes > minutes * 1.1) continue;
    out.push(it); used += it.minutes;
    if (used >= minutes * 0.9) break;
  }
  return { items: out, minutes: used };
}
export function planProgress(plan) { const d = plan.filter(it => isDone(it)).length; return { done: d, total: plan.length, ratio: plan.length ? d / plan.length : 0 }; }
