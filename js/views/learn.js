// Learn: one chapter at a time (#learn/<n>). Lifelong rooms (docs/LIFELONG-LEARNING.md) teach from first principles:
// summary, what the chapter builds on, first principles, how it works underneath (with figures), key points,
// predict-then-check experiments, work scenarios, interactive activities, today's operational challenges, an incident
// to work, what's changing, how AI changes the work, where else the idea applies, what it leads to, then audio,
// deeper sources and the lab.
// Rooms without those sections show only what they have. Activities, figures and incidents: docs/ENGAGEMENT.md.
// The chapter's flashcards and quiz and the way on to the next chapter end the page; the chapter list sits beside it.
import { CH, CARDS, QS, DOM, LAB_CH, ROOM, label } from "../room.js";
import { speakButton, bindSpeak, chapterText } from "../components/speech.js";
import { Store, Prefs } from "../store.js";
import { Review } from "../review.js";
import { trackHTML, bindPlayers } from "../components/audio-player.js";
import { allResources } from "../components/resource-list.js";
import { pageHead } from "../components/page.js";
import { chMastery } from "../mastery.js";
import { examLensOn } from "../lens.js";
import { loadConcepts, conceptMastery, prerequisitesOf, dependentsOf, whereTaught, MASTERED } from "../concepts.js";
import { gatherRooms, progressFor } from "../conceptdata.js";
import { figuresHTML, activitiesHTML, scenariosHTML, bindEngage } from "../components/engage.js";
import { aiHTML } from "../aisection.js";
import { esc, md, pct, copyText, announce, DAY } from "../util.js";

const lastCh = () => Prefs.get().lastCh?.[Store.roomId];
const remember = n => { const all = Prefs.get().lastCh || {}; if (all[Store.roomId] !== n) Prefs.set({ lastCh: { ...all, [Store.roomId]: n } }); };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = d => { const [y, m] = String(d || "").split("-"); return m ? `${MONTHS[+m - 1]} ${y}` : y || ""; };
const longDate = d => { const x = new Date(d + "T12:00:00"); return isNaN(x) ? d : x.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); };
const sources = xs => xs?.length ? ` <span class="src">Source${xs.length > 1 ? "s" : ""}: ${xs.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join(", ")}</span>` : "";
const codeBlock = (x, what = "command") => `<pre><button class="copy" aria-label="Copy ${what}">Copy</button><code>${esc(x)}</code></pre>`;
const section = (title, body, cls = "") => body ? `<section class="lsec${cls ? " " + cls : ""}"><h2>${esc(title)}</h2>${body}</section>` : "";
const mclass = m => m >= MASTERED ? "m-done" : m > 0 ? "m-some" : "m-none";

export function renderLearn(el, ctx, params = {}) {
  let cur = [params.ch, lastCh()].find(n => CH.some(x => x.n === n));
  if (cur == null) cur = (CH.find(x => x.n !== 1 && x.d.length) || CH[0]).n;
  remember(cur);
  const i = CH.findIndex(x => x.n === cur), c = CH[i], L = c.L, st = Store.s.chapters[cur] || {}, prev = CH[i - 1], next = CH[i + 1], lens = examLensOn();
  const audio = ctx.catalog.audio.filter(a => a.kind === "lesson" && a.chapters.includes(cur));
  const res = allResources(ctx.catalog).filter(r => r.type !== "notes" && r.chapters?.includes(cur)).slice(0, 4);
  const nCards = CARDS.filter(k => k[0] === c.n).length, nQs = QS.filter(q => q[0] === c.n).length;
  const doms = c.d.filter(d => DOM[d]);
  const area = lens ? doms.map(d => esc(DOM[d][0]) + " (" + DOM[d][1] + "% of the exam)").join(" · ") : doms.map(d => esc(DOM[d][0])).join(" · ");
  const asOf = ROOM.currentAsOf, stale = asOf && Date.now() - new Date(asOf + "T12:00:00") > 365 * DAY;
  ctx.title(`${c.t} · Learn`);

  const practice = L.practice.map(x => `<div class="try"><h3>${esc(x.title)}</h3>${x.predict ? `<p><b>Predict first:</b> ${md(x.predict)}</p>` : ""}${x.steps ? codeBlock(x.steps, "steps") : ""}
    ${x.explain ? `<details><summary>What you should see, and why</summary><p>${md(x.explain)}</p></details>` : ""}</div>`).join("");
  const challenges = L.challenges.map(x => `<div class="chal"><h3>${esc(x.title)}</h3><p>${md(x.body)}${sources(x.sources)}</p></div>`).join("");
  const devs = L.developments.length ? `${asOf ? `<p class="mut small">Checked ${esc(longDate(asOf))}.${stale ? " Some of this may have changed since: check the sources." : ""}</p>` : ""}
    <ul class="devs">${[...L.developments].sort((a, b) => String(b.date).localeCompare(String(a.date))).map(x => `<li><span class="tag">${esc(monthName(x.date))}</span> <b>${esc(x.title)}</b>. ${md(x.body)}${sources(x.sources)}</li>`).join("")}</ul>` : "";
  const deeper = [...L.deeper.map(d => `<li><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.title)}</a>${d.note ? ` <span class="mut small">${esc(d.note)}</span>` : ""}</li>`),
    ...res.map(r => `<li><a href="${esc(r.url)}" target="_blank" rel="noopener" data-open="${esc(r.id)}">${esc(r.title)}</a> <span class="mut small">${esc(r.provider || "")}</span></li>`)].join("");

  el.innerHTML = `${pageHead({ title: c.t, eyebrow: `Learn · Chapter ${c.n} of ${CH.length}`, leadHtml: `${area || "Setup"}${c.d.length ? ` · mastery ${pct(chMastery(c.n))}` : ""}${st.done ? ` · <span class="tag on">Done</span>` : ""}` })}
  <div class="tocsel"><label class="sr" for="tocsel">Go to chapter</label><select id="tocsel" data-tocsel>${CH.map(x => `<option value="${x.n}"${x.n === cur ? " selected" : ""}>${x.n}. ${esc(x.t)}${Store.s.chapters[x.n]?.done ? " ✓" : ""}</option>`).join("")}</select></div>
  <div class="learn"><nav class="toc" aria-label="Chapters"><ol>${CH.map(x => `<li><a href="#learn/${x.n}"${x.n === cur ? ' aria-current="page"' : ""}><span>${x.n}. ${esc(x.t)}</span>${Store.s.chapters[x.n]?.done ? '<em aria-label="done">✓</em>' : ""}</a></li>`).join("")}</ol></nav>
  <article class="lesson" aria-label="Chapter ${c.n}">
   ${speakButton(c)}<p>${md(c.s)}</p>
   ${c.k.length ? `<div class="clinks" data-builds aria-live="polite"></div>` : ""}
   ${section("First principles", L.principles.length ? `<ol class="principles">${L.principles.map(x => `<li>${md(x)}</li>`).join("")}</ol>` : "")}
   ${section(L.underTheHood.length ? "How it works underneath" : "See how it fits together", L.underTheHood.map(x => `<p>${md(x)}</p>`).join("") + figuresHTML(L.figures))}
   ${c.p.length ? `<h2>${lens ? "Key points for the exam" : "Key points"}</h2><ul>${c.p.map(x => `<li>${md(x)}</li>`).join("")}</ul>` : ""}
   ${section("Try it: predict, then check", practice)}
   ${c.c.length ? `<h2>${esc(label("examples", "Examples"))}</h2>${c.c.map(x => codeBlock(x)).join("")}` : ""}
   ${section("Check your mental model", activitiesHTML(L.activities), "acts")}
   ${section("Operational challenges today", challenges)}
   ${section("Work the incident", scenariosHTML(L.scenarios), "scens")}
   ${section("What's changing", devs)}
   ${section("How AI changes this", aiHTML(L.ai, asOf), "aisec")}
   ${section("Apply it elsewhere", L.transfer.length ? `<ul>${L.transfer.map(x => `<li>${md(x)}</li>`).join("")}</ul>` : "")}
   ${c.k.length ? `<div class="clinks" data-leads aria-live="polite"></div>` : ""}
   ${audio.length ? `<h2>Listen</h2>${audio.map(a => trackHTML(a, { compact: true })).join("")}` : ""}
   ${deeper ? `<h2>Go deeper</h2><ul>${deeper}</ul>` : ""}
   ${LAB_CH.includes(c.n) ? `<label class="inl lab"><input type="checkbox" data-lab ${st.lab ? "checked" : ""}> I've done the ${esc(label("lab", "lab"))} for this chapter</label>` : ""}
   <div class="chapnav">
    <h2 class="sr">Practise and move on</h2>
    <div class="row">${st.done ? `<span class="tag on">Chapter complete</span><button class="linkbtn" data-done>Mark as not complete</button>` : `<button class="pri" data-done>Mark chapter complete</button>`}
     ${nCards ? `<button data-cards>Flashcards (${nCards})</button>` : ""}${nQs ? `<button data-quiz>Quiz (${nQs})</button>` : ""}</div>
    <div class="row between mt">${prev ? `<a class="btn" href="#learn/${prev.n}" aria-label="Previous chapter: ${esc(prev.t)}">← ${prev.n}. ${esc(prev.t)}</a>` : "<span></span>"}
     ${next ? `<a class="btn${st.done ? " pri" : ""}" href="#learn/${next.n}" aria-label="Next chapter: ${esc(next.t)}">${next.n}. ${esc(next.t)} →</a>` : `<a class="btn" href="#today">Back to Today</a>`}</div></div>
  </article></div>`;
  bindPlayers(el, ctx.catalog.audio); bindSpeak(el, n => chapterText(CH.find(x => x.n === n)));
  bindEngage(el, { roomId: ROOM.id, activities: L.activities, scenarios: L.scenarios });
  if (c.k.length) paintConcepts(el, c);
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

// "Builds on" (prerequisites, with mastery from any room) above the principles; "teaches" and "leads to" further down.
// Filled in once the concept map and the other rooms are to hand; the chapter reads fine without them.
async function paintConcepts(el, c) {
  const [reg, rooms] = await Promise.all([loadConcepts(), gatherRooms()]);
  const top = el.querySelector("[data-builds]"), bottom = el.querySelector("[data-leads]");
  if (!top?.isConnected || !reg.concepts.length) return;
  const byId = new Map(reg.concepts.map(x => [x.id, x])), mastery = conceptMastery(rooms, Object.fromEntries(rooms.map(r => [r.id, progressFor(r.id)])));
  const taught = whereTaught(rooms);
  const chip = (id, showM) => { const x = byId.get(id); if (!x) return ""; const m = mastery.get(id)?.m || 0;
    return `<a class="cchip ${showM ? mclass(m) : ""}" href="#concepts/${encodeURIComponent(id)}">${esc(x.title)}${showM ? ` <b>${m ? pct(m) : "new"}</b>` : ""}</a>`; };
  const pre = prerequisitesOf(reg, c.k), leads = dependentsOf(reg, c.k).filter(id => taught.has(id) || byId.get(id)), own = c.k.filter(id => byId.has(id));
  const weak = pre.filter(id => (mastery.get(id)?.m || 0) < MASTERED);
  top.innerHTML = pre.length ? `<p class="small"><span class="mut">Builds on:</span> ${pre.map(id => chip(id, true)).join(" ")}</p>${weak.length ? `<p class="small mut">Shaky on ${weak.length === 1 ? "that" : "those"}? Open ${weak.length === 1 ? "it" : "one"} on the concept map to see where each is taught.</p>` : ""}` : "";
  if (bottom) bottom.innerHTML = own.length || leads.length ? `<h2>Where this leads</h2>${own.length ? `<p class="small"><span class="mut">This chapter teaches:</span> ${own.map(id => chip(id, true)).join(" ")}</p>` : ""}${leads.length ? `<p class="small"><span class="mut">Next, these build on it:</span> ${leads.slice(0, 8).map(id => chip(id, false)).join(" ")}</p>` : ""}` : "";
}
