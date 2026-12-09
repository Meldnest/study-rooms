// The concept map (docs/LIFELONG-LEARNING.md): one registry of ideas shared by every room, in rooms/concepts.json.
// Chapters list the concepts they teach; prerequisites come from the registry. A concept's mastery is the best mastery
// of any chapter, in any room, that teaches it, so what you learn in one room counts in every room that builds on it.
// Everything here except loadConcepts() is a pure function, unit-tested in Node.
export const MASTERED = 0.7;
export const CONCEPT_ID = /^[a-z0-9]+(\.[a-z0-9]+(-[a-z0-9]+)*)+$/;
const isStr = v => typeof v === "string" && v.trim().length > 0;

// Returns { errors, warnings } for a registry { spec, updated, areas: [{ id, title, summary }], concepts: [{ id, area, group?, title, summary, requires: [] }] }.
export function validateConcepts(reg) {
  const E = [], W = [];
  if (!reg || typeof reg !== "object") return { errors: ["The concept map must be a JSON object."], warnings: [] };
  if (reg.spec !== "concepts/1") W.push('spec should be "concepts/1".');
  const areas = new Set();
  (reg.areas || []).forEach((a, i) => { if (!isStr(a.id)) E.push(`areas[${i}].id is required.`); else if (areas.has(a.id)) E.push(`Duplicate area ${a.id}.`); else areas.add(a.id); if (!isStr(a.title)) E.push(`Area ${a.id}: title is required.`); });
  const ids = new Set();
  (reg.concepts || []).forEach((c, i) => {
    if (!CONCEPT_ID.test(c.id || "")) E.push(`concepts[${i}]: "${c.id}" is not an id like "linux.processes".`);
    else if (ids.has(c.id)) E.push(`Duplicate concept ${c.id}.`); else ids.add(c.id);
    if (!areas.has(c.area)) E.push(`Concept ${c.id}: unknown area "${c.area}".`);
    else if (!String(c.id).startsWith(c.area + ".")) W.push(`Concept ${c.id}: id should start with its area "${c.area}.".`);
    if (!isStr(c.title)) E.push(`Concept ${c.id}: title is required.`);
    if (!isStr(c.summary)) W.push(`Concept ${c.id}: no summary.`);
  });
  (reg.concepts || []).forEach(c => (c.requires || []).forEach(r => { if (r === c.id) E.push(`Concept ${c.id} requires itself.`); else if (!ids.has(r)) E.push(`Concept ${c.id}: unknown prerequisite "${r}".`); }));
  if (!E.length) { const cyc = findCycle(reg.concepts || []); if (cyc) E.push(`Prerequisite cycle: ${cyc.join(" → ")}.`); }
  return { errors: E, warnings: W };
}

function findCycle(concepts) {
  const req = new Map(concepts.map(c => [c.id, c.requires || []])), state = new Map(), stack = [];
  const visit = id => {
    state.set(id, 1); stack.push(id);
    for (const r of req.get(id) || []) {
      if (state.get(r) === 1) return [...stack.slice(stack.indexOf(r)), r];
      if (!state.has(r)) { const c = visit(r); if (c) return c; }
    }
    state.set(id, 2); stack.pop(); return null;
  };
  for (const c of concepts) if (!state.has(c.id)) { const cyc = visit(c.id); if (cyc) return cyc; }
  return null;
}

// Concepts in learning order: every prerequisite before what needs it; otherwise areas in registry order, then file order.
export function learningOrder(reg) {
  const cs = reg?.concepts || [], areaRank = new Map((reg?.areas || []).map((a, i) => [a.id, i]));
  const rank = new Map(cs.map((c, i) => [c.id, (areaRank.get(c.area) ?? 99) * 10000 + i]));
  const byId = new Map(cs.map(c => [c.id, c])), out = [], seen = new Set();
  const place = id => { if (seen.has(id) || !byId.has(id)) return; seen.add(id); [...(byId.get(id).requires || [])].sort((a, b) => rank.get(a) - rank.get(b)).forEach(place); out.push(byId.get(id)); };
  [...cs].sort((a, b) => rank.get(a.id) - rank.get(b.id)).forEach(c => place(c.id));
  return out;
}

// conceptId -> [{ roomId, roomTitle, n, title }] for every chapter that teaches it. rooms: [{ id, title, pack }].
export function whereTaught(rooms) {
  const m = new Map();
  for (const r of rooms) for (const c of r.pack?.chapters || []) for (const id of c.concepts || []) {
    if (!m.has(id)) m.set(id, []);
    m.get(id).push({ roomId: r.id, roomTitle: r.title || r.pack.title, n: c.n, title: c.title });
  }
  return m;
}

// Same rule as mastery.js chMastery, for any room's pack and progress: half flashcards known, half quiz questions
// last answered correctly (questions held back for timed exams don't count); a chapter with neither counts when done.
export function chapterMastery(pack, prog, n) {
  const P = prog || {}, cs = (pack?.cards || []).filter(c => c.chapter === n), qs = (pack?.questions || []).filter(q => q.chapter === n && q.form == null);
  const a = cs.length ? cs.filter(c => (P.cards?.[c.id]?.box || 0) >= 1).length / cs.length : null;
  const b = qs.length ? qs.filter(q => P.quiz?.[q.id] === 1).length / qs.length : null;
  if (a == null && b == null) return P.chapters?.[n]?.done ? 1 : 0;
  if (a == null) return b; if (b == null) return a;
  return (a + b) / 2;
}

// conceptId -> { m: 0..1, from: { roomId, n } | null }. progress: { [roomId]: progress state }.
export function conceptMastery(rooms, progress) {
  const out = new Map();
  for (const r of rooms) for (const c of r.pack?.chapters || []) {
    if (!c.concepts?.length) continue;
    const m = chapterMastery(r.pack, progress?.[r.id], c.n);
    for (const id of c.concepts) { const cur = out.get(id); if (!cur || m > cur.m) out.set(id, { m, from: { roomId: r.id, n: c.n } }); }
  }
  return out;
}

// Direct prerequisites of a set of concepts (not in the set), and the concepts that build directly on them.
export function prerequisitesOf(reg, ids) {
  const set = new Set(ids), byId = new Map((reg?.concepts || []).map(c => [c.id, c])), out = [];
  for (const id of ids) for (const r of byId.get(id)?.requires || []) if (!set.has(r) && !out.includes(r)) out.push(r);
  return out;
}
export function dependentsOf(reg, ids) {
  const set = new Set(ids);
  return (reg?.concepts || []).filter(c => !set.has(c.id) && (c.requires || []).some(r => set.has(r))).map(c => c.id);
}

// What to learn next: taught somewhere, not yet mastered, every prerequisite mastered. In learning order.
export function nextUp(reg, mastery, taught, n = 6) {
  const m = id => mastery.get(id)?.m || 0;
  return learningOrder(reg).filter(c => taught.has(c.id) && m(c.id) < MASTERED && (c.requires || []).every(r => m(r) >= MASTERED)).slice(0, n).map(c => c.id);
}

// The registry, fetched once from the site (browser only). An empty map when it can't be loaded.
let REG = null, loading = null;
export function loadConcepts() {
  if (REG) return Promise.resolve(REG);
  loading ||= fetch("rooms/concepts.json").then(r => r.ok ? r.json() : null).catch(() => null).then(j => (REG = j && Array.isArray(j.concepts) ? j : { areas: [], concepts: [] }));
  return loading;
}
export const conceptRegistry = () => REG;
