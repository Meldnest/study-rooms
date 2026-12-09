// SpacedReview for life: what you finish comes back after 1, 3, 7, 21, 60, 180 and 365 days, then every year.
// Nothing retires: the aim is to still know it in five years. Flashcards follow the same schedule as boxes 1..7;
// "still learning" sends a card back to the start. Items retired by older versions of the app come back a year
// after they were last done.
import { Store } from "./store.js";
import { DAY } from "./util.js";

export const INTERVALS = [1, 3, 7, 21, 60, 180, 365];
export const gapAfter = stage => INTERVALS[Math.min(Math.max(stage, 0), INTERVALS.length - 1)];
const dueAt = r => r.retired ? (r.doneAt || 0) + 365 * DAY : r.due;
const view = ([id, r]) => ({ id, ...r, due: dueAt(r) });

export const Review = {
  schedule(id, label, now = Date.now()) {
    const r = Store.s.reviews[id];
    if (r && !r.retired) return;
    Store.s.reviews[id] = { label, stage: 0, doneAt: now, due: now + gapAfter(0) * DAY };
    Store.markActiveDay(); Store.save();
  },
  pass(id, now = Date.now()) {
    const r = Store.s.reviews[id]; if (!r) return;
    if (r.retired) { delete r.retired; r.stage = INTERVALS.length - 1; } else r.stage++;
    r.doneAt = now; r.due = now + gapAfter(r.stage) * DAY;
    Store.markActiveDay(); Store.save();
  },
  again(id, now = Date.now()) { const r = Store.s.reviews[id]; if (!r) return; delete r.retired; r.stage = 0; r.due = now + gapAfter(0) * DAY; Store.save(); },
  due(now = Date.now()) { return Object.entries(Store.s.reviews).map(view).filter(r => r.due != null && r.due <= now).sort((a, b) => a.due - b.due); },
  upcoming(now = Date.now()) { return Object.entries(Store.s.reviews).map(view).filter(r => r.due != null && r.due > now).sort((a, b) => a.due - b.due); },
  // Which review this is ("review 3 of 7", then "yearly").
  stepLabel(r) { return r.retired || r.stage >= INTERVALS.length - 1 ? "Yearly" : `${r.stage + 1} of ${INTERVALS.length}`; },

  // Flashcards: "know it" moves up a box (due after the next gap); "still learning" resets to box 0, due now.
  card(id, known, now = Date.now()) {
    const c = Store.s.cards[id] || { box: 0, due: now }; c.at = now;
    if (known) { c.box = Math.min(c.box + 1, INTERVALS.length); c.due = now + gapAfter(c.box - 1) * DAY; Store.markActiveDay(); }
    else { c.box = 0; c.due = now; }
    Store.s.cards[id] = c; Store.save();
  },
  cardDue(id, now = Date.now()) { const c = Store.s.cards[id]; return !c || c.due <= now; },
  cardKnown(id) { const c = Store.s.cards[id]; return !!c && c.box >= 1; },
};
