// Plays chapter activities with H5P: the h5p-standalone player and the content types in vendor/h5p
// (versions and licences in vendor/h5p/README.md). Nothing loads until a learner starts an activity.
// An activity's h5p.json and content.json are never files: they are built from the room (js/activities.js) and
// served to the player from a virtual path by a small fetch hook, so room content stays in the room.
import { compileActivity, h5pPackage } from "./activities.js";

const VENDOR = new URL("../vendor/h5p/", import.meta.url).href;
const VIRTUAL = new URL("../h5p-virtual/", import.meta.url).href;
const packages = new Map();      // key -> { h5p, content }
const listeners = new Map();     // key -> onResult({ score, max })
const heard = new WeakSet();     // event dispatchers we listen on
let playerP = null, defaultsP = null, hooked = false;

function hookFetch() {
  if (hooked) return; hooked = true;
  const orig = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url;
    if (url?.startsWith(VIRTUAL)) {
      const m = /^([a-z0-9-]+)\/(h5p\.json|content\/content\.json)$/.exec(url.slice(VIRTUAL.length)), pkg = m && packages.get(m[1]);
      return Promise.resolve(pkg ? new Response(JSON.stringify(m[2] === "h5p.json" ? pkg.h5p : pkg.content), { headers: { "Content-Type": "application/json" } }) : new Response("Not found", { status: 404 }));
    }
    return orig(input, init);
  };
}

function loadPlayer() {
  return playerP ||= new Promise((resolve, reject) => {
    if (window.H5PStandalone) return resolve(window.H5PStandalone);
    const s = Object.assign(document.createElement("script"), { src: VENDOR + "player/main.bundle.js", async: true });
    s.onload = () => window.H5PStandalone ? resolve(window.H5PStandalone) : reject(new Error("The H5P player did not start."));
    s.onerror = () => { playerP = null; s.remove(); reject(new Error("The H5P player could not be loaded.")); };
    document.head.append(s);
  });
}
const loadDefaults = () => defaultsP ||= fetch(VENDOR + "content-defaults.json").then(r => { if (!r.ok) throw new Error("H5P settings missing"); return r.json(); }).catch(e => { defaultsP = null; throw e; });

// Objects merge; arrays and values from the activity replace the defaults.
const merge = (base, over) => {
  for (const [k, v] of Object.entries(over)) base[k] = v && typeof v === "object" && !Array.isArray(v) && base[k] && typeof base[k] === "object" && !Array.isArray(base[k]) ? merge(base[k], v) : v;
  return base;
};

// A score from H5P's xAPI statements: "answered" or "completed" with a result, for the activity itself (not a part).
// The player reloads H5P's core in this page for every activity it starts, which swaps in a new event dispatcher;
// activity frames always send to the current one, so listen again after each start.
function onXAPI(ev) {
  const st = ev?.data?.statement, score = st?.result?.score;
  if (!score || score.max == null) return;
  if (!/\/(answered|completed)$/.test(st.verb?.id || "") || st.context?.contextActivities?.parent?.length) return;
  const key = String(st.object?.definition?.extensions?.["http://h5p.org/x-api/h5p-local-content-id"] ?? "");
  listeners.get(key)?.({ score: +score.raw || 0, max: +score.max || 0 });
}
function listen() {
  const d = window.H5P?.externalDispatcher;
  if (d && !heard.has(d)) { heard.add(d); d.on("xAPI", onXAPI); }
}

export const activityKey = (roomId, a) => `${roomId}--${a.id}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-");

// Shows activity a in el. Resolves once the player is on the page; rejects if H5P can't load (offline before first use).
export async function playActivity(el, a, { roomId, onResult } = {}) {
  const [{ H5P }, defaults] = await Promise.all([loadPlayer(), loadDefaults()]);
  hookFetch();
  const key = activityKey(roomId || "room", a), { library, params } = compileActivity(a);
  packages.set(key, { h5p: h5pPackage(a), content: merge(structuredClone(defaults[library] || {}), params) });
  listeners.set(key, onResult || (() => {}));
  el.replaceChildren();
  await new H5P(el, {
    id: key, title: a.title,
    h5pJsonPath: VIRTUAL + key, contentJsonPath: VIRTUAL + key + "/content", librariesPath: VENDOR + "libraries",
    frameJs: VENDOR + "player/frame.bundle.js", frameCss: VENDOR + "player/styles/h5p.css", customCss: [VENDOR + "study-rooms.css"],
    frame: false, copyright: false, export: false, embed: false, icon: false, fullScreen: false,
    xAPIObjectIRI: `${location.origin}${location.pathname}#activity/${encodeURIComponent(roomId || "room")}/${encodeURIComponent(a.id)}`,
  });
  listen();
}
