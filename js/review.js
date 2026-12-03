// SpacedReview: items come back 1, 3 and 7 days after completion, then retire.
// Flashcards use the same intervals as Leitner boxes 1..3.
import { Store } from "./store.js";
import { DAY } from "./util.js";

export const INTERVALS = [1, 3, 7];

export const Review = {
  schedule(id, label, now = Date.now()) {
    const r = Store.s.reviews[id];
    if (r && !r.retired) return;
    Store.s.reviews[id] = { label, stage: 0, doneAt: now, due: now + INTERVALS[0] * DAY };
    Store.markActiveDay(); Store.save();
  },
  pass(id, now = Date.now()) {
    const r = Store.s.reviews[id]; if (!r) return;
    r.stage++; r.doneAt = now;
    if (r.stage >= INTERVALS.length) { r.retired = true; r.due = null; } else r.due = now + INTERVALS[r.stage] * DAY;
    Store.markActiveDay(); Store.save();
  },
  again(id, now = Date.now()) { const r = Store.s.reviews[id]; if (!r) return; r.stage = 0; r.due = now + INTERVALS[0] * DAY; Store.save(); },
  due(now = Date.now()) { return Object.entries(Store.s.reviews).filter(([, r]) => !r.retired && r.due <= now).map(([id, r]) => ({ id, ...r })).sort((a, b) => a.due - b.due); },
  upcoming(now = Date.now()) { return Object.entries(Store.s.reviews).filter(([, r]) => !r.retired && r.due > now).map(([id, r]) => ({ id, ...r })).sort((a, b) => a.due - b.due); },

  // Flashcards: "know it" moves up a box (due in 1/3/7 days); "still learning" resets to box 0, due now.
  card(id, known, now = Date.now()) {
    const c = Store.s.cards[id] || { box: 0, due: now }; c.at = now;
    if (known) { c.box = Math.min(c.box + 1, 3); c.due = now + INTERVALS[c.box - 1] * DAY; Store.markActiveDay(); }
    else { c.box = 0; c.due = now; }
    Store.s.cards[id] = c; Store.save();
  },
  cardDue(id, now = Date.now()) { const c = Store.s.cards[id]; return !c || c.due <= now; },
  cardKnown(id) { const c = Store.s.cards[id]; return !!c && c.box >= 1; },
};
