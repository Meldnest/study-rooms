// Publishing rooms to the repository through the GitHub API (stand-in GitHub). Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
globalThis.localStorage ??= mem(); globalThis.sessionStorage ??= mem();
const { Publisher, detectRepo, tokenUrl } = await import("../js/publisher.js");
const cka = JSON.parse(readFileSync(new URL("../rooms/cka/room.json", import.meta.url)));

// Minimal GitHub: refs, commits, blobs, trees, pulls, contents, runs.
function fakeGitHub({ token = "good", existing = ["rooms/cka/room.json", "rooms/cka/audio/00-exam-briefing.mp3"] } = {}) {
  const calls = [], refs = { "heads/main": "c0" }, commits = { c0: { tree: { sha: "t0" } } };
  let n = 0;
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url), path = u.pathname, method = init.method || "GET", body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method, path, body, auth: init.headers?.Authorization });
    const ok = j => ({ ok: true, status: 200, text: async () => JSON.stringify(j) }), no = (s, m) => ({ ok: false, status: s, text: async () => JSON.stringify({ message: m }) });
    if (init.headers?.Authorization !== `Bearer ${token}`) return no(401, "Bad credentials");
    let m;
    if (path === "/repos/Meldnest/study-rooms") return ok({ full_name: "Meldnest/study-rooms", default_branch: "main", private: false, permissions: { push: true } });
    if ((m = path.match(/git\/ref\/heads\/(.+)$/))) return ok({ object: { sha: refs["heads/" + m[1]] } });
    if ((m = path.match(/git\/commits\/(\w+)$/))) return ok(commits[m[1]]);
    if (path.endsWith("/git/blobs")) return ok({ sha: "b" + ++n });
    if ((m = path.match(/git\/trees\/(\w+)$/))) return ok({ tree: existing.map(p => ({ path: p, type: "blob" })) });
    if (path.endsWith("/git/trees")) return ok({ sha: "t" + ++n });
    if (path.endsWith("/git/commits")) { const sha = "c" + ++n; commits[sha] = { tree: { sha: body.tree } }; return ok({ sha }); }
    if (path.endsWith("/git/refs") && method === "POST") { refs[body.ref.replace("refs/", "")] = body.sha; return ok({}); }
    if ((m = path.match(/git\/refs\/heads\/(.+)$/)) && method === "PATCH") { refs["heads/" + m[1]] = body.sha; return ok({}); }
    if (path.endsWith("/pulls") && method === "POST") return ok({ number: 7, html_url: "https://github.com/Meldnest/study-rooms/pull/7" });
    if (path.endsWith("/pulls")) return ok([{ number: 7, title: "Add room: X", html_url: "u7", head: { ref: "room/x-1", sha: "s7" } }, { number: 8, title: "Code change", html_url: "u8", head: { ref: "fix", sha: "s8" } }]);
    if (path.endsWith("/actions/runs")) return ok({ workflow_runs: [{ head_sha: "s7", status: "completed", conclusion: "success", head_branch: "room/x-1", event: "pull_request" }, { head_sha: "abcdef123", status: "in_progress", head_branch: "main", event: "push", html_url: "r", updated_at: "2026-12-03T10:00:00Z" }] });
    if ((m = path.match(/contents\/(.+)$/))) return existing.includes(decodeURIComponent(m[1])) ? ok({}) : no(404, "Not Found");
    if (path.match(/pulls\/\d+\/merge$/)) return ok({ merged: true });
    return no(404, "Not Found");
  };
  return { calls, refs };
}

test("detects the repository from the GitHub Pages address", () => {
  assert.equal(detectRepo({ hostname: "meldnest.github.io", pathname: "/study-rooms/" }), "meldnest/study-rooms");
  assert.equal(detectRepo({ hostname: "localhost", pathname: "/" }), "");
});
test("token link pre-fills exactly the permissions publishing needs", () => {
  const u = new URL(tokenUrl("Meldnest/study-rooms"));
  assert.equal(u.searchParams.get("contents"), "write"); assert.equal(u.searchParams.get("pull_requests"), "write");
  assert.equal(u.searchParams.get("actions"), "read"); assert.equal(u.searchParams.get("target_name"), "Meldnest");
});

test("publishing a new room opens a pull request with one commit", async () => {
  const gh = fakeGitHub();
  Publisher.save({ repo: "Meldnest/study-rooms", token: "good", mode: "pr", remember: false });
  const pack = { ...structuredClone(cka), id: "togaf-10", title: "TOGAF 10 Study Room", audio: [], source: { type: "generated", reviewed: false, generatedBy: { model: "m" } } };
  const r = await Publisher.publishRoom(pack, { audio: [{ file: "audio/intro.mp3", blob: new Blob([new Uint8Array([1, 2, 3])]) }] });
  assert.equal(r.mode, "pr"); assert.equal(r.number, 7);
  const tree = gh.calls.find(c => c.path.endsWith("/git/trees") && c.method === "POST").body;
  assert.equal(tree.base_tree, "t0");
  assert.deepEqual(tree.tree.map(t => t.path), ["rooms/togaf-10/room.json", "rooms/togaf-10/audio/intro.mp3"]);
  const blobs = gh.calls.filter(c => c.path.endsWith("/git/blobs"));
  assert.equal(blobs[1].body.encoding, "base64"); assert.equal(blobs[1].body.content, "AQID");
  const pr = gh.calls.find(c => c.path.endsWith("/pulls") && c.method === "POST").body;
  assert.match(pr.title, /^Add room: TOGAF 10/); assert.match(pr.head, /^room\/togaf-10-/); assert.equal(pr.base, "main");
  assert.match(pr.body, /not yet reviewed/);
  assert.equal(gh.refs["heads/main"], "c0", "main is untouched until the PR is merged");
  assert.ok(gh.calls.every(c => c.auth === "Bearer good"));
});

test("direct mode moves main to the new commit; existing rooms say Update", async () => {
  const gh = fakeGitHub();
  Publisher.save({ mode: "direct" });
  const r = await Publisher.publishRoom(structuredClone(cka));
  assert.equal(r.mode, "direct"); assert.equal(gh.refs["heads/main"], r.commit);
  assert.match(gh.calls.find(c => c.path.endsWith("/git/commits") && c.method === "POST").body.message, /^Update room: CKA/);
  Publisher.save({ mode: "pr" });
});

test("removing a room deletes every file in its folder in one commit", async () => {
  const gh = fakeGitHub();
  await Publisher.unpublishRoom("cka");
  const tree = gh.calls.find(c => c.path.endsWith("/git/trees") && c.method === "POST").body.tree;
  assert.deepEqual(tree.map(t => [t.path, t.sha]), [["rooms/cka/room.json", null], ["rooms/cka/audio/00-exam-briefing.mp3", null]]);
});

test("status lists room pull requests with their pipeline result, and the latest deploy", async () => {
  fakeGitHub();
  const s = await Publisher.status();
  assert.deepEqual(s.pulls.map(p => [p.number, p.check]), [[7, "passed"]]);
  assert.equal(s.deploy.state, "running"); assert.equal(s.deploy.sha, "abcdef1");
  assert.deepEqual(await Publisher.merge(7), { merged: true });
});

test("clear errors for a bad token and a read-only token", async () => {
  fakeGitHub({ token: "other" });
  await assert.rejects(Publisher.check(), /refused the token \(401\)/);
  fakeGitHub();
  globalThis.fetch = (f => async (u, i) => /\/repos\/Meldnest\/study-rooms$/.test(new URL(u).pathname) ? { ok: true, status: 200, text: async () => JSON.stringify({ full_name: "x", permissions: { pull: true } }) } : f(u, i))(globalThis.fetch);
  await assert.rejects(Publisher.check(), /can't write/);
});

test("token is kept for this tab only unless remembered", () => {
  Publisher.save({ token: "secret", remember: false });
  assert.equal(localStorage.getItem("sr3:publish"), null); assert.match(sessionStorage.getItem("sr3:publish"), /secret/);
  Publisher.forget(); assert.equal(sessionStorage.getItem("sr3:publish"), null);
});
