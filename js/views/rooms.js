// Rooms: every study room you can open, with your progress in each. The open room comes first.
import { Rooms } from "../rooms.js";
import { Sync } from "../sync.js";
import { Store, peekProgress } from "../store.js";
import { pageHead } from "../components/page.js";
import { readableAccent } from "../color.js";
import { esc, plural } from "../util.js";

const SRC = { "built-in": "On the site", team: "Team", device: "This device only" };
export function renderRooms(el, ctx) {
  const canCreate = !Sync.configured || Sync.isAdmin, open = Store.roomId;
  const list = Rooms.list().map((r, i) => ({ r, i, p: r.id === open ? Store.s : peekProgress(r.id) }))
    .sort((a, b) => (b.r.id === open) - (a.r.id === open) || (!!b.p?.profile) - (!!a.p?.profile) || a.i - b.i);
  const chapters = id => Sync.rooms[id]?.pack?.chapters?.length || null;
  const card = ({ r, p }) => {
    const chap = p ? Object.values(p.chapters || {}).filter(c => c.done).length : 0, known = p ? Object.values(p.cards || {}).filter(c => c.box >= 1).length : 0, of = chapters(r.id);
    const isOpen = r.id === open;
    return `<article class="roomcard${isOpen ? " is-open" : ""}" style="--rc:${esc(readableAccent(r.color))}" aria-labelledby="rc-${esc(r.id)}">
     <div class="rc-band" aria-hidden="true"><span>${esc(r.exam || r.title.split(" ")[0])}</span></div>
     <div class="rc-body"><h2 id="rc-${esc(r.id)}">${esc(r.title)}</h2><p class="mut small">${esc(r.subtitle || "")}</p>
      <div class="chips"><span class="tag">${SRC[r.source]}</span>${r.source === "team" && !r.published ? `<span class="tag warn">Draft: admins only</span>` : ""}${r.generated && !r.reviewed ? `<span class="tag warn">AI-generated, not yet reviewed</span>` : ""}${isOpen ? `<span class="tag on">Open now</span>` : ""}</div>
      <p class="small">${p?.profile ? `${of ? `${chap} of ${plural(of, "chapter")}` : plural(chap, "chapter")} done · ${plural(known, "flashcard")} known` : "Not started"}</p>
      <div class="row"><button class="${isOpen ? "" : "pri"}" data-open="${esc(r.id)}" aria-label="${isOpen ? "Go to Today in" : p?.profile ? "Continue" : "Start"} ${esc(r.title)}">${isOpen ? "Go to Today" : p?.profile ? "Continue" : "Start"}</button>${Rooms.canEdit(r.id, Sync.role) ? `<a class="btn" href="#studio" data-edit="${esc(r.id)}" aria-label="Edit ${esc(r.title)}">Edit</a>` : ""}</div></div></article>`;
  };
  el.innerHTML = `${pageHead({ title: "Rooms", eyebrow: "Study Rooms", lead: "Each room is one exam or subject with its own lessons, practice, plan and progress. Your progress in each room is kept separately.", actions: canCreate ? `<a class="btn pri" href="#studio">+ Create a room</a>` : "" })}
   ${list.length ? `<div class="roomgrid">${list.map(card).join("")}</div>` : `<p class="empty">No rooms yet.${canCreate ? " Create one in Room Studio." : " Ask an admin to publish one."}</p>`}
   ${!Sync.configured ? `<p class="note">Running as a single user on this device. To invite other people and sync rooms and progress, see docs/MULTI-USER.md.</p>` : ""}`;
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-open],[data-edit]"); if (!b) return;
    if (b.dataset.open) { if (b.dataset.open === Store.roomId) ctx.go("today"); else ctx.openRoom(b.dataset.open); }
    if (b.dataset.edit) { e.preventDefault(); ctx.go("studio", { edit: b.dataset.edit }); }
  });
}
