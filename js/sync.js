// Multi-user, invite-only. Firebase Auth (Google) + Firestore:
//   members/{email}              { role: "admin"|"member", invitedBy, invitedAt }   – the invite list
//   users/{uid}/progress/{room}  { state: "<progress JSON>", updatedAt, device }    – each person's own progress per room
//   rooms/{roomId}               { pack: "<room JSON>", title, published, updatedAt, updatedBy } – team rooms
// Off until js/firebase-config.js is filled in (then the app runs as a single local user). See docs/MULTI-USER.md.
import cfg from "./firebase-config.js";
import { Store, DEVICE } from "./store.js";
import { mergeState, forCloud, same } from "./merge.js";

const CDN = "https://www.gstatic.com/firebasejs/13.4.0/";
let fb = null, user = null, roomId = null, remote = null, unsubProg = null, unsubRooms = null, unsubMembers = null, pushT = null, onRemote = null;
let status = { state: cfg?.firebase?.apiKey ? "loading" : "off", role: cfg?.firebase?.apiKey ? null : "admin" };
const listeners = new Set(), roomListeners = new Set(), memberListeners = new Set();
const emit = p => { status = { ...status, ...p }; listeners.forEach(f => f(status)); };
const lower = e => String(e || "").trim().toLowerCase();
const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };

export const Sync = {
  rooms: {},          // team rooms: id -> { pack, title, published, updatedAt, updatedBy }
  members: [],        // admin only: [{ email, role, invitedBy, invitedAt }]
  get status() { return status; },
  get configured() { return !!cfg?.firebase?.apiKey; },
  get user() { return user; },
  get role() { return status.role; },               // "admin" in local mode: you manage your own device rooms
  get isAdmin() { return status.role === "admin"; },
  get ready() { return !this.configured || (!!user && status.role != null); },   // signed in and on the invite list
  on(f) { listeners.add(f); f(status); return () => listeners.delete(f); },
  onRooms(f) { roomListeners.add(f); return () => roomListeners.delete(f); },
  onMembers(f) { memberListeners.add(f); f(this.members); return () => memberListeners.delete(f); },

  async init(remoteCb) {
    onRemote = remoteCb;
    if (!this.configured) return;
    try {
      const [app, auth, fs] = await Promise.all(["firebase-app.js", "firebase-auth.js", "firebase-firestore.js"].map(f => import(CDN + f)));
      const a = app.initializeApp(cfg.firebase);
      fb = { ...auth, ...fs, auth: auth.getAuth(a), db: fs.getFirestore(a) };
      await fb.getRedirectResult(fb.auth).catch(() => {});
      fb.onAuthStateChanged(fb.auth, u => u ? start(u) : stop());
      Store.on(() => schedule());
      window.addEventListener("online", () => schedule(0));
    } catch (e) { emit({ state: "error", message: "Couldn't load sign-in. Check your connection and reload." }); }
  },
  async signIn() {
    if (!fb) return;
    const p = new fb.GoogleAuthProvider();
    try { await fb.signInWithPopup(fb.auth, p); }
    // No redirect fallback: on GitHub Pages the sign-in domain (firebaseapp.com) is a different site, and browsers that
    // partition third-party storage (Chrome, Safari, Firefox) drop the redirect result, leaving people signed out.
    catch (e) {
      const c = e.code || "";
      if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return;
      emit({ state: "error", message: c === "auth/popup-blocked" ? "Your browser blocked the Google sign-in window. Allow pop-ups for this site, then press Sign in with Google again." : e.message });
    }
  },
  async signOut() { if (fb) await fb.signOut(fb.auth); },
  syncNow() { return push(true); },

  // Any of the signed-in person's progress documents, read once (the open room's is watched instead).
  async readProgress(id) {
    if (!fb || !user) return null;
    try { const s = await fb.getDoc(fb.doc(fb.db, "users", user.uid, "progress", id)); return s.exists() ? parse(s.data().state) : null; } catch (e) { return null; }
  },
  // Their path (js/path.js) lives beside room progress as users/{uid}/progress/_path, under the same rules.
  readPath() { return this.readProgress("_path"); },
  watchPath(cb) {
    if (!fb || !user) { cb(null); return () => {}; }
    return fb.onSnapshot(fb.doc(fb.db, "users", user.uid, "progress", "_path"), s => cb(s.exists() ? parse(s.data().state) : null), () => cb(null));
  },
  // Read, change and write in one transaction, so ticks from two devices (or the plan-doc sync) can't overwrite each other.
  async updatePath(fn) {
    if (!fb || !user) throw new Error("Sign in to save your path.");
    const ref = fb.doc(fb.db, "users", user.uid, "progress", "_path");
    return fb.runTransaction(fb.db, async tx => {
      const s = await tx.get(ref), cur = s.exists() ? parse(s.data().state) : null, next = fn(cur);
      if (next && next !== cur) tx.set(ref, { state: JSON.stringify(next), updatedAt: fb.serverTimestamp(), device: DEVICE, email: user.email });
      return next || cur;
    });
  },

  // Progress follows the open room.
  setRoom(id) {
    if (roomId === id) return; roomId = id; remote = null; unsubProg?.(); unsubProg = null;
    if (user && id) watchProgress();
  },

  // ----- team rooms (admins write; members read published) -----
  async saveRoom(pack, { published = false } = {}) {
    requireAdmin();
    await fb.setDoc(fb.doc(fb.db, "rooms", pack.id), { pack: JSON.stringify(pack), title: pack.title, spec: pack.spec, published, updatedAt: fb.serverTimestamp(), updatedBy: user.email });
  },
  async setPublished(id, published) { requireAdmin(); const t = this.rooms[id]; await this.saveRoom(t.pack, { published }); },
  async deleteRoom(id) { requireAdmin(); await fb.deleteDoc(fb.doc(fb.db, "rooms", id)); },

  // ----- members (admins only) -----
  async invite(email, role = "member") {
    requireAdmin(); email = lower(email);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error("That doesn't look like an email address.");
    await fb.setDoc(fb.doc(fb.db, "members", email), { role, invitedBy: user.email, invitedAt: fb.serverTimestamp() });
  },
  async setRole(email, role) { requireAdmin(); if (lower(email) === lower(user.email) && role !== "admin") throw new Error("You can't remove your own admin role."); await fb.setDoc(fb.doc(fb.db, "members", lower(email)), { role }, { merge: true }); },
  async removeMember(email) {
    requireAdmin(); if (lower(email) === lower(user.email)) throw new Error("You can't remove yourself.");
    await fb.deleteDoc(fb.doc(fb.db, "members", lower(email)));
  },
};

function requireAdmin() { if (!fb || !user || status.role !== "admin") throw new Error("Only admins can do that."); }

async function start(u) {
  user = u; emit({ state: "checking", email: u.email, message: "" });
  let snap;
  try { snap = await fb.getDoc(fb.doc(fb.db, "members", lower(u.email))); }
  catch (e) { snap = null; }
  if (!snap || !snap.exists()) {
    const email = u.email; await fb.signOut(fb.auth);
    emit({ state: "notinvited", email, role: null, message: `${email} hasn't been invited to these study rooms. Ask an admin to add you.` });
    return;
  }
  const role = snap.data().role === "admin" ? "admin" : "member";
  emit({ state: "ready", role });
  watchRooms(role);
  if (role === "admin") watchMembers();
  if (roomId) watchProgress();
}
function stop() {
  [unsubProg, unsubRooms, unsubMembers].forEach(f => f?.()); unsubProg = unsubRooms = unsubMembers = null;
  user = null; remote = null; Sync.rooms = {}; Sync.members = [];
  roomListeners.forEach(f => f(Sync.rooms));
  if (fb && status.state !== "notinvited") emit({ state: "signedout", email: null, role: null });
}
function watchRooms(role) {
  const col = fb.collection(fb.db, "rooms");
  const q = role === "admin" ? col : fb.query(col, fb.where("published", "==", true));   // rules require the filter for members
  unsubRooms = fb.onSnapshot(q, snap => {
    const r = {};
    snap.forEach(d => { const x = d.data(); try { r[d.id] = { pack: JSON.parse(x.pack), title: x.title, published: !!x.published, updatedAt: x.updatedAt?.toMillis?.() || x.updatedAt || 0, updatedBy: x.updatedBy }; } catch (e) {} });
    Sync.rooms = r; roomListeners.forEach(f => f(r));
  }, err => emit({ message: "Couldn't load team rooms: " + err.message }));
}
function watchMembers() {
  unsubMembers = fb.onSnapshot(fb.collection(fb.db, "members"), snap => {
    const m = []; snap.forEach(d => m.push({ email: d.id, ...d.data(), invitedAt: d.data().invitedAt?.toMillis?.() || d.data().invitedAt || 0 }));
    Sync.members = m.sort((a, b) => a.email < b.email ? -1 : 1); memberListeners.forEach(f => f(Sync.members));
  });
}
function watchProgress() {
  const id = roomId;
  unsubProg = fb.onSnapshot(fb.doc(fb.db, "users", user.uid, "progress", id), snap => {
    if (id !== roomId || Store.roomId !== id) return;
    remote = snap.exists() ? JSON.parse(snap.data().state) : null;
    const merged = mergeState(Store.s, remote);
    if (!same(forCloud(merged), forCloud(Store.s))) { Store.replace(merged, { touch: false }); onRemote?.(); }
    emit({ state: "synced", lastSync: Date.now(), message: "" });
    if (!remote || !same(forCloud(merged), remote)) schedule(0);
  }, err => emit({ state: "error", message: err.code === "permission-denied" ? "The database refused access. Check the Firestore rules (docs/MULTI-USER.md)." : err.message }));
}
function schedule(ms = 3000) { if (!user || !roomId || status.role == null) return; clearTimeout(pushT); pushT = setTimeout(push, ms); }
async function push(force) {
  if (!user || !roomId || Store.roomId !== roomId) return;
  const id = roomId, local = forCloud(mergeState(Store.s, remote));
  if (!force && remote && same(local, remote)) return;
  emit({ state: "syncing" });
  try {
    await fb.setDoc(fb.doc(fb.db, "users", user.uid, "progress", id), { state: JSON.stringify(local), updatedAt: fb.serverTimestamp(), device: DEVICE, email: user.email });
    if (id === roomId) remote = local;
    emit({ state: "synced", lastSync: Date.now(), message: "" });
  } catch (e) { emit({ state: "error", message: e.code === "permission-denied" ? "The database refused the save. Check the Firestore rules (docs/MULTI-USER.md)." : "Couldn't reach the cloud; will retry when you're back online." }); }
}

export function syncLabel(s) {
  return { off: "Saved on this device", loading: "Starting…", signedout: "Signed out", checking: "Checking your invite…", notinvited: "Not invited",
    ready: "Signed in", syncing: "Syncing…", synced: "Synced across devices", error: "Sync problem: see Account" }[s.state] || "";
}
