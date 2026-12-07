// Account: your sign-in and sync, this device's settings (appearance, reading voice), the open room's progress data
// (download, import, reset) and, for admins, the Manage pages. Room plan settings and stats live on Progress.
import { Store, Prefs } from "../store.js";
import { ROOM } from "../room.js";
import { Sync, syncLabel } from "../sync.js";
import { pageHead, icon } from "../components/page.js";
import { esc, copyText, announce } from "../util.js";

const THEMES = [["auto", "Match this device"], ["light", "Light"], ["dark", "Dark"]];

export function renderAccount(el, ctx) {
  const theme = Prefs.get().theme || "auto", admin = !Sync.configured || Sync.isAdmin;
  el.innerHTML = `${pageHead({ title: "Account", eyebrow: "Study Rooms", lead: "Your sign-in and sync, settings for this device, and your progress data." })}
  <section class="panel" aria-labelledby="h-sync"><h2 id="h-sync">Sign-in and sync</h2><div data-syncbox aria-live="polite"></div></section>
  <section class="panel" aria-labelledby="h-dev"><h2 id="h-dev">This device</h2>
   <div class="row"><label class="inl" for="theme">Appearance</label><select id="theme" data-appearance>${THEMES.map(([v, t]) => `<option value="${v}"${v === theme ? " selected" : ""}>${t}</option>`).join("")}</select></div>
   <p class="small mut">Reading voice and speed: ${ROOM ? `<a href="#listen">set them on Listen</a>` : "open a room, then set them on Listen"}. Recorded audio speed is set on any player and applies to every track.</p></section>
  ${ROOM ? `<section class="panel" aria-labelledby="h-data"><h2 id="h-data">Your progress in ${esc(ROOM.title)}</h2>
   <p class="mut small">${Sync.configured ? "Your progress syncs to your account and to your other devices. A download is a backup you keep." : "Progress is saved in this browser only. Download it to keep a backup or to move to another device."}</p>
   <div class="row"><button data-export>Download progress (.json)</button><button data-copy>Copy progress as text</button>
   <label class="btn">Import progress<input type="file" accept="application/json" data-import hidden></label><button data-reset>Reset progress</button></div><p data-msg class="mut small" role="status"></p></section>` : ""}
  ${admin ? `<section class="panel" aria-labelledby="h-man"><h2 id="h-man">Manage</h2><div class="row"><a class="btn" href="#studio">${icon("studio")}Room Studio</a>${Sync.configured ? `<a class="btn" href="#members">${icon("members")}Members</a>` : ""}<a class="btn" href="#rooms">${icon("rooms")}All rooms</a></div></section>` : ""}`;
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
  const msg = t => { const m = document.querySelector("#view [data-msg]"); if (m) m.textContent = t; announce(t); };
  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if ("signout" in b.dataset) Sync.signOut();
    if ("syncnow" in b.dataset) Sync.syncNow();
    if ("export" in b.dataset) { const blob = new Blob([JSON.stringify(Store.s, null, 1)], { type: "application/json" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${Store.roomId || "room"}-progress-${new Date().toISOString().slice(0, 10)}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); msg("Download started. If nothing happened, use Copy progress as text."); }
    if ("copy" in b.dataset) copyText(b, JSON.stringify(Store.s));
    if ("reset" in b.dataset) { if (b.dataset.arm) { Store.reset(); ctx.refresh(); msg(`Progress in ${ROOM.title} cleared. Your study plan settings were kept.`); } else { b.dataset.arm = 1; b.textContent = "Click again to erase this room's progress"; } }
  });
  el.addEventListener("change", async e => {
    if (e.target.matches("[data-appearance]")) { Prefs.set({ theme: e.target.value }); window.dispatchEvent(new Event("sr:theme")); announce("Appearance changed."); }
    if (!e.target.matches("[data-import]")) return;
    try { const o = JSON.parse(await e.target.files[0].text()); if (o.version !== 2) throw 0; Store.replace(o); ctx.refresh(); msg("Progress imported."); }
    catch { msg("That file isn't a progress download from Study Rooms."); }
  });
}
