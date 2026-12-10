// ProgressStore: one JSON progress document per room in localStorage ("sr3:p:<roomId>"),
// versioned, with migration from the single-room versions ("cka-room-v2", "cka-room"). Every change carries a timestamp so
// two devices can be merged without losing work (see merge.js and sync.js).
import { DAY, dayKey } from "./util.js";

const DEV_KEY = "cka-device", PREFS_KEY = "sr3:prefs";
let KEY = null, ROOM_ID = null;
export const blank = () => ({
  version: 2,
  updatedAt: 0,             // last local change (ms)
  profile: null,            // { level, objectives[], sessionMin, mode, createdAt, updatedAt }
  cards: {},                // cardId -> { box 0..7, due, at }   (review.js: lifelong schedule)
  quiz: {},                 // questionId -> 1 | 0 (last answer)
  quizAt: {},               // questionId -> answered at (ms)
  chapters: {},             // n -> { done, doneAt, lab, labAt }
  audio: {},                // audioId -> { pos, done, doneAt, listened, at }
  resources: {},            // resourceId -> { openedAt }
  acts: {},                 // activity or scenario id -> { score, max, at, best, end? }   (components/engage.js)
  custom: [],               // user-added resources
  timeDev: {},              // deviceId -> { "YYYY-MM-DD": seconds }   (summed across devices)
  days: {},                 // "YYYY-MM-DD" -> 1 for every active study day (streaks)
  reviews: {},              // itemId -> { label, stage, doneAt, due }   (retired: set by older versions only)
  mocks: [],                // { paper, score, at, byDomain, minutes }
  mock: null,               // in-progress mock exam
  lastExam: null,           // last finished timed multiple-choice exam, for review { p, at, order, ans, flag, minutes }
  diag: null,               // diagnostic quiz { score, of, at }
  cheatsSeen: null,
  // device-only (never synced)
  timer: null,              // running timer state (survives reload)
  offline: {},              // audioId -> true when cached on this device
});
export const LOCAL_ONLY = ["timer", "offline"];

let S = blank();
const subs = new Set();
let saveT = null;

export const DEVICE = (() => {
  try { let d = localStorage.getItem(DEV_KEY); if (!d) { d = "d" + Math.random().toString(36).slice(2, 10); localStorage.setItem(DEV_KEY, d); } return d; }
  catch (e) { return "d-memory"; }
})();

function upgrade(s) {
  // v2.0 → v2.1: per-device time, active-day streaks
  if (s.time && Object.keys(s.time).length) { s.timeDev[DEVICE] = { ...(s.timeDev[DEVICE] || {}), ...s.time }; }
  delete s.time;
  if (s.streak) { if (s.streak.last) s.days[s.streak.last] = 1; for (const [d, sec] of Object.entries(s.timeDev[DEVICE] || {})) if (sec >= 300) s.days[d] = 1; delete s.streak; }
  return s;
}
function migrate(o) {
  const s = blank(), now = Date.now();
  for (const id of Object.keys(o.k || {})) s.cards[id] = { box: 2, due: now + 3 * DAY, at: now };
  Object.assign(s.quiz, o.q || {});
  for (const [n, v] of Object.entries(o.done || {})) if (v) s.chapters[n] = { done: true, doneAt: now };
  if (o.lastMock != null) s.mocks.push({ paper: "A", score: o.lastMock, at: now });
  return s;
}

export const Store = {
  get s() { return S; },
  get roomId() { return ROOM_ID; },
  load(roomId = "cka") {
    clearTimeout(saveT); ROOM_ID = roomId; KEY = `sr3:p:${roomId}`; S = blank();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) S = upgrade(Object.assign(blank(), JSON.parse(raw)));
      else if (roomId === "cka") {            // single-room versions of this app
        const v2 = localStorage.getItem("cka-room-v2"), v1 = localStorage.getItem("cka-room");
        if (v2) S = upgrade(Object.assign(blank(), JSON.parse(v2))); else if (v1) S = migrate(JSON.parse(v1));
      }
    } catch (e) { /* storage blocked: run in memory */ }
    return S;
  },
  // touch=false is used when applying synced data, so it doesn't look like a new local change.
  save(now = false, touch = true) {
    if (touch) S.updatedAt = Date.now();
    clearTimeout(saveT);
    const key = KEY, data = S;
    const w = () => { if (key) try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) {} if (key === KEY) subs.forEach(f => f(S)); };
    now ? w() : (saveT = setTimeout(w, 120));
  },
  on(f) { subs.add(f); return () => subs.delete(f); },
  replace(obj, { touch = true } = {}) { S = upgrade(Object.assign(blank(), obj)); this.save(true, touch); },
  reset() { const p = S.profile; S = blank(); S.profile = p; this.save(true); },

  // A study day counts toward the streak after any completion or 5 minutes of study.
  markActiveDay() { S.days[dayKey()] = 1; },
  streakNow() {
    let n = 0, d = new Date();
    if (!S.days[dayKey(d)]) d = new Date(Date.now() - DAY);            // today not studied yet: streak still alive from yesterday
    while (S.days[dayKey(d)]) { n++; d = new Date(d.getTime() - DAY); }
    return n;
  },
  streakBest() {
    const ks = Object.keys(S.days).sort(); let best = 0, run = 0, prev = null;
    for (const k of ks) { const t = Date.parse(k + "T12:00:00"); run = prev && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
    return best;
  },
  addTime(sec) {
    const t = dayKey(), m = S.timeDev[DEVICE] || (S.timeDev[DEVICE] = {});
    m[t] = (m[t] || 0) + sec;
    if (this.timeOn(t) >= 300) this.markActiveDay();
    this.save();
  },
  timeOn(day) { return Object.values(S.timeDev).reduce((s, m) => s + (m[day] || 0), 0); },
  timeToday() { return this.timeOn(dayKey()); },
  timeWeek() { let s = 0; for (let i = 0; i < 7; i++) s += this.timeOn(dayKey(new Date(Date.now() - i * DAY))); return s; },
  timeTotal() { return Object.values(S.timeDev).reduce((s, m) => s + Object.values(m).reduce((a, b) => a + b, 0), 0); },
};

// Per-browser preferences (not progress): last room, room summaries for the picker.
export const Prefs = {
  get() { try { return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}"); } catch (e) { return {}; } },
  set(patch) { const p = { ...this.get(), ...patch }; try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (e) {} return p; },
};
// Read another room's saved progress without opening it (for the room picker).
export function peekProgress(roomId) {
  try { const raw = localStorage.getItem(`sr3:p:${roomId}`) || (roomId === "cka" ? localStorage.getItem("cka-room-v2") : null); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}
