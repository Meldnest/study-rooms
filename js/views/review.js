// Review: the spaced-review queue (1, 3, 7, 21, 60, 180 and 365 days after completion, then yearly) and due flashcards.
import { CARDS } from "../room.js";
import { Review } from "../review.js";
import { esc, relDay } from "../util.js";
import { pageHead } from "../components/page.js";

const target = id => { const [k, v] = id.split(":"); return k === "ch" ? ["learn", { ch: +v }] : k === "quiz" ? ["quiz", { src: v, autostart: true }] : k === "audio" ? ["listen", { track: v, autoplay: true }] : ["today", {}]; };

export function renderReview(el, ctx) {
  const due = Review.due(), up = Review.upcoming().slice(0, 8), cardsDue = CARDS.filter(c => Review.cardKnown(c.id) && Review.cardDue(c.id)).length;
  el.innerHTML = `${pageHead({ title: "Review", eyebrow: "Practice", lead: "Things you finish come back after 1, 3, 7, 21, 60, 180 and 365 days, then every year, so what you learn stays learned. Short reviews beat long re-reads." })}
  <section class="panel" aria-labelledby="rv1"><h2 id="rv1">Due now (${due.length})</h2>
   ${due.length ? `<ul class="items">${due.map(r => `<li class="item wide"><span class="k k-review">${esc(Review.stepLabel(r))}</span><span class="it"><b>${esc(r.label)}</b><small class="mut">completed ${relDay(r.doneAt) === "today" ? "today" : new Date(r.doneAt).toLocaleDateString()}</small></span>
    <span class="row"><button data-open="${esc(r.id)}">Open</button><button class="pri" data-pass="${esc(r.id)}">Remembered</button><button data-again="${esc(r.id)}">Need again</button></span></li>`).join("")}</ul>` : `<p class="empty">Nothing due. Finish a chapter, a quiz or an audio track and it comes back here the next day.</p>`}</section>
   <div class="grid2"><section class="panel" aria-labelledby="rv2"><h2 id="rv2">Flashcards due</h2><p><span class="big">${cardsDue}</span> known card${cardsDue === 1 ? "" : "s"} due for spacing review.</p><button class="pri" data-cards ${cardsDue ? "" : "disabled"}>Review due cards</button></section>
   <section class="panel" aria-labelledby="rv3"><h2 id="rv3">Coming up</h2>${up.length ? `<ul class="small">${up.map(r => `<li>${esc(r.label)} <span class="mut">· ${relDay(r.due)}</span></li>`).join("")}</ul>` : `<p class="mut small">Nothing scheduled yet.</p>`}</section></div>`;
  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.open) { const [r, p] = target(b.dataset.open); ctx.go(r, p); }
    // After answering one review, keyboard focus moves to the next (or to the page heading when none are left).
    const refocus = () => (document.querySelector("#view [data-pass]") || document.querySelector("#view h1"))?.focus();
    if (b.dataset.pass) { Review.pass(b.dataset.pass); ctx.rerender(); refocus(); }
    if (b.dataset.again) { Review.again(b.dataset.again); ctx.rerender(); refocus(); }
    if ("cards" in b.dataset) ctx.go("cards", { due: true });
  });
}
