// The interactive parts of a chapter: H5P activities, figures and incident scenarios (docs/ENGAGEMENT.md).
// Activities load the H5P player only when a learner presses Start; every result goes to progress (Store.s.acts),
// which syncs between devices like the rest of a learner's progress.
import { ACTIVITY_TYPES, fallbackHTML } from "../activities.js";
import { figureHTML, bindFigures } from "../figures.js";
import { scenarioHTML, bindScenarios, OUTCOMES } from "../scenarios.js";
import { Store } from "../store.js";
import { esc, md, announce } from "../util.js";

const rec = id => Store.s.acts?.[id];
const resText = r => !r ? "" : r.end ? OUTCOMES[r.end]?.label || "Done" : `Done · ${r.score}/${r.max}`;

export const figuresHTML = figs => figs.map(figureHTML).join("");

export const activitiesHTML = acts => acts.map(a => {
  const r = rec(a.id);
  return `<div class="act" data-act="${esc(a.id)}">
  <div class="act-head"><span class="tag">${esc(ACTIVITY_TYPES[a.type]?.label || "Activity")}</span> <h3>${md(a.title)}</h3> <span class="act-res" data-res>${esc(resText(r))}</span></div>
  <div class="act-stage" data-stage hidden></div><div class="act-fb" data-fb hidden></div>
  <div class="row"><button class="pri" data-act-start>${r ? "Try again" : "Start"}</button><button type="button" class="linkbtn" data-act-text aria-expanded="false">Text version</button></div>
  ${a.explain ? `<details class="act-why" data-why${r ? "" : " hidden"}><summary>Why this matters</summary><p>${md(a.explain)}</p></details>` : ""}</div>`;
}).join("");

export const scenariosHTML = list => list.map(s => scenarioHTML(s, rec(s.id))).join("");

// Adds the behaviour for everything above inside root (a freshly rendered view).
export function bindEngage(root, { roomId, activities = [], scenarios = [] }) {
  bindFigures(root);
  const acts = new Map(activities.map(a => [a.id, a]));
  root.addEventListener("click", async e => {
    const box = e.target.closest(".act"), a = box && acts.get(box.dataset.act); if (!a) return;
    const stage = box.querySelector("[data-stage]"), fb = box.querySelector("[data-fb]");
    const txt = e.target.closest("[data-act-text]");
    if (txt) { const open = fb.hidden || !fb.dataset.text; fb.innerHTML = open ? fallbackHTML(a) : ""; fb.dataset.text = open ? "1" : ""; fb.hidden = !open; txt.setAttribute("aria-expanded", String(open)); return; }
    const btn = e.target.closest("[data-act-start]"); if (!btn || btn.disabled) return;
    btn.disabled = true; btn.textContent = "Loading…";
    try {
      const { playActivity } = await import("../h5p.js");
      stage.hidden = false;
      await playActivity(stage, a, { roomId, onResult: r => record(box, a, r) });
      btn.hidden = true;
      stage.querySelector("iframe")?.focus?.();
    } catch (err) {
      stage.hidden = true; stage.replaceChildren(); fb.hidden = false; fb.dataset.text = "1";
      fb.innerHTML = `<p class="small warnnote">The interactive version didn't load${navigator.onLine === false ? " because you're offline" : ""}. Here is the text version; try again once you're online.</p>${fallbackHTML(a)}`;
      btn.disabled = false; btn.textContent = "Try loading again";
    }
  });
  bindScenarios(root, scenarios, (s, end) => {
    const prev = rec(s.id) || {}, score = OUTCOMES[end].score;
    Store.s.acts[s.id] = { end, score, max: 2, at: Date.now(), best: Math.max(prev.best || 0, score) };
    Store.markActiveDay(); Store.save();
    const res = root.querySelector(`.scen[data-scen="${CSS.escape(s.id)}"] .act-res`);
    if (res) res.textContent = OUTCOMES[end].label; else root.querySelector(`.scen[data-scen="${CSS.escape(s.id)}"] h3`)?.insertAdjacentHTML("afterend", ` <span class="act-res">${esc(OUTCOMES[end].label)}</span>`);
    announce(`${s.title}: ${OUTCOMES[end].label}.`);
  });
}

function record(box, a, { score, max }) {
  const prev = rec(a.id) || {};
  Store.s.acts[a.id] = { score, max, at: Date.now(), best: Math.max(prev.best || 0, score) };
  Store.markActiveDay(); Store.save();
  box.querySelector("[data-res]").textContent = `Done · ${score}/${max}`;
  const why = box.querySelector("[data-why]"); if (why) why.hidden = false;
  announce(`${a.title}: ${score} out of ${max}.`);
}

// For progress pages: { done, total, scenarios: { done, good, total } } across chapters.
export function engageStats(chapters, acts = {}) {
  const A = chapters.flatMap(c => c.L?.activities || []), S = chapters.flatMap(c => c.L?.scenarios || []);
  return { done: A.filter(a => acts[a.id]).length, total: A.length, perfect: A.filter(a => acts[a.id] && acts[a.id].best >= acts[a.id].max).length,
    scenarios: { done: S.filter(s => acts[s.id]).length, good: S.filter(s => acts[s.id]?.best === 2).length, total: S.length } };
}
