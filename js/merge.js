// mergeState(a, b): combine two copies of a learner's progress (two devices) without losing work.
// Pure function, unit-tested. Rule of thumb: newest change wins per item; additive data is unioned.
const newer = (x, y, f) => (!x ? y : !y ? x : (f(y) || 0) > (f(x) || 0) ? y : x);
// Every key from either side goes through pick(), so one-sided entries are normalised the same way.
const byKey = (a = {}, b = {}, pick) => { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = pick(a[k] ?? b[k], b[k] ?? a[k], k); return o; };
const unionBy = (a = [], b = [], key) => { const m = new Map(); for (const x of [...a, ...b]) if (x && !m.has(key(x))) m.set(key(x), x); return [...m.values()]; };
// An exam in progress is over once an attempt on that paper is recorded after it started. Without this, the copy
// still open on another device or in the cloud would reopen an exam the learner has just finished.
const stillOpen = (m, mocks) => m && !mocks.some(x => x.paper === m.p && x.at >= m.start) ? m : null;

export function mergeState(a, b) {
  if (!a) return b; if (!b) return a;
  const qa = a.quizAt || {}, qb = b.quizAt || {};
  const quiz = { ...a.quiz }, quizAt = { ...qa };
  const mocks = unionBy(a.mocks, b.mocks, m => m.paper + ":" + m.at).sort((x, y) => x.at - y.at);
  for (const [id, v] of Object.entries(b.quiz || {})) if (!(id in quiz) || (qb[id] || 0) > (qa[id] || 0)) { quiz[id] = v; quizAt[id] = qb[id] || quizAt[id] || 0; }
  return {
    ...a,
    version: 2,
    updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0),
    profile: newer(a.profile, b.profile, p => p.updatedAt || p.createdAt),
    cards: byKey(a.cards, b.cards, (x, y) => newer(x, y, c => c.at ?? c.due)),
    quiz, quizAt,
    chapters: byKey(a.chapters, b.chapters, (x, y) => {
      const d = newer(x, y, c => c.doneAt), l = newer(x, y, c => c.labAt);
      const o = { done: !!d.done, lab: !!l.lab };
      if (d.doneAt) o.doneAt = d.doneAt; if (l.labAt) o.labAt = l.labAt;
      return o;
    }),
    audio: byKey(a.audio, b.audio, (x, y) => {
      const p = newer(x, y, s => s.at);
      const done = !!(x.done || y.done);
      const o = { pos: p.pos || 0, at: p.at || 0, listened: Math.max(x.listened || 0, y.listened || 0), done };
      if (done) o.doneAt = Math.min(...[x.doneAt, y.doneAt].filter(Boolean)) || 0;
      return o;
    }),
    resources: byKey(a.resources, b.resources, (x, y) => newer(x, y, r => r.openedAt)),
    acts: byKey(a.acts, b.acts, (x, y) => ({ ...newer(x, y, r => r.at), best: Math.max(x.best || 0, y.best || 0) })),
    custom: unionBy(a.custom, b.custom, r => r.id),
    timeDev: byKey(a.timeDev, b.timeDev, (x, y) => byKey(x, y, (s, t) => Math.max(s, t))),
    days: { ...(a.days || {}), ...(b.days || {}) },
    reviews: byKey(a.reviews, b.reviews, (x, y) => newer(x, y, r => r.doneAt)),
    mocks,
    mock: stillOpen(newer(a.mock, b.mock, m => m.start), mocks),
    lastExam: newer(a.lastExam, b.lastExam, x => x.at),
    diag: newer(a.diag, b.diag, d => d.at),
    cheatsSeen: [a.cheatsSeen, b.cheatsSeen].filter(Boolean).sort()[0] || null,
    timer: a.timer, offline: a.offline,        // device-only: always keep a's (the local copy)
  };
}

// What goes to the cloud: everything except device-only fields.
export const forCloud = s => { const { timer, offline, ...rest } = s; return rest; };
// Stable comparison that ignores key order.
export const same = (x, y) => canon(x) === canon(y);
const canon = v => JSON.stringify(v, (k, val) => val && typeof val === "object" && !Array.isArray(val) ? Object.fromEntries(Object.entries(val).sort(([p], [q]) => p < q ? -1 : 1)) : val);
