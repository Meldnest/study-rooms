// Flashcards with Leitner spacing: know it → due in 1/3/7 days; still learning → due now.
// The deck is in the address (#cards/hot, #cards/5, #cards/dCLUSTER), so refresh and Back keep it.
import { examLensOn } from "../lens.js";
import { CH, CARDS, DOM, QS } from "../room.js";
import { label } from "../room.js";
import { Review } from "../review.js";
import { Store } from "../store.js";
import { pageHead } from "../components/page.js";
import { hashFor } from "../nav.js";
import { md, esc, shuffle } from "../util.js";

const st = { room: null, deck: "all", dueOnly: true, list: [], i: 0 };
const inDeck = (c, v) => v === "all" || (v === "hot" ? !!c[3] : v[0] === "d" ? !!CH.find(x => x.n === c[0])?.d.includes(v.slice(1)) : c[0] === +v);
const validDeck = v => v === "all" || (v === "hot" && examLensOn()) || (v[0] === "d" && !!DOM[v.slice(1)]) || CH.some(c => String(c.n) === v);

export function renderCards(el, ctx, params = {}) {
  if (st.room !== Store.roomId) Object.assign(st, { room: Store.roomId, deck: "all", dueOnly: true, list: [], i: 0 });   // a new room starts fresh
  if (params.deck && validDeck(params.deck) && params.deck !== st.deck) { st.deck = params.deck; st.dueOnly = false; }
  if (params.due) { st.deck = "all"; st.dueOnly = true; }
  const ch = /^\d+$/.test(st.deck) ? CH.find(c => String(c.n) === st.deck) : null;
  el.innerHTML = `${pageHead({ title: "Flashcards", eyebrow: ch ? `Practice · Chapter ${ch.n}: ${ch.t}` : "Practice", lead: "Say the answer, flip the card, then mark it. Cards you know come back after 1, 3 and 7 days." })}
  ${ch ? `<p class="small"><a href="#learn/${ch.n}">← Back to chapter ${ch.n}</a>${QS.some(q => q[0] === ch.n) ? ` · <button class="linkbtn" data-chquiz>Quiz for this chapter</button>` : ""}</p>` : ""}
  <div class="row"><label class="inl">Deck <select data-deck><option value="all">All ${CARDS.length} cards</option>${examLensOn() && CARDS.some(c => c[3]) ? `<option value="hot">${esc(label("hot", "Emphasised topics"))} (${CARDS.filter(c => c[3]).length})</option>` : ""}
   ${Object.entries(DOM).map(([k, [n]]) => `<option value="d${k}">${examLensOn() ? "Domain" : "Area"}: ${esc(n)}</option>`).join("")}${CH.filter(c => CARDS.some(k => k[0] === c.n)).map(c => `<option value="${c.n}">Ch ${c.n}: ${esc(c.t)}</option>`).join("")}</select></label>
   <label class="inl"><input type="checkbox" data-due ${st.dueOnly ? "checked" : ""}> Only cards due</label><button data-shuf>Shuffle</button></div>
  <div class="bar thin" aria-hidden="true"><i data-bar></i></div><p class="mut small" data-stat aria-live="polite"></p>
  <div class="cardwrap"><div class="flip" data-flip tabindex="0" role="button" aria-label="Flip the card (Space or Enter)"><div class="face" data-front></div><div class="face b" data-back aria-hidden="true"></div></div>
   <div class="row center mt"><button data-prev aria-label="Previous card">←</button><button data-no>Still learning (1)</button><button class="pri" data-yes>I know it (2)</button><button data-nxt aria-label="Next card">→</button></div>
   <p class="mut small center">Space or Enter flips · 1 and 2 mark · arrow keys move.</p></div>
  <div data-after></div>`;
  const $ = s => el.querySelector(s);
  $("[data-deck]").value = st.deck;
  const build = () => { st.list = CARDS.filter(c => inDeck(c, st.deck) && (!st.dueOnly || Review.cardDue(c.id))); st.i = 0; show(); };
  const show = () => {
    const f = $("[data-flip]"); f.classList.remove("f"); $("[data-back]").setAttribute("aria-hidden", "true");
    const tot = CARDS.filter(c => inDeck(c, st.deck)), known = tot.filter(c => Review.cardKnown(c.id)).length;
    $("[data-bar]").style.width = (tot.length ? known / tot.length * 100 : 0) + "%";
    $("[data-stat]").textContent = `${known} of ${tot.length} known · ${st.list.length ? `card ${st.i + 1} of ${st.list.length}` : "nothing due in this deck"}`;
    ["[data-no]", "[data-yes]", "[data-prev]", "[data-nxt]"].forEach(s => $(s).disabled = !st.list.length);
    f.setAttribute("aria-disabled", String(!st.list.length));
    if (!st.list.length) {
      $("[data-front]").innerHTML = `<div class="q">All caught up</div><p class="a">Nothing in this deck is due. Known cards come back after 1, 3 and 7 days.</p>`; $("[data-back]").innerHTML = "";
      $("[data-after]").innerHTML = `<div class="nextup row center">${st.dueOnly && tot.length ? `<button data-all>Practise all ${tot.length} cards in this deck</button>` : ""}${ch && QS.some(q => q[0] === ch.n) ? `<button data-chquiz>Take the chapter ${ch.n} quiz</button>` : ""}<a class="btn" href="#today">Back to Today</a></div>`;
      return;
    }
    $("[data-after]").innerHTML = "";
    const c = st.list[st.i], cch = CH.find(x => x.n === c[0]);
    $("[data-front]").innerHTML = `<small>Ch ${c[0]} · ${esc(cch?.t || "")}${c[3] ? " · " + label("hotTag", "emphasised topic") : ""}</small><div class="q">${md(c[1])}</div>`;
    $("[data-back]").innerHTML = `<small>Answer</small><div class="a">${md(c[2])}</div>`;
  };
  const flip = () => { if (!st.list.length) return; const f = $("[data-flip]"); f.classList.toggle("f"); $("[data-back]").setAttribute("aria-hidden", String(!f.classList.contains("f"))); };
  const mark = k => { if (!st.list.length) return; const c = st.list[st.i]; Review.card(c.id, k); if (k && st.dueOnly) { st.list.splice(st.i, 1); if (st.i >= st.list.length) st.i = 0; } else st.i = (st.i + 1) % st.list.length; show(); };
  const move = d => { if (st.list.length) { st.i = (st.i + d + st.list.length) % st.list.length; show(); } };
  $("[data-flip]").addEventListener("click", flip);
  $("[data-deck]").addEventListener("change", e => { st.deck = e.target.value; history.replaceState(null, "", hashFor("cards", st.deck === "all" ? "" : st.deck)); ctx.rerender(); });
  $("[data-due]").addEventListener("change", e => { st.dueOnly = e.target.checked; build(); });
  el.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
    if ("shuf" in b.dataset) { st.list = shuffle(st.list); st.i = 0; show(); } if ("yes" in b.dataset) mark(true); if ("no" in b.dataset) mark(false);
    if ("prev" in b.dataset) move(-1); if ("nxt" in b.dataset) move(1);
    if ("all" in b.dataset) { st.dueOnly = false; $("[data-due]").checked = false; build(); }
    if ("chquiz" in b.dataset && ch) ctx.go("quiz", { src: String(ch.n), autostart: true }); });
  // Keys: Space flips (Enter too, on the card); 1 and 2 mark; arrows move. Space and Enter on a button or link keep their usual job.
  const key = e => {
    if (!el.isConnected) return document.removeEventListener("keydown", key);
    const t = e.target, card = $("[data-flip]");
    if (document.querySelector("dialog[open]") || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
    if (e.key === " " || e.key === "Enter") {
      if (t !== card && (/^(BUTTON|A|SUMMARY)$/.test(t.tagName) || e.key === "Enter")) return;
      e.preventDefault(); flip(); return;
    }
    if (e.key === "1") mark(false); else if (e.key === "2") mark(true); else if (e.key === "ArrowRight") move(1); else if (e.key === "ArrowLeft") move(-1);
  };
  document.addEventListener("keydown", key);
  build();
}
export { Store };
