// Learn: chapter lessons (original content) + related audio, resources and lab tracking.
import { CH, CARDS, QS, DOM, LAB_CH, label } from "../room.js";
import { speakButton, bindSpeak, chapterText } from "../components/speech.js";
import { Store } from "../store.js";
import { Review } from "../review.js";
import { trackHTML, bindPlayers } from "../components/audio-player.js";
import { allResources } from "../components/resource-list.js";
import { chMastery } from "../mastery.js";
import { esc, md, pct, copyText } from "../util.js";

let cur = null;
export function renderLearn(el, ctx, params = {}) {
  if (params.ch) cur = params.ch;
  if (!CH.some(x => x.n === cur)) cur = (CH.find(x => x.n !== 1 && x.d.length) || CH[0]).n;
  const c = CH.find(x => x.n === cur), st = Store.s.chapters[cur] || {};
  const audio = ctx.catalog.audio.filter(a => a.kind === "lesson" && a.chapters.includes(cur));
  const res = allResources(ctx.catalog).filter(r => r.type !== "notes" && r.chapters?.includes(cur)).slice(0, 4);
  el.innerHTML = `<div class="learn"><nav class="toc" aria-label="Chapters">${CH.map(x => `<button data-ch="${x.n}" ${x.n === cur ? 'aria-current="page"' : ""}><span>${x.n}. ${esc(x.t)}</span>${Store.s.chapters[x.n]?.done ? "<em>✓</em>" : ""}</button>`).join("")}</nav>
  <article class="lesson" aria-labelledby="lh">
   <p class="mut small">Chapter ${c.n} of ${CH.length} · ${c.d.filter(d => DOM[d]).map(d => esc(DOM[d][0]) + " (" + DOM[d][1] + "%)").join(" · ") || "Setup"} · mastery ${c.d.length ? pct(chMastery(c.n)) : "–"}</p>
   <h2 id="lh">${esc(c.t)}</h2>${speakButton(c)}<p>${md(c.s)}</p>
   <h3>Key points for the exam</h3><ul>${c.p.map(x => `<li>${md(x)}</li>`).join("")}</ul>
   ${c.c.length ? `<h3>${esc(label("examples", "Examples"))}</h3>` : ""}${c.c.map(x => `<pre><button class="copy" aria-label="Copy command">Copy</button><code>${esc(x)}</code></pre>`).join("")}
   ${audio.length ? `<h3>Listen</h3>${audio.map(a => trackHTML(a, { compact: true })).join("")}` : ""}
   ${res.length ? `<h3>Go deeper</h3><ul>${res.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener" data-open="${esc(r.id)}">${esc(r.title)}</a> <span class="mut small">${esc(r.provider)}</span></li>`).join("")}</ul>` : ""}
   ${LAB_CH.includes(c.n) ? `<label class="inl lab"><input type="checkbox" data-lab ${st.lab ? "checked" : ""}> I've done the ${esc(label("lab", "lab"))} for this chapter</label>` : ""}
   <div class="row mt"><button class="pri" data-done>${st.done ? "Completed ✓" : "Mark chapter complete"}</button>
    <button data-cards>Flashcards (${CARDS.filter(k => k[0] === c.n).length})</button><button data-quiz>Quiz (${QS.filter(q => q[0] === c.n).length})</button>
    ${CH.indexOf(c) < CH.length - 1 ? `<button data-next>Next chapter →</button>` : ""}</div></article></div>`;
  bindPlayers(el, ctx.catalog.audio); bindSpeak(el, n => chapterText(CH.find(x => x.n === n)));
  el.addEventListener("click", e => {
    const b = e.target.closest("button,a[data-open]"); if (!b) return;
    if (b.classList.contains("copy")) return copyText(b, b.parentElement.querySelector("code").textContent);
    if (b.dataset.open) { Store.s.resources[b.dataset.open] = { openedAt: Date.now() }; Store.save(); return; }
    if (b.dataset.ch) { cur = +b.dataset.ch; ctx.rerender(); window.scrollTo(0, 0); }
    if ("done" in b.dataset) {
      const s = Store.s.chapters[cur] || (Store.s.chapters[cur] = {});
      s.done = !s.done; s.doneAt = Date.now();
      if (s.done) Review.schedule(`ch:${cur}`, `Ch ${cur} ${c.t}`); else Store.save();
      ctx.rerender();
    }
    if ("cards" in b.dataset) ctx.go("cards", { deck: String(cur) });
    if ("quiz" in b.dataset) ctx.go("quiz", { src: String(cur) });
    if ("next" in b.dataset) { cur = CH[CH.indexOf(c) + 1].n; ctx.rerender(); window.scrollTo(0, 0); }
  });
  el.addEventListener("change", e => { if (e.target.matches("[data-lab]")) { const s = Store.s.chapters[cur] || (Store.s.chapters[cur] = {}); s.lab = e.target.checked; s.labAt = Date.now(); if (s.lab) Store.markActiveDay(); Store.save(); } });
}
