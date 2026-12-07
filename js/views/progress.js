// Progress: how ready you are (overall and by exam domain), practice exam results, time and streak, your study plan
// (its settings and every step) and the chapter map with mastery. Change plan settings re-opens the four set-up questions.
import { DOM, COMP, CH, ROOM, PAPER_LIST, isCoreChapter, label, examName } from "../room.js";
import { Store } from "../store.js";
import { Review } from "../review.js";
import { planProgress } from "../learnwith.js";
import { domMastery, chMastery, readiness } from "../mastery.js";
import { LEVELS, OBJECTIVES_FOR, MODES } from "../components/onboarding.js";
import { pageHead, itemRow, levelName } from "../components/page.js";
import { esc, pct, mins, plural } from "../util.js";

const day = ts => new Date(ts).toLocaleDateString(undefined, { day: "numeric", month: "short" });

export function renderProgress(el, ctx) {
  const p = Store.s.profile, plan = ctx.plan(), pr = planProgress(plan), due = Review.due().length;
  const papers = PAPER_LIST.map(pm => { const s = Store.s.mocks.filter(m => m.paper === pm.id); return { pm, n: s.length, best: s.length ? Math.max(...s.map(m => m.score)) : null, last: s[s.length - 1] || null }; });
  const objectives = OBJECTIVES_FOR();
  el.innerHTML = `${pageHead({ title: "Progress", eyebrow: ROOM.title, lead: `How ready you are for ${examName()}, your results so far, and the plan behind your next steps.`, actions: `<button data-plan>Change plan settings</button>` })}
  <dl class="stats" aria-label="Summary">
   <div><dt>Readiness</dt><dd>${pct(readiness())}</dd></div><div><dt>Plan steps done</dt><dd>${pr.done} of ${pr.total}</dd></div>
   <div><dt>Streak</dt><dd>${plural(Store.streakNow(), "day")}</dd></div><div><dt>This week</dt><dd>${mins(Store.timeWeek())}</dd></div>
   <div><dt>Reviews due</dt><dd>${due}</dd></div></dl>
  <p class="small mut">Readiness is exam-weighted: each domain's mastery counts by its share of the exam. Best streak ${plural(Store.streakBest(), "day")} · today ${mins(Store.timeToday())} · all time ${mins(Store.timeTotal())}.</p>

  <section class="panel" aria-labelledby="h-dom"><h2 id="h-dom">Readiness by exam domain</h2>
   <p class="mut small">Mastery is half flashcards you know and half quiz questions you last answered correctly. Domains are listed by their share of the exam.</p>
   ${Object.entries(DOM).sort((a, b) => b[1][1] - a[1][1]).map(([k, [n, w]]) => { const m = domMastery(k); return `<div class="dom"><div class="h"><span>${esc(n)} <span class="mut small">· ${w}% of the exam</span></span><span>${pct(m)} mastered</span></div>
    <div class="bar thin" role="img" aria-label="${esc(n)}: ${pct(m)} mastered"><i style="width:${m * 100}%"></i></div>
    ${COMP[k]?.length ? `<details><summary class="small mut">What's tested</summary><ul class="small">${COMP[k].map(c => `<li>${esc(c)}</li>`).join("")}</ul></details>` : ""}</div>`; }).join("")}</section>

  <section class="panel" aria-labelledby="h-ex"><h2 id="h-ex">${esc(label("papers", "Practice exams"))}: your results</h2>
   ${!PAPER_LIST.length ? `<p class="mut">This room has no practice exams.</p>` : papers.some(x => x.n) ? `<div class="scroll"><table><thead><tr><th>Paper</th><th class="num">Best</th><th class="num">Last</th><th class="num">Attempts</th><th>Pass mark</th></tr></thead><tbody>
    ${papers.map(({ pm, n, best, last }) => `<tr><td>${esc(pm.title)}</td><td class="num">${best == null ? "–" : Math.round(best) + "%"}</td><td class="num">${last ? `${Math.round(last.score)}% <span class="mut small">${day(last.at)}</span>` : "–"}</td><td class="num">${n}</td><td>${pm.passPct}%</td></tr>`).join("")}</tbody></table></div>`
     : `<p class="mut">No practice exams sat yet.</p>`}
   ${PAPER_LIST.length ? `<a class="btn" href="#mock">Go to ${esc(label("papers", "Practice exams"))}</a>` : ""}</section>

  <section class="panel" aria-labelledby="h-plan"><h2 id="h-plan">Your study plan</h2>
   <dl class="dl"><dt>Level</dt><dd>${esc(LEVELS.find(l => l[0] === p.level)?.[1] || levelName(p.level))}</dd>
    <dt>Goals</dt><dd>${p.objectives.map(o => esc((objectives.find(x => x[0] === o) || [, o])[1])).join(", ")}</dd>
    <dt>Session length</dt><dd>${p.sessionMin} min</dd><dt>When you open the room</dt><dd>${esc((MODES.find(m => m[0] === p.mode) || [, "Mixed"])[1])}</dd></dl>
   <div class="row"><button class="pri" data-plan>Change plan settings</button><span class="mut small">${pr.done} of ${plural(pr.total, "step")} done</span></div>
   <details class="mt"><summary><b>Every step in order</b></summary><ol class="items">${plan.map(itemRow).join("")}</ol></details></section>

  <section class="panel" aria-labelledby="h-ch"><h2 id="h-ch">Chapters</h2>
   <div class="scroll"><table><thead><tr><th>Ch</th><th>${esc(ROOM.course?.name ? "Chapter (" + ROOM.course.name + ")" : "Chapter")}</th><th>Domains</th><th class="num">Mastery</th></tr></thead><tbody>
   ${CH.map(c => `<tr><td>${c.n}</td><td><a href="#learn/${c.n}">${esc(c.t)}</a>${Store.s.chapters[c.n]?.done ? ` <span class="tag on">Done</span>` : ""}</td><td>${c.d.filter(d => DOM[d]).map(d => `<span class="tag">${esc(DOM[d][0].split(",")[0].split(" &")[0])}</span>`).join(" ") || '<span class="mut">Setup</span>'}</td><td class="num">${isCoreChapter(c.n) && c.d.length ? pct(chMastery(c.n)) : "–"}</td></tr>`).join("")}</tbody></table></div></section>`;
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-plan],[data-go]"); if (!b) return;
    if ("plan" in b.dataset) ctx.onboard({ stay: true });
    if (b.dataset.go) ctx.open(b.dataset.go);
  });
}
