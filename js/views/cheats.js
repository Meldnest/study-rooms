// Cheat sheet (a tab of Resources): the essentials to know cold, each block with a Copy button.
import { CHEAT, label } from "../room.js";
import { Store } from "../store.js";
import { esc, copyText } from "../util.js";

export function renderCheats(el) {
  if (!Store.s.cheatsSeen) { Store.s.cheatsSeen = Date.now(); Store.save(); }
  el.innerHTML = `<h2>${esc(label("cheats", "Cheat sheet"))}</h2><p class="mut">${esc(label("cheatsIntro", "The essentials to know cold."))}</p>${CHEAT.length ? "" : `<p class="empty">This room has no cheat sheet yet.</p>`}
  <div class="cols">${CHEAT.map(([h, l]) => `<div><h3>${esc(h)}</h3><pre><button class="copy" aria-label="Copy ${esc(h)} commands">Copy</button><code>${esc(l.join("\n"))}</code></pre></div>`).join("")}</div>`;
  el.addEventListener("click", e => { const b = e.target.closest(".copy"); if (b) copyText(b, b.parentElement.querySelector("code").textContent); });
}
