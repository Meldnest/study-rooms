// Resources: the room's reference material in one place, one tab each, every tab with its own address:
//   Cheat sheet (#resources/cheats), Exam focus (#resources/focus: the exam, its domains and emphasised topics),
//   Library (#resources/library: courses, videos, docs, transcripts and links you add).
import { CHEAT, DOM, COMP, ROOM, label, examName } from "../room.js";
import { pageHead } from "../components/page.js";
import { renderCheats } from "./cheats.js";
import { renderResources } from "../components/resource-list.js";
import { RESOURCE_TABS } from "../nav.js";
import { esc } from "../util.js";
import { examLensOn } from "../lens.js";

const LAST = "sr3:last:resources-tab";
// Exam focus is part of the exam lens: lifelong rooms show it only to learners going for the exam.
const hasFocus = () => examLensOn() && !!(ROOM.exam || ROOM.hotTopics?.items?.length || Object.keys(DOM).length);

export function renderResourcesPage(el, ctx, params = {}) {
  const tabs = RESOURCE_TABS.filter(([k]) => k === "cheats" ? CHEAT.length > 0 : k === "focus" ? hasFocus() : true)
    .map(([k, t]) => [k, t]);
  let last = null; try { last = sessionStorage.getItem(LAST); } catch (e) {}
  const tab = [params.tab, last].find(t => tabs.some(([k]) => k === t)) || tabs[0][0];
  try { sessionStorage.setItem(LAST, tab); } catch (e) {}
  const name = tabs.find(([k]) => k === tab)[1];
  ctx.title(`${name} · Resources`);
  el.innerHTML = `${pageHead({ title: "Resources", eyebrow: ROOM.title, lead: examLensOn() ? "Reference material for this room: the essentials to know cold, what the exam covers, and links worth your time." : "Reference material for this room: the essentials to know cold and links worth your time." })}
   <nav class="subtabs" aria-label="Resources">${tabs.map(([k, t]) => `<a href="#resources/${k}"${k === tab ? ' aria-current="page"' : ""}>${esc(t)}</a>`).join("")}</nav>
   <div data-pane></div>`;
  const pane = el.querySelector("[data-pane]");
  if (tab === "cheats") renderCheats(pane);
  else if (tab === "focus") renderFocus(pane);
  else renderResources(pane, ctx.catalog);
}

// What the exam is, where its marks are, and what each domain tests.
function renderFocus(el) {
  const ex = ROOM.exam || {}, ht = ROOM.hotTopics;
  const facts = [["Exam", ex.name], ["Provider", ex.provider], ["Format", ex.format], ["Length", ex.durationMin ? `${ex.durationMin} minutes` : ""], ["Pass mark", ex.passPct ? `${ex.passPct}%` : ""]].filter(([, v]) => v);
  el.innerHTML = `${facts.length ? `<section class="panel" aria-labelledby="h-exam"><h2 id="h-exam">About ${esc(examName())}</h2><dl class="dl">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    ${ex.notes ? `<p class="small">${esc(ex.notes)}</p>` : ""}${/^https:\/\//.test(ex.url || "") ? `<p class="small"><a href="${esc(ex.url)}" target="_blank" rel="noopener">Official exam page</a></p>` : ""}</section>` : ""}
   ${ht?.items?.length ? `<section class="panel" aria-labelledby="h-hot"><h2 id="h-hot">${esc(ht.title || "Emphasised topics")}</h2>${ht.note ? `<p class="mut small">${esc(ht.note)}</p>` : ""}
    <div class="scroll"><table><thead><tr><th>Topic</th><th>Be able to</th><th>Signal</th><th>Chapters</th></tr></thead><tbody>
    ${ht.items.map(r => `<tr><td>${esc(r.topic)}</td><td>${esc(r.ableTo || "")}</td><td>${esc(r.signal || "")}</td><td>${esc(r.chapters || "")}</td></tr>`).join("")}</tbody></table></div></section>` : ""}
   ${Object.keys(DOM).length ? `<section class="panel" aria-labelledby="h-doms"><h2 id="h-doms">Domains and what each one tests</h2>
    ${Object.entries(DOM).sort((a, b) => b[1][1] - a[1][1]).map(([k, [n, w]]) => `<h3>${esc(n)} <span class="mut small">· ${w}% of the exam</span></h3>${COMP[k]?.length ? `<ul class="small">${COMP[k].map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}`).join("")}</section>` : ""}`;
}
