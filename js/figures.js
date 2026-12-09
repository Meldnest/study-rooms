// Chapter figures (docs/ENGAGEMENT.md): diagrams described as data and drawn by the app, so they suit light and dark
// themes, read well on a phone and stay accessible. Any box, step, message or segment with a note can be tapped to
// explain itself, and a figure with two or more notes can be stepped through in order.
// Kinds: flow, cycle, stack, tree, sequence, segments, compare. checkFigure and figureHTML are pure (no DOM);
// bindFigures adds the tapping and stepping in the browser.

export const FIGURE_KINDS = ["flow", "cycle", "stack", "tree", "sequence", "segments", "compare"];
const TONES = ["accent", "ok", "warn", "bad", "muted"];
const ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
const isStr = v => typeof v === "string" && v.trim().length > 0;
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ESC[c]);
const md = s => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
const plain = s => String(s ?? "").replace(/`([^`]+)`/g, "$1");

// ---- checks ----
export function checkFigure(f, at, err, warn, ids) {
  const where = `${at}: figure ${f?.id ? `"${f.id}"` : "(no id)"}`;
  if (!f || typeof f !== "object") return err(`${at}: each figure must be an object.`);
  if (!ID.test(f.id || "")) err(`${where}: id must be 2-41 characters of a-z, 0-9 and -.`);
  else if (ids.has(f.id)) err(`${where}: id is used twice in this room.`); else ids.add(f.id);
  if (!FIGURE_KINDS.includes(f.kind)) return err(`${where}: kind must be one of ${FIGURE_KINDS.join(", ")}.`);
  if (!isStr(f.title) || f.title.length > 90) err(`${where}: needs a title of up to 90 characters.`);
  if (f.caption != null && (!isStr(f.caption) || f.caption.length > 500)) err(`${where}: caption must be text of up to 500 characters.`);
  const node = (n, what, max = 40) => {
    if (!n || !isStr(n.label) || n.label.length > max) return err(`${where}: ${what} needs a label of up to ${max} characters.`);
    if (n.sub != null && (!isStr(n.sub) || n.sub.length > 70)) err(`${where}: ${what} "${n.label}": sub must be up to 70 characters.`);
    if (n.note != null && (!isStr(n.note) || n.note.length > 500)) err(`${where}: ${what} "${n.label}": note must be up to 500 characters.`);
    if (n.tone != null && !TONES.includes(n.tone)) err(`${where}: ${what} "${n.label}": tone must be one of ${TONES.join(", ")}.`);
  };
  const nodes = (k, min, max, what, len) => {
    const xs = f[k];
    if (!Array.isArray(xs) || xs.length < min || xs.length > max) return err(`${where}: ${k} must hold ${min}-${max} ${what}.`), false;
    xs.forEach((n, j) => node(n, `${what.replace(/s$/, "")} ${j + 1}`, len)); return true;
  };
  const labels = (k, n) => { if (f[k] != null && (!Array.isArray(f[k]) || f[k].length > n || f[k].some(x => typeof x !== "string" || x.length > 40))) err(`${where}: ${k} must be up to ${n} short labels.`); };
  switch (f.kind) {
    case "flow": if (nodes("nodes", 2, 8, "steps")) labels("edges", f.nodes.length - 1); if (f.loop != null && typeof f.loop !== "string") err(`${where}: loop must be a label.`); break;
    case "cycle": if (nodes("nodes", 3, 6, "steps", 28)) labels("edges", f.nodes.length); if (f.center != null && (!isStr(f.center) || f.center.length > 30)) err(`${where}: center must be up to 30 characters.`); break;
    case "stack":
      if (nodes("layers", 2, 9, "layers", 60) && f.boundary != null && (!Number.isInteger(f.boundary.after) || f.boundary.after < 1 || f.boundary.after >= f.layers.length || !isStr(f.boundary.label))) err(`${where}: boundary needs after: a layer number before the last, and a label.`);
      if (f.side != null && (typeof f.side !== "object" || ![f.side.top, f.side.bottom].every(x => x == null || isStr(x)))) err(`${where}: side must be { top, bottom } labels.`);
      break;
    case "tree": {
      let count = 0;
      const walk = (n, depth, path) => {
        count++; node(n, path);
        if (n?.children != null) { if (!Array.isArray(n.children)) return err(`${where}: ${path} children must be a list.`); if (depth >= 4 && n.children.length) err(`${where}: the tree is deeper than 4 levels.`); n.children.forEach((c, j) => walk(c, depth + 1, `${path}.${j + 1}`)); }
      };
      if (!f.root) err(`${where}: a tree needs a root.`); else walk(f.root, 1, "node 1");
      if (count > 24) err(`${where}: at most 24 nodes in a tree.`);
      break;
    }
    case "sequence": {
      if (!Array.isArray(f.actors) || f.actors.length < 2 || f.actors.length > 5 || f.actors.some(a => !isStr(a) || a.length > 22)) { err(`${where}: actors must be 2-5 names of up to 22 characters.`); break; }
      if (!Array.isArray(f.messages) || f.messages.length < 1 || f.messages.length > 14) { err(`${where}: messages must hold 1-14 items.`); break; }
      f.messages.forEach((m, j) => {
        node(m, `message ${j + 1}`, 44);
        for (const k of ["from", "to"]) if (actorIndex(f, m?.[k]) < 0) err(`${where}: message ${j + 1}: ${k} must be an actor's name or number (0-based).`);
      });
      break;
    }
    case "segments":
      if (nodes("segments", 2, 10, "segments", 30)) f.segments.forEach((s, j) => { if (!(+s.size > 0)) err(`${where}: segment ${j + 1} needs a size above 0.`); });
      if (f.scale != null && (typeof f.scale !== "object" || ![f.scale.start, f.scale.end].every(x => x == null || typeof x === "string"))) err(`${where}: scale must be { start, end } labels.`);
      break;
    case "compare":
      if (!Array.isArray(f.columns) || f.columns.length < 2 || f.columns.length > 3) { err(`${where}: columns must hold 2-3 columns.`); break; }
      f.columns.forEach((c, j) => {
        if (!isStr(c?.title) || c.title.length > 40) err(`${where}: column ${j + 1} needs a title of up to 40 characters.`);
        if (!Array.isArray(c?.items) || c.items.length < 1 || c.items.length > 7) err(`${where}: column ${j + 1} needs 1-7 items.`); else c.items.forEach((n, i) => node(n, `column ${j + 1} item ${i + 1}`, 70));
      });
      break;
  }
}
const actorIndex = (f, v) => Number.isInteger(v) ? (v >= 0 && v < f.actors.length ? v : -1) : f.actors.indexOf(v);

// ---- drawing ----
// Every explainable item gets data-fi="<index>" in reading order; its note sits in data-note.
function noteAttrs(n, ctr) {
  if (!n.note) return "";
  const i = ctr.n++;
  return ` data-fi="${i}" data-note="${esc(n.note)}" data-label="${esc(plain(n.label))}"`;
}
const tone = n => n.tone ? ` t-${n.tone}` : "";
const box = (n, ctr, cls = "") => n.note
  ? `<button type="button" class="fnode${cls}${tone(n)}"${noteAttrs(n, ctr)} aria-pressed="false"><b>${md(n.label)}</b>${n.sub ? `<span>${md(n.sub)}</span>` : ""}<i aria-hidden="true">i</i></button>`
  : `<div class="fnode${cls}${tone(n)}"><b>${md(n.label)}</b>${n.sub ? `<span>${md(n.sub)}</span>` : ""}</div>`;

// Rough text width at 13px (SVG layout only; HTML figures size themselves).
const wrap = (s, max) => { const out = []; let line = ""; for (const w of plain(s).split(/\s+/)) { if (line && (line + " " + w).length > max) { out.push(line); line = w; } else line = line ? line + " " + w : w; } if (line) out.push(line); return out; };

function cycleSVG(f, ctr) {
  const n = f.nodes.length, W = 420, H = 380, cx = W / 2, cy = H / 2, R = n <= 4 ? 122 : 132, bw = 128, bh = 52;
  const pos = f.nodes.map((_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
  const arcs = pos.map(([x1, y1], i) => {
    const [x2, y2] = pos[(i + 1) % n], a1 = Math.atan2(y1 - cy, x1 - cx), a2 = Math.atan2(y2 - cy, x2 - cx);
    const gap = 0.36 + (n > 4 ? 0.04 : 0), s = a1 + gap, e = (a2 < a1 ? a2 + 2 * Math.PI : a2) - gap;
    const p = a => `${(cx + R * Math.cos(a)).toFixed(1)} ${(cy + R * Math.sin(a)).toFixed(1)}`;
    const lab = f.edges?.[i] ? (() => { const m = (s + e) / 2, r = R + 30; return `<text class="fedge" x="${(cx + r * Math.cos(m)).toFixed(1)}" y="${(cy + r * Math.sin(m)).toFixed(1)}" text-anchor="middle">${esc(f.edges[i])}</text>`; })() : "";
    return `<path class="farc" d="M ${p(s)} A ${R} ${R} 0 0 1 ${p(e)}" marker-end="url(#ah-${f.id})"/>${lab}`;
  }).join("");
  const boxes = f.nodes.map((nd, i) => {
    const [x, y] = pos[i], lines = wrap(nd.label, 16).slice(0, 2), sub = nd.sub ? wrap(nd.sub, 20).slice(0, 1) : [];
    const h = bh + (lines.length > 1 ? 12 : 0) + (sub.length ? 10 : 0), ty = y - h / 2 + 22;
    const txt = lines.map((l, j) => `<text class="flabel" x="${x}" y="${ty + j * 16}" text-anchor="middle">${esc(l)}</text>`).join("")
      + sub.map(l => `<text class="fsub" x="${x}" y="${ty + lines.length * 16 + 2}" text-anchor="middle">${esc(l)}</text>`).join("");
    const rect = `<rect class="fbox${tone(nd)}" x="${x - bw / 2}" y="${y - h / 2}" width="${bw}" height="${h}" rx="10"/>`;
    return nd.note ? `<g class="fnode-svg" role="button" tabindex="0" aria-pressed="false" aria-label="${esc(plain(nd.label))}: show note"${noteAttrs(nd, ctr)}>${rect}${txt}</g>` : `<g>${rect}${txt}</g>`;
  }).join("");
  const center = f.center ? `<text class="fcenter" x="${cx}" y="${cy + 5}" text-anchor="middle">${esc(f.center)}</text>` : "";
  return `<svg class="fsvg" viewBox="0 0 ${W} ${H}" style="max-width:${W}px" role="group" aria-label="${esc(plain(f.title))}"><defs>${arrowDef(f.id)}</defs>${arcs}${center}${boxes}</svg>`;
}
const arrowDef = id => `<marker id="ah-${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" class="fhead"/></marker>`;

function sequenceSVG(f, ctr) {
  const A = f.actors.length, col = 150, W = Math.max(420, A * col), H0 = 58, row = 46, H = H0 + f.messages.length * row + 24;
  const x = i => Math.round(W / A * (i + 0.5));
  const heads = f.actors.map((a, i) => `<rect class="fbox t-accent" x="${x(i) - 66}" y="8" width="132" height="34" rx="8"/><text class="flabel" x="${x(i)}" y="30" text-anchor="middle">${esc(a)}</text><line class="flife" x1="${x(i)}" y1="42" x2="${x(i)}" y2="${H - 8}"/>`).join("");
  const msgs = f.messages.map((m, j) => {
    const a = actorIndex(f, m.from), b = actorIndex(f, m.to), y = H0 + j * row + 24, cls = `farc${m.reply ? " fdash" : ""}`;
    const line = a === b
      ? `<path class="${cls}" d="M ${x(a)} ${y - 8} h 40 v 16 h -36" marker-end="url(#ah-${f.id})"/>`
      : `<line class="${cls}" x1="${x(a)}" y1="${y}" x2="${x(b) + (b > a ? -4 : 4)}" y2="${y}" marker-end="url(#ah-${f.id})"/>`;
    const tx = a === b ? x(a) + 46 : (x(a) + x(b)) / 2, anchor = a === b ? "start" : "middle";
    const label = `<text class="fmsg" x="${tx}" y="${y - 7}" text-anchor="${anchor}"><tspan class="fnum">${j + 1}</tspan> ${esc(plain(m.label))}</text>`;
    const hit = `<rect class="fhit" x="${Math.min(x(a), x(b)) - 10}" y="${y - 24}" width="${Math.abs(x(b) - x(a)) + (a === b ? 200 : 20)}" height="34" rx="6"/>`;
    return m.note ? `<g class="fnode-svg" role="button" tabindex="0" aria-pressed="false" aria-label="Step ${j + 1}: ${esc(plain(m.label))}: show note"${noteAttrs(m, ctr)}>${hit}${line}${label}</g>` : `<g>${line}${label}</g>`;
  }).join("");
  return `<div class="fscroll"><svg class="fsvg fseq" viewBox="0 0 ${W} ${H}" style="min-width:${Math.min(W, A * 128)}px;max-width:${W}px" role="group" aria-label="${esc(plain(f.title))}"><defs>${arrowDef(f.id)}</defs>${heads}${msgs}</svg></div>`;
}

// Text for screen readers and the plain view: what the figure shows, in order.
export function describeFigure(f) {
  const L = n => plain(n.label) + (n.sub ? ` (${plain(n.sub)})` : "");
  switch (f.kind) {
    case "flow": return f.nodes.map(L).join(" → ") + (f.loop != null ? `, then back to ${L(f.nodes[0])}` : "") + ".";
    case "cycle": return `A repeating cycle: ${f.nodes.map(L).join(" → ")} → back to ${L(f.nodes[0])}.`;
    case "stack": return `Layers from top to bottom: ${f.layers.map(L).join("; ")}.`;
    case "tree": { const out = []; const walk = (n, d) => { out.push(`${"  ".repeat(d)}${L(n)}`); (n.children || []).forEach(c => walk(c, d + 1)); }; walk(f.root, 0); return out.join("\n"); }
    case "sequence": return f.messages.map((m, j) => `${j + 1}. ${f.actors[actorIndex(f, m.from)]} to ${f.actors[actorIndex(f, m.to)]}: ${plain(m.label)}`).join("\n");
    case "segments": return `Divided into: ${f.segments.map(L).join("; ")}.`;
    case "compare": return f.columns.map(c => `${plain(c.title)}: ${c.items.map(L).join("; ")}.`).join(" ");
  }
  return "";
}

export function figureHTML(f) {
  const ctr = { n: 0 };
  let body = "";
  switch (f.kind) {
    case "flow":
      body = `<ol class="fflow">${f.nodes.map((n, i) => `<li>${box(n, ctr)}</li>${i < f.nodes.length - 1 ? `<li class="farrow" aria-hidden="true"><span>${esc(f.edges?.[i] || "")}</span></li>` : ""}`).join("")}</ol>`
        + (f.loop != null ? `<p class="floop" aria-hidden="true">↻ ${f.loop ? esc(f.loop) : `back to ${esc(plain(f.nodes[0].label))}`}</p>` : ""); break;
    case "cycle": body = cycleSVG(f, ctr); break;
    case "stack": {
      const layers = f.layers.map((n, i) => `<li>${box(n, ctr, " flayer")}</li>${f.boundary?.after === i + 1 ? `<li class="fbound" aria-label="${esc(f.boundary.label)}"><span>${esc(f.boundary.label)}</span></li>` : ""}`).join("");
      body = `<div class="fstackwrap">${f.side ? `<div class="fside" aria-hidden="true"><span>${esc(f.side.top || "")}</span><i></i><span>${esc(f.side.bottom || "")}</span></div>` : ""}<ol class="fstack">${layers}</ol></div>`; break;
    }
    case "tree": { const li = n => `<li>${box(n, ctr, " ftnode")}${n.children?.length ? `<ul>${n.children.map(li).join("")}</ul>` : ""}</li>`; body = `<ul class="ftree">${li(f.root)}</ul>`; break; }
    case "sequence": body = sequenceSVG(f, ctr); break;
    case "segments": {
      const total = f.segments.reduce((s, x) => s + +x.size, 0);
      body = `<ol class="fsegs">${f.segments.map(s => `<li style="--w:${(100 * s.size / total).toFixed(2)}">${box(s, ctr, " fseg")}</li>`).join("")}</ol>${f.scale ? `<div class="fscale" aria-hidden="true"><span>${esc(f.scale.start || "")}</span><span>${esc(f.scale.end || "")}</span></div>` : ""}`; break;
    }
    case "compare": body = `<div class="fcols c${f.columns.length}">${f.columns.map(c => `<div class="fcol"><h4>${md(c.title)}</h4><ul>${c.items.map(n => `<li>${box(n, ctr)}</li>`).join("")}</ul></div>`).join("")}</div>`; break;
  }
  const svg = f.kind === "cycle" || f.kind === "sequence";
  const steps = ctr.n >= 2 ? `<div class="fsteps" role="group" aria-label="Step through ${esc(plain(f.title))}"><button type="button" data-fstep="-1" aria-label="Previous note">‹</button><span data-fpos>Tap a box, or step through</span><button type="button" data-fstep="1" aria-label="Next note">›</button></div>` : ctr.n ? `<p class="small mut fhint">Tap the box marked i to explain it.</p>` : "";
  return `<figure class="fig k-${f.kind}" data-fig="${esc(f.id)}" data-count="${ctr.n}">
    <figcaption><b>${md(f.title)}</b>${f.caption ? ` <span>${md(f.caption)}</span>` : ""}</figcaption>
    <div class="fbody">${body}</div>${svg ? `<p class="sr">${esc(describeFigure(f))}</p>` : ""}
    ${ctr.n ? `${steps}<p class="fnote" data-fnote aria-live="polite" hidden></p>` : ""}</figure>`;
}

// Tapping and stepping. One listener per container; safe to call again after a re-render.
export function bindFigures(root) {
  if (root.__figs) return; root.__figs = true;
  const show = (fig, i) => {
    const items = [...fig.querySelectorAll("[data-fi]")], it = items.find(x => +x.dataset.fi === i);
    if (!it) return;
    items.forEach(x => { x.setAttribute("aria-pressed", String(x === it)); x.classList.toggle("on", x === it); });
    const note = fig.querySelector("[data-fnote]"), pos = fig.querySelector("[data-fpos]");
    note.hidden = false; note.innerHTML = `<b>${esc(it.dataset.label)}.</b> ${md(it.dataset.note)}`;
    fig.dataset.cur = i; if (pos) pos.textContent = `${i + 1} of ${items.length}`;
  };
  root.addEventListener("click", e => {
    const fig = e.target.closest(".fig"); if (!fig) return;
    const step = e.target.closest("[data-fstep]");
    if (step) { const n = +fig.dataset.count, cur = fig.dataset.cur == null ? -1 : +fig.dataset.cur; show(fig, ((cur + +step.dataset.fstep) % n + n) % n); return; }
    const it = e.target.closest("[data-fi]"); if (it) show(fig, +it.dataset.fi);
  });
  root.addEventListener("keydown", e => {
    const it = e.target.closest?.("g[data-fi]");
    if (it && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); show(it.closest(".fig"), +it.dataset.fi); }
  });
}
