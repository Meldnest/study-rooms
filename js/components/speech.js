// Read aloud: chapter text through the reading voice chosen on this device (components/voice.js), at 0.8× to 2×.
// speakButton + bindSpeak put Read aloud and a speed control on a page; voicePanel + bindVoicePanel are the
// "Reading voice" settings on Listen (voice source, voice, quality, speed, natural pauses, preview, Gemini key).
import { esc, announce } from "../util.js";
import { LLM } from "../llm.js";
import { speakText, stopVoice, setLiveRate, voiceSettings, saveVoiceSettings, clampRate, rateOptions, deviceVoices, rankVoices, readingLang, isNatural, GEMINI_VOICES, GEMINI_MODELS } from "./voice.js";

const canSpeak = () => "speechSynthesis" in window || voiceSettings().engine === "gemini";
let speakingBtn = null;

// Title, summary and each key point as their own paragraphs, so the reader pauses between them.
export const chapterText = c => [c.t, c.s, ...(c.L?.principles || []), ...(c.L?.underTheHood || []), ...(c.p || [])].filter(Boolean).join("\n\n");

export function speakButton(c) {
  if (!canSpeak()) return "";
  return `<div class="row small speak"><button data-speak="${c.n}" aria-label="Read this chapter aloud">▶ Read aloud</button>
   <label class="inl">Speed <select data-srate aria-label="Reading speed">${rateOptions(voiceSettings().rate)}</select></label>
   <a href="#listen">Voice settings</a><span class="mut" data-snote role="status"></span></div>`;
}

const start = b => { b.dataset.label ||= b.textContent; speakingBtn = b; b.textContent = "■ Stop"; };
const reset = b => { if (b) b.textContent = b.dataset.label || "▶ Read aloud"; if (speakingBtn === b) speakingBtn = null; };
export function stopSpeaking() { stopVoice(); reset(speakingBtn); }

export function bindSpeak(root, getText = () => null) {
  const note = msg => { if (msg) announce(msg); root.querySelectorAll("[data-snote]").forEach(n => n.textContent = msg); };
  root.addEventListener("click", e => {
    const b = e.target.closest("[data-speak]"); if (!b) return;
    if (speakingBtn === b) return stopSpeaking();
    stopSpeaking(); note("");
    const text = getText(+b.dataset.speak) || b.dataset.text || b.closest("article, .lesson")?.innerText.replace(/Copy\n/g, "") || "";
    start(b);
    speakText(text, () => reset(b), { onNotice: note });
  });
  // One speed for every Read aloud on this device; a change applies to the reading in progress too.
  root.addEventListener("change", e => {
    if (!e.target.matches("[data-srate]")) return;
    const r = clampRate(e.target.value); saveVoiceSettings({ rate: r }); setLiveRate(r);
    root.querySelectorAll("[data-srate]").forEach(s => s.value = String(r));
  });
  window.addEventListener("hashchange", stopSpeaking, { once: true });
}

export function voicePanel() {
  const s = voiceSettings(), gem = s.engine === "gemini", key = !!LLM.key("gemini");
  const dev = gem ? " hidden" : "", gm = gem ? "" : " hidden";
  return `<section class="panel voicebox" aria-labelledby="vh"><h3 id="vh">Reading voice</h3>
   <p class="mut small">How chapters are read to you. These settings stay on this device.</p>
   <div class="vgrid">
    <label>Voice source <select data-v-engine>
     <option value="device"${gem ? "" : " selected"}>This device's voices (free)</option>
     <option value="gemini"${gem ? " selected" : ""}>Gemini studio voices (your Gemini key)</option></select></label>
    <label data-v-dev${dev}>Voice <select data-v-voice><option>Loading voices…</option></select></label>
    <label data-v-gem${gm}>Studio voice <select data-v-gvoice>${GEMINI_VOICES.map(([n, d]) => `<option value="${n}"${n === s.gvoice ? " selected" : ""}>${n} · ${d}</option>`).join("")}</select></label>
    <label data-v-gem${gm}>Quality <select data-v-gmodel>${GEMINI_MODELS.map(([m, d]) => `<option value="${m}"${m === s.gmodel ? " selected" : ""}>${d}</option>`).join("")}</select></label>
    <label>Speed <select data-srate aria-label="Reading speed">${rateOptions(s.rate)}</select></label>
   </div>
   <div class="row small"><label class="inl"><input type="checkbox" data-v-pauses${s.pauses ? " checked" : ""}> Natural pauses between sentences and sections</label>
    <button data-v-preview>▶ Preview</button><span class="mut" data-snote role="status"></span></div>
   <div data-v-gem${gm}>
    <div class="row small vkey" data-v-keyrow${key ? " hidden" : ""}><label>Gemini API key <input type="password" data-v-key placeholder="AIza…" autocomplete="off"></label>
     <label class="inl"><input type="checkbox" data-v-remember${LLM.settings.remember ? " checked" : ""}> Remember on this device</label>
     <button data-v-savekey>Save key</button><a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Get a key</a></div>
    <p class="mut small">Google makes the audio with your key, and it's kept on this device so each chapter is generated once. The key stays in this browser and is sent only to Google.${key ? ` <button class="linkbtn small" data-v-forget>Remove the key</button>` : ""}</p>
   </div>
   <p class="mut small" data-v-dev${dev}>Voices marked <b>natural</b> sound best. On a Mac, add Premium or Enhanced voices in System Settings → Accessibility → Spoken Content → System voice → Manage voices. Microsoft Edge has free “Natural” online voices.</p>
  </section>`;
}

export function bindVoicePanel(root) {
  const box = root.querySelector(".voicebox"); if (!box) return;
  const note = msg => { if (msg) announce(msg); box.querySelector("[data-snote]").textContent = msg; };
  const fill = async () => {
    const sel = box.querySelector("[data-v-voice]"); if (!sel || !box.isConnected) return;
    const ranked = rankVoices(await deviceVoices(), readingLang()), cur = voiceSettings().voice;
    const chosen = ranked.some(v => v.name === cur) ? cur : ranked[0]?.name;
    sel.innerHTML = ranked.length ? ranked.map((v, i) => `<option value="${esc(v.name)}"${v.name === chosen ? " selected" : ""}>${esc(v.name)}${isNatural(v) ? " · natural" : ""}${v.localService === false ? " · online" : ""}${i === 0 ? " · best here" : ""}</option>`).join("")
      : `<option value="">No voices on this device: try Gemini studio voices</option>`;
  };
  fill();
  if ("speechSynthesis" in window) speechSynthesis.addEventListener("voiceschanged", fill);
  const show = engine => {
    box.querySelectorAll("[data-v-dev]").forEach(e => e.hidden = engine === "gemini");
    box.querySelectorAll("[data-v-gem]").forEach(e => e.hidden = engine !== "gemini");
  };
  box.addEventListener("change", e => {
    const t = e.target;
    if (t.matches("[data-v-engine]")) { stopSpeaking(); saveVoiceSettings({ engine: t.value }); show(t.value); note(""); }
    if (t.matches("[data-v-voice]")) saveVoiceSettings({ voice: t.value });
    if (t.matches("[data-v-gvoice]")) saveVoiceSettings({ gvoice: t.value });
    if (t.matches("[data-v-gmodel]")) saveVoiceSettings({ gmodel: t.value });
    if (t.matches("[data-v-pauses]")) saveVoiceSettings({ pauses: t.checked });
  });
  box.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if ("vPreview" in b.dataset) {
      if (speakingBtn === b) return stopSpeaking();
      stopSpeaking(); note(""); start(b);
      const r = voiceSettings().rate;
      speakText(`This is how chapters will sound at ${r === 1 ? "normal speed" : r + " times speed"}. kubectl applies YAML manifests, and etcd keeps the cluster's state. If you can follow this comfortably, keep this speed.`,
        () => reset(b), { onNotice: note });
    }
    if ("vSavekey" in b.dataset) {
      const input = box.querySelector("[data-v-key]"), v = input.value.trim();
      if (!v) return note("Paste your Gemini API key first.");
      LLM.save({ keys: { ...LLM.settings.keys, gemini: v }, remember: box.querySelector("[data-v-remember]").checked });
      input.value = ""; box.querySelector("[data-v-keyrow]").hidden = true;
      note("Key saved on this device. Press Preview to hear the studio voice.");
    }
    if ("vForget" in b.dataset) {
      LLM.save({ keys: { ...LLM.settings.keys, gemini: "" } });
      box.querySelector("[data-v-keyrow]").hidden = false; b.remove(); note("Gemini key removed from this device.");
    }
  });
}
export { esc };
