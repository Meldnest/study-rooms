// Today: what to do now. Your path across rooms (a summary that expands), the room's next step with anything to pick up
// again, and today's timeboxed session with a filter (everything, practice only, reviews only).
// How you are doing lives on Progress; reference material on Resources.
import { CH, CARDS, QS, PAPER_LIST, ROOM } from "../room.js";
import { Store, Prefs } from "../store.js";
import { Review } from "../review.js";
import { nextItems, sessionPlan, planProgress } from "../learnwith.js";
import { readiness, overallMastery } from "../mastery.js";
import { examLensOn } from "../lens.js";
import { esc, pct, mins, plural } from "../util.js";
import { pageHead, itemRow, levelName } from "../components/page.js";
import { mountPath } from "./path.js";

const FILTER_TEXT = { mixed: "Picked from your plan, due reviews first.", practice: "Practice only: flashcards, quizzes, labs and exams.", review: "Reviews only: what's due for spaced review." };

// Things started and not finished: the chapter you last opened, tracks you stopped part-way through.
function resumeItems() {
  const out = [], ch = Prefs.get().lastCh?.[Store.roomId];
  const c = CH.find(x => x.n === ch);
  if (c && !Store.s.chapters[c.n]?.done) out.push(`<a href="#learn/${c.n}">Chapter ${c.n}: ${esc(c.t)}</a>`);
  const tracks = Object.entries(Store.s.audio).filter(([, s]) => s && !s.done && s.pos > 5).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
  for (const [id] of tracks.slice(0, 1)) { const a = (ROOM.audio || []).find(x => x.id === id); if (a) out.push(`<button class="linkbtn" data-track="${esc(id)}">${esc(a.title)} (audio)</button>`); }
  return out;
}

export function renderToday(el, ctx) {
  const p = Store.s.profile, plan = ctx.plan(), filter = ctx.filter();
  const next = nextItems(plan, { mode: filter, n: 5 }), sess = sessionPlan(plan, p.sessionMin, { mode: filter });
  const prog = planProgress(plan), due = Review.due().length, fresh = prog.done === 0 && !Object.keys(Store.s.audio).length;
  const hero = next[0], resume = resumeItems(), streak = Store.streakNow();
  el.innerHTML = `${pageHead({ title: "Today", eyebrow: ROOM.title, lead: "Your next step, today's session and the time left to your exams." })}
  <div class="nofocus" data-path></div>
  <section class="hero" aria-labelledby="h-next">
   <div><p class="eyebrow">${fresh ? "Start here" : "Your next step"} · ${esc(levelName(p.level))} plan</p>
    <h2 id="h-next">${hero ? esc(hero.title) : filter === "review" ? "No reviews due" : "Plan complete. Keep reviewing."}</h2>
    <p class="mut">${hero ? esc(hero.why) + " · about " + hero.minutes + " min" : filter === "review" ? "Nothing is due for spaced review right now." : "Sit a practice exam again or work through due reviews."}</p>
    ${hero ? `<div class="row"><button class="pri lg" data-go="${esc(hero.id)}">Start</button><button data-startfocus>Start in Focus mode</button></div>` : filter !== "mixed" ? `<div class="row"><button data-filter="mixed">Show everything</button></div>` : ""}
    ${resume.length ? `<p class="small resume">Pick up where you left off: ${resume.join(" · ")}</p>` : ""}</div>
   <dl class="stats nofocus" aria-label="This room at a glance">
    <div><dt>${examLensOn() ? "Readiness" : "Mastery"}</dt><dd>${pct(examLensOn() ? readiness() : overallMastery())}</dd></div><div><dt>Plan</dt><dd>${prog.done}/${prog.total}</dd></div>
    <div><dt>Streak</dt><dd>${plural(streak, "day")}</dd></div><div><dt>Today</dt><dd>${mins(Store.timeToday())}</dd></div></dl>
  </section>
  <section class="panel" aria-labelledby="h-sess">
   <div class="sesshead"><h2 id="h-sess">Today's ${p.sessionMin}-minute session</h2>
    <fieldset class="segc"><legend class="sr">Show in today's session</legend>${[["mixed", "Everything"], ["practice", "Practice only"], ["review", "Reviews only"]].map(([v, t]) => `<label><input type="radio" name="sfilter" value="${v}"${v === filter ? " checked" : ""}><span>${t}</span></label>`).join("")}</fieldset></div>
   <p class="mut small">${FILTER_TEXT[filter]} About ${sess.minutes} min.</p>
   ${sess.items.length ? `<ol class="items">${sess.items.map(itemRow).join("")}</ol>` : `<p class="empty">${filter === "review" ? "Nothing is due for review. Choose Everything to keep going with your plan." : "Nothing left in this view. Choose Everything, or come back tomorrow for reviews."}</p>`}
   <div class="row"><button data-timer="${p.sessionMin}">Set the timer for ${p.sessionMin} min</button>${due ? `<a href="#review">${plural(due, "review")} due</a>` : ""}<a href="#progress">Your whole plan and progress</a></div></section>`;
  // The person's path across rooms (exams, steps, course status); a fault there must never break Today.
  try { mountPath(el.querySelector("[data-path]"), ctx); } catch (e) { console.warn("Path panel", e); }
  el.addEventListener("click", e => {
    // Only this page's own controls: <body> carries state attributes of its own (data-room, data-focus).
    const b = e.target.closest("[data-go],[data-startfocus],[data-timer],[data-track],[data-filter]"); if (!b || !el.contains(b)) return;
    if (b.dataset.go) { e.preventDefault(); ctx.open(b.dataset.go); }
    if ("startfocus" in b.dataset && hero) { ctx.setFocus(true); ctx.open(hero.id); }
    if (b.dataset.timer) ctx.timerPreset(+b.dataset.timer);
    if (b.dataset.track) ctx.go("listen", { track: b.dataset.track });
    if (b.dataset.filter) ctx.setFilter(b.dataset.filter);
  });
  el.addEventListener("change", e => { if (e.target.name === "sfilter") ctx.setFilter(e.target.value); });
}

// A room you haven't set up yet: what's inside, then set up a plan (four questions) or start with the standard one.
export function renderWelcome(el, ctx) {
  const n = [[CH.length, "chapter"], [CARDS.length, "flashcard"], [QS.length, "quiz question"], [PAPER_LIST.length, "practice exam"], [(ROOM.audio || []).length, "audio track"]].filter(([k]) => k);
  el.innerHTML = `${pageHead({ title: `Welcome to ${ROOM.title}`, eyebrow: "New room", lead: ROOM.subtitle || "" })}
   <section class="panel" aria-labelledby="h-inside"><h2 id="h-inside">What's inside</h2>
    <ul class="contents">${n.map(([k, t]) => `<li><b>${k}</b><span class="mut small">${plural(k, t).replace(/^\d+ /, "")}</span></li>`).join("")}</ul>
    <h2>Set up your study plan</h2>
    <p>Answer four quick questions (your level, your goals, session length, how you like to study) and the room orders lessons, audio, flashcards, quizzes, labs and practice exams for you. You can change your answers any time on Progress.</p>
    <div class="row"><button class="pri lg" data-setup>Set up my plan</button><button data-quick>Use the standard plan</button><a href="#rooms">Back to all rooms</a></div></section>`;
  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if ("setup" in b.dataset) ctx.onboard();
    if ("quick" in b.dataset) ctx.quickStart();
  });
}
export { mins };
