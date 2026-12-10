#!/usr/bin/env node
// Refresh vendor/h5p/ (the self-hosted H5P player and content types used by chapter activities).
//
//   node scripts/vendor-h5p.mjs --libraries <folder of H5P libraries> --player <h5p-standalone dist folder>
//
// --libraries: a folder holding prebuilt H5P libraries named like "H5P.DragText-1.10" (for example the H5P Hub
//   builds in Lumi's assets/h5p/libraries, https://github.com/Lumieducation/Lumi). --player: the dist/ folder of the
//   npm package h5p-standalone (`npm pack h5p-standalone@<version>`).
// Copies only what runs in the browser: library.json, semantics.json, licence files, the preloaded scripts and styles,
// and the fonts and images those styles use (no EOT or SVG fonts). Then writes vendor/h5p/content-defaults.json: the
// default settings and English labels of each content type, read from its semantics.json, which js/h5p.js merges
// under every activity. See vendor/h5p/README.md.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "vendor/h5p");
// The content types activities can use (js/activities.js TYPES) and the version each one is pinned to.
export const CONTENT_TYPES = { "H5P.DragText": "1.10", "H5P.Blanks": "1.14", "H5P.MarkTheWords": "1.11", "H5P.SortParagraphs": "0.11", "H5P.Summary": "1.10" };

const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const LIBS = arg("--libraries"), PLAYER = arg("--player");
if (!LIBS || !PLAYER) { console.error("usage: node scripts/vendor-h5p.mjs --libraries <dir> --player <dist dir>"); process.exit(2); }

const readJSON = f => JSON.parse(fs.readFileSync(f, "utf8"));
const folder = d => `${d.machineName}-${d.majorVersion}.${d.minorVersion}`;
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };

// 1. dependency closure of the content types
const needed = new Map();
(function walk(names) {
  for (const name of names) {
    if (needed.has(name)) continue;
    const dir = path.join(LIBS, name);
    if (!fs.existsSync(path.join(dir, "library.json"))) throw new Error(`missing library ${name} in ${LIBS}`);
    const lib = readJSON(path.join(dir, "library.json"));
    needed.set(name, lib);
    walk((lib.preloadedDependencies || []).map(folder));
  }
})(Object.entries(CONTENT_TYPES).map(([m, v]) => `${m}-${v}`));

// 2. copy the runtime files of each library
fs.rmSync(path.join(OUT, "libraries"), { recursive: true, force: true });
let files = 0, bytes = 0;
// Old-browser font formats (EOT, SVG fonts) are never requested by current browsers, so they stay out.
const OLD_FONT = (ref, format) => /\.eot$/i.test(ref) || /^(svg|embedded-opentype)$/i.test(format || "");
for (const [name, lib] of needed) {
  const src = path.join(LIBS, name), dst = path.join(OUT, "libraries", name), keep = new Set(["library.json"]);
  for (const f of fs.readdirSync(src)) if (/^(semantics\.json|LICEN[CS]E.*|README.*)$/i.test(f)) keep.add(f);
  for (const x of [...(lib.preloadedJs || []), ...(lib.preloadedCss || [])]) keep.add(x.path);
  for (const x of lib.preloadedCss || []) {
    const css = fs.readFileSync(path.join(src, x.path), "utf8");
    for (const m of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)(?:\s*format\(\s*['"]?([a-z-]+)['"]?\s*\))?/gi)) {
      const ref = m[1].replace(/[?#].*$/, "");
      if (/^(data:|https?:|\/\/)/.test(ref) || OLD_FONT(ref, m[2])) continue;
      const rel = path.posix.normalize(path.posix.join(path.posix.dirname(x.path), ref));
      if (!rel.startsWith("..") && fs.existsSync(path.join(src, rel))) keep.add(rel);
    }
  }
  for (const rel of keep) { const s = path.join(src, rel); if (fs.existsSync(s)) { copy(s, path.join(dst, rel)); files++; bytes += fs.statSync(s).size; } }
}

// 3. the player (h5p-standalone dist)
fs.rmSync(path.join(OUT, "player"), { recursive: true, force: true });
fs.cpSync(PLAYER, path.join(OUT, "player"), { recursive: true, filter: s => !/\.d\.ts$/.test(s) });
const lic = path.join(PLAYER, "..", "LICENSE");
if (fs.existsSync(lic)) copy(lic, path.join(OUT, "player", "LICENSE"));

// 4. default settings and labels from semantics.json. A group with a single field stores that field's value directly
// (H5P's own rule), lists start empty, and fields without a default are left out.
function defaultsOf(fields) {
  const o = {};
  for (const f of fields) { const v = defaultOf(f); if (v !== undefined) o[f.name] = v; }
  return o;
}
function defaultOf(f) {
  switch (f.type) {
    case "group": { if (f.fields.length === 1) return defaultOf(f.fields[0]); const o = defaultsOf(f.fields); return Object.keys(o).length ? o : undefined; }
    case "list": return [];
    case "boolean": return f.default ?? false;
    case "text": case "select": case "number": return f.default;
    default: return undefined;                       // library, image, audio, video, file: not used by activities
  }
}
const defaults = {};
for (const [m, v] of Object.entries(CONTENT_TYPES)) defaults[`${m} ${v}`] = defaultsOf(readJSON(path.join(LIBS, `${m}-${v}`, "semantics.json")));
fs.writeFileSync(path.join(OUT, "content-defaults.json"), JSON.stringify(defaults, null, 1) + "\n");

// 5. versions, for the README
const versions = [...needed.values()].map(l => `${folder(l)} (${l.majorVersion}.${l.minorVersion}.${l.patchVersion}, licence ${l.license || "MIT (H5P Group)"})`).sort();
fs.writeFileSync(path.join(OUT, "libraries", "VERSIONS.txt"), versions.join("\n") + "\n");
console.log(`vendor/h5p: ${needed.size} libraries, ${files} files, ${(bytes / 1024).toFixed(0)} KB; player copied; content-defaults.json written.`);
