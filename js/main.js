// App shell: sign-in gate (invite-only when Firebase is configured), room registry and switching,
// hash routing, the right rail (progress, streak, up next, timer), header and study modes.
import { Store, Prefs } from "./store.js";
import { Review } from "./review.js";
import { loadRoom, ROOM, PAPER_LIST, CHEAT } from "./room.js";
import { Rooms } from "./rooms.js";
import { LLM } from "./llm.js";
import { buildPlan, nextItems, reviewItems, planProgress } from "./learnwith.js";
import { readiness } from "./mastery.js";
import { Timer } from "./components/timer.js";
import { openOnboarding } from "./components/onboarding.js";
import { isAudioPlaying } from "./components/audio-player.js";
import { stopSpeaking } from "./components/speech.js";
import { Sync, syncLabel } from "./sync.js";
import { renderResources } from "./components/resource-list.js";
import { renderToday, itemRow } from "./views/today.js";
import { renderLearn } from "./views/learn.js";
import { renderListen } from "./views/listen.js";
import { renderCards } from "./views/cards.js";
import { renderQuiz } from "./views/quiz.js";
import { renderMock } from "./views/mock.js";
import { renderReview } from "./views/review.js";
import { renderCheats } from "./views/cheats.js";
import { renderProfile } from "./views/profile.js";
import { renderRooms } from "./views/rooms.js";
import { renderStudio } from "./views/studio.js";
import { renderMembers } from "./views/members.js";
import { $, $$, esc, pct, mins } from "./util.js";

// Room views need an open room; global views don't.
const VIEWS = {
  today: ["Today", renderToday], learn: ["Learn", renderLearn], listen: ["Listen", renderListen], cards: ["Flashcards", renderCards],
  quiz: ["Quiz", renderQuiz], mock: ["Practice papers", renderMock], review: ["Review", renderReview],
  resources: ["Resources", (el, ctx, p) => renderResources(el, ctx.catalog, p)], cheats: ["Cheat sheet", renderCheats], profile: ["Profile", renderProfile],
};
const GLOBAL = { rooms: ["Study rooms", renderRooms], studio: ["Room Studio", renderStudio], members: ["Members", renderMembers] };
let catalog = { audio: [], resources: [] }, plan = [], route = "rooms", pending = {}, lastInteract = Date.now(), entered = false;

const ctx = {
  get catalog() { return catalog; },
  plan: () => plan,
  mode: () => document.body.dataset.mode || "mixed",
  go(r, params = {}) { pending = params; if (location.hash === "#" + r) render(); else location.hash = r; },
  open(id) {
    const it = [...plan, ...reviewItems()].find(x => x.id === id); if (!it) return;
    const [k, v] = id.split(":");
    if (k === "lesson" || k === "lab") return ctx.go("learn", { ch: +v });
    if (id === "hot:cards") return ctx.go("cards", { deck: "hot" });
    if (id === "hot:quiz") return ctx.go("quiz", { src: "hot", autostart: true });
    if (k === "cards") return ctx.go("cards", { deck: v });
    if (k === "quiz") return ctx.go("quiz", { src: v, autostart: true });
    if (k === "diag") return ctx.go("quiz", { src: "diag", autostart: true });
    if (k === "audio") return ctx.go("listen", { track: v, autoplay: true });
    if (k === "mock") return ctx.go("mock");
    if (k === "cheats") return ctx.go("cheats");
    if (k === "review") return ctx.go("review");
  },
  rerender: () => render(true),
  refresh() { plan = buildPlan(Store.s.profile, catalog.audio); render(); paintRail(); },
  setMode(m) { document.body.dataset.mode = m; $$("[name=mode]").forEach(r => r.checked = r.value === m); try { sessionStorage.setItem("sr3:mode", m); } catch (e) {} paintRail(); if (m === "review" && route === "today") ctx.go("review"); else render(true); },
  timerPreset(m) { Timer.preset(m); $("#railTimer")?.scrollIntoView({ block: "nearest" }); },
  onboard() { if (ROOM) openOnboarding(() => { ctx.setMode(Store.s.profile.mode); ctx.refresh(); ctx.go("today"); }); },
  openRoom,
  roomsChanged() { paintNav(); if (route === "rooms") render(true); },
};

async function openRoom(id, { stay = false } = {}) {
  let pack;
  try { pack = await Rooms.get(id); } catch (e) { Prefs.set({ lastRoom: null }); return ctx.go("rooms"); }
  activate(pack, id);
  let m = Store.s.profile?.mode || "mixed"; try { m = sessionStorage.getItem("sr3:mode") || m; } catch (e) {}
  document.body.dataset.mode = m; $$("[name=mode]").forEach(r => r.checked = r.value === m);
  plan = buildPlan(Store.s.profile, catalog.audio);
  if (!Store.s.profile) {
    showWelcome();
    openOnboarding(() => { ctx.setMode(Store.s.profile.mode); ctx.refresh(); ctx.go("today"); });
    return;
  }
  paintRail();
  if (stay && VIEWS[location.hash.slice(1)]) render(); else ctx.go("today");
}

// Make a room current: content, progress, sync target, theme, timer, nav.
function activate(pack, id) {
  stopSpeaking();
  if (Store.roomId) Store.save(true);
  loadRoom(pack); Store.load(id); Sync.setRoom(id); Prefs.set({ lastRoom: id });
  catalog = { audio: pack.audio || [], resources: pack.resources || [], exam: pack.exam, generated: pack.source?.type === "generated" && !pack.source?.reviewed };
  applyTheme(pack.theme?.color);
  document.body.dataset.room = id;
  Timer.mount($("#railTimer")); Timer.mount($("#hdrTimer"), true); Timer.mount($("#focusTimer"));
  plan = buildPlan(Store.s.profile, catalog.audio);
  paintNav(); paintRail();
}

function showWelcome() {
  route = "welcome";
  $("#view").innerHTML = `<section class="hero"><div><p class="eyebrow">Welcome to ${esc(ROOM.title)}</p><h2>Let's build your study path</h2><p class="mut">Answer four questions and the room orders lessons, audio, flashcards, quizzes, labs and practice papers for you.</p><button class="pri lg" id="startOb">Get started</button></div></section>`;
  $("#startOb").addEventListener("click", () => ctx.onboard());
}

function applyTheme(color) {
  const ok = /^#[0-9a-f]{6}$/i.test(color || "") && lum(color) < 0.45;            // keep white header text readable
  document.documentElement.style.setProperty("--blue", ok ? color : "#326ce5");
}
const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

function render(keepParams) {
  if (!entered) return;
  const r = location.hash.slice(1);
  if (GLOBAL[r] || !ROOM) route = GLOBAL[r] ? r : "rooms";
  else { if (!Store.s.profile) return showWelcome(); route = VIEWS[r] ? r : "today"; }
  const [title, fn] = GLOBAL[route] || VIEWS[route];
  document.body.dataset.global = GLOBAL[route] ? "1" : "";
  const sec = document.createElement("section"); sec.className = "view"; sec.setAttribute("aria-label", title);
  $("#view").replaceChildren(sec);
  const params = keepParams === true ? {} : pending; pending = {};
  fn(sec, ctx, params);
  $$(".side a").forEach(a => a.getAttribute("href") === "#" + route ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  if (ROOM) $("#focusTask").textContent = nextItems(plan, { mode: "mixed", n: 1 })[0]?.title || "";
  if (keepParams !== true) $("#view").focus({ preventScroll: true });
}

function paintNav() {
  $("#roomBtn").textContent = ROOM ? ROOM.title : "Choose a room";
  $("#navMock").hidden = !PAPER_LIST.length; $("#navMock").firstChild.textContent = ROOM?.labels?.papers || "Practice papers";
  $("#navCheats").hidden = !CHEAT.length;
  $("#navStudio").hidden = Sync.configured && !Sync.isAdmin;
  $("#navMembers").hidden = !(Sync.configured && Sync.isAdmin);
  $$(".roomnav").forEach(a => a.hidden = !ROOM || (a.id === "navMock" && !PAPER_LIST.length) || (a.id === "navCheats" && !CHEAT.length));
  const u = Sync.user; $("#who").textContent = u ? `${u.email}${Sync.isAdmin ? " · admin" : ""}` : ""; $("#who").hidden = !u;
}

function paintRail() {
  if (!ROOM || !Store.s.profile) { $("#railInfo").innerHTML = ""; return; }
  const pr = planProgress(plan), due = Review.due().length, streak = Store.streakNow();
  $("#streak").textContent = streak ? `${streak}-day streak` : "Start a streak today";
  $("#dueBadge").textContent = due || ""; $("#dueBadge").hidden = !due;
  const next = nextItems(plan, { mode: ctx.mode(), n: 3 });
  $("#railInfo").innerHTML = `<section aria-labelledby="rp"><h3 id="rp">Progress <span class="mut small">· ${esc(ROOM.exam?.shortName || ROOM.title)}</span></h3>
    <div class="kpis"><div><b>${pct(readiness())}</b><span>readiness</span></div><div><b>${streak}</b><span>day streak</span></div><div><b>${mins(Store.timeToday())}</b><span>today</span></div><div><b>${mins(Store.timeWeek())}</b><span>this week</span></div></div>
    <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${pr.total}" aria-valuenow="${pr.done}" aria-label="Plan progress"><i style="width:${pr.ratio * 100}%"></i></div><p class="small mut">${pr.done} of ${pr.total} plan steps · ${due} review${due === 1 ? "" : "s"} due</p><p class="small sync" data-sync="${esc(Sync.status.state)}"><a href="#profile">${esc(syncLabel(Sync.status))}</a></p></section>
   <section aria-labelledby="rn"><h3 id="rn">Up next</h3>${next.length ? `<ol class="items compact">${next.map(itemRow).join("")}</ol>` : `<p class="mut small">All caught up.</p>`}</section>`;
}

// Sign-in gate (multi-user mode only).
function paintGate(st) {
  document.body.dataset.gate = "1";
  const busy = ["loading", "checking"].includes(st.state);
  $("#view").innerHTML = `<section class="gate"><div class="hero"><div><p class="eyebrow">Study Rooms</p><h2>${st.state === "notinvited" ? "You're not on the invite list yet" : "Sign in to your study rooms"}</h2>
   <p class="mut">${st.state === "notinvited" ? esc(st.message) : "Access is by invitation. Sign in with the Google account your invite was sent to. Your progress is private and syncs across your devices."}</p>
   ${st.state === "error" ? `<p class="err">${esc(st.message)}</p>` : ""}
   ${busy ? `<p class="mut">${st.state === "checking" ? "Checking your invitation…" : "Starting…"}</p>` : `<button class="pri lg" id="gateIn">${st.state === "notinvited" ? "Try another Google account" : "Sign in with Google"}</button>`}</div></div></section>`;
  $("#gateIn")?.addEventListener("click", () => Sync.signIn());
}

async function enter() {
  entered = true; document.body.dataset.gate = "";
  paintNav();
  const want = location.hash.slice(1), last = Prefs.get().lastRoom;
  if (GLOBAL[want]) { render(); if (last && await waitFor(last)) await openRoomQuiet(last); return; }   // e.g. #rooms, #studio
  if (last && await waitFor(last)) return openRoom(last, { stay: true });
  const list = Rooms.list();
  if (list.length === 1) return openRoom(list[0].id);
  ctx.go("rooms");
}
// Team rooms arrive a moment after sign-in; give them up to 4 s.
function waitFor(id) {
  if (Rooms.exists(id)) return Promise.resolve(true);
  if (!Sync.configured) return Promise.resolve(false);
  return new Promise(res => { const off = Sync.onRooms(() => { if (Rooms.exists(id)) { off(); res(true); } }); setTimeout(() => { off(); res(Rooms.exists(id)); }, 4000); });
}
async function openRoomQuiet(id) { const pack = await Rooms.get(id).catch(() => null); if (pack) activate(pack, id); }

async function boot() {
  try { if (await LLM.finishOpenRouter()) pending = {}; } catch (e) { console.warn(e); }
  await Rooms.init();
  Timer.init();
  window.addEventListener("hashchange", () => render());
  document.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b && b.closest("#railInfo")) ctx.open(b.dataset.go); });
  $("#modes").addEventListener("change", e => ctx.setMode(e.target.value));
  $("#pathBtn").addEventListener("click", () => ctx.onboard());
  $("#exitFocus").addEventListener("click", () => ctx.setMode("mixed"));
  ["pointerdown", "keydown"].forEach(t => document.addEventListener(t, () => lastInteract = Date.now(), { passive: true }));
  // Time on task outside the timer: active page interaction or audio playing, in 15 s steps.
  setInterval(() => { if (!ROOM || Timer.isFocusRunning()) return; if (isAudioPlaying() || (document.visibilityState === "visible" && Date.now() - lastInteract < 90000)) Store.addTime(15); }, 15000);
  let railT; Store.on(() => { clearTimeout(railT); railT = setTimeout(paintRail, 300); });
  Sync.on(st => {
    paintNav(); paintRail();
    if (!Sync.configured) return;
    if (Sync.ready && !entered) enter();
    else if (!Sync.ready) { entered = false; paintGate(st); }
  });
  Sync.onRooms(() => { paintNav(); if (route === "rooms") render(true); });   // Studio keeps its state; its Edit tab re-reads on use
  Sync.init(() => {
    const dlg = $("#onboard");
    if (dlg.open && Store.s.profile) { dlg.close(); ctx.setMode(Store.s.profile.mode); ctx.refresh(); return; }   // progress for this room arrived from another device
    plan = buildPlan(Store.s.profile, catalog.audio); paintRail(); if (["today", "review", "profile"].includes(route)) render(true);
  });
  if (!Sync.configured) enter();
  // Offline: cache the app shell (and audio saved with "Save offline"). Skipped where blocked.
  // Every deploy changes sw.js (the pipeline stamps the commit into it), so a new release is detected here.
  try {
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register("./sw.js").then(reg => {
        const check = () => reg.update().catch(() => {});
        setInterval(check, 30 * 60000); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
      }).catch(() => {});
      navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController) showUpdate(); });
    }
  } catch (e) {}
}
function showUpdate() {
  if ($("#updbar")) return;
  const bar = document.createElement("div"); bar.id = "updbar"; bar.setAttribute("role", "status");
  bar.innerHTML = `<span>Study Rooms was updated.</span><button class="pri" id="updgo">Reload</button><button id="updlater" aria-label="Dismiss">Later</button>`;
  document.body.append(bar);
  $("#updgo").addEventListener("click", () => { Store.save(true); location.reload(); });
  $("#updlater").addEventListener("click", () => bar.remove());
}
boot();
export { ctx };
