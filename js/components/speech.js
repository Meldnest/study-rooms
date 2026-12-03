// Read aloud with the browser's built-in voices (Web Speech API), so every room has audio,
// including AI-generated rooms with no recorded tracks. Free, offline-capable on most devices.
import { esc } from "../util.js";

const ok = () => "speechSynthesis" in window;
let speaking = null;
export const chapterText = c => [c.t + ".", c.s, ...c.p].join(" ").replace(/`/g, "").replace(/[→]/g, ", then ");

export function speakButton(c) {
  if (!ok()) return "";
  return `<div class="row small speak"><button data-speak="${c.n}" aria-label="Read this chapter aloud">▶ Read aloud</button>
   <label class="inl">Speed <select data-srate aria-label="Reading speed"><option>0.9</option><option selected>1</option><option>1.15</option><option>1.3</option></select></label></div>`;
}
export function speak(text, rate = 1, onend) {
  if (!ok()) return false;
  speechSynthesis.cancel();
  // Long texts are split into sentences: some browsers stop after ~15 s of one utterance.
  const parts = text.match(/[^.!?]+[.!?]*/g) || [text];
  parts.forEach((t, i) => { const u = new SpeechSynthesisUtterance(t.trim()); u.rate = rate; if (i === parts.length - 1) u.onend = () => { speaking = null; onend?.(); }; speechSynthesis.speak(u); });
  return true;
}
export const stopSpeaking = () => { if (ok()) speechSynthesis.cancel(); speaking = null; };

export function bindSpeak(root, getText = n => null) {
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-speak]"); if (!b) return;
    if (speaking === b) { stopSpeaking(); b.textContent = "▶ Read aloud"; return; }
    root.querySelectorAll("[data-speak]").forEach(x => x.textContent = "▶ Read aloud");
    const text = getText(+b.dataset.speak) || b.dataset.text || b.closest("article, .lesson")?.innerText.replace(/Copy\n/g, "") || "";
    const rate = +((b.parentElement.querySelector("[data-srate]") || root.querySelector("[data-srate]"))?.value || 1);
    speaking = b; b.textContent = "■ Stop";
    speak(text, rate, () => { b.textContent = "▶ Read aloud"; });
  });
  window.addEventListener("hashchange", stopSpeaking, { once: true });
}
export { esc };
