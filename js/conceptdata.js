// Browser-side data for the concept map: every room the learner can open (packs) and their progress in each.
// Progress comes from this device first (the open room live, others as last saved here); the concept map then asks
// the cloud for rooms this device has never opened. Pure calculations live in concepts.js.
import { Rooms } from "./rooms.js";
import { Store, peekProgress } from "./store.js";
import { Sync } from "./sync.js";

let cache = null, cacheAt = 0;
const cloud = new Map();      // roomId -> progress read from the cloud this session

export async function gatherRooms({ fresh = false } = {}) {
  if (!fresh && cache && Date.now() - cacheAt < 60000 && cache.length === Rooms.list().length) return cache;
  const got = await Promise.all(Rooms.list().map(async r => { try { return { id: r.id, title: r.title, short: r.exam || "", pack: await Rooms.get(r.id) }; } catch (e) { return null; } }));
  cache = got.filter(r => r?.pack?.chapters); cacheAt = Date.now();
  for (const r of cache) r.short ||= r.pack.exam?.shortName || r.title.replace(/ Study Room.*$/, "");
  return cache;
}

export const progressFor = id => id === Store.roomId ? Store.s : (peekProgress(id) || cloud.get(id) || null);

// Reads cloud progress for rooms with none on this device. Resolves true when anything new arrived.
export async function fetchMissingProgress(rooms) {
  if (!Sync.configured || !Sync.user) return false;
  const missing = rooms.filter(r => r.id !== Store.roomId && !peekProgress(r.id) && !cloud.has(r.id));
  const got = await Promise.all(missing.map(r => Sync.readProgress(r.id).then(p => [r.id, p]).catch(() => [r.id, null])));
  let any = false;
  for (const [id, p] of got) { cloud.set(id, p); if (p) any = true; }
  return any;
}
