// Listen: all audio lessons and spoken drills, with continue-listening and per-track progress.
import { Store } from "../store.js";
import { trackHTML, bindPlayers } from "../components/audio-player.js";
import { esc, clock } from "../util.js";
import { CH } from "../room.js";
import { bindSpeak, chapterText, voicePanel, bindVoicePanel } from "../components/speech.js";

export function renderListen(el, ctx, params = {}) {
  const A = ctx.catalog.audio;
  const cont = A.filter(a => { const s = Store.s.audio[a.id]; return s && !s.done && s.pos > 5; });
  const done = A.filter(a => Store.s.audio[a.id]?.done).length;
  el.innerHTML = `<h2>Listen</h2>
  <p class="mut">${A.length ? `${A.length} recorded tracks, ${Math.round(A.reduce((s, a) => s + (a.durationSec || 0), 0) / 60)} minutes. ${done} completed. Your place in each track is saved. Drills pause before each answer: say it out loud.` : "This room has no recorded audio yet. Use Read aloud below."}</p>
  ${cont.length ? `<section class="panel"><h3>Continue listening</h3>${cont.map(a => trackHTML(a, { compact: true })).join("")}</section>` : ""}
  ${A.some(a => a.kind === "lesson") ? `<h3>Lessons</h3><div class="tracks">${A.filter(a => a.kind === "lesson" && !cont.includes(a)).map(a => trackHTML(a)).join("")}</div>` : ""}
  ${A.some(a => a.kind === "drill") ? `<h3>Spoken flashcard drills</h3><div class="tracks">${A.filter(a => a.kind === "drill" && !cont.includes(a)).map(a => trackHTML(a)).join("")}</div>` : ""}
  ${A.length ? `<p class="note">Recorded audio is narration written for this room; check exact syntax in the lessons.</p>` : ""}
  <h3>Read any chapter aloud</h3><p class="mut small">Works for every room, including new ones. Choose the voice and speed once; Read aloud on each Learn page uses them too.</p>
   ${voicePanel()}
   <ol class="items">${CH.map(c => `<li class="item"><span class="k k-audio">Ch ${c.n}</span><span class="it"><b>${esc(c.t)}</b></span><button data-speak="${c.n}" aria-label="Read chapter ${c.n} aloud">▶ Read aloud</button></li>`).join("")}</ol>`;
  bindPlayers(el, A);
  bindSpeak(el, n => chapterText(CH.find(x => x.n === n)));
  bindVoicePanel(el);
  if (params.track) {
    const card = el.querySelector(`[data-track="${CSS.escape(params.track)}"]`);
    if (card) { card.scrollIntoView({ block: "center" }); card.classList.add("flash"); const au = card.querySelector("audio"); if (params.autoplay) au.play().catch(() => {}); au.focus(); }
  }
}
export { esc, clock };
