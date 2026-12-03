// Profile: learnwith choices, stats, export/import progress, reset.
import { Store } from "../store.js";
import { LEVELS, OBJECTIVES_FOR } from "../components/onboarding.js";
import { planProgress } from "../learnwith.js";
import { esc, mins, copyText, pct } from "../util.js";
import { readiness } from "../mastery.js";
import { Sync, syncLabel } from "../sync.js";

export function renderProfile(el, ctx) {
  const p = Store.s.profile, pr = planProgress(ctx.plan());
  el.innerHTML = `<h2>Profile and progress</h2>
  <div class="grid2"><section class="panel"><h3>Your study path</h3>
   <dl class="dl"><dt>Level</dt><dd>${esc(LEVELS.find(l => l[0] === p.level)[1])}</dd><dt>Objectives</dt><dd>${p.objectives.map(o => esc((OBJECTIVES_FOR().find(x => x[0] === o) || [, o])[1])).join(", ")}</dd>
   <dt>Session length</dt><dd>${p.sessionMin} min</dd><dt>Default mode</dt><dd>${esc(p.mode)}</dd></dl>
   <button class="pri" data-edit>Change level, objectives or session length</button></section>
  <section class="panel"><h3>Stats</h3><dl class="dl"><dt>Readiness</dt><dd>${pct(readiness())}</dd><dt>Plan</dt><dd>${pr.done}/${pr.total} steps</dd><dt>Time this week</dt><dd>${mins(Store.timeWeek())}</dd><dt>Total time</dt><dd>${mins(Store.timeTotal())}</dd>
   <dt>Streak</dt><dd>${Store.streakNow()} days (best ${Store.streakBest()})</dd><dt>Mocks taken</dt><dd>${Store.s.mocks.length}</dd></dl></section></div>
  <section class="panel" aria-labelledby="syh"><h3 id="syh">Account and sync</h3><div data-syncbox aria-live="polite"></div></section>
  <section class="panel"><h3>Your data</h3><p class="mut small">Progress is stored only in this browser. Export it to move devices or keep a backup.</p>
   <div class="row"><button data-export>Download progress (.json)</button><button data-copy>Copy progress JSON</button>
   <label class="btn">Import progress<input type="file" accept="application/json" data-import hidden></label><button data-reset>Reset progress</button></div><p data-msg class="mut small" role="status"></p></section>`;
  const box = el.querySelector("[data-syncbox]");
  const off = Sync.on(st => {
    if (!box.isConnected) return off?.();
    box.innerHTML = !Sync.configured
      ? `<p>Single-user mode: progress is saved in this browser only. To invite other people and sync across devices, set up Firebase (<code>docs/MULTI-USER.md</code>).</p>`
      : `<p><b>${esc(st.email || "")}</b> · ${esc(Sync.isAdmin ? "Admin" : "Member")} · ${esc(syncLabel(st))}${st.lastSync ? ` <span class="mut small">· last synced ${new Date(st.lastSync).toLocaleTimeString()}</span>` : ""}</p>
         ${st.message ? `<p class="err">${esc(st.message)}</p>` : ""}
         <div class="row"><button data-syncnow>Sync now</button><button data-signout>Sign out</button></div>
         <p class="mut small">Your progress in each room is private to you and merges across your devices: the newest change to any item wins; study time, streak days and practice results add up.</p>`;
  });
  const msg = t => el.querySelector("[data-msg]").textContent = t;
  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if ("edit" in b.dataset) ctx.onboard();
    if ("signout" in b.dataset) Sync.signOut();
    if ("syncnow" in b.dataset) Sync.syncNow();
    if ("export" in b.dataset) { const blob = new Blob([JSON.stringify(Store.s, null, 1)], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "cka-progress.json"; document.body.append(a); a.click(); a.remove(); msg("Download started. If nothing happened, use Copy."); }
    if ("copy" in b.dataset) copyText(b, JSON.stringify(Store.s));
    if ("reset" in b.dataset) { if (b.dataset.arm) { Store.reset(); msg("Progress cleared (your study path was kept)."); ctx.refresh(); } else { b.dataset.arm = 1; b.textContent = "Click again to erase all progress"; } }
  });
  el.addEventListener("change", async e => {
    if (!e.target.matches("[data-import]")) return;
    try { const o = JSON.parse(await e.target.files[0].text()); if (o.version !== 2) throw 0; Store.replace(o); msg("Progress imported."); ctx.refresh(); }
    catch { msg("That file isn't a progress export for this room."); }
  });
}
