// Listen: all audio lessons and spoken drills, with continue-listening and per-track progress.
import { Store } from "../store.js";
import { trackHTML, bindPlayers } from "../components/audio-player.js";
import { esc, clock } from "../util.js";
import { CH } from "../room.js";
import { bindSpeak, chapterText, voicePanel, bindVoicePanel } from "../components/speech.js";
import { pageHead } from "../components/page.js";
import { ROOM } from "../room.js";

export function renderListen(el, ctx, params = {}) {
  const A = ctx.catalog.audio;
  const cont = A.filter(a => { const s = Store.s.audio[a.id]; return s && !s.done && s.pos > 5; });
  const done = A.filter(a => Store.s.audio[a.id]?.done).length;
  el.innerHTML = `${pageHead({ title: "Listen", eyebrow: ROOM.title, lead: A.length ? `${A.length} recorded tracks, ${Math.round(A.reduce((s, a) => s + (a.durationSec || 0), 0) / 60)} minutes, ${done} completed. Your place in each track is saved; drills pause before each answer so you can say it out loud.` : "This room has no recorded audio. Any chapter can be read aloud to you below." })}
  ${cont.length ? `<section class="panel" aria-labelledby="h-cont"><h2 id="h-cont">Continue listening</h2>${cont.map(a => trackHTML(a, { compact: true })).join("")}</section>` : ""}
  ${A.some(a => a.kind === "lesson") ? `<h2>Lessons</h2><div class="tracks">${A.filter(a => a.kind === "lesson" && !cont.includes(a)).map(a => trackHTML(a)).join("")}</div>` : ""}
  ${A.some(a => a.kind === "drill") ? `<h2>Spoken flashcard drills</h2><div class="tracks">${A.filter(a => a.kind === "drill" && !cont.includes(a)).map(a => trackHTML(a)).join("")}</div>` : ""}
  ${A.length ? `<p class="note">Recorded audio is narration written for this room; check exact syntax in the lessons.</p>` : ""}
  <h2 class="mt">Read any chapter aloud</h2><p class="mut small">Works for every room, including new ones. Choose the voice and speed once; Read aloud on each Learn page uses them too.</p>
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
