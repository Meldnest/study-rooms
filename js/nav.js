// Navigation model: every page, how pages group, and how addresses map to them. No DOM, so it is unit-tested in Node.
//   Room pages need an open room: Today and Progress, then Study (Learn, Listen, Resources) and
//   Practice (Flashcards, Quiz, Exams, Review). App pages work without one: Rooms, Account, and for admins Manage.
// Addresses carry the place: #learn/5 is chapter 5, #cards/hot the emphasised-topics deck, #resources/cheats the cheat sheet,
// #concepts/linux.processes one concept on the cross-room concept map.
// Older addresses (#cheats, #profile) still open the right page.
export const ROOM_PAGES = {
  today: { title: "Today", icon: "today" },
  progress: { title: "Progress", icon: "progress" },
  learn: { title: "Learn", icon: "learn" },
  listen: { title: "Listen", icon: "listen" },
  resources: { title: "Resources", icon: "resources" },
  cards: { title: "Flashcards", icon: "cards" },
  quiz: { title: "Quiz", icon: "quiz" },
  mock: { title: "Practice exams", icon: "exams" },    // the room's own name for its papers replaces this (labels.papers)
  review: { title: "Review", icon: "review" },
};
export const APP_PAGES = {
  concepts: { title: "Concept map", icon: "concepts" },   // across all rooms; works with or without one open
  rooms: { title: "Rooms", icon: "rooms" },
  account: { title: "Account", icon: "account" },
  studio: { title: "Room Studio", icon: "studio" },
  members: { title: "Members", icon: "members" },
};
export const PAGES = { ...ROOM_PAGES, ...APP_PAGES };

// Sidebar groups, in order. "start" has no heading; "manage" is for admins.
export const GROUPS = [
  { id: "start", label: "", pages: ["today", "progress"] },
  { id: "study", label: "Study", pages: ["learn", "concepts", "listen", "resources"] },
  { id: "practice", label: "Practice", pages: ["cards", "quiz", "mock", "review"] },
  { id: "manage", label: "Manage", pages: ["studio", "members"] },
];
// Bottom tabs on phones: one per destination people use most; Study and Practice open the page last used in the group.
export const TABS = [
  { id: "today", label: "Today", icon: "today", pages: ["today"] },
  { id: "study", label: "Study", icon: "learn", pages: ["learn", "concepts", "listen", "resources"] },
  { id: "practice", label: "Practice", icon: "practice", pages: ["cards", "quiz", "mock", "review"] },
  { id: "progress", label: "Progress", icon: "progress", pages: ["progress"] },
];
// Older addresses: route -> [route, default argument].
export const ALIASES = { cheats: ["resources", "cheats"], profile: ["account", ""], home: ["today", ""], path: ["today", ""], papers: ["mock", ""], exams: ["mock", ""], flashcards: ["cards", ""] };
// Tabs of the Resources page.
export const RESOURCE_TABS = [["cheats", "Cheat sheet"], ["focus", "Exam focus"], ["library", "Library"]];

// "#learn/5?x=1" -> { route: "learn", arg: "5" }. Unknown routes come back as they are; the shell decides the fallback.
export function parseHash(hash = "") {
  const h = String(hash).replace(/^#/, "").split("?")[0];
  const [first = "", ...rest] = h.split("/");
  let route = safeDecode(first).trim().toLowerCase(), arg = safeDecode(rest.join("/")).trim();
  if (ALIASES[route]) { const [to, a] = ALIASES[route]; route = to; arg = arg || a; }
  return { route, arg };
}
const safeDecode = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };
export const hashFor = (route, arg = "") => "#" + route + (arg === "" || arg == null ? "" : "/" + encodeURIComponent(String(arg)));

// The part of a page's state that belongs in its address.
export function argFor(route, params = {}) {
  if (route === "learn" && params.ch != null && params.ch !== "") return String(params.ch);
  if (route === "cards" && params.deck) return String(params.deck);
  if (route === "resources" && params.tab) return String(params.tab);
  if (route === "concepts" && params.id) return String(params.id);
  return "";
}
export function paramsFor(route, arg = "") {
  if (!arg) return {};
  if (route === "learn") return /^\d+$/.test(arg) ? { ch: +arg } : {};
  if (route === "cards") return { deck: arg };
  if (route === "resources") return RESOURCE_TABS.some(([k]) => k === arg) ? { tab: arg } : {};
  if (route === "concepts") return /^[a-z0-9.-]+$/.test(arg) ? { id: arg } : {};
  return {};
}

export const groupOf = route => GROUPS.find(g => g.pages.includes(route))?.id || null;
export const tabOf = route => TABS.find(t => t.pages.includes(route))?.id || null;
export const isRoomPage = route => Object.hasOwn(ROOM_PAGES, route);
export const isAppPage = route => Object.hasOwn(APP_PAGES, route);
