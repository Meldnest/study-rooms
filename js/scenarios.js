// Incident scenarios (docs/ENGAGEMENT.md): short branching stories in which the learner works a realistic problem.
// Each choice leads to another step; every path ends well, acceptably or badly, with a debrief.
// checkScenario and scenarioHTML are pure (no DOM); bindScenarios runs them in the browser.

const ID = /^[a-z0-9][a-z0-9-]{1,40}$/, NODE = /^[a-z0-9][a-z0-9-]{0,30}$/;
export const OUTCOMES = { good: { score: 2, label: "Resolved well" }, ok: { score: 1, label: "Resolved, at a cost" }, bad: { score: 0, label: "Made it worse" } };
const isStr = v => typeof v === "string" && v.trim().length > 0;
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ESC[c]);
const md = s => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");

export function checkScenario(s, at, err, warn, ids) {
  const where = `${at}: scenario ${s?.id ? `"${s.id}"` : "(no id)"}`;
  if (!s || typeof s !== "object") return err(`${at}: each scenario must be an object.`);
  if (!ID.test(s.id || "")) err(`${where}: id must be 2-41 characters of a-z, 0-9 and -.`);
  else if (ids.has(s.id)) err(`${where}: id is used twice in this room.`); else ids.add(s.id);
  if (!isStr(s.title) || s.title.length > 80) err(`${where}: needs a title of up to 80 characters.`);
  if (!isStr(s.brief) || s.brief.length > 700) err(`${where}: needs a brief (the situation) of up to 700 characters.`);
  const nodes = s.nodes && typeof s.nodes === "object" && !Array.isArray(s.nodes) ? s.nodes : null;
  if (!nodes) return err(`${where}: nodes must be an object of steps keyed by id.`);
  const keys = Object.keys(nodes);
  if (keys.length < 3 || keys.length > 16) err(`${where}: needs 3-16 steps.`);
  if (!nodes[s.start]) return err(`${where}: start must name one of its steps.`);
  for (const k of keys) {
    const n = nodes[k] || {}, at2 = `${where} step "${k}"`;
    if (!NODE.test(k)) err(`${at2}: step ids use a-z, 0-9 and -.`);
    if (!isStr(n.text) || n.text.length > 800) err(`${at2}: needs text of up to 800 characters.`);
    if (n.end != null) {
      if (!OUTCOMES[n.end]) err(`${at2}: end must be good, ok or bad.`);
      if (!isStr(n.debrief) || n.debrief.length > 900) err(`${at2}: an ending needs a debrief of up to 900 characters.`);
      if (n.choices) err(`${at2}: an ending has no choices.`);
    } else if (!Array.isArray(n.choices) || n.choices.length < 2 || n.choices.length > 4) err(`${at2}: needs 2-4 choices, or end.`);
    else n.choices.forEach((c, j) => {
      if (!isStr(c?.label) || c.label.length > 200) err(`${at2}: choice ${j + 1} needs a label of up to 200 characters.`);
      if (!nodes[c?.to]) err(`${at2}: choice ${j + 1} goes to "${c?.to}", which is not a step.`);
      if (c?.feedback != null && (!isStr(c.feedback) || c.feedback.length > 500)) err(`${at2}: choice ${j + 1}: feedback must be up to 500 characters.`);
    });
  }
  // every step reachable, no loops, at least one good ending
  const seen = new Set(), stack = new Set(); let loop = false;
  const visit = k => { if (stack.has(k)) { loop = true; return; } if (seen.has(k) || !nodes[k]) return; seen.add(k); stack.add(k); (nodes[k].choices || []).forEach(c => visit(c?.to)); stack.delete(k); };
  visit(s.start);
  if (loop) err(`${where}: a path loops back on itself; every path must reach an ending.`);
  const unreached = keys.filter(k => !seen.has(k));
  if (unreached.length) warn(`${where}: steps never reached: ${unreached.join(", ")}.`);
  if (!keys.some(k => nodes[k]?.end === "good")) err(`${where}: needs at least one good ending.`);
}

export const scenarioHTML = (s, rec) => `<div class="scen" data-scen="${esc(s.id)}">
  <div class="scen-head"><span class="tag">Incident</span> <h3>${md(s.title)}</h3>${rec ? ` <span class="act-res">${esc(OUTCOMES[rec.end]?.label || "Done")}</span>` : ""}</div>
  <p>${md(s.brief)}</p>
  <div class="scen-play" data-play aria-live="polite"></div>
  <div class="row"><button class="pri" data-scen-start>${rec ? "Work it again" : "Work the incident"}</button></div></div>`;

// onEnd(scenario, endKey, path) is called when a path reaches an ending.
export function bindScenarios(root, list, onEnd) {
  if (root.__scens) return; root.__scens = true;
  const byId = new Map(list.map(s => [s.id, s]));
  const render = (box, s, key, path) => {
    const n = s.nodes[key], play = box.querySelector("[data-play]");
    const trail = path.length ? `<ol class="scen-path">${path.map(p => `<li><b>${md(p.choice)}</b>${p.feedback ? `<br><span>${md(p.feedback)}</span>` : ""}</li>`).join("")}</ol>` : "";
    if (n.end) {
      const o = OUTCOMES[n.end];
      play.innerHTML = `${trail}<p>${md(n.text)}</p><div class="scen-end e-${n.end}"><b>${esc(o.label)}.</b> ${md(n.debrief)}</div>`;
      box.querySelector("[data-scen-start]").textContent = "Work it again"; box.querySelector("[data-scen-start]").hidden = false;
      onEnd?.(s, n.end, path);
      play.querySelector(".scen-end").setAttribute("tabindex", "-1"); play.querySelector(".scen-end").focus();
      return;
    }
    play.innerHTML = `${trail}<p class="scen-step">${md(n.text)}</p><div class="scen-choices" role="group" aria-label="What do you do?">${n.choices.map((c, j) => `<button type="button" data-choice="${j}">${md(c.label)}</button>`).join("")}</div>`;
    box.__state = { s, key, path };
    if (path.length) play.querySelector(".scen-step").setAttribute("tabindex", "-1"), play.querySelector(".scen-step").focus();
  };
  root.addEventListener("click", e => {
    const box = e.target.closest(".scen"); if (!box) return;
    if (e.target.closest("[data-scen-start]")) { const s = byId.get(box.dataset.scen); if (!s) return; e.target.closest("[data-scen-start]").hidden = true; render(box, s, s.start, []); return; }
    const ch = e.target.closest("[data-choice]");
    if (ch && box.__state) { const { s, key, path } = box.__state, c = s.nodes[key].choices[+ch.dataset.choice]; render(box, s, c.to, [...path, { choice: c.label, feedback: c.feedback || "" }]); }
  });
}
