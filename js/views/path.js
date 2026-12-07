// "Your path" on Today: one person's end-to-end plan across rooms, with the time to each exam, steps to tick (by hand, or
// automatically from evidence in the rooms) and each course's status on the training portal and on this site.
// It shows a summary (exam countdowns and the next step); "Show every step and course" opens the rest, and stays open.
// Logic lives in ../path.js. Storage: Firestore when signed in (users/{uid}/progress/_path), this browser otherwise.
// pathSnapshot, markFromDoc, noteDocSync, setCourse and savePath are what the plan-doc sync calls (docs/PATH.md).
import { Sync } from "../sync.js";
import { Rooms } from "../rooms.js";
import { Store } from "../store.js";
import { esc, announce } from "../util.js";
import { isDone, mark, steps, progress, evidence, autoMarks, examPhase, fmtLeft, fmtWhen, fmtDay, currentStage, nextStep, overdue, siteStatus, setPortal, mergePath, PORTAL_STATES } from "../path.js";

const LOCAL = "sr3:path", OPEN = "sr3:path-open";
const local = {
  get() { try { return JSON.parse(localStorage.getItem(LOCAL) || "null"); } catch (e) { return null; } },
  set(p) { try { localStorage.setItem(LOCAL, JSON.stringify(p)); } catch (e) {} },
};
const localSubs = new Set();
const Paths = {
  read: () => Sync.configured ? Sync.readPath() : Promise.resolve(local.get()),
  watch(cb) {
    if (Sync.configured) return Sync.watchPath(cb);
    cb(local.get()); localSubs.add(cb); return () => localSubs.delete(cb);
  },
  async update(fn) {
    if (Sync.configured) return Sync.updatePath(fn);
    const cur = local.get(), next = fn(cur);
    if (next && next !== cur) { local.set(next); localSubs.forEach(f => f(next)); }
    return next || cur;
  },
};

// Other rooms' progress, read once a minute at most; the open room's comes straight from the store.
const progCache = new Map();
async function progressOf(id) {
  if (Store.roomId === id) return Store.s;
  const c = progCache.get(id); if (c && Date.now() - c.at < 60000) return c.prog;
  let prog = null;
  if (Sync.configured) prog = await Sync.readProgress(id);
  else try { prog = JSON.parse(localStorage.getItem(`sr3:p:${id}`) || "null"); } catch (e) {}
  progCache.set(id, { at: Date.now(), prog });
  return prog;
}
const packOf = id => Rooms.get(id).catch(() => null);

export function mountPath(host, ctx) {
  if (!host) return;
  let path = null, ev = {}, data = {}, saving = false, open = {};
  try { open = JSON.parse(localStorage.getItem(OPEN) || "{}"); } catch (e) {}
  const off = Paths.watch(p => { if (!host.isConnected) return stop(); path = p; load().catch(e => console.warn("Path panel", e)); });
  const tick = setInterval(() => host.isConnected ? clocks() : stop(), 30000);
  function stop() { off?.(); clearInterval(tick); }

  async function load() {
    if (!path) { host.innerHTML = ""; return; }
    const ids = [...new Set([...steps(path).map(s => s.auto?.room || s.room), ...(path.courses || []).map(c => c.room)].filter(Boolean))];
    data = Object.fromEntries(await Promise.all(ids.map(async id => [id, { prog: await progressOf(id), pack: await packOf(id) }])));
    if (!host.isConnected) return stop();
    ev = Object.fromEntries(steps(path).filter(s => s.auto).map(s => [s.id, evidence(s.auto, data[s.auto.room]?.prog, data[s.auto.room]?.pack)]));
    paint();
    const todo = autoMarks(path, ev);
    if (todo.length && !saving) {
      saving = true;
      try { await Paths.update(cur => cur && todo.reduce((p, [id, e]) => mark(p, id, true, "auto", e.at, e.score != null ? { score: e.score } : {}), cur)); }
      catch (e) { console.warn("Path: couldn't save automatic ticks", e); }
      saving = false;
    }
  }
  function paint() { host.innerHTML = view(path, ev, data, open); clocks(); }
  function clocks() {
    if (!path) return;
    const now = Date.now();
    host.querySelectorAll("[data-exam]").forEach(li => {
      const ex = (path.exams || []).find(e => e.id === li.dataset.exam); if (!ex) return;
      const { phase, ms } = examPhase(ex, now);
      li.dataset.phase = phase;
      li.querySelector("[data-left]").textContent = phase === "before" ? `in ${fmtLeft(ms)}` : phase === "checkin" ? `Check in now · starts in ${fmtLeft(ms)}`
        : phase === "live" ? `Under way · ${fmtLeft(ms)} left` : ex.step && isDone(path, ex.step) ? "Sat" : "Finished";
    });
    host.querySelectorAll("[data-until]").forEach(s => { const ms = Date.parse(s.dataset.until) - now; s.textContent = ms > 0 ? `closes in ${fmtLeft(ms)}` : "closed"; });
  }

  host.addEventListener("change", async e => {
    const t = e.target;
    if (t.dataset.step) {
      const id = t.dataset.step, on = t.checked; t.disabled = true;
      try { await Paths.update(cur => cur && mark(cur, id, on, "site")); announce(on ? "Step ticked" : "Step unticked"); }
      catch (err) { t.checked = !on; announce("Couldn't save that tick. Check your connection and try again."); }
      t.disabled = false;
    }
    if (t.dataset.portal) {
      try { await Paths.update(cur => cur && setPortal(cur, t.dataset.portal, t.value)); } catch (err) { announce("Couldn't save the course status."); }
    }
  });
  // Not "data-room": <body> carries data-room for the open room, and closest() would match it on every click.
  host.addEventListener("click", e => {
    const b = e.target.closest("[data-open-room]"); if (b && host.contains(b)) { e.preventDefault(); ctx.openRoom(b.dataset.openRoom); }
    const t = e.target.closest("[data-path-all]");
    if (t && host.contains(t)) { open.all = !open.all; try { localStorage.setItem(OPEN, JSON.stringify(open)); } catch (err) {} paint(); host.querySelector("[data-path-all]")?.focus(); }
  });
  host.addEventListener("toggle", e => {
    const d = e.target; if (!d.matches?.("details[data-stage]")) return;
    open[d.dataset.stage] = d.open; try { localStorage.setItem(OPEN, JSON.stringify(open)); } catch (err) {}
  }, true);
}

function view(p, ev, data, open) {
  const pr = progress(p), cur = currentStage(p), next = nextStep(p), late = overdue(p), tz = p.tz;
  const exams = (p.exams || []).map(e => `<li class="exam" data-exam="${esc(e.id)}"><b>${esc(e.name)}</b><span class="small">${esc(fmtWhen(e.at, tz))}</span>
    <span class="left" data-left></span>${e.regEnds ? `<small class="mut">Registration ends ${esc(fmtDay(e.regEnds, tz))}</small>` : ""}</li>`).join("");
  const stages = (p.stages || []).map(s => {
    const n = (s.steps || []).length, d = (s.steps || []).filter(x => isDone(p, x.id)).length, isCur = s === cur;
    return `<details data-stage="${esc(s.id)}"${(open[s.id] ?? isCur) ? " open" : ""}><summary><b>${esc(s.title)}</b> <span class="small mut">${isCur ? "· now " : ""}· ${d} of ${n} done</span></summary>
      ${s.note ? `<p class="small mut">${esc(s.note)}</p>` : ""}<ol class="psteps">${(s.steps || []).map(x => stepRow(p, x, ev[x.id], tz)).join("")}</ol></details>`;
  }).join("");
  const checked = Math.max(0, ...(p.courses || []).map(c => c.checkedAt || 0));
  const all = !!open.all;
  return `<section class="panel path" aria-labelledby="h-path">
   <div class="row between"><h2 id="h-path">Your path <span class="mut small">· ${esc(p.title || "")}</span></h2>
    <span class="small mut">${pr.done} of ${pr.total} steps done${p.docUrl ? ` · <a href="${esc(p.docUrl)}" target="_blank" rel="noopener">plan doc</a>` : ""}${p.docSyncedAt ? ` · last synced with the doc ${esc(fmtWhen(p.docSyncedAt, tz))}` : ""}</span></div>
   <div class="bar thin" role="progressbar" aria-label="Path progress" aria-valuemin="0" aria-valuemax="${pr.total}" aria-valuenow="${pr.done}"><i style="width:${pr.ratio * 100}%"></i></div>
   <ul class="exams" aria-label="Time to each exam">${exams}</ul>
   ${next ? `<div class="pnext"><h3>Next step${late.length ? ` <span class="warnx">· ${late.length} earlier step${late.length > 1 ? "s" : ""} still open</span>` : ""}</h3><ol class="psteps">${stepRow(p, next, ev[next.id], tz)}</ol></div>` : `<p class="small"><b>Every step is done.</b></p>`}
   <button class="linkbtn pall" data-path-all aria-expanded="${all}" aria-controls="path-all">${all ? "Hide the full path" : "Show every step and course"}</button>
   <div id="path-all"${all ? "" : " hidden"}>
   ${stages}
   <details data-stage="courses"${(open.courses ?? true) ? " open" : ""}><summary><b>Course work</b> <span class="small mut">· on the training portal and on this site</span></summary>
    <div class="scroll"><table><thead><tr><th>Course</th><th>Training portal</th><th>This site</th><th>Lab PDFs</th></tr></thead><tbody>${(p.courses || []).map(c => courseRow(p, c, data[c.room], tz)).join("")}</tbody></table></div>
    <p class="small mut">This site can't read the training portal, so set a course's status here when it changes${checked ? `; last set ${esc(fmtWhen(checked, tz))}` : ""}.</p></details>
   </div></section>`;
}

function stepRow(p, x, e, tz) {
  const done = isDone(p, x.id), by = p.done?.[x.id]?.by;
  const meta = [x.at ? fmtWhen(x.at, tz) : "", e ? (e.done ? `From the room · ${e.note}` : `Ticks itself from the room · ${e.note}`) : "",
    done && by === "doc" ? "Ticked in the plan doc" : "", x.note || ""].filter(Boolean);
  return `<li class="pstep${done ? " done" : ""}"><label><input type="checkbox" data-step="${esc(x.id)}"${done ? " checked" : ""}><span>${esc(x.title)}</span></label>
    ${x.room ? `<button class="linkbtn small" data-open-room="${esc(x.room)}">Open room</button>` : "<span></span>"}${meta.length ? `<small class="mut meta">${esc(meta.join(" · "))}</small>` : ""}</li>`;
}

function courseRow(p, c, d, tz) {
  const site = d?.pack ? siteStatus(d.prog, d.pack) : null, labs = c.labsStep ? isDone(p, c.labsStep) : null;
  const portal = c.portal == null ? '<span class="mut">No course</span>'
    : `<select data-portal="${esc(c.code)}" aria-label="${esc(c.code)} on the training portal">${PORTAL_STATES.map(s => `<option${s === c.portal ? " selected" : ""}>${esc(s)}</option>`).join("")}</select>`;
  return `<tr><td><b>${esc(c.code)}</b><br><small class="mut">${esc(c.name || "")}</small></td>
    <td>${portal}${c.endsAt ? `<br><small class="mut">${esc(fmtWhen(c.endsAt, tz))} · <span data-until="${esc(c.endsAt)}"></span></small>` : c.portal != null ? '<br><small class="mut">no end date</small>' : ""}</td>
    <td>${site ? `${site.chapters} of ${site.of} chapters${site.papers.length ? `<br><small class="mut">${esc(site.papers.map(x => `${x.name} ${x.best == null ? "–" : x.best + "%"}`).join(" · "))}</small>` : ""}` : '<span class="mut">–</span>'}</td>
    <td>${labs == null ? '<span class="mut">–</span>' : labs ? "Saved" : esc(c.labsNote || "Not yet")}</td></tr>`;
}

// ---- Called by the plan-doc sync from a signed-in browser (docs/PATH.md) ----
export async function pathSnapshot() {
  const p = await Paths.read(); if (!p) return null;
  return { title: p.title, docUrl: p.docUrl || null, docSyncedAt: p.docSyncedAt || null,
    steps: steps(p).map(s => ({ id: s.id, doc: s.doc || null, done: isDone(p, s.id), by: p.done?.[s.id]?.by || null, title: s.title })),
    courses: (p.courses || []).map(c => ({ code: c.code, portal: c.portal ?? null, checkedAt: c.checkedAt || null })) };
}
export const markFromDoc = (ids, at = Date.now()) => Paths.update(cur => cur && ids.reduce((p, id) => isDone(p, id) ? p : mark(p, id, true, "doc", at), cur));
export const noteDocSync = (at = Date.now()) => Paths.update(cur => cur && { ...cur, docSyncedAt: at });
export const setCourse = (code, portal, at = Date.now()) => Paths.update(cur => cur && setPortal(cur, code, portal, at));
// Load or replace the definition (title, exams, courses, stages) while keeping every tick already made.
export const savePath = def => Paths.update(cur => mergePath(cur, { ...def, defAt: Date.now() }));
