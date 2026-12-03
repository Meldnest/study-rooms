// All study rooms the user can open, with their progress in each.
import { Rooms } from "../rooms.js";
import { Sync } from "../sync.js";
import { Store, peekProgress } from "../store.js";
import { esc } from "../util.js";

const SRC = { "built-in": "On the site", team: "Team", device: "This device only" };
export function renderRooms(el, ctx) {
  const list = Rooms.list(), canCreate = Sync.isAdmin;
  const card = r => {
    const p = r.id === Store.roomId ? Store.s : peekProgress(r.id);
    const chap = p ? Object.values(p.chapters || {}).filter(c => c.done).length : 0, known = p ? Object.values(p.cards || {}).filter(c => c.box >= 1).length : 0;
    return `<article class="roomcard" style="--rc:${esc(r.color || "#326ce5")}">
     <div class="rc-band"><span>${esc(r.exam || r.title.split(" ")[0])}</span></div>
     <div class="rc-body"><h3>${esc(r.title)}</h3><p class="mut small">${esc(r.subtitle || "")}</p>
      <div class="chips"><span class="tag">${SRC[r.source]}</span>${r.source === "team" && !r.published ? `<span class="tag warn">Draft: admins only</span>` : ""}${r.generated && !r.reviewed ? `<span class="tag warn">AI-generated, not yet reviewed</span>` : ""}${r.id === Store.roomId ? `<span class="tag on">Open now</span>` : ""}</div>
      <p class="small">${p?.profile ? `${chap} chapters done · ${known} flashcards known` : "Not started"}</p>
      <div class="row"><button class="pri" data-open="${esc(r.id)}">${p?.profile ? "Continue" : "Start"}</button>${Rooms.canEdit(r.id, Sync.role) ? `<a class="btn" href="#studio" data-edit="${esc(r.id)}">Edit</a>` : ""}</div></div></article>`;
  };
  el.innerHTML = `<div class="row between"><div><h2>Study rooms</h2><p class="mut">Each room is one exam or subject with its own path, flashcards, quizzes, practice papers and progress.</p></div>
   ${canCreate ? `<a class="btn pri" href="#studio">+ Create a room</a>` : ""}</div>
   ${list.length ? `<div class="roomgrid">${list.map(card).join("")}</div>` : `<p class="empty">No rooms yet.${canCreate ? " Create one in Room Studio." : " Ask an admin to publish one."}</p>`}
   ${!Sync.configured ? `<p class="note">Running as a single user on this device. To invite other people and sync rooms and progress, see docs/MULTI-USER.md.</p>` : ""}`;
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-open],[data-edit]"); if (!b) return;
    if (b.dataset.open) ctx.openRoom(b.dataset.open);
    if (b.dataset.edit) { e.preventDefault(); ctx.go("studio", { edit: b.dataset.edit }); }
  });
}
