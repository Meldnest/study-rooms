#!/usr/bin/env node
// Build the deployable site into _site/ (what GitHub Pages serves). Runs in CI on every push and pull request.
//   node scripts/build.mjs           validate + build _site/
//   node scripts/build.mjs --check   validate only, and refresh rooms/index.json for local development
// What it does:
//   1. Finds every room folder (rooms/<id>/room.json) and validates it against the room spec. Errors fail the build.
//   2. Checks the audio files each room lists actually exist.
//   3. Generates rooms/index.json from the folders: adding a room = adding a folder, nothing else to edit.
//   4. Stamps the offline cache name in sw.js with the commit, so installed copies pick up every release.
//   5. Writes js/firebase-config.js from FIREBASE_* environment variables (GitHub repository variables), if set.
//   6. Writes version.json (commit, time, rooms) for the in-app "new version" notice and Publishing status.
import fs from "node:fs";
import path from "node:path";
import { validateRoom } from "../js/roomspec.js";
import { validateConcepts } from "../js/concepts.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CHECK_ONLY = process.argv.includes("--check");
const OUT = path.join(ROOT, "_site");
const SITE = ["index.html", "sw.js", "manifest.webmanifest", "icon.svg", ".nojekyll", "css", "js", "rooms", "vendor"];
const sha = (process.env.GITHUB_SHA || "").slice(0, 7) || "local-" + Date.now().toString(36);
const log = (...a) => console.log(...a), fail = [];

// 1–3: rooms
const roomsDir = path.join(ROOT, "rooms");
const rooms = [];
for (const id of fs.readdirSync(roomsDir).sort()) {
  const file = path.join(roomsDir, id, "room.json");
  if (!fs.existsSync(file)) continue;
  let pack;
  try { pack = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { fail.push(`rooms/${id}/room.json is not valid JSON: ${e.message}`); continue; }
  const { errors, warnings } = validateRoom(pack);
  if (pack.id !== id) errors.push(`folder name "${id}" must equal the room id "${pack.id}"`);
  for (const a of pack.audio || []) if (a.file && !/^https?:/.test(a.file) && !fs.existsSync(path.join(roomsDir, id, a.file))) errors.push(`audio file missing: rooms/${id}/${a.file}`);
  errors.forEach(e => fail.push(`rooms/${id}: ${e}`));
  warnings.forEach(w => log(`  warning  rooms/${id}: ${w}`));
  if (!errors.length) rooms.push({ id, path: `rooms/${id}/`, title: pack.title, subtitle: pack.subtitle || "", exam: pack.exam?.shortName || "", color: pack.theme?.color || "#326ce5",
    version: pack.version || "", updated: pack.source?.updated || pack.source?.reviewedAt || "", reviewed: pack.source?.type === "generated" ? !!pack.source?.reviewed : true });
  log(`${errors.length ? "✗" : "✓"} rooms/${id}  ${pack.title}  (${(pack.chapters || []).length} chapters, ${(pack.cards || []).length} cards, ${(pack.questions || []).length} questions)`);
}
if (!rooms.length) fail.push("No valid rooms found under rooms/.");

// The shared concept map (rooms/concepts.json, docs/LIFELONG-LEARNING.md): errors fail the build; chapters in the
// repo's rooms that name a concept the map doesn't have are warnings (team rooms are checked in Room Studio).
const conceptsFile = path.join(roomsDir, "concepts.json");
if (fs.existsSync(conceptsFile)) {
  let reg = null;
  try { reg = JSON.parse(fs.readFileSync(conceptsFile, "utf8")); } catch (e) { fail.push(`rooms/concepts.json is not valid JSON: ${e.message}`); }
  if (reg) {
    const { errors, warnings } = validateConcepts(reg);
    errors.forEach(e => fail.push(`rooms/concepts.json: ${e}`)); warnings.forEach(w => log(`  warning  rooms/concepts.json: ${w}`));
    const known = new Set((reg.concepts || []).map(c => c.id));
    for (const r of rooms) { const pack = JSON.parse(fs.readFileSync(path.join(roomsDir, r.id, "room.json"), "utf8"));
      for (const c of pack.chapters || []) for (const id of c.concepts || []) if (!known.has(id)) log(`  warning  rooms/${r.id}: chapter ${c.n} names unknown concept "${id}"`); }
    log(`${errors.length ? "✗" : "✓"} rooms/concepts.json  ${(reg.concepts || []).length} concepts in ${(reg.areas || []).length} areas`);
  }
}
if (fail.length) { console.error("\nBuild failed:\n" + fail.map(f => "  - " + f).join("\n")); process.exit(1); }
const index = JSON.stringify({ rooms }, null, 1) + "\n";
fs.writeFileSync(path.join(roomsDir, "index.json"), index);           // keep the committed copy in step for local use
if (CHECK_ONLY) { log(`\nAll ${rooms.length} room(s) valid. rooms/index.json refreshed.`); process.exit(0); }

// copy the site
fs.rmSync(OUT, { recursive: true, force: true });
for (const p of SITE) { const src = path.join(ROOT, p); if (fs.existsSync(src)) fs.cpSync(src, path.join(OUT, p), { recursive: true }); }

// 4: cache stamp
const swPath = path.join(OUT, "sw.js");
fs.writeFileSync(swPath, fs.readFileSync(swPath, "utf8").replace(/const SHELL = "[^"]+"/, `const SHELL = "sr-shell-${sha}"`));

// 5: Firebase settings from repository variables
const env = process.env;
if (env.FIREBASE_API_KEY && env.FIREBASE_PROJECT_ID) {
  const cfg = { firebase: { apiKey: env.FIREBASE_API_KEY, authDomain: env.FIREBASE_AUTH_DOMAIN || `${env.FIREBASE_PROJECT_ID}.firebaseapp.com`, projectId: env.FIREBASE_PROJECT_ID, appId: env.FIREBASE_APP_ID || undefined } };
  fs.writeFileSync(path.join(OUT, "js/firebase-config.js"), `// Written by scripts/build.mjs from repository variables.\nexport default ${JSON.stringify(cfg, null, 2)};\n`);
  log("✓ multi-user on: Firebase settings from repository variables");
} else log("• single-user build (no FIREBASE_* repository variables, or js/firebase-config.js as committed)");

// 6: version
fs.writeFileSync(path.join(OUT, "version.json"), JSON.stringify({ sha, builtAt: new Date().toISOString(), rooms: rooms.map(r => r.id) }) + "\n");
log(`\nBuilt _site/ (${sha}) with ${rooms.length} room(s).`);
