// Review: spaced-review queue (1, 3, 7 days after completion) and due flashcards.
import { CARDS } from "../room.js";
import { Review } from "../review.js";
import { esc, relDay } from "../util.js";

const target = id => { const [k, v] = id.split(":"); return k === "ch" ? ["learn", { ch: +v }] : k === "quiz" ? ["quiz", { src: v, autostart: true }] : k === "audio" ? ["listen", { track: v, autoplay: true }] : ["today", {}]; };

export function renderReview(el, ctx) {
  const due = Review.due(), up = Review.upcoming().slice(0, 8), cardsDue = CARDS.filter(c => Review.cardKnown(c.id) && Review.cardDue(c.id)).length;
  el.innerHTML = `<h2>Review</h2><p class="mut">Things you finished come back after 1, 3 and 7 days, then retire. Short reviews beat long re-reads.</p>
  <div class="grid2"><section class="panel" aria-labelledby="rv1"><h3 id="rv1">Due now (${due.length})</h3>
   ${due.length ? `<ul class="items">${due.map(r => `<li class="item"><span class="k k-review">Step ${r.stage + 1}/3</span><span class="it"><b>${esc(r.label)}</b><small class="mut">completed ${relDay(r.doneAt) === "today" ? "today" : new Date(r.doneAt).toLocaleDateString()}</small></span>
    <span class="row"><button data-open="${esc(r.id)}">Open</button><button class="pri" data-pass="${esc(r.id)}">Remembered</button><button data-again="${esc(r.id)}">Need again</button></span></li>`).join("")}</ul>` : `<p class="empty">Nothing due. Finish a chapter, quiz or track and it will show up here tomorrow.</p>`}</section>
   <section class="panel"><h3>Flashcards due</h3><p><span class="big">${cardsDue}</span> known card${cardsDue === 1 ? "" : "s"} due for spacing review.</p><button class="pri" data-cards ${cardsDue ? "" : "disabled"}>Review due cards</button>
    <h3 class="mt">Coming up</h3>${up.length ? `<ul class="small">${up.map(r => `<li>${esc(r.label)} <span class="mut">· ${relDay(r.due)}</span></li>`).join("")}</ul>` : `<p class="mut small">Nothing scheduled yet.</p>`}</section></div>`;
  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.open) { const [r, p] = target(b.dataset.open); ctx.go(r, p); }
    if (b.dataset.pass) { Review.pass(b.dataset.pass); ctx.rerender(); }
    if (b.dataset.again) { Review.again(b.dataset.again); ctx.rerender(); }
    if ("cards" in b.dataset) ctx.go("cards", { due: true });
  });
}
