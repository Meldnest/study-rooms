// Reading voice: text made speakable, sentence pauses, voice ranking, speeds, Gemini request and audio. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { speakable, segments, chunkForTTS, rankVoices, voiceScore, isNatural, clampRate, RATES, rateOptions, pcmToWav, isWav, geminiBody, geminiError, GEMINI_VOICES } from "../js/components/voice.js";
import { chapterText } from "../js/components/speech.js";

test("tech terms and symbols are said the way people say them", () => {
  assert.equal(speakable("Run `kubectl apply -f app.yaml --dry-run=client`; etcd stores YAML and JSON."),
    "Run kube control apply f app.yaml dry-run equals client; et-see-dee stores yamel and jason.");
  assert.equal(speakable("CI/CD → GitOps, e.g. Argo CD; 30% vs 70% & ~5 GiB"), "C I, C D, then Git Ops, for example, Argo CD; 30 percent versus 70 percent and about 5 gigabytes");
  assert.equal(speakable("Edit /etc/hosts with read/write access; sudo systemctl restart nginx."), "Edit etc hosts with read write access; sue-doo system control restart engine-x.");
  assert.equal(speakable("Weights: 1.5 and -3 stay; a - b stays."), "Weights: 1.5 and -3 stay; a - b stays.");
});

test("sentences pause briefly; paragraphs and key points pause longer", () => {
  const s = segments("Argo CD\n\nIt syncs apps. Version 2.5 adds waves! Ready?\n\nPrune deletes resources");
  assert.deepEqual(s, [
    { text: "Argo CD.", pause: "section" },
    { text: "It syncs apps.", pause: "sentence" }, { text: "Version 2.5 adds waves!", pause: "sentence" }, { text: "Ready?", pause: "section" },
    { text: "Prune deletes resources.", pause: "section" }]);
  const long = segments("A, ".repeat(150) + "end.");
  assert.ok(long.length > 1 && long.every(x => x.text.length <= 220));
  assert.deepEqual(segments(""), []);
});

test("chapter text puts the title, summary and each key point in its own paragraph", () => {
  assert.equal(chapterText({ t: "Sync waves", s: "Order matters.", p: ["Lower waves first", "Hooks run by phase"] }), "Sync waves\n\nOrder matters.\n\nLower waves first\n\nHooks run by phase");
});

test("Gemini clips: a short first clip, then larger ones, nothing lost", () => {
  const segs = Array.from({ length: 40 }, (_, i) => ({ text: `Sentence number ${i} explains one idea clearly.`, pause: i % 5 === 4 ? "section" : "sentence" }));
  const c = chunkForTTS(segs, 350, 1500);
  assert.ok(c[0].length <= 350 && c.slice(1).every(x => x.length <= 1500) && c.length >= 2);
  assert.equal(c.join(" ").replace(/\s+/g, " "), segs.map(s => s.text).join(" "));
  assert.match(c[0], /\n\n/);                                          // a section break inside a clip stays a paragraph break
});

test("the most natural voices come first; novelty and robotic voices last; other languages left out", () => {
  const v = (name, lang, local = true) => ({ name, lang, localService: local, voiceURI: name });
  const mac = [v("Daniel (English (United Kingdom))", "en-GB"), v("Bad News", "en-US"), v("Eddy (English (United States))", "en-US"), v("Samantha", "en-US"),
    v("Google US English", "en-US", false), v("Google UK English Female", "en-GB", false), v("Zarvox", "en-US"), v("Amélie", "fr-CA")];
  const names = rankVoices(mac, "en-US").map(x => x.name);
  assert.deepEqual(names.slice(0, 3), ["Google US English", "Google UK English Female", "Samantha"]);
  assert.deepEqual(names.slice(-3), ["Eddy (English (United States))", "Bad News", "Zarvox"]);
  assert.ok(!names.includes("Amélie"));
  const edge = [v("Microsoft David - English (United States)", "en-US"), v("Microsoft Aria Online (Natural) - English (United States)", "en-US", false), v("Ava (Premium)", "en-US")];
  assert.deepEqual(rankVoices(edge, "en-US").map(x => x.name.split(" ")[0]), ["Microsoft", "Ava", "Microsoft"]);
  assert.equal(rankVoices(edge, "en-US")[0].name, "Microsoft Aria Online (Natural) - English (United States)");
  assert.ok(isNatural({ name: "Ava (Premium)" }) && !isNatural({ name: "Samantha" }));
  assert.ok(voiceScore(v("Samantha", "en-US")) > voiceScore(v("Daniel", "en-GB")));
});

test("speeds run from 0.8× to 2× in tenths", () => {
  assert.deepEqual(RATES, [0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2]);
  assert.equal(clampRate(2.5), 2); assert.equal(clampRate(0.5), 0.8); assert.equal(clampRate("1.25"), 1.3); assert.equal(clampRate("abc"), 1); assert.equal(clampRate(1.7), 1.7);
  assert.match(rateOptions(1.4), /<option value="1.4" selected>1.4×<\/option>/);
  assert.equal((rateOptions(1).match(/<option/g) || []).length, 13);
});

test("Gemini request, errors and audio", () => {
  assert.deepEqual(geminiBody("Hi.", "Charon", "warm"), { contents: [{ role: "user", parts: [{ text: "Hi.", speech_metadata: { style: "warm" } }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { voice: "Charon" } } } });
  assert.deepEqual(geminiBody("Hi.", "Kore", "", "prebuilt").generationConfig.speechConfig, { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } });
  assert.equal(geminiBody("Hi.", "Kore", "").contents[0].parts[0].speech_metadata, undefined);
  assert.match(geminiError(403), /didn't accept the key/); assert.match(geminiError(429), /limit/); assert.match(geminiError(404), /Faster/);
  const pcm = new Uint8Array([1, 0, 2, 0, 3, 0]), wav = pcmToWav(pcm, 24000);
  assert.equal(String.fromCharCode(...wav.slice(0, 4)), "RIFF"); assert.equal(String.fromCharCode(...wav.slice(8, 12)), "WAVE");
  const d = new DataView(wav.buffer);
  assert.equal(d.getUint32(24, true), 24000); assert.equal(d.getUint16(34, true), 16); assert.equal(d.getUint32(40, true), 6); assert.equal(wav.length, 50);
  assert.ok(isWav(wav) && !isWav(pcm));
  assert.equal(GEMINI_VOICES.length, 30);
});
