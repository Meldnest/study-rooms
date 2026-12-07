// Practice papers, two kinds, any number per room, each with a clock that survives reloads:
//  - tasks: hands-on or written tasks, model solutions, self-grading, a weighted score by domain;
//  - mcq:   timed multiple-choice exams (a fixed form held back from the quizzes, or questions drawn by
//           domain weight), no feedback until the end, then a score by domain and a review with explanations.
import { DOM, PAPERS, PAPER_LIST, ROOM, label } from "../room.js";
import { Store } from "../store.js";
import { esc, md, clock, copyText, pct } from "../util.js";
import { drawExam, scoreExam, questionDomain } from "../exam.js";
import { pageHead } from "../components/page.js";

const papersName = () => label("papers", "Practice exams");

let tick = null, view = "wrong";            // which questions the review shows
const meta = id => PAPER_LIST.find(p => p.id === id) || { id, kind: "tasks", title: "Paper " + id, durationMin: 120, passPct: 66, size: 0 };
const isMcq = p => p?.kind === "mcq";
const bank = () => ({ questions: ROOM.questions, chapters: ROOM.chapters, domains: ROOM.domains });
const qById = id => ROOM.questions.find(q => q.id === id);
const domName = q => esc(DOM[questionDomain(q, ROOM.chapters)]?.[0] || "");
const bookAt = pm => Math.min(100, (pm.passPct || 70) + 5);
const letter = k => String.fromCharCode(65 + k);

export function renderMock(el, ctx) {
  const M = () => { const m = Store.s.mock; if (!m) return null; const pm = PAPER_LIST.find(p => p.id === m.p); return pm && (isMcq(pm) ? Array.isArray(m.order) : !!PAPERS[m.p]) ? m : null; };
  const T = () => PAPERS[M().p];
  const toTop = () => { window.scrollTo(0, 0); el.querySelector("h1")?.focus({ preventScroll: true }); };
  const startTick = done => { clearInterval(tick); tick = setInterval(() => { if (!el.isConnected || !M()) return clearInterval(tick); const l = M().end - Date.now(); const x = el.querySelector("[data-mt]"); if (x) x.textContent = clock(Math.max(0, l) / 1000); if (l <= 0) done(); }, 1000); };

  const render = () => {
    clearInterval(tick);
    if (!PAPER_LIST.length) { el.innerHTML = `${pageHead({ title: papersName(), eyebrow: "Practice" })}<p class="empty">This room has no practice exams yet. An admin can add them in Room Studio.</p>`; return; }
    const m = M();
    if (!m) return list();
    return isMcq(meta(m.p)) ? exam() : taskView();
  };

  // ---------- the list of papers ----------
  const list = () => {
    const exams = PAPER_LIST.filter(isMcq), tasks = PAPER_LIST.filter(p => !isMcq(p)), last = Store.s.mocks.slice(-4).reverse();
    const best = id => { const s = Store.s.mocks.filter(m => m.paper === id).map(m => m.score); return s.length ? Math.round(Math.max(...s)) + "%" : ""; };
    const lx = Store.s.lastExam && PAPER_LIST.some(p => p.id === Store.s.lastExam.p) ? Store.s.lastExam : null;
    const habits = exams.length
      ? ["Answer what you know first; flag the rest and come back to it.", `Keep to about ${Math.round(exams[0].durationMin * 60 / Math.max(1, exams[0].size))} seconds a question.`, "Read the last line of the question first, then the scenario.", "Rule out options that describe a different tool or a different default.", `A good sign you're ready to book: ${bookAt(exams[0])}% or more on every timed exam here.`]
      : ["Read the whole task first; note the scope.", "Do the high-weight tasks you can finish.", "Flag anything taking too long and move on.", "Verify each answer before moving on."];
    el.innerHTML = `${pageHead({ title: papersName(), eyebrow: "Practice", lead: exams.length ? "Timed like the real exam: no feedback until you finish, then every question with its explanation." : "Timed tasks weighted like the real exam: work each one, reveal the model solution and grade yourself honestly." })}<div class="grid2"><div>
      ${exams.length ? `<p>These questions are held back from the quizzes, so they stay new.</p>
       ${exams.map(p => `<div class="panel"><h2>${esc(p.title)}</h2>${p.description ? `<p class="small">${esc(p.description)}</p>` : ""}<p class="mut small">${p.size} questions · ${p.durationMin} min · pass ${p.passPct}%${best(p.id) ? ` · your best ${best(p.id)}` : ""}</p><button class="pri" data-paper="${esc(p.id)}" ${p.size ? "" : "disabled"}>Start timed exam</button></div>`).join("")}
       ${lx ? `<p><button data-lastreview>Review your last attempt: ${esc(meta(lx.p).title)}</button></p>` : ""}` : ""}
      ${tasks.length ? `${exams.length ? `<h2 class="mt">Hands-on and written tasks</h2>` : ""}
       <p>${esc(label("papersIntro", "Work through each task, note your answer, reveal the model solution and grade yourself honestly."))} Tasks are weighted like the real exam (${Object.entries(DOM).map(([, [n, w]]) => esc(n.split(",")[0].split(" &")[0]) + " " + w + "%").join(", ")}).</p>
       ${tasks.map(p => `<div class="panel"><h2>${esc(p.title)}</h2><p class="small">${esc(p.description || "")}</p><p class="mut small">${PAPERS[p.id].length} tasks · ${p.durationMin} min · pass ${p.passPct}%</p><button class="pri" data-paper="${esc(p.id)}">Start</button></div>`).join("")}` : ""}
      ${last.length ? `<p class="mut small">Recent: ${last.map(m => `${esc(meta(m.paper).title)} ${Math.round(m.score)}%`).join(" · ")}</p>` : ""}
      <p class="note">Original practice material written to the exam's published competencies, not real exam questions.${ROOM.source?.type === "generated" && !ROOM.source?.reviewed ? " AI-generated: check answers against official sources." : ""}</p></div>
      <div class="panel"><h2>Exam-day habits</h2><ul>${habits.map(h => `<li>${esc(h)}</li>`).join("")}</ul></div></div>`;
  };

  // ---------- timed multiple-choice exam ----------
  const exam = () => {
    const m = M(), pm = meta(m.p), ids = m.order.filter(id => qById(id));
    if (!ids.length) { Store.s.mock = null; Store.save(true); return list(); }
    m.i = Math.min(Math.max(0, m.i || 0), ids.length - 1);
    const id = ids[m.i], q = qById(id), perm = (m.perm?.[id] || []).filter(o => o < q.options.length);
    const shown = perm.length === q.options.length ? perm : q.options.map((_, k) => k);
    const left = Math.max(0, m.end - Date.now()), answered = ids.filter(x => m.ans[x] != null).length, flagged = ids.filter(x => m.flag[x]).length;
    el.innerHTML = `${pageHead({ title: pm.title, eyebrow: `${papersName()} · in progress` })}<div class="row between"><div class="big mono" role="timer" data-mt aria-label="Time left">${clock(left / 1000)}</div>
      <div class="row"><span class="mut">${answered}/${ids.length} answered${flagged ? ` · ${flagged} flagged` : ""}</span><button class="pri" data-finish>Finish and score</button></div></div>
     <nav class="tasknav" aria-label="Questions">${ids.map((x, k) => `<button data-t="${k}" class="${m.ans[x] != null ? "ans" : ""}${m.flag[x] ? " flg" : ""}" ${k === m.i ? 'aria-current="step"' : ""} aria-label="Question ${k + 1}${m.ans[x] != null ? ", answered" : ""}${m.flag[x] ? ", flagged" : ""}">${k + 1}</button>`).join("")}</nav>
     <div class="panel quiz"><p class="mut small">${esc(pm.title)} · Question ${m.i + 1} of ${ids.length}</p>
      <h2 id="xq">${md(q.question)}</h2>
      <div role="radiogroup" aria-labelledby="xq">${shown.map((o, k) => `<button class="opt" role="radio" aria-checked="${m.ans[id] === o}" data-o="${o}">${letter(k)}. ${md(q.options[o])}</button>`).join("")}</div>
      <div class="row mt">${m.i > 0 ? "<button data-prev>← Previous</button>" : ""}${m.i < ids.length - 1 ? '<button class="pri" data-next>Next →</button>' : "<button data-jump>Go to the first flagged or unanswered</button>"}<button data-flag aria-pressed="${!!m.flag[id]}">${m.flag[id] ? "Remove flag" : "Flag for review"}</button></div>
      <p class="mut small">Keys: ${letter(0)}–${letter(shown.length - 1)} choose · ← → move · F flag</p></div>`;
    startTick(finishExam);
    (el.querySelector('.opt[aria-checked="true"]') || el.querySelector(".opt"))?.focus({ preventScroll: true });
  };
  const examClick = (b, m) => {
    const ids = m.order.filter(id => qById(id)), id = ids[m.i];
    if (b.dataset.o !== undefined) m.ans[id] = +b.dataset.o;
    else if (b.dataset.t !== undefined) m.i = +b.dataset.t;
    else if ("next" in b.dataset) m.i++;
    else if ("prev" in b.dataset) m.i--;
    else if ("flag" in b.dataset) { if (m.flag[id]) delete m.flag[id]; else m.flag[id] = 1; }
    else if ("jump" in b.dataset) { const k = ids.findIndex(x => m.flag[x] || m.ans[x] == null); if (k < 0) return el.querySelector("[data-finish]")?.focus(); m.i = k; }
    else if ("finish" in b.dataset) { if (b.dataset.arm) return finishExam(); const open = ids.filter(x => m.ans[x] == null).length; b.dataset.arm = 1; b.textContent = open ? `${open} unanswered: click again to finish` : "Click again to finish"; return; }
    else return;
    Store.save(); exam();
  };
  const finishExam = () => {
    const m = M(); if (!m) return;
    clearInterval(tick);
    const pm = meta(m.p), r = scoreExam(m.order, m.ans, bank()), at = Date.now();
    const byDomain = Object.fromEntries(Object.entries(r.byDomain).filter(([, v]) => v.total).map(([d, v]) => [d, v.correct / v.total]));
    const minutes = Math.min(pm.durationMin, Math.max(0, Math.round((at - m.start) / 60000)));
    Store.s.mocks.push({ paper: m.p, kind: "mcq", score: r.pct, correct: r.correct, total: r.total, at, byDomain, minutes });
    Store.s.lastExam = { p: m.p, at, order: m.order, ans: m.ans, flag: m.flag, minutes };
    Store.s.mock = null; Store.markActiveDay(); Store.save(true);
    view = "wrong"; result(Store.s.lastExam); toTop();
  };
  const result = att => {
    clearInterval(tick);
    const pm = meta(att.p), r = scoreExam(att.order, att.ans, bank()), pass = r.pct >= pm.passPct;
    const rows = att.order.map(qById).filter(Boolean).map((q, k) => ({ q, k, a: att.ans[q.id], ok: att.ans[q.id] === q.answer, f: !!att.flag?.[q.id] }));
    const sets = { wrong: rows.filter(x => !x.ok), flagged: rows.filter(x => x.f), all: rows }, shown = sets[view] || rows;
    el.innerHTML = `${pageHead({ title: `${pm.title}: result`, eyebrow: papersName(), lead: `${att.minutes} min used` })}
      <div class="big" style="color:${pass ? "var(--ok)" : "var(--bad)"}">${Math.round(r.pct)}%</div>
      <p>${r.correct} of ${r.total} correct, ${pass ? "above" : "below"} the ${pm.passPct}% pass mark. ${r.pct >= bookAt(pm) ? "Exam-ready on this form: confirm it on the other forms." : `Aim for ${bookAt(pm)}% before you book: start with your weakest domain below.`}</p>
      ${Object.entries(r.byDomain).filter(([, v]) => v.total).map(([d, v]) => `<div class="dom"><div class="h"><span>${esc(DOM[d]?.[0] || d)}</span><span>${v.correct}/${v.total} · ${pct(v.correct / v.total)}</span></div><div class="bar"><i style="width:${v.correct / v.total * 100}%"></i></div></div>`).join("")}
      <h2 class="mt">Review your answers</h2>
      <div class="row" role="group" aria-label="Questions to show">${[["wrong", "Wrong or unanswered"], ["flagged", "Flagged"], ["all", "All"]].map(([k, t]) => `<button data-view="${k}" aria-pressed="${view === k}">${t} (${sets[k].length})</button>`).join("")}</div>
      ${shown.length ? shown.map(x => `<div class="panel rv ${x.ok ? "ok" : "no"}"><p class="mut small">Question ${x.k + 1} · ${domName(x.q)}${x.f ? " · flagged" : ""}</p><p><b>${md(x.q.question)}</b></p>
        <p class="yours">${x.a == null ? "No answer" : `Your answer: ${md(x.q.options[x.a] ?? "(option removed)")}`} ${x.ok ? "✓" : "✗"}</p>${x.ok ? "" : `<p>Correct answer: ${md(x.q.options[x.q.answer])}</p>`}${x.q.explanation ? `<p class="mut small">${md(x.q.explanation)}</p>` : ""}</div>`).join("") : `<p class="empty">Nothing to show here.</p>`}
      <div class="row mt"><button class="pri" data-paper="${esc(pm.id)}">Retake in a new order</button><button data-back>Back to ${esc(papersName())}</button></div>`;
  };

  // ---------- hands-on or written tasks ----------
  const taskView = () => {
    const m = M(), t = T()[m.i], left = Math.max(0, m.end - Date.now()), graded = Object.keys(m.g).length, pm = meta(m.p);
    const ctxCmd = t.ctx && pm.contextTemplate ? pm.contextTemplate.replace("{context}", t.ctx) : "";
    el.innerHTML = `${pageHead({ title: pm.title, eyebrow: `${papersName()} · in progress` })}<div class="row between"><div class="big mono" role="timer" data-mt aria-label="Time left">${clock(left / 1000)}</div><div class="row"><span class="mut">${graded}/${T().length} graded</span><button class="pri" data-finish>Finish and score</button></div></div>
     <nav class="tasknav" aria-label="Tasks">${T().map((x, i) => `<button data-t="${i}" class="${m.g[i] === undefined ? "" : m.g[i] === 1 ? "d1" : m.g[i] === .5 ? "d5" : "d0"}" ${i === m.i ? 'aria-current="step"' : ""} aria-label="Task ${i + 1}${m.g[i] === undefined ? "" : ", graded"}">${i + 1}</button>`).join("")}</nav>
     <div class="panel"><p class="mut small">${esc(pm.title)} · Task ${m.i + 1} · ${esc(DOM[t.d]?.[0] || t.d)} · weight ${t.w}%</p>
      ${ctxCmd ? `<pre><button class="copy">Copy</button><code>${esc(ctxCmd)}</code></pre>` : ""}<p class="lead">${esc(t.t)}</p>
      <label class="mut small" for="mnote">Your answer / notes</label><textarea id="mnote">${esc(m.n[m.i] || "")}</textarea>
      <div class="row mt"><button data-show>${m.sh[m.i] ? "Hide" : "Reveal"} model solution</button>${m.i > 0 ? "<button data-prev>← Previous</button>" : ""}${m.i < T().length - 1 ? "<button data-next>Next task →</button>" : ""}</div>
      ${m.sh[m.i] ? `<pre><button class="copy">Copy</button><code>${esc(t.s)}</code></pre><p><b>Grade yourself:</b></p><div class="row"><button data-g="1">Fully correct</button><button data-g="0.5">Partly</button><button data-g="0">Missed</button></div>` : ""}</div>`;
    startTick(score);
  };
  const score = () => {
    const m = M(), T0 = T(), pm = meta(m.p); clearInterval(tick);
    const tot = T0.reduce((s, t) => s + t.w, 0) || 1;
    const sc = T0.reduce((s, t, i) => s + t.w * (m.g[i] || 0), 0) * 100 / tot;
    const byDomain = Object.fromEntries(Object.keys(DOM).map(d => { const ts = T0.map((t, i) => [t, i]).filter(([t]) => t.d === d); const w = ts.reduce((s, [t]) => s + t.w, 0); return [d, w ? ts.reduce((s, [t, i]) => s + t.w * (m.g[i] || 0), 0) / w : 0]; }));
    const used = Math.min(pm.durationMin, Math.round((Date.now() - m.start) / 60000));
    Store.s.mocks.push({ paper: m.p, score: sc, at: Date.now(), byDomain, minutes: used }); Store.s.mock = null; Store.markActiveDay(); Store.save(true);
    el.innerHTML = `${pageHead({ title: `${pm.title}: result`, eyebrow: papersName(), lead: `${used} min used` })}<div class="big" style="color:${sc >= pm.passPct ? "var(--ok)" : "var(--bad)"}">${Math.round(sc)}%</div>
     <p>${sc >= pm.passPct ? "Pass. Repeat it later to make it reliable." : `Below the ${pm.passPct}% pass mark. Work on your weakest domain below, then sit it again.`}</p>
     ${Object.entries(byDomain).map(([d, v]) => `<div class="dom"><div class="h"><span>${esc(DOM[d][0])}</span><span>${pct(v)}</span></div><div class="bar"><i style="width:${v * 100}%"></i></div></div>`).join("")}
     <button class="pri" data-back>Back to ${esc(papersName())}</button>`;
    toTop();
  };

  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.classList.contains("copy")) return copyText(b, b.parentElement.querySelector("code").textContent);
    if (b.dataset.paper) {
      const pm = meta(b.dataset.paper), now = Date.now();
      if (isMcq(pm)) { const { order, perm } = drawExam(pm, bank()); if (!order.length) return; Store.s.mock = { p: pm.id, kind: "mcq", start: now, end: now + pm.durationMin * 60000, i: 0, order, perm, ans: {}, flag: {} }; }
      else Store.s.mock = { p: pm.id, start: now, end: now + pm.durationMin * 60000, i: 0, g: {}, n: {}, sh: {} };
      Store.save(true); render(); return window.scrollTo(0, 0);
    }
    if ("back" in b.dataset) { render(); return toTop(); }
    if ("lastreview" in b.dataset && Store.s.lastExam) { view = "wrong"; result(Store.s.lastExam); return toTop(); }
    if (b.dataset.view && Store.s.lastExam) { view = b.dataset.view; return result(Store.s.lastExam); }
    const m = M(); if (!m) return;
    if (isMcq(meta(m.p))) return examClick(b, m);
    if (b.dataset.t !== undefined) m.i = +b.dataset.t; else if ("next" in b.dataset) m.i++; else if ("prev" in b.dataset) m.i--;
    else if ("show" in b.dataset) m.sh[m.i] = !m.sh[m.i];
    else if (b.dataset.g !== undefined) { m.g[m.i] = +b.dataset.g; if (m.i < T().length - 1) m.i++; }
    else if ("finish" in b.dataset) { if (b.dataset.arm) return score(); b.dataset.arm = 1; b.textContent = "Click again to finish"; return; }
    else return;
    Store.save(); render();
  });
  // Keyboard for timed exams: letters or numbers choose, arrows move, F flags.
  el.addEventListener("keydown", e => {
    const m = M(); if (!m || !isMcq(meta(m.p)) || e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, opts = [...el.querySelectorAll(".opt")];
    const btn = /^[a-e]$/.test(k) ? opts[k.charCodeAt(0) - 97] : /^[1-5]$/.test(k) ? opts[+k - 1] : k === "ArrowRight" ? el.querySelector("[data-next]") : k === "ArrowLeft" ? el.querySelector("[data-prev]") : k === "f" ? el.querySelector("[data-flag]") : null;
    if (btn) { e.preventDefault(); btn.click(); }
  });
  el.addEventListener("input", e => { if (e.target.id === "mnote" && M()) { M().n[M().i] = e.target.value; Store.save(); } });
  render();
}
