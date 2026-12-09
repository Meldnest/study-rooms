// Mastery = half flashcards known, half quiz questions last answered correctly.
import { CH, CARDS, QS, DOM, isCoreChapter } from "./room.js";
import { Store } from "./store.js";
import { Review } from "./review.js";

export const chOf = n => CH.find(c => c.n === n);
export const cardsFor = n => CARDS.filter(c => c[0] === n);
export const qsFor = n => QS.filter(q => q[0] === n);

export function chMastery(n) {
  const cs = cardsFor(n), qs = qsFor(n);
  const a = cs.length ? cs.filter(c => Review.cardKnown(c.id)).length / cs.length : null;
  const b = qs.length ? qs.filter(q => Store.s.quiz[q.id] === 1).length / qs.length : null;
  if (a == null && b == null) return Store.s.chapters[n]?.done ? 1 : 0;
  if (a == null) return b; if (b == null) return a;
  return (a + b) / 2;
}
export function domMastery(d) {
  const cs = CH.filter(c => c.d.includes(d) && isCoreChapter(c.n));
  return cs.length ? cs.reduce((s, c) => s + chMastery(c.n), 0) / cs.length : 0;
}
// Plain average over the room's core chapters, 0..1: what Today and Progress show when the exam lens is off.
export function overallMastery() {
  const cs = CH.filter(c => isCoreChapter(c.n));
  return cs.length ? cs.reduce((s, c) => s + chMastery(c.n), 0) / cs.length : 0;
}
// Exam-weighted readiness, 0..1.
export function readiness() {
  const tot = Object.values(DOM).reduce((s, [, w]) => s + w, 0) || 1;
  return Object.entries(DOM).reduce((s, [k, [, w]]) => s + domMastery(k) * w / tot, 0);
}
