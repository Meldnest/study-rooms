// Path: one person's end-to-end plan across rooms. Exams with countdowns, stages (days, then weeks) of steps that are
// ticked by hand or from evidence in the rooms (a practice paper sat, every chapter done), and each course's status on
// the training portal and on this site. Pure functions only; the Today panel (views/path.js) does the storage and UI.
// Stored like a room's progress in users/{uid}/progress/_path (localStorage "sr3:path" without Firebase).
// Shape and the plan-doc sync: docs/PATH.md.
export const PATH_ID = "_path";
export const PORTAL_STATES = ["Not started", "In progress", "Completed"];
const MIN = 6e4;

// A step is done when its latest tick is newer than its latest untick.
export const isDone = (path, id) => { const d = path?.done?.[id]; return !!d && d.at > (path?.undone?.[id] || 0); };

export function mark(path, id, on, by = "site", at = Date.now(), extra = {}) {
  const p = { ...path, done: { ...(path?.done || {}) }, undone: { ...(path?.undone || {}) } };
  if (on) p.done[id] = { at, by, ...extra }; else p.undone[id] = at;
  return p;
}

export const steps = path => (path?.stages || []).flatMap(s => (s.steps || []).map(st => ({ ...st, stage: s.id })));

export function progress(path) {
  const all = steps(path), done = all.filter(s => isDone(path, s.id)).length;
  return { done, total: all.length, ratio: all.length ? done / all.length : 0 };
}

export function setPortal(path, code, portal, at = Date.now()) {
  return { ...path, courses: (path?.courses || []).map(c => c.code === code ? { ...c, portal, checkedAt: at } : c) };
}

// Two copies (this device and the cloud, or a new definition and the saved one): the newer definition wins,
// ticks and unticks are last-writer-wins per step, and each course keeps the portal status checked last.
export function mergePath(a, b) {
  if (!a) return b || null; if (!b) return a;
  const [base, other] = (b.defAt || 0) > (a.defAt || 0) ? [b, a] : [a, b];
  const done = { ...(other.done || {}) };
  for (const [k, v] of Object.entries(base.done || {})) if (!done[k] || v.at >= done[k].at) done[k] = v;
  const undone = { ...(other.undone || {}) };
  for (const [k, v] of Object.entries(base.undone || {})) if (!undone[k] || v > undone[k]) undone[k] = v;
  const theirs = Object.fromEntries((other.courses || []).map(c => [c.code, c]));
  const courses = (base.courses || []).map(c => { const x = theirs[c.code]; return x && (x.checkedAt || 0) > (c.checkedAt || 0) ? { ...c, portal: x.portal, checkedAt: x.checkedAt } : c; });
  return { ...base, done, undone, courses, docSyncedAt: Math.max(a.docSyncedAt || 0, b.docSyncedAt || 0) || undefined };
}

// Chapters that count towards "every chapter": all but the room's setup and review chapters.
export const coreChapters = pack => (pack?.chapters || []).map(c => c.n).filter(n => n !== pack?.plan?.setupChapter && n !== pack?.plan?.reviewChapter);
export const shortPaper = title => String(title || "").split(":")[0].trim();
const paperName = (pack, id) => shortPaper((pack?.papers || []).find(p => p.id === id)?.title || id);

// What a room's progress shows for a step's rule { room, papers?: [id], minScore?: %, chapters?: "all" }:
// { done, at, score, note }. Papers count once sat (at or above minScore); "all" needs every core chapter done.
export function evidence(rule, prog, pack) {
  if (!rule) return null;
  const papers = rule.papers || [], min = rule.minScore || 0, best = {};
  for (const m of prog?.mocks || []) if (papers.includes(m.paper) && (!best[m.paper] || m.score > best[m.paper].score)) best[m.paper] = m;
  const core = rule.chapters === "all" ? coreChapters(pack) : [];
  const chDone = core.filter(n => prog?.chapters?.[n]?.done);
  const parts = [];
  if (rule.chapters === "all") parts.push(`${chDone.length} of ${core.length} chapters`);
  for (const p of papers) parts.push(best[p] ? `${paperName(pack, p)}: ${best[p].score}%` : `${paperName(pack, p)}: not sat`);
  const ok = papers.every(p => best[p] && best[p].score >= min) && (rule.chapters !== "all" || (core.length > 0 && chDone.length === core.length));
  if (!ok) return { done: false, note: parts.join(" · ") };
  const at = Math.max(0, ...papers.map(p => best[p].at || 0), ...chDone.map(n => prog.chapters[n].doneAt || 0));
  return { done: true, at, score: papers.length ? Math.min(...papers.map(p => best[p].score)) : null, note: parts.join(" · ") };
}

// Steps whose evidence is in but which aren't ticked, unless someone unticked them after the evidence arrived.
export const autoMarks = (path, ev) => Object.entries(ev || {}).filter(([id, e]) => e?.done && !isDone(path, id) && !((path?.undone?.[id] || 0) >= e.at));

// A room's coursework on this site: core chapters done and the best score on each practice paper.
export function siteStatus(prog, pack) {
  const core = coreChapters(pack);
  return {
    chapters: core.filter(n => prog?.chapters?.[n]?.done).length, of: core.length,
    papers: (pack?.papers || []).map(p => { const s = (prog?.mocks || []).filter(m => m.paper === p.id).map(m => m.score); return { id: p.id, name: shortPaper(p.title || p.id), best: s.length ? Math.max(...s) : null }; }),
  };
}

// Where an exam stands: before check-in, check-in open (30 minutes before), under way, or over.
export function examPhase(exam, now = Date.now()) {
  const start = Date.parse(exam.at), end = start + (exam.minutes || 90) * MIN;
  if (now < start - 30 * MIN) return { phase: "before", ms: start - now };
  if (now < start) return { phase: "checkin", ms: start - now };
  if (now < end) return { phase: "live", ms: end - now };
  return { phase: "after", ms: now - end };
}
export function fmtLeft(ms) {
  const m = Math.max(0, Math.ceil(ms / MIN));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), d = Math.floor(h / 24);
  return d ? `${d} d ${h % 24} h` : `${h} h ${String(m % 60).padStart(2, "0")} min`;
}

// Dates in the plan's time zone (the exams' local time), whatever the device is set to.
export const dateIn = (tz, t = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: tz || undefined, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
export const fmtWhen = (t, tz) => {
  const d = new Date(t), o = { timeZone: tz || undefined };
  return `${new Intl.DateTimeFormat("en-GB", { ...o, weekday: "short", day: "numeric", month: "short" }).format(d)}, ${new Intl.DateTimeFormat("en-US", { ...o, hour: "numeric", minute: "2-digit" }).format(d)}`;
};
export const fmtDay = (ymd, tz) => new Intl.DateTimeFormat("en-GB", { timeZone: tz || undefined, weekday: "short", day: "numeric", month: "short" }).format(new Date(ymd + "T12:00:00Z"));

// The stage running today (a day, or a week from date to until), else the next one, else the last.
export function currentStage(path, now = Date.now()) {
  const today = dateIn(path?.tz, now), st = path?.stages || [];
  return st.find(s => today >= s.date && today <= (s.until || s.date)) || st.find(s => s.date > today) || st[st.length - 1] || null;
}
// Next step to do: the first open step of the current stage, else of a later one. Overdue: open steps of past stages.
export function nextStep(path, now = Date.now()) {
  const cur = currentStage(path, now), st = path?.stages || [], i = st.indexOf(cur);
  for (const s of st.slice(Math.max(i, 0))) for (const x of s.steps || []) if (!isDone(path, x.id)) return { ...x, stage: s.id };
  return null;
}
export function overdue(path, now = Date.now()) {
  const today = dateIn(path?.tz, now);
  return (path?.stages || []).filter(s => (s.until || s.date) < today).flatMap(s => (s.steps || []).filter(x => !isDone(path, x.id)).map(x => ({ ...x, stage: s.id })));
}
