// Navigation model, addresses, room colours and the offline file list. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parseHash, hashFor, argFor, paramsFor, groupOf, tabOf, GROUPS, TABS, ROOM_PAGES, APP_PAGES, RESOURCE_TABS } from "../js/nav.js";
import { readableAccent, contrast, DEFAULT_ACCENT } from "../js/color.js";

test("addresses carry the page and its place", () => {
  assert.deepEqual(parseHash("#learn/5"), { route: "learn", arg: "5" });
  assert.deepEqual(parseHash("#cards/hot"), { route: "cards", arg: "hot" });
  assert.deepEqual(parseHash("#Today"), { route: "today", arg: "" });
  assert.deepEqual(parseHash(""), { route: "", arg: "" });
  assert.deepEqual(parseHash("#studio?code=abc"), { route: "studio", arg: "" }, "OpenRouter's sign-in return keeps working");
  assert.deepEqual(parseHash("#learn/%E2%9C%93"), { route: "learn", arg: "✓" });
  assert.deepEqual(parseHash("#learn/%E0%A4%A"), { route: "learn", arg: "%E0%A4%A" }, "a broken escape doesn't throw");
});

test("older addresses still open the right page", () => {
  assert.deepEqual(parseHash("#cheats"), { route: "resources", arg: "cheats" });
  assert.deepEqual(parseHash("#profile"), { route: "account", arg: "" });
  assert.deepEqual(parseHash("#resources"), { route: "resources", arg: "" });
});

test("a page's state goes into its address and comes back out", () => {
  for (const [route, params] of [["learn", { ch: 7 }], ["cards", { deck: "d3" }], ["resources", { tab: "focus" }]]) {
    const h = hashFor(route, argFor(route, params)), back = parseHash(h);
    assert.equal(back.route, route);
    assert.deepEqual(paramsFor(back.route, back.arg), params, h);
  }
  assert.equal(hashFor("quiz", argFor("quiz", { src: "3", autostart: true })), "#quiz", "one-off actions stay out of the address");
  assert.deepEqual(paramsFor("learn", "abc"), {}, "a chapter must be a number");
  assert.deepEqual(paramsFor("resources", "nope"), {}, "unknown tabs fall back to the default");
});

test("every page belongs to exactly one sidebar group and phone tabs cover every room page", () => {
  const grouped = GROUPS.flatMap(g => g.pages);
  assert.equal(new Set(grouped).size, grouped.length, "no page in two groups");
  for (const r of Object.keys(ROOM_PAGES)) { assert.ok(groupOf(r), r); assert.ok(tabOf(r), r); }
  for (const r of ["studio", "members"]) assert.equal(groupOf(r), "manage");
  assert.equal(TABS.length, 4, "four bottom tabs on phones");
  assert.ok(!tabOf("rooms") && !tabOf("account"), "app pages live in the header, not the bottom tabs");
  assert.equal(Object.keys(ROOM_PAGES).length, 9);
  assert.ok(Object.keys(APP_PAGES).every(r => !ROOM_PAGES[r]));
  assert.deepEqual(RESOURCE_TABS.map(t => t[0]), ["cheats", "focus", "library"]);
});

test("room colours stay readable under white text (WCAG AA) and keep their hue", () => {
  for (const c of ["#326ce5", "#c2410c", "#5b3c88", "#0e6b8a"]) assert.equal(readableAccent(c), c, `${c} already passes`);
  for (const c of ["#f59e0b", "#22c55e", "#38bdf8", "#ffffff", "#e8710a"]) {
    const out = readableAccent(c);
    assert.ok(contrast(out, "#ffffff") >= 4.5, `${c} -> ${out}`);
    const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), [r2, g2, b2] = [1, 3, 5].map(i => parseInt(out.slice(i, i + 2), 16));
    if (c !== "#ffffff") assert.ok(Math.abs(r2 / Math.max(1, g2) - r / Math.max(1, g)) < 0.15 || Math.abs(b2 / Math.max(1, g2) - b / Math.max(1, g)) < 0.15, `${c} keeps its hue (${out})`);
  }
  assert.equal(readableAccent("red"), DEFAULT_ACCENT);
  assert.equal(readableAccent(undefined), DEFAULT_ACCENT);
});

test("the offline cache lists every app file, and only files that exist", () => {
  const root = new URL("..", import.meta.url).pathname;
  const sw = readFileSync(join(root, "sw.js"), "utf8");
  const files = JSON.parse(sw.match(/const FILES = (\[[\s\S]*?\]);/)[1]);
  const walk = d => readdirSync(join(root, d)).flatMap(f => statSync(join(root, d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]);
  for (const f of walk("js").filter(f => f.endsWith(".js"))) assert.ok(files.includes(f), `sw.js FILES is missing ${f}`);
  for (const f of files.filter(f => f !== "./")) assert.ok(existsSync(join(root, f)), `sw.js FILES lists ${f}, which doesn't exist`);
  for (const f of ["index.html", "css/app.css"]) assert.ok(files.includes(f));
});

test("index.html has the icons and landmarks the shell uses", () => {
  const root = new URL("..", import.meta.url).pathname, html = readFileSync(join(root, "index.html"), "utf8");
  const icons = new Set([...html.matchAll(/<symbol id="i-([a-z]+)"/g)].map(m => m[1]));
  for (const p of [...Object.values(ROOM_PAGES), ...Object.values(APP_PAGES), ...TABS]) assert.ok(icons.has(p.icon), `missing icon ${p.icon}`);
  for (const id of ["main", "view", "side", "tabbar", "gtabs", "banner", "timerPop", "roomBtn", "acctBtn", "timerBtn", "focusToggle"]) assert.ok(html.includes(`id="${id}"`), id);
  assert.ok(!/<h1/.test(html), "each page renders its own h1");
});
