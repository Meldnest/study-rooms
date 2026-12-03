// RoomRegistry: every study room the signed-in user can open.
//   built-in  – "site" rooms: folders in the repo (rooms/<id>/room.json + audio), published through the pipeline
//   team      – created in Room Studio by admins, stored in Firestore (rooms/{id}); members see published ones
//   device    – created or imported in this browser only (local mode, drafts, or no Firebase configured)
import { Sync } from "./sync.js";
import { Publisher } from "./publisher.js";

const LOCAL_KEY = "sr3:rooms";
let repo = [];
const cache = new Map();

const localAll = () => { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || "{}"); } catch (e) { return {}; } };
const localPut = all => { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(all)); return true; } catch (e) { return false; } };
const resolveAudio = (pack, base) => ({ ...pack, audio: (pack.audio || []).map(a => ({ ...a, file: a.url || (a.file && !/^https?:/.test(a.file) ? base + a.file : a.file) })) });

export const Rooms = {
  async init() {
    try { repo = (await (await fetch("rooms/index.json")).json()).rooms || []; } catch (e) { repo = []; }
  },
  list() {
    const out = repo.map(r => ({ ...r, source: "built-in" }));
    for (const [id, t] of Object.entries(Sync.rooms)) if (!out.some(r => r.id === id))
      out.push({ id, title: t.title, subtitle: t.pack?.subtitle, exam: t.pack?.exam?.shortName, color: t.pack?.theme?.color, source: "team", published: t.published, generated: t.pack?.source?.type === "generated", reviewed: !!t.pack?.source?.reviewed, updatedAt: t.updatedAt, updatedBy: t.updatedBy });
    for (const [id, p] of Object.entries(localAll())) if (!out.some(r => r.id === id))
      out.push({ id, title: p.title, subtitle: p.subtitle, exam: p.exam?.shortName, color: p.theme?.color, source: "device", generated: p.source?.type === "generated", reviewed: !!p.source?.reviewed });
    return out;
  },
  exists(id) { return this.list().some(r => r.id === id); },
  sourceOf(id) { return this.list().find(r => r.id === id)?.source || null; },
  async get(id) {
    const r = this.list().find(x => x.id === id); if (!r) throw new Error(`No room "${id}"`);
    if (r.source === "built-in") {
      if (!cache.has(id)) cache.set(id, resolveAudio(await (await fetch(r.path + "room.json")).json(), r.path));
      return cache.get(id);
    }
    if (r.source === "team") return Sync.rooms[id].pack;
    return localAll()[id];
  },
  // Raw pack for editing (built-in rooms: as stored in the repo, audio paths relative).
  async getRaw(id) {
    const r = this.list().find(x => x.id === id);
    if (r?.source === "built-in") return (await fetch(r.path + "room.json")).json();
    return this.get(id);
  },
  canEdit(id, role) { const s = this.sourceOf(id); return s === "device" || (s === "team" && role === "admin") || (s === "built-in" && role === "admin" && Publisher.connected); },
  saveDevice(pack) { const all = localAll(); all[pack.id] = pack; return localPut(all); },
  deleteDevice(id) { const all = localAll(); delete all[id]; localPut(all); },
};
