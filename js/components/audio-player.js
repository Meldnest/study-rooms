// AudioPlayer: native <audio controls> (keyboard + screen-reader accessible) plus skip,
// speed, download and offline buttons. Saves position per track; 90% listened = complete,
// which schedules spaced review at 1/3/7 days.
import { Store, Prefs } from "../store.js";
import { Review } from "../review.js";
import { esc, clock, announce } from "../util.js";
import { rateOptions, clampRate } from "./voice.js";

let playing = null;
// One playback speed (0.8× to 2×) for every recorded track on this device; pitch stays natural when sped up.
const playRate = () => clampRate(Prefs.get().playRate || 1);
const applyRate = (el, r) => { el.preservesPitch = true; el.defaultPlaybackRate = r; el.playbackRate = r; };
export const isAudioPlaying = () => !!playing && !playing.paused;

export function trackHTML(a, { compact = false } = {}) {
  const st = Store.s.audio[a.id] || {};
  const pctL = Math.min(100, Math.round((st.listened || 0) / a.durationSec * 100));
  return `<article class="track ${st.done ? "isdone" : ""}" data-track="${esc(a.id)}" aria-labelledby="tt-${esc(a.id)}">
   <div class="trackhead"><h3 id="tt-${esc(a.id)}">${esc(a.title)}</h3>
   <span class="mut small">${a.kind === "drill" ? "Spoken drill" : "Lesson"} · ${clock(a.durationSec)} · ${st.done ? "✓ completed" : pctL ? pctL + "% listened" : "not started"}${Store.s.offline[a.id] ? " · saved offline" : ""}</span></div>
   <div class="bar thin" aria-hidden="true"><i style="width:${pctL}%"></i></div>
   <audio controls preload="none" src="${esc(a.file)}" data-audio="${esc(a.id)}" aria-label="${esc(a.title)}"></audio>
   <div class="row small">
    <button data-skip="-15" aria-label="Back 15 seconds">−15s</button><button data-skip="30" aria-label="Forward 30 seconds">+30s</button>
    <label class="inl">Speed <select data-rate aria-label="Playback speed">${rateOptions(playRate())}</select></label>
    <a class="btn" href="${esc(a.file)}" download aria-label="Download ${esc(a.title)}">Download</a>
    ${"caches" in window ? `<button data-offline="${esc(a.id)}" ${Store.s.offline[a.id] ? "disabled" : ""}>${Store.s.offline[a.id] ? "Offline ✓" : "Save offline"}</button>` : ""}
   </div>
   ${compact ? "" : `<details><summary>Transcript</summary><p class="transcript">${esc(a.transcript)}</p></details>`}
  </article>`;
}

export function bindPlayers(root, audioList) {
  const byId = Object.fromEntries(audioList.map(a => [a.id, a]));
  root.querySelectorAll("audio[data-audio]").forEach(el => {
    const id = el.dataset.audio, a = byId[id];
    let lastSave = 0;
    applyRate(el, playRate());
    const st = () => Store.s.audio[id] || (Store.s.audio[id] = { pos: 0, listened: 0, done: false });
    el.addEventListener("loadedmetadata", () => { const p = Store.s.audio[id]?.pos || 0; if (p > 3 && p < el.duration - 3) el.currentTime = p; });
    el.addEventListener("play", () => { if (playing && playing !== el) playing.pause(); playing = el; if (el.preload === "none") el.preload = "metadata"; });
    el.addEventListener("pause", () => { st().pos = el.currentTime; st().at = Date.now(); Store.save(); });
    el.addEventListener("timeupdate", () => {
      const s = st(); s.listened = Math.max(s.listened || 0, el.currentTime);
      if (Date.now() - lastSave > 5000) { s.pos = el.currentTime; s.at = lastSave = Date.now(); Store.save(); }
      if (!s.done && el.duration && el.currentTime / el.duration >= 0.9) complete(id, a);
    });
    el.addEventListener("ended", () => { st().pos = 0; st().at = Date.now(); complete(id, a); });
  });
  root.addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b) return;
    const card = b.closest("[data-track]"); const el = card?.querySelector("audio");
    if (b.dataset.skip && el) { el.currentTime = Math.max(0, el.currentTime + +b.dataset.skip); }
    if (b.dataset.offline) {
      const a = byId[b.dataset.offline]; b.textContent = "Saving…"; b.disabled = true;
      try { const c = await caches.open("cka-audio-v1"); await c.add(a.file); Store.s.offline[a.id] = true; Store.save(); b.textContent = "Offline ✓"; announce(`${a.title} saved for offline listening`); }
      catch (err) { b.textContent = "Save offline"; b.disabled = false; announce("Could not save offline here"); }
    }
  });
  root.addEventListener("change", e => {
    if (!e.target.matches("[data-rate]")) return;
    const r = clampRate(e.target.value); Prefs.set({ playRate: r });
    root.querySelectorAll("audio[data-audio]").forEach(el => applyRate(el, r));
    root.querySelectorAll("[data-rate]").forEach(s => s.value = String(r));
  });
}

function complete(id, a) {
  const s = Store.s.audio[id]; if (s.done) return;
  s.done = true; s.doneAt = Date.now();
  Review.schedule(`audio:${id}`, `Listen again: ${a.title}`);
  announce(`${a.title} completed. It will come back for review tomorrow.`);
  Store.save();
}
