// Today: start here / continue, today's timeboxed session, readiness, hot topics, chapter map.
import { DOM, COMP, CH, ROOM, isCoreChapter } from "../room.js";
import { Store } from "../store.js";
import { Review } from "../review.js";
import { nextItems, sessionPlan, planProgress, isDone } from "../learnwith.js";
import { domMastery, chMastery, readiness } from "../mastery.js";
import { esc, pct, mins } from "../util.js";
import { mountPath } from "./path.js";

const KIND = { lesson: "Read", audio: "Listen", cards: "Recall", quiz: "Quiz", lab: "Lab", mock: "Mock", diag: "Diagnostic", review: "Review", cheats: "Drill" };
export const itemRow = (it, i) => `<li class="item ${isDone(it) ? "done" : ""}"><span class="k k-${it.kind}">${KIND[it.kind] || it.kind}</span>
  <span class="it"><b>${esc(it.title)}</b><small class="mut">${esc(it.why || "")} · ~${it.minutes} min</small></span>
  <button class="${i === 0 ? "pri" : ""}" data-go="${esc(it.id)}">${isDone(it) ? "Again" : i === 0 ? "Start" : "Open"}</button></li>`;

export function renderToday(el, ctx) {
  const p = Store.s.profile, plan = ctx.plan(), mode = ctx.mode();
  const next = nextItems(plan, { mode, n: 5 }), sess = sessionPlan(plan, p.sessionMin, { mode });
  const prog = planProgress(plan), due = Review.due().length, fresh = prog.done === 0 && !Object.keys(Store.s.audio).length;
  const hero = next[0];
  el.innerHTML = `
  <div class="nofocus" data-path></div>
  <section class="hero" aria-labelledby="h-start">
   <div><p class="eyebrow">${fresh ? "Start here" : "Recommended next"} · ${esc(levelName(p.level))} path</p>
    <h2 id="h-start">${hero ? esc(hero.title) : "Plan complete. Keep reviewing."}</h2>
    <p class="mut">${hero ? esc(hero.why) + " · about " + hero.minutes + " min" : "Sit a mock paper again or work through due reviews."}</p>
    ${hero ? `<div class="row"><button class="pri lg" data-go="${esc(hero.id)}">Start</button><button data-focus>Start in Focus mode</button></div>` : ""}</div>
   <div class="stat nofocus"><span class="big">${pct(readiness())}</span><span class="mut">exam-weighted readiness</span>
    <div class="bar" aria-label="Plan progress ${prog.done} of ${prog.total}"><i style="width:${prog.ratio * 100}%"></i></div><span class="small mut">${prog.done} of ${prog.total} plan steps done</span></div>
  </section>
  <div class="grid2">
   <section class="panel" aria-labelledby="h-sess"><h3 id="h-sess">Today's ${p.sessionMin}-minute session</h3>
    <p class="mut small">${mode === "review" ? "Review mode: only items due for spaced review." : mode === "practice" ? "Practice mode: flashcards, quizzes, labs and mocks only." : "Picked from your plan, due reviews first."} About ${sess.minutes} min.</p>
    ${sess.items.length ? `<ol class="items">${sess.items.map(itemRow).join("")}</ol>` : `<p class="empty">Nothing due right now. Switch to Mixed mode or come back tomorrow.</p>`}
    <div class="row"><button data-timer="${p.sessionMin}">Set the timer for ${p.sessionMin} min</button>${due ? `<a href="#review">${due} review${due > 1 ? "s" : ""} due →</a>` : ""}</div></section>
   <section class="panel nofocus" aria-labelledby="h-ready"><h3 id="h-ready">Readiness by domain</h3>
    ${Object.entries(DOM).map(([k, [n, w]]) => { const m = domMastery(k); return `<div class="dom"><div class="h"><span>${esc(n)}</span><span class="mut">${w}%</span></div>
     <div class="bar" style="width:${Math.max(w / Math.max(...Object.values(DOM).map(x => x[1])) * 100, 36)}%" role="img" aria-label="${esc(n)}: ${pct(m)} mastered"><i style="width:${m * 100}%"></i><span>${pct(m)}</span></div>
     <details><summary class="small mut">What's tested</summary><ul class="small">${COMP[k].map(c => `<li>${esc(c)}</li>`).join("")}</ul></details></div>`; }).join("")}</section>
  </div>
  <details class="panel nofocus"><summary><b>Your full plan</b> <span class="mut small">(${prog.total} steps, built from your onboarding choices)</span></summary><ol class="items">${plan.map(itemRow).join("")}</ol></details>
  <div class="nofocus">${ROOM.hotTopics?.items?.length ? `<h3 class="mt">${esc(ROOM.hotTopics.title || "Emphasised topics")}</h3>
  ${ROOM.hotTopics.note ? `<p class="mut small">${esc(ROOM.hotTopics.note)}</p>` : ""}
  <div class="scroll"><table><thead><tr><th>Topic</th><th>Be able to</th><th>Signal</th><th>Ch</th></tr></thead><tbody>
   ${ROOM.hotTopics.items.map(r => `<tr><td>${esc(r.topic)}</td><td>${esc(r.ableTo || "")}</td><td>${esc(r.signal || "")}</td><td>${esc(r.chapters || "")}</td></tr>`).join("")}</tbody></table></div>` : ""}
  <h3 class="mt">Chapters → exam domains</h3>
  <div class="scroll"><table><thead><tr><th>Ch</th><th>${esc(ROOM.course?.name ? "Chapter (" + ROOM.course.name + ")" : "Chapter")}</th><th>Domains</th><th class="num">Mastery</th></tr></thead><tbody>
   ${CH.map(c => `<tr><td>${c.n}</td><td><a href="#learn" data-ch="${c.n}">${esc(c.t)}</a>${Store.s.chapters[c.n]?.done ? " ✓" : ""}</td><td>${c.d.filter(d => DOM[d]).map(d => `<span class="tag">${esc(DOM[d][0].split(",")[0].split(" &")[0])}</span>`).join(" ") || '<span class="mut">setup</span>'}</td><td class="num">${isCoreChapter(c.n) && c.d.length ? pct(chMastery(c.n)) : "–"}</td></tr>`).join("")}</tbody></table></div></div>`;
  // The person's path across rooms (exams, steps, course status); a fault there must never break Today.
  try { mountPath(el.querySelector("[data-path]"), ctx); } catch (e) { console.warn("Path panel", e); }
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-go],[data-ch],[data-focus],[data-timer]"); if (!b) return;
    if (b.dataset.go) { e.preventDefault(); ctx.open(b.dataset.go); }
    if (b.dataset.ch) { e.preventDefault(); ctx.go("learn", { ch: +b.dataset.ch }); }
    if (b.dataset.focus) { ctx.setMode("focus"); ctx.open(hero.id); }
    if (b.dataset.timer) ctx.timerPreset(+b.dataset.timer);
  });
}
export const levelName = l => ({ new: "New", experienced: "Experienced", expert: "Expert" }[l] || "New");
export { mins };
