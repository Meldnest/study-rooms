// Practice papers: any number per room, weighted tasks, a clock that survives reloads, self-grading, scored by domain.
import { DOM, PAPERS, PAPER_LIST, ROOM, label } from "../room.js";
import { Store } from "../store.js";
import { esc, clock, copyText, pct } from "../util.js";

let tick = null;
const meta = id => PAPER_LIST.find(p => p.id === id) || { id, title: "Paper " + id, durationMin: 120, passPct: 66 };
export function renderMock(el, ctx) {
  const M = () => Store.s.mock && PAPERS[Store.s.mock.p] ? Store.s.mock : null, T = () => PAPERS[M().p];
  const render = () => {
    clearInterval(tick);
    if (!PAPER_LIST.length) { el.innerHTML = `<h2>${esc(label("papers", "Practice papers"))}</h2><p class="empty">This room has no practice papers yet. An admin can add them in Room Studio.</p>`; return; }
    if (!M()) {
      const last = Store.s.mocks.slice(-3).reverse();
      el.innerHTML = `<div class="grid2"><div><h2>${esc(label("papers", "Practice papers"))}</h2>
       <p>${esc(label("papersIntro", "Work through each task, note your answer, reveal the model solution and grade yourself honestly."))} Tasks are weighted like the real exam (${Object.entries(DOM).map(([, [n, w]]) => esc(n.split(",")[0].split(" &")[0]) + " " + w + "%").join(", ")}).</p>
       ${PAPER_LIST.map(p => `<div class="panel"><h3>${esc(p.title)}</h3><p class="small">${esc(p.description || "")}</p><p class="mut small">${PAPERS[p.id].length} tasks · ${p.durationMin} min · pass ${p.passPct}%</p><button class="pri" data-paper="${esc(p.id)}">Start</button></div>`).join("")}
       ${last.length ? `<p class="mut small">Recent: ${last.map(m => `${esc(meta(m.paper).title)} ${Math.round(m.score)}%`).join(" · ")}</p>` : ""}
       <p class="note">Original practice tasks written to the exam's published competencies, not real exam questions.${ROOM.source?.type === "generated" && !ROOM.source?.reviewed ? " AI-generated: check solutions against official sources." : ""}</p></div>
       <div class="panel"><h3>Exam-day habits</h3><ul><li>Read the whole task first; note the scope.</li><li>Do the high-weight tasks you can finish.</li><li>Flag anything taking too long and move on.</li><li>Verify each answer before moving on.</li></ul></div></div>`;
      return;
    }
    const m = M(), t = T()[m.i], left = Math.max(0, m.end - Date.now()), graded = Object.keys(m.g).length, pm = meta(m.p);
    const ctxCmd = t.ctx && pm.contextTemplate ? pm.contextTemplate.replace("{context}", t.ctx) : "";
    el.innerHTML = `<div class="row between"><div class="big mono" role="timer" data-mt aria-label="Time left">${clock(left / 1000)}</div><div class="row"><span class="mut">${graded}/${T().length} graded</span><button class="pri" data-finish>Finish and score</button></div></div>
     <nav class="tasknav" aria-label="Tasks">${T().map((x, i) => `<button data-t="${i}" class="${m.g[i] === undefined ? "" : m.g[i] === 1 ? "d1" : m.g[i] === .5 ? "d5" : "d0"}" ${i === m.i ? 'aria-current="step"' : ""} aria-label="Task ${i + 1}${m.g[i] === undefined ? "" : ", graded"}">${i + 1}</button>`).join("")}</nav>
     <div class="panel"><p class="mut small">${esc(pm.title)} · Task ${m.i + 1} · ${esc(DOM[t.d]?.[0] || t.d)} · weight ${t.w}%</p>
      ${ctxCmd ? `<pre><button class="copy">Copy</button><code>${esc(ctxCmd)}</code></pre>` : ""}<p class="lead">${esc(t.t)}</p>
      <label class="mut small" for="mnote">Your answer / notes</label><textarea id="mnote">${esc(m.n[m.i] || "")}</textarea>
      <div class="row mt"><button data-show>${m.sh[m.i] ? "Hide" : "Reveal"} model solution</button>${m.i > 0 ? "<button data-prev>← Previous</button>" : ""}${m.i < T().length - 1 ? "<button data-next>Next task →</button>" : ""}</div>
      ${m.sh[m.i] ? `<pre><button class="copy">Copy</button><code>${esc(t.s)}</code></pre><p><b>Grade yourself:</b></p><div class="row"><button data-g="1">Fully correct</button><button data-g="0.5">Partly</button><button data-g="0">Missed</button></div>` : ""}</div>`;
    tick = setInterval(() => { if (!el.isConnected || !M()) return clearInterval(tick); const l = M().end - Date.now(); const x = el.querySelector("[data-mt]"); if (x) x.textContent = clock(Math.max(0, l) / 1000); if (l <= 0) score(); }, 1000);
  };
  const score = () => {
    const m = M(), T0 = T(), pm = meta(m.p); clearInterval(tick);
    const tot = T0.reduce((s, t) => s + t.w, 0) || 1;
    const sc = T0.reduce((s, t, i) => s + t.w * (m.g[i] || 0), 0) * 100 / tot;
    const byDomain = Object.fromEntries(Object.keys(DOM).map(d => { const ts = T0.map((t, i) => [t, i]).filter(([t]) => t.d === d); const w = ts.reduce((s, [t]) => s + t.w, 0); return [d, w ? ts.reduce((s, [t, i]) => s + t.w * (m.g[i] || 0), 0) / w : 0]; }));
    const used = Math.min(pm.durationMin, Math.round((Date.now() - m.start) / 60000));
    Store.s.mocks.push({ paper: m.p, score: sc, at: Date.now(), byDomain, minutes: used }); Store.s.mock = null; Store.markActiveDay(); Store.save(true);
    el.innerHTML = `<p class="mut">${esc(pm.title)} result · ${used} min used</p><div class="big" style="color:${sc >= pm.passPct ? "var(--ok)" : "var(--bad)"}">${Math.round(sc)}%</div>
     <p>${sc >= pm.passPct ? "Pass. Repeat it later to make it reliable." : `Below the ${pm.passPct}% pass mark. Work on your weakest domain below, then sit it again.`}</p>
     ${Object.entries(byDomain).map(([d, v]) => `<div class="dom"><div class="h"><span>${esc(DOM[d][0])}</span><span>${pct(v)}</span></div><div class="bar"><i style="width:${v * 100}%"></i></div></div>`).join("")}
     <button class="pri" data-back>Back to practice papers</button>`;
  };
  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.classList.contains("copy")) return copyText(b, b.parentElement.querySelector("code").textContent);
    if (b.dataset.paper) { const pm = meta(b.dataset.paper); Store.s.mock = { p: pm.id, start: Date.now(), end: Date.now() + pm.durationMin * 60000, i: 0, g: {}, n: {}, sh: {} }; Store.save(true); return render(); }
    if ("back" in b.dataset) return render();
    const m = M(); if (!m) return;
    if (b.dataset.t !== undefined) m.i = +b.dataset.t; else if ("next" in b.dataset) m.i++; else if ("prev" in b.dataset) m.i--;
    else if ("show" in b.dataset) m.sh[m.i] = !m.sh[m.i];
    else if (b.dataset.g !== undefined) { m.g[m.i] = +b.dataset.g; if (m.i < T().length - 1) m.i++; }
    else if ("finish" in b.dataset) { if (b.dataset.arm) return score(); b.dataset.arm = 1; b.textContent = "Click again to finish"; return; }
    else return;
    Store.save(); render();
  });
  el.addEventListener("input", e => { if (e.target.id === "mnote" && M()) { M().n[M().i] = e.target.value; Store.save(); } });
  render();
}
