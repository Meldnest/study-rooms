// Voice: how the rooms read text aloud, with two engines.
//   device – the browser's own voices: free, and offline on most devices. The most natural installed voice is picked for
//            you (Natural/Neural, Premium, Siri, Enhanced, then Google's online voices; novelty and robotic voices last),
//            and you can choose another.
//   gemini – Google's Gemini speech voices with your own Gemini API key, called straight from this browser. Each clip is
//            cached on this device, so a chapter is generated once and replays free, offline too.
// Both read sentence by sentence with short pauses, say common tech terms the way people do, and run from 0.8× to 2×.
// Settings stay on this device (voices differ between devices). The UI lives in speech.js.
import { Prefs } from "../store.js";
import { LLM } from "../llm.js";

export const RATES = [0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2];
export const clampRate = r => { const n = Number(r); return Number.isFinite(n) && n > 0 ? Math.min(2, Math.max(0.8, Math.round(n * 10) / 10)) : 1; };
export const rateOptions = sel => RATES.map(r => `<option value="${r}"${Math.abs(r - sel) < 0.01 ? " selected" : ""}>${r === 1 ? "1× normal" : r + "×"}</option>`).join("");

// Gemini's 30 prebuilt voices, the clearest narrators first, each with Google's one-word description.
export const GEMINI_VOICES = [["Charon", "Informative"], ["Sadaltager", "Knowledgeable"], ["Rasalgethi", "Informative"], ["Iapetus", "Clear"], ["Erinome", "Clear"],
  ["Achird", "Friendly"], ["Sulafat", "Warm"], ["Schedar", "Even"], ["Kore", "Firm"], ["Vindemiatrix", "Gentle"], ["Algieba", "Smooth"], ["Despina", "Smooth"],
  ["Callirrhoe", "Easy-going"], ["Umbriel", "Easy-going"], ["Aoede", "Breezy"], ["Zephyr", "Bright"], ["Autonoe", "Bright"], ["Puck", "Upbeat"], ["Laomedeia", "Upbeat"],
  ["Orus", "Firm"], ["Alnilam", "Firm"], ["Achernar", "Soft"], ["Enceladus", "Breathy"], ["Gacrux", "Mature"], ["Pulcherrima", "Forward"], ["Zubenelgenubi", "Casual"],
  ["Sadachbia", "Lively"], ["Leda", "Youthful"], ["Fenrir", "Excitable"], ["Algenib", "Gravelly"]];
export const GEMINI_MODELS = [["gemini-3.8-flash-tts", "Best quality"], ["gemini-3.8-flash-lite-tts", "Faster"]];
const STYLE = "warm, clear and conversational";

const DEFAULTS = { engine: "device", voice: "", rate: 1, pauses: true, gvoice: "Charon", gmodel: "gemini-3.8-flash-tts" };
export const voiceSettings = () => ({ ...DEFAULTS, ...(Prefs.get().voice || {}) });
export const saveVoiceSettings = patch => Prefs.set({ voice: { ...voiceSettings(), ...patch } }).voice;

// ---- Text: say it the way a person would ----
const SAY = [
  [/\bkubectl\b/gi, "kube control"], [/\bkubeadm\b/gi, "kube admin"], [/\bkubelet\b/gi, "kube let"], [/\bk8s\b/gi, "Kubernetes"],
  [/\betcdctl\b/gi, "et-see-dee control"], [/\betcdutl\b/gi, "et-see-dee util"], [/\betcd\b/gi, "et-see-dee"],
  [/\bYAML\b/g, "yamel"], [/\bJSON\b/g, "jason"], [/\bnginx\b/gi, "engine-x"], [/\bsudo\b/g, "sue-doo"],
  [/\bsystemctl\b/g, "system control"], [/\bjournalctl\b/g, "journal control"], [/\bsysctl\b/g, "sys control"], [/\bsystemd\b/g, "system-dee"],
  [/\bchmod\b/g, "change mode"], [/\bchown\b/g, "change owner"], [/\bRBAC\b/g, "R-back"], [/\bSELinux\b/g, "S E Linux"],
  [/\bDevSecOps\b/g, "Dev Sec Ops"], [/\bGitOps\b/g, "Git Ops"], [/\bDevOps\b/g, "Dev Ops"], [/\bCI\/CD\b/g, "C I, C D"],
  [/\be\.g\.,?/gi, "for example,"], [/\bi\.e\.,?/gi, "that is,"], [/\betc\./g, "et cetera."], [/\bvs\.?(?=\s)/gi, "versus"],
  [/(\d+(?:\.\d+)?)\s?GiB\b/g, "$1 gigabytes"], [/(\d+(?:\.\d+)?)\s?MiB\b/g, "$1 megabytes"], [/(\d)\s?%/g, "$1 percent"],
  [/\s*(?:->|→)\s*/g, ", then "], [/\s*(?:>=|≥)\s*/g, " at least "], [/\s*(?:<=|≤)\s*/g, " at most "], [/\s*&\s*/g, " and "], [/~\s?(?=\d)/g, "about "],
];
export function speakable(text) {
  let t = String(text || "").replace(/```[\s\S]*?```/g, " ").replace(/[`*]/g, "");
  for (const [re, to] of SAY) t = t.replace(re, to);
  t = t.replace(/(^|[\s(])-{1,2}(?=[a-z])/g, "$1")       // command flags: --dry-run → dry-run
    .replace(/\s*=\s*/g, " equals ").replace(/[_|]/g, " ")
    .replace(/(\w)\/(?=\w)/g, "$1 ").replace(/(^|\s)\/(?=\w)/g, "$1");   // read/write, /etc/hosts
  return t.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
}

// Sentences to speak, each marked with the pause after it: "sentence", or "section" at the end of a paragraph.
// Long sentences are split at commas so no single utterance runs long (some browsers stop after about 15 seconds).
const SENT = /(?<=[.!?]["')\]]?)\s+(?=["'(\[]?[A-Z0-9])/;
export function segments(text, maxLen = 220) {
  const out = [];
  for (const para of speakable(text).split(/\n+/).map(s => s.trim()).filter(Boolean)) {
    const p = /[.!?:;]["')\]]?$/.test(para) ? para : para + ".";
    for (const s of p.split(SENT).map(x => x.trim()).filter(Boolean)) for (const piece of splitLong(s, maxLen)) out.push({ text: piece, pause: "sentence" });
    out[out.length - 1].pause = "section";
  }
  return out;
}
function splitLong(s, max) {
  if (s.length <= max) return [s];
  const parts = []; let cur = "";
  for (const bit of s.split(/(?<=[,;:])\s+/)) { if (cur && (cur + " " + bit).length > max) { parts.push(cur); cur = bit; } else cur = cur ? cur + " " + bit : bit; }
  if (cur) parts.push(cur);
  return parts.flatMap(x => x.length <= max ? [x] : x.match(new RegExp(`.{1,${max}}(?=\\s|$)`, "g")).map(y => y.trim()).filter(Boolean));
}
// Text for the Gemini engine in clips: a short first clip so audio starts quickly, then up to `max` characters each.
export function chunkForTTS(segs, first = 350, max = 1500) {
  const chunks = []; let cur = [], len = 0;
  for (const s of segs) {
    if (cur.length && len + s.text.length > (chunks.length ? max : first)) { chunks.push(cur); cur = []; len = 0; }
    cur.push(s); len += s.text.length + 1;
  }
  if (cur.length) chunks.push(cur);
  return chunks.map(c => c.map((s, i) => s.text + (i === c.length - 1 ? "" : s.pause === "section" ? "\n\n" : " ")).join(""));
}

// ---- Device voices: the most natural first ----
const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Fred|Good News|Hysterical|Jester|Junior|Kathy|Organ|Pipe Organ|Princess|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox)\b/i;
const ELOQUENCE = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i;
const LEGACY = /espeak|Microsoft (David|Zira|Mark|Hazel|George|Susan|Linda|Richard|James|Sean|Heera|Ravi)\b(?![^]*(natural|online))/i;
export const isNatural = v => /\b(natural|neural|premium|enhanced|siri)\b/i.test(`${v?.name || ""} ${v?.voiceURI || ""}`);
export function voiceScore(v, lang = "en-US") {
  const name = v?.name || "", n = `${name} ${v?.voiceURI || ""}`, L = String(v?.lang || "").replace("_", "-").toLowerCase(), want = String(lang).toLowerCase();
  let s = 0;
  if (/\b(natural|neural)\b/i.test(n)) s += 100;
  if (/\bpremium\b/i.test(n)) s += 90;
  if (/\bsiri\b/i.test(n)) s += 85;
  if (/\benhanced\b/i.test(n)) s += 80;
  if (/^google\b/i.test(name)) s += 60;
  if (v?.localService === false) s += 10;
  if (NOVELTY.test(name)) s -= 200;
  if (ELOQUENCE.test(name)) s -= 80;
  if (LEGACY.test(n)) s -= 60;
  return s + (L === want ? 30 : L.slice(0, 2) === want.slice(0, 2) ? 20 : -300);
}
export const rankVoices = (voices, lang = "en-US") => [...(voices || [])]
  .filter(v => String(v.lang || "").toLowerCase().startsWith(String(lang).slice(0, 2).toLowerCase()))
  .sort((a, b) => voiceScore(b, lang) - voiceScore(a, lang) || String(a.name).localeCompare(String(b.name)));
export const readingLang = () => { const l = globalThis.navigator?.language || ""; return /^en\b/i.test(l) ? l : "en-US"; };
export function deviceVoices() {
  if (!("speechSynthesis" in globalThis)) return Promise.resolve([]);
  const now = speechSynthesis.getVoices(); if (now.length) return Promise.resolve(now);
  return new Promise(res => { const done = () => res(speechSynthesis.getVoices()); speechSynthesis.addEventListener("voiceschanged", done, { once: true }); setTimeout(done, 1500); });
}
const pickVoice = async name => { const ranked = rankVoices(await deviceVoices(), readingLang()); return ranked.find(v => v.name === name) || ranked[0] || null; };

// ---- Players: each returns { stop, setRate } and calls done(ok, error) once ----
function devicePlayer(segs, { voice, rate, pauses }, done) {
  let i = 0, r = rate, stopped = false, timer = null;
  const keep = [];                                                      // Chrome drops onend for utterances it garbage-collects
  const gap = s => !pauses ? 0 : (s.pause === "section" ? 550 : 160) / r;
  const next = () => {
    if (stopped) return;
    if (i >= segs.length) { stopped = true; return done(true); }
    const s = segs[i++], u = new SpeechSynthesisUtterance(s.text);
    if (voice) { u.voice = voice; u.lang = voice.lang; }
    u.rate = r; keep.push(u);
    u.onend = () => { if (!stopped) timer = setTimeout(next, gap(s)); };
    u.onerror = e => { if (stopped || e.error === "interrupted" || e.error === "canceled") return; timer = setTimeout(next, 0); };
    speechSynthesis.speak(u);
  };
  speechSynthesis.cancel(); next();
  return { stop() { stopped = true; clearTimeout(timer); speechSynthesis.cancel(); }, setRate(x) { r = x; } };
}

const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
// Call from the click, before any await: Safari only lets an element play later if it first played during the gesture.
export function unlockedAudio() { const a = new Audio(); a.preservesPitch = true; a.src = SILENT; a.play().catch(() => {}); return a; }

function geminiPlayer(chunks, { key, model, voice, rate, pauses, audio }, done) {
  let i = 0, r = rate, stopped = false, timer = null;
  const ctrl = new AbortController(), pending = [], urls = [];
  const clip = k => k < chunks.length ? (pending[k] ||= geminiAudio(chunks[k], { key, model, voice, style: STYLE }, ctrl.signal)) : null;
  audio.preservesPitch = true;
  const play = async () => {
    if (stopped) return;
    if (i >= chunks.length) { stopped = true; return done(true); }
    let blob; try { blob = await clip(i); } catch (e) { if (!stopped) { stopped = true; done(false, e, i); } return; }
    if (stopped) return;
    clip(i + 1)?.catch(() => {});                                       // fetch the next clip while this one plays
    const url = URL.createObjectURL(blob); urls.push(url); i++;
    audio.src = url; audio.defaultPlaybackRate = r; audio.playbackRate = r;
    audio.onended = () => { if (!stopped) timer = setTimeout(play, pauses ? 350 / r : 0); };
    try { await audio.play(); } catch (e) { if (!stopped) { stopped = true; done(false, e, i - 1); } }
  };
  play();
  return { stop() { stopped = true; clearTimeout(timer); ctrl.abort(); audio.pause(); urls.forEach(u => URL.revokeObjectURL(u)); }, setRate(x) { r = x; audio.playbackRate = x; } };
}

// ---- Gemini speech ----
export function geminiBody(text, voice, style, shape = "voice") {
  return { contents: [{ role: "user", parts: [{ text, ...(style ? { speech_metadata: { style } } : {}) }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: shape === "voice" ? { voice } : { prebuiltVoiceConfig: { voiceName: voice } } } } };
}
export function geminiError(status, message = "") {
  if (status === 400 && /api key/i.test(message) || status === 401 || status === 403) return "Gemini didn't accept the key. Check it in Listen → Reading voice.";
  if (status === 404) return "That Gemini speech model isn't available to your key. Try the Faster model.";
  if (status === 429) return "Your Gemini key has hit its limit for now. Try again later.";
  return `Gemini couldn't make the audio (${status}${message ? ": " + message.slice(0, 120) : ""}).`;
}
export const isWav = b => b?.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x41;
// Older Gemini speech models return headerless 16-bit PCM; give it a WAV header so the browser can play it.
export function pcmToWav(pcm, sampleRate = 24000, channels = 1, bits = 16) {
  const out = new Uint8Array(44 + pcm.length), d = new DataView(out.buffer), w = (o, s) => [...s].forEach((c, k) => out[o + k] = c.charCodeAt(0));
  w(0, "RIFF"); d.setUint32(4, 36 + pcm.length, true); w(8, "WAVE"); w(12, "fmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true);
  d.setUint16(22, channels, true); d.setUint32(24, sampleRate, true); d.setUint32(28, sampleRate * channels * bits / 8, true);
  d.setUint16(32, channels * bits / 8, true); d.setUint16(34, bits, true); w(36, "data"); d.setUint32(40, pcm.length, true); out.set(pcm, 44);
  return out;
}
const CACHE = "sr-tts-v1";
const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].slice(0, 16).map(b => b.toString(16).padStart(2, "0")).join("");
let shape = { voice: "voice", style: true };                            // the request shape this key accepted last
async function geminiAudio(text, { key, model, voice, style }, signal) {
  const id = "https://tts.cache/" + await sha(`${model}|${voice}|${style}|${text}`);
  try { const hit = await (await caches.open(CACHE)).match(id); if (hit) return await hit.blob(); } catch (e) {}
  const post = sh => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST", signal, headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(geminiBody(text, voice, sh.style ? style : "", sh.voice)) });
  // If a field isn't accepted (older models name the voice differently, or take no style), try the other shapes once.
  const tries = [shape, { ...shape, voice: shape.voice === "voice" ? "prebuilt" : "voice" }, { ...shape, style: false }, { voice: shape.voice === "voice" ? "prebuilt" : "voice", style: false }];
  let res, msg = "";
  for (const sh of tries) {
    res = await post(sh);
    if (res.ok) { shape = sh; break; }
    msg = await res.json().then(j => j?.error?.message || "").catch(() => "");
    if (res.status !== 400 || /api key/i.test(msg)) break;
  }
  if (!res.ok) throw new Error(geminiError(res.status, msg));
  const part = (await res.json())?.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data);
  if (!part) throw new Error("Gemini sent no audio back.");
  const bytes = Uint8Array.from(atob(part.inlineData.data), c => c.charCodeAt(0));
  const rate = +(/rate=(\d+)/.exec(part.inlineData.mimeType || "")?.[1] || 24000);
  const blob = new Blob([isWav(bytes) ? bytes : pcmToWav(bytes, rate)], { type: "audio/wav" });
  try { await (await caches.open(CACHE)).put(id, new Response(blob, { headers: { "Content-Type": "audio/wav" } })); } catch (e) {}
  return blob;
}

// ---- Speak ----
let current = null;
export const isSpeaking = () => !!current;
export function stopVoice() { const c = current; current = null; c?.stop(); }
export function setLiveRate(r) { current?.setRate(clampRate(r)); }
// Read text aloud with the chosen engine. done(ok) fires once at the end. If Gemini fails, reading carries on with the
// device voice from the clip that failed, and onNotice(message) says why.
export function speakText(text, done = () => {}, { onNotice = () => {}, ...override } = {}) {
  stopVoice();
  const st = { ...voiceSettings(), ...override }, rate = clampRate(st.rate), segs = segments(text);
  if (!segs.length) { done(true); return null; }
  const me = { stop() { this.stopped = true; this.inner?.stop(); }, setRate(x) { this.rate = x; this.inner?.setRate(x); } };
  current = me;
  const finish = ok => { if (current === me) current = null; done(ok); };
  const onDevice = async list => {
    if (!("speechSynthesis" in globalThis)) { onNotice("This browser has no built-in voices."); return finish(false); }
    const voice = await pickVoice(st.voice);
    if (!me.stopped) me.inner = devicePlayer(list, { voice, rate: me.rate || rate, pauses: st.pauses }, finish);
  };
  if (st.engine === "gemini") {
    const key = LLM.key("gemini");
    if (!key) { onNotice("Add your Gemini key under Reading voice to use studio voices. Reading with this device's voice for now."); onDevice(segs); return me; }
    const chunks = chunkForTTS(segs), audio = unlockedAudio();
    me.inner = geminiPlayer(chunks, { key, model: st.gmodel, voice: st.gvoice, rate, pauses: st.pauses, audio }, (ok, err, at = 0) => {
      if (ok || me.stopped) return finish(ok);
      onNotice(`${err?.message || "Gemini didn't answer."} Reading with this device's voice instead.`);
      onDevice(segments(chunks.slice(at).join("\n\n")));
    });
    return me;
  }
  onDevice(segs);
  return me;
}
