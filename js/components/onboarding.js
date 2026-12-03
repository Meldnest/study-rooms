// Onboarding ("learnwith" selector): level, objectives, session length, preferred mode.
import { Store } from "../store.js";
import { esc } from "../util.js";
import { examName, label, PAPER_LIST, ROOM } from "../room.js";

export const LEVELS = [
  ["new", "New to this subject", "Course order, every lesson and audio, practice papers at the end"],
  ["experienced", "Experienced", "Start with a diagnostic, then your biggest exam-weighted gaps"],
  ["expert", "Expert", "Sit a mock cold, then drills and only the gaps"],
];
export const OBJECTIVES_FOR = () => [
  ["pass", `Pass ${examName()}`, `Exam-weighted order, emphasised topics${PAPER_LIST.length ? ", timed practice papers" : ""}`],
  ["fundamentals", "Learn fundamentals A–Z", "Every chapter in course order with lessons"],
  ["labs", "Practise hands-on", `${label("lab", "Labs")} per chapter${PAPER_LIST.length ? ", an early practice paper" : ""}`],
  ["weak", "Review weak topics", "Weakest chapters and due reviews first"],
];
export const OBJECTIVES = OBJECTIVES_FOR();
export const SESSIONS = [15, 25, 45, 90];
export const MODES = [["mixed", "Mixed"], ["focus", "Focus"], ["practice", "Practice"], ["review", "Review"]];

export function openOnboarding(onDone, { onSignIn } = {}) {
  const dlg = document.getElementById("onboard");
  const p = Store.s.profile || { level: "new", objectives: ["pass"], sessionMin: 25, mode: "mixed" };
  dlg.innerHTML = `<form method="dialog" class="ob" aria-labelledby="obh">
   <h2 id="obh">Set up your ${esc(ROOM?.title || "study")} path</h2>
   <p class="mut">Four quick choices. You can change them any time under Profile.</p>
   ${onSignIn && !Store.s.profile ? `<p class="syncin">Already studying on another device? <button type="button" data-syncin>Sign in to sync</button></p>` : ""}
   <fieldset><legend>1. Where are you starting?</legend>${LEVELS.map(([v, t, d]) => `<label class="opt"><input type="radio" name="level" value="${v}" ${p.level === v ? "checked" : ""} required><span><b>${t}</b><small>${d}</small></span></label>`).join("")}</fieldset>
   <fieldset><legend>2. What do you want? (pick any)</legend>${OBJECTIVES_FOR().map(([v, t, d]) => `<label class="opt"><input type="checkbox" name="obj" value="${v}" ${p.objectives.includes(v) ? "checked" : ""}><span><b>${t}</b><small>${d}</small></span></label>`).join("")}</fieldset>
   <fieldset><legend>3. Usual session length</legend><div class="chips">${SESSIONS.map(m => `<label class="chip"><input type="radio" name="sess" value="${m}" ${p.sessionMin === m ? "checked" : ""}> ${m} min</label>`).join("")}</div></fieldset>
   <fieldset><legend>4. Default study mode</legend><div class="chips">${MODES.map(([v, t]) => `<label class="chip"><input type="radio" name="mode" value="${v}" ${p.mode === v ? "checked" : ""}> ${t}</label>`).join("")}</div></fieldset>
   <p class="err" id="oberr" role="alert"></p>
   <div class="row end">${Store.s.profile ? `<button type="button" value="cancel" data-cancel>Cancel</button>` : ""}<button class="pri" value="ok">Build my plan</button></div></form>`;
  const f = dlg.querySelector("form");
  f.addEventListener("submit", e => {
    const fd = new FormData(f), obj = fd.getAll("obj");
    if (!obj.length) { e.preventDefault(); f.querySelector("#oberr").textContent = "Pick at least one objective."; return; }
    Store.s.profile = { level: fd.get("level"), objectives: obj, sessionMin: +fd.get("sess"), mode: fd.get("mode"), createdAt: Store.s.profile?.createdAt || Date.now(), updatedAt: Date.now() };
    const t = Store.s.timer; if (!t || !t.running) Store.s.timer = null;   // timer picks up the new session length
    Store.save(true); onDone?.();
  });
  dlg.querySelector("[data-cancel]")?.addEventListener("click", () => dlg.close());
  dlg.querySelector("[data-syncin]")?.addEventListener("click", () => onSignIn());
  dlg.addEventListener("cancel", e => { if (!Store.s.profile) e.preventDefault(); }, { once: true });
  try { dlg.showModal(); } catch (e) { dlg.setAttribute("open", ""); }
  dlg.querySelector("input")?.focus();
}
