// Study plan set-up (the "learnwith" selector): level, goals, session length and how you like to study.
// Opened from a new room's welcome page and from Progress (Change plan settings).
import { Store } from "../store.js";
import { esc } from "../util.js";
import { examName, label, PAPER_LIST, ROOM } from "../room.js";

export const LEVELS = [
  ["new", "New to this subject", "Course order, every lesson and audio, practice exams at the end"],
  ["experienced", "Experienced", "Start with a diagnostic, then your biggest exam-weighted gaps"],
  ["expert", "Expert", "Sit a practice exam cold, then drills and only the gaps"],
];
export const OBJECTIVES_FOR = () => [
  ["pass", `Pass ${examName()}`, `Exam-weighted order, emphasised topics${PAPER_LIST.length ? ", timed practice exams" : ""}`],
  ["fundamentals", "Learn fundamentals A–Z", "Every chapter in course order with lessons"],
  ["labs", "Practise hands-on", `${label("lab", "Labs")} per chapter${PAPER_LIST.length ? ", an early practice exam" : ""}`],
  ["weak", "Review weak topics", "Weakest chapters and due reviews first"],
];
export const OBJECTIVES = OBJECTIVES_FOR();
export const SESSIONS = [15, 25, 45, 90];
// Stored as profile.mode. Practice and Review set what Today's session shows; Focus hides the menus.
export const MODES = [["mixed", "Mixed", "Everything, in plan order"], ["focus", "Focus", "Menus hidden, one thing at a time"], ["practice", "Practice first", "Flashcards, quizzes, labs and exams"], ["review", "Reviews first", "Only what's due for review"]];

export function openOnboarding(onDone, { onSignIn } = {}) {
  const dlg = document.getElementById("onboard");
  const editing = !!Store.s.profile;
  const p = Store.s.profile || { level: "new", objectives: ["pass"], sessionMin: 25, mode: "mixed" };
  dlg.innerHTML = `<form method="dialog" class="ob" aria-labelledby="obh">
   <h2 id="obh">${editing ? "Change your study plan" : "Set up your study plan"}</h2>
   <p class="mut">${esc(ROOM?.title || "This room")}: four quick choices. You can change them any time on Progress.</p>
   ${onSignIn && !editing ? `<p class="syncin">Already studying on another device? <button type="button" data-syncin>Sign in to sync</button></p>` : ""}
   <fieldset><legend>1. Where are you starting?</legend>${LEVELS.map(([v, t, d]) => `<label class="opt"><input type="radio" name="level" value="${v}" ${p.level === v ? "checked" : ""} required><span><b>${t}</b><small>${d}</small></span></label>`).join("")}</fieldset>
   <fieldset><legend>2. What do you want? (pick any)</legend>${OBJECTIVES_FOR().map(([v, t, d]) => `<label class="opt"><input type="checkbox" name="obj" value="${v}" ${p.objectives.includes(v) ? "checked" : ""}><span><b>${t}</b><small>${d}</small></span></label>`).join("")}</fieldset>
   <fieldset><legend>3. Usual session length</legend><div class="chips">${SESSIONS.map(m => `<label class="chip"><input type="radio" name="sess" value="${m}" ${p.sessionMin === m ? "checked" : ""}> ${m} min</label>`).join("")}</div></fieldset>
   <fieldset><legend>4. When you open this room</legend>${MODES.map(([v, t, d]) => `<label class="opt"><input type="radio" name="mode" value="${v}" ${p.mode === v ? "checked" : ""}><span><b>${t}</b><small>${d}</small></span></label>`).join("")}</fieldset>
   <p class="err" id="oberr" role="alert"></p>
   <div class="row end"><button type="button" value="cancel" data-cancel>${editing ? "Cancel" : "Not now"}</button><button class="pri" value="ok">${editing ? "Save my plan" : "Build my plan"}</button></div></form>`;
  const f = dlg.querySelector("form");
  f.addEventListener("submit", e => {
    const fd = new FormData(f), obj = fd.getAll("obj");
    if (!obj.length) { e.preventDefault(); f.querySelector("#oberr").textContent = "Pick at least one goal."; return; }
    Store.s.profile = { level: fd.get("level"), objectives: obj, sessionMin: +fd.get("sess"), mode: fd.get("mode") || "mixed", createdAt: Store.s.profile?.createdAt || Date.now(), updatedAt: Date.now() };
    const t = Store.s.timer; if (!t || !t.running) Store.s.timer = null;   // timer picks up the new session length
    Store.save(true); onDone?.();
  });
  dlg.querySelector("[data-cancel]")?.addEventListener("click", () => dlg.close());
  dlg.querySelector("[data-syncin]")?.addEventListener("click", () => onSignIn());
  try { dlg.showModal(); } catch (e) { dlg.setAttribute("open", ""); }
  dlg.querySelector("input:checked, input")?.focus();
}
