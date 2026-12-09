// Concept map (#concepts, #concepts/<id>): every idea the rooms teach, by area and in learning order, with mastery
// that carries across rooms, where each concept is taught and what it builds on. "Next up" lists concepts whose
// prerequisites you have mastered. Works with or without a room open. See docs/LIFELONG-LEARNING.md.
import { pageHead } from "../components/page.js";
import { loadConcepts, learningOrder, whereTaught, conceptMastery, nextUp, MASTERED } from "../concepts.js";
import { gatherRooms, progressFor, fetchMissingProgress } from "../conceptdata.js";
import { esc, pct, announce } from "../util.js";

const mclass = m => m >= MASTERED ? "m-done" : m > 0 ? "m-some" : "m-none";
const mtext = m => m >= MASTERED ? `Mastered · ${pct(m)}` : m > 0 ? `Learning · ${pct(m)}` : "Not started";
let filt = { area: "all", q: "" };

export async function renderConcepts(el, ctx, params = {}) {
  ctx.title("Concept map");
  el.innerHTML = `${pageHead({ title: "Concept map", eyebrow: "Study Rooms", lead: "Every idea the rooms teach, in the order it is best learned. Mastery carries across rooms: learn a concept once and it counts wherever it is used." })}<p class="empty" role="status">Loading the concept map…</p>`;
  const [reg, rooms] = await Promise.all([loadConcepts(), gatherRooms()]);
  if (!el.isConnected) return;
  if (!reg.concepts.length) { el.querySelector(".empty").textContent = "The concept map couldn't load. Check your connection, then reload."; return; }
  const draw = () => {
    const progress = Object.fromEntries(rooms.map(r => [r.id, progressFor(r.id)]));
    const taught = whereTaught(rooms), mastery = conceptMastery(rooms, progress), order = learningOrder(reg);
    const byId = new Map(reg.concepts.map(c => [c.id, c])), m = id => mastery.get(id)?.m || 0;
    const shortOf = new Map(rooms.map(r => [r.id, r.short]));
    const where = id => (taught.get(id) || []).map(t => `<button class="linkbtn" data-learn="${esc(t.roomId)}" data-ch="${t.n}" aria-label="Learn ${esc(byId.get(id)?.title || id)} in ${esc(t.roomTitle)}, chapter ${t.n}: ${esc(t.title)}">${esc(shortOf.get(t.roomId))} ch ${t.n}</button>`).join(", ");
    const chip = id => byId.has(id) ? `<a class="cchip ${mclass(m(id))}" href="#concepts/${encodeURIComponent(id)}">${esc(byId.get(id).title)}</a>` : "";
    const row = c => `<li class="concept" id="c-${esc(c.id)}"><div class="ch"><span class="dot ${mclass(m(c.id))}" aria-hidden="true"></span><b>${esc(c.title)}</b> <span class="mut small">${mtext(m(c.id))}</span></div>
      ${c.summary ? `<p class="small">${esc(c.summary)}</p>` : ""}
      <p class="small"><span class="mut">Learn it in:</span> ${taught.has(c.id) ? where(c.id) : `<span class="mut">a room still to come</span>`}</p>
      ${c.requires?.length ? `<p class="small"><span class="mut">Builds on:</span> ${c.requires.map(chip).join(" ")}</p>` : ""}</li>`;
    const q = filt.q.trim().toLowerCase(), match = c => (filt.area === "all" || c.area === filt.area) && (!q || (c.title + " " + (c.summary || "") + " " + c.id).toLowerCase().includes(q));
    const shown = order.filter(match), up = nextUp(reg, mastery, taught);
    const total = reg.concepts.length, done = reg.concepts.filter(c => m(c.id) >= MASTERED).length, inRooms = reg.concepts.filter(c => taught.has(c.id)).length;
    const areas = reg.areas.map(a => {
      const cs = shown.filter(c => c.area === a.id); if (!cs.length) return "";
      const groups = []; for (const c of cs) { const g = c.group || ""; let x = groups.find(y => y.g === g); if (!x) groups.push(x = { g, cs: [] }); x.cs.push(c); }
      return `<section class="panel" aria-labelledby="ar-${esc(a.id)}"><h2 id="ar-${esc(a.id)}">${esc(a.title)}</h2>${a.summary ? `<p class="mut small">${esc(a.summary)}</p>` : ""}
        ${groups.map(x => `${x.g ? `<h3>${esc(x.g)}</h3>` : ""}<ul class="concepts">${x.cs.map(row).join("")}</ul>`).join("")}</section>`;
    }).join("");
    el.querySelector("[data-body]").innerHTML = `
      <dl class="stats"><div><dt>Concepts</dt><dd>${total}</dd></div><div><dt>Mastered</dt><dd>${done}</dd></div><div><dt>Taught in your rooms</dt><dd>${inRooms}</dd></div></dl>
      ${up.length && filt.area === "all" && !q ? `<section class="panel" aria-labelledby="h-next"><h2 id="h-next">Next up</h2><p class="mut small">Everything these build on is mastered, so they are ready to learn now.</p><ul class="concepts">${up.map(id => row(byId.get(id))).join("")}</ul></section>` : ""}
      ${areas || `<p class="empty">No concepts match.</p>`}`;
  };
  el.innerHTML = `${pageHead({ title: "Concept map", eyebrow: "Study Rooms", lead: "Every idea the rooms teach, in the order it is best learned. Mastery carries across rooms: learn a concept once and it counts wherever it is used." })}
    <div class="row filters"><label class="inl">Area <select data-area><option value="all">All areas</option>${reg.areas.map(a => `<option value="${esc(a.id)}"${filt.area === a.id ? " selected" : ""}>${esc(a.title)}</option>`).join("")}</select></label>
    <label class="inl grow">Find <input type="search" data-q value="${esc(filt.q)}" placeholder="namespaces, routing, TLS…"></label></div>
    <div data-body></div>`;
  draw();
  const focusOn = id => { const li = id && el.querySelector(`#c-${CSS.escape(id)}`); if (!li) return; li.classList.add("hl"); li.scrollIntoView({ block: "center" }); };
  focusOn(params.id);
  el.addEventListener("change", e => { if (e.target.matches("[data-area]")) { filt.area = e.target.value; draw(); } });
  el.addEventListener("input", e => { if (e.target.matches("[data-q]")) { filt.q = e.target.value; draw(); } });
  el.addEventListener("click", async e => {
    const b = e.target.closest("[data-learn]"); if (!b) return;
    announce("Opening the room…");
    await ctx.openRoom(b.dataset.learn, { to: ["learn", { ch: +b.dataset.ch }] });
  });
  // Rooms never opened on this device: ask the cloud for their progress, then redraw.
  if (await fetchMissingProgress(rooms) && el.isConnected) { draw(); focusOn(params.id); }
}
