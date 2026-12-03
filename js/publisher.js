// Publish rooms to the site's Git repository straight from Room Studio, using the GitHub REST API
// with an admin's fine-grained token (kept on this device only, like LLM keys).
// One publish = one commit containing rooms/<id>/room.json (+ any audio), either
//   • as a pull request (default: checked by the pipeline, merged by a person), or
//   • directly on the main branch (live in ~1 minute).
// The pipeline (.github/workflows/pipeline.yml) validates, rebuilds rooms/index.json and deploys, so
// nothing else needs editing. See docs/PUBLISHING.md.
const STORE = "sr3:publish";
const API = "https://api.github.com";

const load = () => { try { return JSON.parse(localStorage.getItem(STORE) || sessionStorage.getItem(STORE) || "{}"); } catch (e) { return {}; } };

// meldnest.github.io/study-rooms/ → Meldnest/study-rooms
export function detectRepo(loc = globalThis.location) {
  const h = loc?.hostname || "", seg = (loc?.pathname || "").split("/").filter(Boolean)[0];
  if (h.endsWith(".github.io")) return `${h.split(".")[0]}/${seg || h}`;
  return "";
}
export function tokenUrl(repo) {
  const owner = (repo || "").split("/")[0];
  const q = new URLSearchParams({ name: "Study Rooms publishing", description: `Room Studio: publish rooms to ${repo || "the study-rooms repo"}. Choose "Only select repositories" → the site repo.`, ...(owner ? { target_name: owner } : {}), expires_in: "90", contents: "write", pull_requests: "write", actions: "read" });
  return `https://github.com/settings/personal-access-tokens/new?${q}`;
}

export const Publisher = {
  get settings() { return { repo: detectRepo(), branch: "main", mode: "pr", token: "", remember: false, ...load() }; },
  save(patch) {
    const s = { ...this.settings, ...patch };
    try { localStorage.removeItem(STORE); sessionStorage.removeItem(STORE); (s.remember ? localStorage : sessionStorage).setItem(STORE, JSON.stringify(s)); } catch (e) {}
    return s;
  },
  forget() { try { localStorage.removeItem(STORE); sessionStorage.removeItem(STORE); } catch (e) {} },
  get connected() { const s = this.settings; return !!(s.token && /^[\w.-]+\/[\w.-]+$/.test(s.repo)); },

  async check() {
    const s = this.settings, r = await gh(`/repos/${s.repo}`);
    const canPush = !!(r.permissions?.push || r.permissions?.admin || r.permissions?.maintain);
    if (!canPush) throw new Error(`The token can read ${s.repo} but can't write to it. Give it Contents: Read and write, and Pull requests: Read and write, on this repository.`);
    return { repo: r.full_name, defaultBranch: r.default_branch, private: r.private, pages: r.has_pages };
  },

  // files: [{ path, text } | { path, blob }]  → one commit on top of the branch
  async commit(files, message, { mode = this.settings.mode, branchName, prTitle, prBody } = {}) {
    const s = this.settings, base = s.branch;
    const ref = await gh(`/repos/${s.repo}/git/ref/heads/${base}`);
    const parent = ref.object.sha;
    const baseTree = (await gh(`/repos/${s.repo}/git/commits/${parent}`)).tree.sha;
    const tree = [];
    for (const f of files) {
      if (f.delete) { tree.push({ path: f.path, mode: "100644", type: "blob", sha: null }); continue; }
      const blob = f.blob ? { content: await toBase64(f.blob), encoding: "base64" } : { content: f.text, encoding: "utf-8" };
      const b = await gh(`/repos/${s.repo}/git/blobs`, { method: "POST", body: blob });
      tree.push({ path: f.path, mode: "100644", type: "blob", sha: b.sha });
    }
    const t = await gh(`/repos/${s.repo}/git/trees`, { method: "POST", body: { base_tree: baseTree, tree } });
    const c = await gh(`/repos/${s.repo}/git/commits`, { method: "POST", body: { message, tree: t.sha, parents: [parent] } });
    if (mode === "direct") {
      await gh(`/repos/${s.repo}/git/refs/heads/${base}`, { method: "PATCH", body: { sha: c.sha } });
      return { mode, commit: c.sha, url: `https://github.com/${s.repo}/commit/${c.sha}` };
    }
    const branch = branchName || `room/${stamp()}`;
    await gh(`/repos/${s.repo}/git/refs`, { method: "POST", body: { ref: `refs/heads/${branch}`, sha: c.sha } });
    const pr = await gh(`/repos/${s.repo}/pulls`, { method: "POST", body: { title: prTitle || message.split("\n")[0], head: branch, base, body: prBody || message } });
    return { mode, commit: c.sha, branch, number: pr.number, url: pr.html_url };
  },

  async publishRoom(pack, { mode, audio = [], note = "" } = {}) {
    const id = pack.id, existing = await this.exists(`rooms/${id}/room.json`);
    const p = { ...pack, source: { ...(pack.source || {}), updated: new Date().toISOString().slice(0, 10) } };
    const files = [{ path: `rooms/${id}/room.json`, text: JSON.stringify(p, null, 1) + "\n" }, ...audio.map(a => ({ path: `rooms/${id}/${a.file}`, blob: a.blob }))];
    const verb = existing ? "Update" : "Add", stats = `${pack.chapters.length} chapters, ${pack.cards.length} flashcards, ${pack.questions.length} questions, ${(pack.papers || []).reduce((n, x) => n + x.tasks.length, 0)} practice tasks${audio.length ? `, ${audio.length} audio files` : ""}`;
    const gen = pack.source?.type === "generated" ? `\n\nAI-generated with ${pack.source.generatedBy?.model || "a model"}; ${pack.source.reviewed ? "reviewed in Room Studio." : "**not yet reviewed**: check facts before merging."}` : "";
    return this.commit(files, `${verb} room: ${pack.title}`, { mode, branchName: `room/${id}-${stamp()}`, prTitle: `${verb} room: ${pack.title}`,
      prBody: `${verb === "Add" ? "Adds" : "Updates"} \`rooms/${id}/room.json\` (${stats}).${gen}${note ? `\n\n${note}` : ""}\n\nPublished from Room Studio. The pipeline validates the room against the spec; merging deploys it.` });
  },
  async unpublishRoom(id, { mode } = {}) {
    const s = this.settings, ref = await gh(`/repos/${s.repo}/git/ref/heads/${s.branch}`);
    const tree = await gh(`/repos/${s.repo}/git/trees/${ref.object.sha}?recursive=1`);
    const files = tree.tree.filter(x => x.type === "blob" && x.path.startsWith(`rooms/${id}/`)).map(x => ({ path: x.path, delete: true }));
    if (!files.length) throw new Error(`rooms/${id} isn't in the repository.`);
    return this.commit(files, `Remove room: ${id}`, { mode, branchName: `room/remove-${id}-${stamp()}` });
  },
  async exists(path) { const s = this.settings; try { await gh(`/repos/${s.repo}/contents/${path}?ref=${s.branch}`); return true; } catch (e) { if (/404/.test(e.message)) return false; throw e; } },

  // Open room pull requests with their pipeline result, and the latest deploy.
  async status() {
    const s = this.settings;
    const [prs, runs] = await Promise.all([gh(`/repos/${s.repo}/pulls?state=open&per_page=30`), gh(`/repos/${s.repo}/actions/runs?per_page=15`).catch(() => ({ workflow_runs: [] }))]);
    const run = sha => runs.workflow_runs.find(r => r.head_sha === sha);
    const deploy = runs.workflow_runs.find(r => r.head_branch === s.branch && r.event !== "pull_request");
    return {
      pulls: prs.filter(p => p.head.ref.startsWith("room/")).map(p => ({ number: p.number, title: p.title, url: p.html_url, check: runState(run(p.head.sha)) })),
      deploy: deploy ? { state: runState(deploy), url: deploy.html_url, at: deploy.updated_at, sha: deploy.head_sha.slice(0, 7) } : null,
    };
  },
  async merge(number) { const s = this.settings; return gh(`/repos/${s.repo}/pulls/${number}/merge`, { method: "PUT", body: { merge_method: "squash" } }); },
};

const runState = r => !r ? "pending" : r.status !== "completed" ? "running" : r.conclusion === "success" ? "passed" : r.conclusion || "failed";
const stamp = () => new Date().toISOString().replace(/[-:T]/g, "").slice(0, 12);
async function toBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer()); let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}
async function gh(path, { method = "GET", body } = {}) {
  const s = Publisher.settings;
  let res;
  try { res = await fetch(API + path, { method, headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(s.token ? { Authorization: `Bearer ${s.token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
  catch (e) { throw new Error("Couldn't reach GitHub. Check your connection."); }
  const text = await res.text(); let j = null; try { j = JSON.parse(text); } catch (e) {}
  if (!res.ok) {
    const m = j?.message || text.slice(0, 160);
    if (res.status === 401) throw new Error("GitHub refused the token (401). It may have expired: create a new one.");
    if (res.status === 403 || res.status === 404 && /git\/|pulls|contents/.test(path) && method !== "GET") throw new Error(`GitHub refused (${res.status}): ${m}. The token needs Contents and Pull requests: Read and write on this repository.`);
    throw new Error(`GitHub ${res.status}: ${m}`);
  }
  return j;
}
