// Timer: presets (15/25/45/90), custom minutes, optional Pomodoro (25/5 x4, then 15),
// progress ring, survives reloads (state in the store), logs focus time to progress.
import { Store } from "../store.js";
import { clock, esc, announce } from "../util.js";

const PRESETS = [15, 25, 45, 90];
const POMO = { focus: 25 * 60, short: 5 * 60, long: 15 * 60 };
let tickT = null, acc = 0, ctx = null, els = [], n = 0, base = "Study Rooms";
// The page's own title; while the timer runs, the time left goes in front of it (visible in the browser tab).
export function setTitleBase(t) { base = t || "Study Rooms"; const tm = Store.s.timer; document.title = tm?.running ? `${clock(remaining(tm))} · ${base}` : base; }

const T = () => Store.s.timer || (Store.s.timer = { mode: "single", minutes: Store.s.profile?.sessionMin || 25, phase: "focus", cycle: 1, running: false, remaining: (Store.s.profile?.sessionMin || 25) * 60, total: (Store.s.profile?.sessionMin || 25) * 60, sessions: 0 });
const remaining = t => t.running ? Math.max(0, (t.endsAt - Date.now()) / 1000) : t.remaining;

function beep() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach(off => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.18, ctx.currentTime + off); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + off + 0.3); o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + off); o.stop(ctx.currentTime + off + 0.3); });
  } catch (e) {}
}
function setLength(sec) { const t = T(); t.total = sec; t.remaining = sec; t.running = false; delete t.endsAt; }
function phaseEnd() {
  const t = T(); beep();
  if (t.phase === "focus") t.sessions = (t.sessions || 0) + 1;
  if (t.mode !== "pomodoro") { t.running = false; t.remaining = 0; announce("Time is up. Session complete."); document.title = `Done · ${base}`; return; }
  if (t.phase === "focus") { t.phase = t.cycle % 4 === 0 ? "long" : "short"; }
  else { t.phase = "focus"; t.cycle = t.cycle % 4 + 1; }
  t.total = POMO[t.phase]; t.endsAt = Date.now() + t.total * 1000; t.running = true;
  announce(t.phase === "focus" ? `Break over. Focus block ${t.cycle} of 4.` : `Focus block done. ${t.phase === "long" ? "Long" : "Short"} break.`);
}
function tick() {
  const t = T();
  if (t.running) {
    if (t.phase === "focus") { acc++; if (acc >= 15) { Store.addTime(acc); acc = 0; } }
    if (remaining(t) <= 0) { phaseEnd(); Store.save(); }
  }
  paint();
}
export const Timer = {
  isFocusRunning() { const t = T(); return t.running && t.phase === "focus"; },
  start() { const t = T(); if (t.running) return; if (t.remaining <= 0) t.remaining = t.total; t.endsAt = Date.now() + t.remaining * 1000; t.running = true; try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch (e) {} Store.save(); paint(); announce("Timer started"); },
  pause() { const t = T(); if (!t.running) return; t.remaining = remaining(t); t.running = false; delete t.endsAt; if (acc) { Store.addTime(acc); acc = 0; } Store.save(); paint(); document.title = base; announce("Timer paused"); },
  reset() { const t = T(); t.phase = "focus"; t.cycle = 1; setLength(t.mode === "pomodoro" ? POMO.focus : t.minutes * 60); Store.save(); paint(); document.title = base; },
  preset(m) { const t = T(); t.mode = "single"; t.minutes = m; t.phase = "focus"; setLength(m * 60); Store.save(); paint(); },
  pomodoro(on) { const t = T(); t.mode = on ? "pomodoro" : "single"; t.phase = "focus"; t.cycle = 1; setLength(on ? POMO.focus : t.minutes * 60); Store.save(); paint(); },
  skip() { const t = T(); if (t.mode === "pomodoro") { t.endsAt = Date.now(); t.running = true; phaseEnd(); Store.save(); paint(); } },
  init() { if (!tickT) tickT = setInterval(tick, 1000); window.addEventListener("pagehide", () => { if (acc) { Store.addTime(acc); acc = 0; Store.save(true); } }); },
  // Full widget (timer menu, focus bar) or the compact readout inside the header's timer button.
  mount(el, compact = false) {   // idempotent: safe to call again after switching rooms
    if (!el) return;
    els = els.filter(e => e.isConnected);
    if (!el.dataset.mounted) { el.dataset.mounted = "1"; el.dataset.compact = compact ? "1" : ""; el.dataset.tid = String(++n); els.push(el); bind(el); }
    build(el); paint();
  },
};

function build(el) {
  const t = T();
  if (el.dataset.compact) { el.innerHTML = `<span data-r></span>`; return; }
  const id = "tmh-" + el.dataset.tid;
  el.innerHTML = `<div class="timer" role="group" aria-labelledby="${id}">
   <h3 id="${id}">Study timer</h3>
   <div class="ringwrap"><svg viewBox="0 0 120 120" class="ring" aria-hidden="true"><circle cx="60" cy="60" r="52" class="rbg"/><circle cx="60" cy="60" r="52" class="rfg" data-ring/></svg>
   <div class="ringtxt"><span class="big" role="timer" aria-live="off" data-r></span><span class="mut" data-phase></span></div></div>
   <div class="row center"><button class="pri" data-act="toggle" aria-label="Start timer">Start</button><button data-act="reset">Reset</button><button data-act="skip" data-pomo>Skip</button></div>
   <div class="chips" role="group" aria-label="Timer length presets">${PRESETS.map(m => `<button class="chip" data-preset="${m}" aria-pressed="false">${m} min</button>`).join("")}</div>
   <div class="row"><label class="inl">Custom <input type="number" min="1" max="240" value="${esc(t.minutes)}" data-custom aria-label="Custom minutes" style="width:76px"> min</label>
   <label class="inl"><input type="checkbox" data-pomotoggle ${t.mode === "pomodoro" ? "checked" : ""}> Pomodoro 25/5</label></div>
   <p class="mut small" data-sessions></p></div>`;
}
function bind(el) {
  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.act === "toggle") T().running ? Timer.pause() : Timer.start();
    if (b.dataset.act === "reset") Timer.reset();
    if (b.dataset.act === "skip") Timer.skip();
    if (b.dataset.preset) Timer.preset(+b.dataset.preset);
  });
  el.addEventListener("change", e => {
    if (e.target.matches("[data-custom]")) { const m = Math.min(240, Math.max(1, +e.target.value || 25)); Timer.preset(m); }
    if (e.target.matches("[data-pomotoggle]")) Timer.pomodoro(e.target.checked);
  });
}
function paint() {
  const t = T(), r = remaining(t), frac = t.total ? r / t.total : 0;
  for (const el of els) {
    if (!el.isConnected) continue;
    el.querySelectorAll("[data-r]").forEach(x => x.textContent = clock(r));
    const ring = el.querySelector("[data-ring]"); if (ring) { const C = 2 * Math.PI * 52; ring.style.strokeDasharray = C; ring.style.strokeDashoffset = C * (1 - frac); ring.classList.toggle("brk", t.phase !== "focus"); }
    const ph = el.querySelector("[data-phase]"); if (ph) ph.textContent = t.mode === "pomodoro" ? (t.phase === "focus" ? `Focus ${t.cycle}/4` : t.phase === "long" ? "Long break" : "Short break") : (t.running ? "Focus" : r <= 0 ? "Done" : "Ready");
    el.querySelectorAll("[data-act=toggle]").forEach(b => { b.textContent = t.running ? "Pause" : "Start"; b.setAttribute("aria-label", (t.running ? "Pause" : "Start") + " timer"); });
    if (el.dataset.compact) el.closest(".tmini")?.classList.toggle("on", t.running);
    el.querySelectorAll("[data-preset]").forEach(b => b.setAttribute("aria-pressed", String(t.mode === "single" && +b.dataset.preset === t.minutes)));
    el.querySelectorAll("[data-pomo]").forEach(b => b.hidden = t.mode !== "pomodoro");
    const s = el.querySelector("[data-sessions]"); if (s) s.textContent = `${t.sessions || 0} focus block${t.sessions === 1 ? "" : "s"} completed`;
  }
  if (t.running) document.title = `${clock(r)} · ${base}`;
}
