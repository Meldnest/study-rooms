// App shell: sign-in gate (invite-only when Firebase is configured), the room registry and switching, routing,
// navigation (header, sidebar, phone tabs), study session filter and focus mode, the timer popover and banners.
// Pages and their grouping live in nav.js; every page renders into #view and starts with one h1 (components/page.js).
import { Store, Prefs } from "./store.js";
import { Review } from "./review.js";
import { loadRoom, ROOM, PAPER_LIST, label } from "./room.js";
import { Rooms } from "./rooms.js";
import { LLM } from "./llm.js";
import { buildPlan, nextItems, reviewItems } from "./learnwith.js";
import { Timer, setTitleBase } from "./components/timer.js";
import { openOnboarding } from "./components/onboarding.js";
import { isAudioPlaying } from "./components/audio-player.js";
import { stopSpeaking } from "./components/speech.js";
import { icon } from "./components/page.js";
import { Sync, syncLabel } from "./sync.js";
import { readableAccent } from "./color.js";
import { examLensOn, defaultObjectives } from "./lens.js";
import { loadConcepts } from "./concepts.js";
import { PAGES, ROOM_PAGES, APP_PAGES, GROUPS, TABS, parseHash, hashFor, argFor, paramsFor, tabOf, isAppPage } from "./nav.js";
import { renderToday, renderWelcome } from "./views/today.js";
import { renderProgress } from "./views/progress.js";
import { renderLearn } from "./views/learn.js";
import { renderListen } from "./views/listen.js";
import { renderResourcesPage } from "./views/resources.js";
import { renderCards } from "./views/cards.js";
import { renderQuiz } from "./views/quiz.js";
import { renderMock } from "./views/mock.js";
import { renderReview } from "./views/review.js";
import { renderRooms } from "./views/rooms.js";
import { renderAccount } from "./views/account.js";
import { $, $$, esc, clock, announce } from "./util.js";

// Admin pages load on first use, so learners never download them.
const lazy = (load, name) => async (el, ctx, params) => {
  el.innerHTML = `<p class="empty" role="status">Loading…</p>`;
  try { const m = await load(); if (!el.isConnected) return; el.innerHTML = ""; m[name](el, ctx, params); if (!el.contains(document.activeElement)) focusHeading(el); }
  catch (e) { console.warn(e); if (el.isConnected) el.innerHTML = `<p class="empty">This page couldn't load. Check your connection, then reload.</p>`; }
};
const VIEWS = { today: renderToday, progress: renderProgress, learn: renderLearn, listen: renderListen, resources: renderResourcesPage, cards: renderCards, quiz: renderQuiz, mock: renderMock, review: renderReview };
const APP = { concepts: lazy(() => import("./views/concepts.js"), "renderConcepts"), rooms: renderRooms, account: renderAccount, studio: lazy(() => import("./views/studio.js"), "renderStudio"), members: lazy(() => import("./views/members.js"), "renderMembers") };

let catalog = { audio: [], resources: [] }, plan = [], route = "", where = { route: "", arg: "" }, pending = {}, lastInteract = Date.now(), entered = false, shown = false, pageTitle = "Study Rooms";
const session = {
  get(k, d) { try { return sessionStorage.getItem("sr3:" + k) ?? d; } catch (e) { return d; } },
  set(k, v) { try { sessionStorage.setItem("sr3:" + k, v); } catch (e) {} },
};
const FILTERS = ["mixed", "practice", "review"];
const canStudio = () => !Sync.configured || Sync.isAdmin, canMembers = () => Sync.configured && Sync.isAdmin;
const pageName = r => r === "mock" ? label("papers", ROOM_PAGES.mock.title) : (PAGES[r]?.title || "Study Rooms");

const ctx = {
  get catalog() { return catalog; },
  plan: () => plan,
  filter: () => FILTERS.includes(session.get("filter")) ? session.get("filter") : "mixed",
  mode: () => ctx.filter(),                      // older name, still used by some pages
  isFocus: () => document.body.dataset.focus === "1",
  go(r, params = {}) {
    const h = hashFor(r, argFor(r, params));
    pending = params;
    if (location.hash === h) render(); else location.hash = h;
  },
  // Open a step of the study plan (or a due review) wherever it lives.
  open(id) {
    const it = [...plan, ...reviewItems()].find(x => x.id === id);
    const [k, v] = id.split(":");
    if (!it && k !== "review") return;
    if (k === "lesson" || k === "lab") return ctx.go("learn", { ch: +v });
    if (id === "hot:cards") return ctx.go("cards", { deck: "hot" });
    if (id === "hot:quiz") return ctx.go("quiz", { src: "hot", autostart: true });
    if (k === "cards") return ctx.go("cards", { deck: v });
    if (k === "quiz") return ctx.go("quiz", { src: v, autostart: true });
    if (k === "diag") return ctx.go("quiz", { src: "diag", autostart: true });
    if (k === "audio") return ctx.go("listen", { track: v, autoplay: true });
    if (k === "mock") return ctx.go("mock");
    if (k === "cheats") return ctx.go("resources", { tab: "cheats" });
    if (k === "review") return ctx.go("review");
  },
  rerender: () => render(true),
  refresh() { plan = buildPlan(Store.s.profile, catalog.audio); render(true); paintChrome(); },
  title(t) { pageTitle = t; setTitleBase(fullTitle()); },
  setFilter(m) { session.set("filter", FILTERS.includes(m) ? m : "mixed"); render(true); },
  setFocus(on, { quiet = false } = {}) {
    const was = ctx.isFocus();
    if (on) document.body.dataset.focus = "1"; else delete document.body.dataset.focus;
    session.set("focus", on ? "1" : "");
    $("#focusToggle").setAttribute("aria-pressed", String(!!on));
    $("#focusTask").textContent = on ? (nextItems(plan, { mode: "mixed", n: 1 })[0]?.title || "") : "";
    if (!quiet && was !== !!on) announce(on ? "Focus mode on: menus are hidden." : "Focus mode off.");
    paintNav();
  },
  setMode(m) { if (m === "focus") ctx.setFocus(true); else { ctx.setFocus(false); ctx.setFilter(m); } },   // older name
  timerPreset(m) { Timer.preset(m); openTimer(); },
  // The study plan set-up (four questions). From the welcome page it leads to Today; elsewhere you stay where you are.
  onboard({ stay = false } = {}) {
    if (!ROOM) return;
    openOnboarding(() => { applyProfileDefaults(true); plan = buildPlan(Store.s.profile, catalog.audio); paintChrome(); if (stay) render(true); else ctx.go("today"); });
  },
  // Start with the standard plan, without the four questions.
  quickStart() {
    Store.s.profile = { level: "new", objectives: defaultObjectives(), sessionMin: 25, mode: "mixed", createdAt: Date.now(), updatedAt: Date.now() };
    Store.save(true); plan = buildPlan(Store.s.profile, catalog.audio); paintChrome(); ctx.go("today");
    announce("Your study plan is ready. You can change it on Progress.");
  },
  openRoom,
  roomsChanged() { paintNav(); if (route === "rooms") render(true); },
};

// to: [route, params] opens a page in the room straight away (the concept map's "Learn it in" links); a room with
// no plan yet gets the standard one, so the chapter opens instead of the welcome page.
async function openRoom(id, { stay = false, to = null } = {}) {
  let pack;
  try { pack = await Rooms.get(id); } catch (e) { Prefs.set({ lastRoom: null }); announce("That room couldn't be opened."); return ctx.go("rooms"); }
  activate(pack, id);
  applyProfileDefaults(false);
  if (to) {
    if (!Store.s.profile) { Store.s.profile = { level: "new", objectives: defaultObjectives(), sessionMin: 25, mode: "mixed", createdAt: Date.now(), updatedAt: Date.now() }; Store.save(true); plan = buildPlan(Store.s.profile, catalog.audio); }
    return ctx.go(to[0], to[1] || {});
  }
  if (stay && ROOM_PAGES[parseHash(location.hash).route]) render(); else ctx.go("today");
}

// Make a room current: content, progress, sync target, colour, timer, navigation.
function activate(pack, id) {
  stopSpeaking();
  if (Store.roomId) Store.save(true);
  loadRoom(pack); Store.load(id); Sync.setRoom(id); Prefs.set({ lastRoom: id });
  catalog = { audio: pack.audio || [], resources: pack.resources || [], exam: pack.exam, generated: pack.source?.type === "generated" && !pack.source?.reviewed };
  const accent = readableAccent(pack.theme?.color);
  document.documentElement.style.setProperty("--blue", accent);
  $('meta[name="theme-color"]')?.setAttribute("content", accent);
  document.body.dataset.room = id;
  Timer.mount($("#popTimer")); Timer.mount($("#hdrTimer"), true); Timer.mount($("#focusTimer"));
  $("#timerBtn").hidden = false;
  plan = buildPlan(Store.s.profile, catalog.audio);
  paintNav(); paintChrome();
}

// The room's preferred way of studying (set-up question 4) applies when a room opens, unless changed in this tab.
function applyProfileDefaults(force) {
  const m = Store.s.profile?.mode || "mixed";
  if (force || session.get("filter") == null) session.set("filter", m === "practice" || m === "review" ? m : "mixed");
  const focus = force || session.get("focus") == null ? m === "focus" : session.get("focus") === "1";
  ctx.setFocus(focus, { quiet: true });
}

function fullTitle() { return pageTitle + (ROOM && !isAppPage(route) ? ` · ${ROOM.title}` : " · Study Rooms"); }
function focusHeading(el) { const h = el.querySelector("h1"); if (h) h.focus({ preventScroll: true }); else $("#main").focus({ preventScroll: true }); }

function render(keep) {
  if (!entered) return;
  let { route: r, arg } = parseHash(location.hash);
  const app = Object.hasOwn(APP, r);
  if (!app && !ROOM) { r = "rooms"; arg = ""; }
  else if (!app && !VIEWS[r]) { r = "today"; arg = ""; }
  const moved = r !== where.route || arg !== where.arg;
  where = { route: r, arg }; route = r;
  if (ROOM_PAGES[r]) session.set("last:" + tabOf(r), r);
  document.body.dataset.route = r;
  const sec = document.createElement("section"); sec.className = "view"; sec.dataset.view = r;
  $("#view").replaceChildren(sec);
  const params = { ...paramsFor(r, arg), ...(keep === true ? {} : pending) }; pending = {};
  if (keep !== true && moved) window.scrollTo(0, 0);       // a new page starts at its top (a page may then scroll to what it opened)
  pageTitle = pageName(r);
  if (!app && !Store.s.profile) { route = "welcome"; pageTitle = "Welcome"; renderWelcome(sec, ctx); }
  else (app ? APP[r] : VIEWS[r])(sec, ctx, params);
  setTitleBase(fullTitle());
  paintNav(); paintBanner();
  // After moving to another page, focus goes to its heading so screen readers announce it. Not on first load:
  // there the first Tab should still reach "Skip to content".
  if (keep !== true && shown && !sec.contains(document.activeElement)) focusHeading(sec);
  shown = true;
}

// ---------- navigation ----------
function navLink(r) {
  const due = r === "review" ? `<span class="badge" data-due hidden></span>` : "";
  return `<li><a href="#${r}" data-nav="${r}">${icon(PAGES[r].icon)}<span>${esc(pageName(r))}</span>${due}</a></li>`;
}
function pagesShown(group) {
  return group.pages.filter(r => r === "mock" ? PAPER_LIST.length > 0 && examLensOn() : r === "studio" ? canStudio() : r === "members" ? canMembers() : true);
}
function paintNav() {
  const gate = document.body.dataset.gate === "1", hasRoom = !!ROOM, ready = hasRoom && !!Store.s.profile, focus = ctx.isFocus();
  // Header
  $("#roomName").textContent = hasRoom ? ROOM.title : "Choose a room";
  $("#roomBtn").setAttribute("aria-label", hasRoom ? `Room: ${ROOM.title}. Switch room` : "Choose a room");
  $("#roomBtn").toggleAttribute("aria-current", route === "rooms"); if (route === "rooms") $("#roomBtn").setAttribute("aria-current", "page");
  $("#acctBtn").toggleAttribute("aria-current", route === "account"); if (route === "account") $("#acctBtn").setAttribute("aria-current", "page");
  $("#brand").setAttribute("href", ready ? "#today" : "#rooms"); $("#brand").setAttribute("aria-label", ready ? `Study Rooms: Today in ${ROOM.title}` : "Study Rooms: all rooms");
  $("#roomBtn").hidden = gate; $("#acctBtn").hidden = gate && !Sync.user; $("#timerBtn").hidden = gate || !hasRoom;
  // Sidebar: the room's pages in groups, then Manage for admins
  const side = $("#side"), groups = GROUPS.filter(g => (ready || g.id === "manage")).map(g => [g, pagesShown(g)]).filter(([, ps]) => ps.length);
  const sideHTML = groups.map(([g, ps]) => `<div class="navgroup"${g.label ? ` role="group" aria-labelledby="ng-${g.id}"` : ""}>${g.label ? `<p class="navhead" id="ng-${g.id}">${g.label}</p>` : ""}<ul>${ps.map(r => navLink(r)).join("")}</ul></div>`).join("");
  if (side.dataset.html !== sideHTML) { side.innerHTML = sideHTML; side.dataset.html = sideHTML; }
  side.hidden = gate || !groups.length || (!ready && !isAppPage(route));
  // Phone: bottom tabs, and tabs for the pages of the current group
  const tabbar = $("#tabbar");
  const tabHTML = TABS.map(t => { const to = t.pages.includes(session.get("last:" + t.id)) ? session.get("last:" + t.id) : t.pages[0];
    return `<a href="#${to}" data-tab="${t.id}">${t.id === "practice" ? `<span class="tb-badge">${icon(t.icon)}<span class="badge" data-due hidden></span></span>` : icon(t.icon)}<span>${t.label}</span></a>`; }).join("");
  if (tabbar.dataset.html !== tabHTML) { tabbar.innerHTML = tabHTML; tabbar.dataset.html = tabHTML; }
  tabbar.hidden = gate || !ready || focus;
  const tab = TABS.find(t => t.pages.includes(route)), gt = $("#gtabs");
  const groupPages = tab && tab.pages.length > 1 ? pagesShown({ pages: tab.pages }) : [];
  gt.hidden = gate || !ready || focus || groupPages.length < 2;
  if (!gt.hidden) { gt.setAttribute("aria-label", tab.label); gt.innerHTML = groupPages.map(r => `<a href="#${r}" data-nav="${r}">${esc(pageName(r))}</a>`).join(""); }
  // Where you are
  $$("[data-nav]").forEach(a => a.dataset.nav === route ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  $$("#tabbar [data-tab]").forEach(a => a.dataset.tab === tab?.id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  paintChrome();
}

// Counts and status that change as you study: reviews due, sync state, the exam clock.
function paintChrome() {
  const due = ROOM && Store.s.profile ? Review.due().length : 0;
  $$("[data-due]").forEach(b => { b.innerHTML = due ? `${due}<span class="sr"> due</span>` : ""; b.hidden = !due; });
  const st = Sync.configured ? Sync.status?.state : "off";
  $(".syncdot").dataset.sync = { synced: "synced", ready: "syncing", syncing: "syncing", loading: "syncing", checking: "syncing", error: "error" }[st] || "local";
  $("#acctBtn").setAttribute("aria-label", `Account${Sync.configured && Sync.user ? ": " + syncLabel(Sync.status) : ""}`);
}

// A timed exam keeps running when you leave it; say so on every other page.
let bannerT = null;
function paintBanner() {
  const b = $("#banner"), m = ROOM && Store.s.profile ? Store.s.mock : null, pm = m && PAPER_LIST.find(p => p.id === m.p);
  if (!pm || route === "mock") { b.hidden = true; clearInterval(bannerT); bannerT = null; return; }
  const left = m.end - Date.now();
  b.innerHTML = left > 0 ? `<span><b>${esc(pm.title)}</b> is under way: <span class="mono" data-left>${clock(left / 1000)}</span> left on its clock.</span><a class="btn pri" href="#mock">Back to the exam</a>`
    : `<span><b>${esc(pm.title)}</b>: time is up.</span><a class="btn pri" href="#mock">See your score</a>`;
  b.hidden = false;
  if (!bannerT && left > 0) bannerT = setInterval(() => { const x = $("#banner [data-left]"); const l = Store.s.mock ? Store.s.mock.end - Date.now() : 0; if (!x || l <= 0) { clearInterval(bannerT); bannerT = null; return paintBanner(); } x.textContent = clock(l / 1000); }, 1000);
}

// ---------- timer popover (Popover API, with a fallback for older browsers) ----------
const pop = () => $("#timerPop");
const hasPopover = typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;
function openTimer() { try { if (hasPopover) pop().showPopover(); else { pop().hidden = false; $("#timerBtn").setAttribute("aria-expanded", "true"); } } catch (e) {} }
function setupPopover() {
  if (hasPopover) return;
  const p = pop(), btn = $("#timerBtn");
  p.removeAttribute("popover"); p.hidden = true; btn.removeAttribute("popovertarget"); btn.setAttribute("aria-expanded", "false");
  const close = () => { p.hidden = true; btn.setAttribute("aria-expanded", "false"); };
  btn.addEventListener("click", () => p.hidden ? openTimer() : close());
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !p.hidden) { close(); btn.focus(); } });
  document.addEventListener("click", e => { if (!p.hidden && !p.contains(e.target) && !btn.contains(e.target)) close(); });
}

// ---------- sign-in gate (multi-user mode only) ----------
function paintGate(st) {
  document.body.dataset.gate = "1"; paintNav();
  const busy = ["loading", "checking"].includes(st.state), notInvited = st.state === "notinvited";
  $("#banner").hidden = true;
  $("#view").innerHTML = `<section class="gate view"><header class="pagehead"><div class="ph-text"><p class="eyebrow">Study Rooms</p><h1 tabindex="-1">${notInvited ? "You're not on the invite list yet" : "Sign in to your study rooms"}</h1></div></header>
   <div class="panel"><p>${notInvited ? esc(st.message) : "Access is by invitation. Sign in with the Google account your invitation was sent to. Your progress is private and syncs across your devices."}</p>
   ${st.state === "error" ? `<p class="err" role="alert">${esc(st.message)}</p>` : ""}
   ${busy ? `<p class="mut" role="status">${st.state === "checking" ? "Checking your invitation…" : "Starting…"}</p>` : `<button class="pri lg" id="gateIn">${notInvited ? "Try another Google account" : "Sign in with Google"}</button>`}</div></section>`;
  $("#gateIn")?.addEventListener("click", () => Sync.signIn());
  document.title = "Sign in · Study Rooms";
}

async function enter() {
  entered = true; document.body.dataset.gate = "";
  paintNav();
  const want = parseHash(location.hash).route, last = Prefs.get().lastRoom;
  if (isAppPage(want)) { render(); if (last && await waitFor(last)) { const pack = await Rooms.get(last).catch(() => null); if (pack) { activate(pack, last); applyProfileDefaults(false); render(true); } } return; }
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

function applyTheme() {
  const t = Prefs.get().theme;
  if (t === "light" || t === "dark") document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
}

async function boot() {
  applyTheme();
  try { if (await LLM.finishOpenRouter()) pending = {}; } catch (e) { console.warn(e); }
  await Rooms.init();
  loadConcepts();            // the shared concept map, fetched once in the background
  Timer.init();
  setupPopover();
  window.addEventListener("hashchange", () => render());
  // "Skip to content" moves focus without touching the address (the address is the page, so #main would change page).
  $(".skip").addEventListener("click", e => { e.preventDefault(); const h = $("#view h1"); (h || $("#main")).focus(); (h || $("#main")).scrollIntoView({ block: "start" }); });
  // A menu link to the page you're already on takes you back to its top.
  document.addEventListener("click", e => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || a.closest("#view")) return;
    if (a.getAttribute("href") === location.hash) { e.preventDefault(); window.scrollTo(0, 0); focusHeading($("#view")); }
  });
  window.addEventListener("sr:theme", applyTheme);
  $("#focusToggle").addEventListener("click", () => ctx.setFocus(!ctx.isFocus()));
  $("#exitFocus").addEventListener("click", () => ctx.setFocus(false));
  ["pointerdown", "keydown"].forEach(t => document.addEventListener(t, () => lastInteract = Date.now(), { passive: true }));
  // Time on task outside the timer: active page interaction or audio playing, in 15 s steps.
  setInterval(() => { if (!ROOM || Timer.isFocusRunning()) return; if (isAudioPlaying() || (document.visibilityState === "visible" && Date.now() - lastInteract < 90000)) Store.addTime(15); }, 15000);
  let chromeT; Store.on(() => { clearTimeout(chromeT); chromeT = setTimeout(() => { paintChrome(); if (route !== "mock") paintBanner(); }, 300); });
  Sync.on(st => {
    paintNav();
    if (!Sync.configured) return;
    if (Sync.ready && !entered) enter();
    else if (!Sync.ready) { entered = false; paintGate(st); }
  });
  Sync.onRooms(() => { paintNav(); if (route === "rooms") render(true); });   // Studio keeps its state; its Edit tab re-reads on use
  Sync.init(() => {
    const dlg = $("#onboard");
    if (dlg.open && Store.s.profile) { dlg.close(); applyProfileDefaults(true); plan = buildPlan(Store.s.profile, catalog.audio); render(true); paintChrome(); return; }   // this room's progress arrived from another device
    plan = buildPlan(Store.s.profile, catalog.audio); paintChrome();
    if (["today", "review", "progress", "welcome"].includes(route)) render(true);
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
  bar.innerHTML = `<span>Study Rooms was updated.</span><button class="pri" id="updgo">Reload</button><button id="updlater">Later</button>`;
  document.body.append(bar);
  $("#updgo").addEventListener("click", () => { Store.save(true); location.reload(); });
  $("#updlater").addEventListener("click", () => bar.remove());
}
boot();
export { ctx };
