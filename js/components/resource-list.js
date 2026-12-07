// ResourceList: provided links + audio transcripts + your own additions, grouped by type,
// with search, type chips, domain, level and free-only filters. Opening one is tracked.
import { Store } from "../store.js";
import { DOM } from "../room.js";
import { esc, relDay, announce } from "../util.js";

const TYPES = { course: "Courses", video: "Videos", book: "Books", podcast: "Podcasts", docs: "Docs", lab: "Labs", notes: "Notes and transcripts", pdf: "PDFs", custom: "Your own" };
const F = { room: null, q: "", types: new Set(), dom: "", free: false, level: "" };

export function allResources(catalog) {
  const tr = catalog.audio.map(a => ({ id: "t-" + a.id, title: "Transcript: " + a.title, provider: "This study room", type: "notes", audio: a.id, domains: [a.domain], chapters: a.chapters, free: true, level: "all", notes: a.transcript }));
  return [...catalog.resources, ...tr, ...(Store.s.custom || []).map(r => ({ ...r, custom: true }))];
}
const match = r => {
  const q = F.q.toLowerCase();
  return (!q || [r.title, r.provider, r.notes, r.type].join(" ").toLowerCase().includes(q))
    && (!F.types.size || F.types.has(r.type))
    && (!F.dom || r.domains?.includes(F.dom) || r.domains?.includes("ALL"))
    && (!F.free || r.free)
    && (!F.level || r.level === "all" || r.level === F.level);
};

export function renderResources(el, catalog, { preset } = {}) {
  if (F.room !== Store.roomId) Object.assign(F, { room: Store.roomId, q: "", types: new Set(), dom: "", free: false, level: "" });   // filters belong to one room
  if (preset) Object.assign(F, preset);
  let list = allResources(catalog);
  const repaint = () => { list = allResources(catalog); paint(); };
  el.innerHTML = `<p class="mut">Everything outside the app that helps: courses, videos, books, podcasts, docs and labs, plus the transcript of every audio track. Opening a link counts toward your progress.${catalog.resources.some(r => r.url) && catalog.generated ? " Links in AI-generated rooms may be wrong: check them." : ""}</p>
  <div class="filters" role="search">
   <label class="inl grow"><span class="sr">Search resources</span><input type="search" placeholder="Search: helm, podcast, gateway…" value="${esc(F.q)}" data-q></label>
   <select data-dom aria-label="Exam domain"><option value="">All domains</option>${Object.entries(DOM).map(([k, [n]]) => `<option value="${k}" ${F.dom === k ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>
   <select data-level aria-label="Level"><option value="">Any level</option>${["new", "experienced", "expert"].map(l => `<option ${F.level === l ? "selected" : ""}>${l}</option>`).join("")}</select>
   <label class="inl"><input type="checkbox" data-free ${F.free ? "checked" : ""}> Free only</label></div>
  <div class="chips" role="group" aria-label="Resource types">${Object.entries(TYPES).filter(([k]) => list.some(r => r.type === k)).map(([k, t]) => `<button class="chip" data-type="${k}" aria-pressed="${F.types.has(k)}">${t}</button>`).join("")}</div>
  <div data-out aria-live="polite"></div>
  <details class="panel addres"><summary>Add your own resource (e.g. a link to a course PDF)</summary>
   <form data-add class="row"><input required name="title" placeholder="Title" aria-label="Title"><input name="url" type="url" placeholder="https://…" aria-label="URL">
   <select name="type" aria-label="Type">${Object.entries(TYPES).filter(([k]) => k !== "custom").map(([k, t]) => `<option value="${k}">${t}</option>`).join("")}</select>
   <select name="dom" aria-label="Domain"><option value="ALL">All domains</option>${Object.entries(DOM).map(([k, [n]]) => `<option value="${k}">${esc(n)}</option>`).join("")}</select><button class="pri">Add</button></form></details>`;
  const out = el.querySelector("[data-out]");
  const paint = () => {
    const shown = list.filter(match);
    const groups = Object.keys(TYPES).map(t => [t, shown.filter(r => r.type === t)]).filter(([, l]) => l.length);
    out.innerHTML = shown.length ? groups.map(([t, l]) => `<section class="rgroup"><h2 class="h3">${TYPES[t]} <span class="mut small">${l.length}</span></h2><ul class="rlist">${l.map(item).join("")}</ul></section>`).join("")
      : `<p class="empty">No resources match. Clear a filter or search for something broader.</p>`;
  };
  const item = r => {
    const o = Store.s.resources[r.id];
    const tags = (r.domains || []).map(d => d === "ALL" ? "All domains" : DOM[d]?.[0].split(",")[0].split(" &")[0]).filter(Boolean);
    return `<li class="res"><div class="rhead">${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener" data-open="${esc(r.id)}">${esc(r.title)}</a>` : `<span class="rt">${esc(r.title)}</span>`}
     <span class="badge ${r.free ? "free" : ""}">${r.free ? "Free" : "Paid"}</span>${o ? `<span class="mut small">opened ${relDay(o.openedAt) === "today" ? "today" : "before"}</span>` : ""}</div>
     <div class="mut small">${esc(r.provider || "")}${r.level && r.level !== "all" ? " · " + esc(r.level) : ""}${r.chapters?.length ? " · Ch " + r.chapters.join(", ") : ""}</div>
     ${r.notes ? (r.type === "notes" ? `<details data-open-d="${esc(r.id)}"><summary>Read</summary><p class="transcript">${esc(r.notes)}</p></details>` : `<p class="small">${esc(r.notes)}</p>`) : ""}
     <div class="chips">${tags.map(t => `<span class="tag">${esc(t)}</span>`).join("")}${r.custom ? `<button class="linkbtn" data-del="${esc(r.id)}">Remove</button>` : ""}</div></li>`;
  };
  el.addEventListener("input", e => { if (e.target.matches("[data-q]")) { F.q = e.target.value; paint(); } });
  el.addEventListener("change", e => {
    if (e.target.matches("[data-dom]")) F.dom = e.target.value;
    if (e.target.matches("[data-level]")) F.level = e.target.value;
    if (e.target.matches("[data-free]")) F.free = e.target.checked;
    paint();
  });
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-type],[data-open],[data-del]"); if (!b) return;
    if (b.dataset.type) { F.types.has(b.dataset.type) ? F.types.delete(b.dataset.type) : F.types.add(b.dataset.type); b.setAttribute("aria-pressed", F.types.has(b.dataset.type)); paint(); }
    if (b.dataset.open) { Store.s.resources[b.dataset.open] = { openedAt: Date.now() }; Store.markActiveDay(); Store.save(); }
    if (b.dataset.del) { Store.s.custom = Store.s.custom.filter(r => r.id !== b.dataset.del); Store.save(); repaint(); }
  });
  el.addEventListener("toggle", e => { const d = e.target.closest?.("[data-open-d]"); if (d && d.open) { Store.s.resources[d.dataset.openD] = { openedAt: Date.now() }; Store.save(); } }, true);
  el.querySelector("[data-add]").addEventListener("submit", e => {
    e.preventDefault(); const fd = new FormData(e.target);
    Store.s.custom.push({ id: "u-" + Date.now(), title: fd.get("title"), url: fd.get("url") || null, type: fd.get("type"), provider: "Added by you", domains: [fd.get("dom")], free: true, level: "all" });
    Store.save(); e.target.reset(); repaint(); announce("Added to your library.");
  });
  paint();
}
