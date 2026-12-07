// Learn: one chapter at a time (#learn/<n>): summary, key points, examples, related audio and links, the lab,
// then the chapter's flashcards and quiz and the way on to the next chapter. The chapter list sits beside it.
import { CH, CARDS, QS, DOM, LAB_CH, label } from "../room.js";
import { speakButton, bindSpeak, chapterText } from "../components/speech.js";
import { Store, Prefs } from "../store.js";
import { Review } from "../review.js";
import { trackHTML, bindPlayers } from "../components/audio-player.js";
import { allResources } from "../components/resource-list.js";
import { pageHead } from "../components/page.js";
import { chMastery } from "../mastery.js";
import { esc, md, pct, copyText, announce } from "../util.js";

const lastCh = () => Prefs.get().lastCh?.[Store.roomId];
const remember = n => { const all = Prefs.get().lastCh || {}; if (all[Store.roomId] !== n) Prefs.set({ lastCh: { ...all, [Store.roomId]: n } }); };

export function renderLearn(el, ctx, params = {}) {
  let cur = [params.ch, lastCh()].find(n => CH.some(x => x.n === n));
  if (cur == null) cur = (CH.find(x => x.n !== 1 && x.d.length) || CH[0]).n;
  remember(cur);
  const i = CH.findIndex(x => x.n === cur), c = CH[i], st = Store.s.chapters[cur] || {}, prev = CH[i - 1], next = CH[i + 1];
  const audio = ctx.catalog.audio.filter(a => a.kind === "lesson" && a.chapters.includes(cur));
  const res = allResources(ctx.catalog).filter(r => r.type !== "notes" && r.chapters?.includes(cur)).slice(0, 4);
  const nCards = CARDS.filter(k => k[0] === c.n).length, nQs = QS.filter(q => q[0] === c.n).length;
  const domains = c.d.filter(d => DOM[d]).map(d => esc(DOM[d][0]) + " (" + DOM[d][1] + "% of the exam)").join(" · ") || "Setup";
  ctx.title(`${c.t} · Learn`);
  el.innerHTML = `${pageHead({ title: c.t, eyebrow: `Learn · Chapter ${c.n} of ${CH.length}`, leadHtml: `${domains}${c.d.length ? ` · mastery ${pct(chMastery(c.n))}` : ""}${st.done ? ` · <span class="tag on">Done</span>` : ""}` })}
  <div class="tocsel"><label class="sr" for="tocsel">Go to chapter</label><select id="tocsel" data-tocsel>${CH.map(x => `<option value="${x.n}"${x.n === cur ? " selected" : ""}>${x.n}. ${esc(x.t)}${Store.s.chapters[x.n]?.done ? " ✓" : ""}</option>`).join("")}</select></div>
  <div class="learn"><nav class="toc" aria-label="Chapters"><ol>${CH.map(x => `<li><a href="#learn/${x.n}"${x.n === cur ? ' aria-current="page"' : ""}><span>${x.n}. ${esc(x.t)}</span>${Store.s.chapters[x.n]?.done ? '<em aria-label="done">✓</em>' : ""}</a></li>`).join("")}</ol></nav>
  <article class="lesson" aria-label="Chapter ${c.n}">
   ${speakButton(c)}<p>${md(c.s)}</p>
   <h2>Key points for the exam</h2><ul>${c.p.map(x => `<li>${md(x)}</li>`).join("")}</ul>
   ${c.c.length ? `<h2>${esc(label("examples", "Examples"))}</h2>` : ""}${c.c.map(x => `<pre><button class="copy" aria-label="Copy command">Copy</button><code>${esc(x)}</code></pre>`).join("")}
   ${audio.length ? `<h2>Listen</h2>${audio.map(a => trackHTML(a, { compact: true })).join("")}` : ""}
   ${res.length ? `<h2>Go deeper</h2><ul>${res.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener" data-open="${esc(r.id)}">${esc(r.title)}</a> <span class="mut small">${esc(r.provider)}</span></li>`).join("")}</ul>` : ""}
   ${LAB_CH.includes(c.n) ? `<label class="inl lab"><input type="checkbox" data-lab ${st.lab ? "checked" : ""}> I've done the ${esc(label("lab", "lab"))} for this chapter</label>` : ""}
   <div class="chapnav">
    <h2 class="sr">Practise and move on</h2>
    <div class="row">${st.done ? `<span class="tag on">Chapter complete</span><button class="linkbtn" data-done>Mark as not complete</button>` : `<button class="pri" data-done>Mark chapter complete</button>`}
     ${nCards ? `<button data-cards>Flashcards (${nCards})</button>` : ""}${nQs ? `<button data-quiz>Quiz (${nQs})</button>` : ""}</div>
    <div class="row between mt">${prev ? `<a class="btn" href="#learn/${prev.n}" aria-label="Previous chapter: ${esc(prev.t)}">← ${prev.n}. ${esc(prev.t)}</a>` : "<span></span>"}
     ${next ? `<a class="btn${st.done ? " pri" : ""}" href="#learn/${next.n}" aria-label="Next chapter: ${esc(next.t)}">${next.n}. ${esc(next.t)} →</a>` : `<a class="btn" href="#today">Back to Today</a>`}</div></div>
  </article></div>`;
  bindPlayers(el, ctx.catalog.audio); bindSpeak(el, n => chapterText(CH.find(x => x.n === n)));
  el.addEventListener("click", e => {
    const b = e.target.closest("button,a[data-open]"); if (!b) return;
    if (b.classList.contains("copy")) return copyText(b, b.parentElement.querySelector("code").textContent);
    if (b.dataset.open) { Store.s.resources[b.dataset.open] = { openedAt: Date.now() }; Store.save(); return; }
    if ("done" in b.dataset) {
      const s = Store.s.chapters[cur] || (Store.s.chapters[cur] = {});
      s.done = !s.done; s.doneAt = Date.now();
      if (s.done) Review.schedule(`ch:${cur}`, `Ch ${cur} ${c.t}`); else Store.save();
      ctx.rerender();
      announce(s.done ? `Chapter ${cur} marked complete. It comes back for review tomorrow.` : `Chapter ${cur} marked as not complete.`);
      (s.done && document.querySelector("#view .chapnav .btn.pri") || document.querySelector("#view .chapnav [data-done]"))?.focus();
    }
    if ("cards" in b.dataset) ctx.go("cards", { deck: String(cur) });
    if ("quiz" in b.dataset) ctx.go("quiz", { src: String(cur) });
  });
  el.addEventListener("change", e => {
    if (e.target.matches("[data-lab]")) { const s = Store.s.chapters[cur] || (Store.s.chapters[cur] = {}); s.lab = e.target.checked; s.labAt = Date.now(); if (s.lab) Store.markActiveDay(); Store.save(); }
    if (e.target.matches("[data-tocsel]")) ctx.go("learn", { ch: +e.target.value });
  });
}
