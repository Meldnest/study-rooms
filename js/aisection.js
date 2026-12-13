// "How AI changes this" (docs/LIFELONG-LEARNING.md): a chapter's optional ai section, drawn on the Learn page.
// { summary?, points: [{ kind: use|risk|check|workload, title, body, sources? }], try?: { title, ask, check } }.
// Points are grouped by kind in the order below, keeping the author's order within a kind. Pure; tested in Node.
import { esc, md } from "./util.js";

export const AI_LABEL = { use: "Where AI helps", risk: "New risk", check: "What you still check", workload: "Running AI workloads" };
const AI_ORDER = Object.keys(AI_LABEL);
const rank = k => { const i = AI_ORDER.indexOf(k); return i < 0 ? 99 : i; };
const longDate = d => { const x = new Date(d + "T12:00:00"); return isNaN(x) ? d : x.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); };
const sources = xs => xs?.length ? ` <span class="src">Source${xs.length > 1 ? "s" : ""}: ${xs.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join(", ")}</span>` : "";

// asOf: the room's currentAsOf ("YYYY-MM-DD"), shown because AI tools change quickly. Returns "" when there is nothing to show.
export function aiHTML(ai, asOf) {
  if (!ai?.points?.length) return "";
  const pts = ai.points.map((x, i) => [x, i]).sort((a, b) => rank(a[0].kind) - rank(b[0].kind) || a[1] - b[1]).map(([x]) => x);
  return `${ai.summary ? `<p>${md(ai.summary)}</p>` : ""}
    <div class="aipts">${pts.map(x => `<div class="aip k-${esc(x.kind || "use")}"><span class="tag">${esc(AI_LABEL[x.kind] || "AI")}</span><h3>${esc(x.title)}</h3><p>${md(x.body)}${sources(x.sources)}</p></div>`).join("")}</div>
    ${ai.try ? `<div class="try aitry"><h3>Try it with an assistant: ${esc(ai.try.title)}</h3><p><b>Ask:</b> ${md(ai.try.ask)}</p><details><summary>How to check what it tells you</summary><p>${md(ai.try.check)}</p></details></div>` : ""}
    ${asOf ? `<p class="mut small">AI tools change quickly. Checked ${esc(longDate(asOf))}.</p>` : ""}`;
}

