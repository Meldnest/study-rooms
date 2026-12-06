// Quiz: chapter/domain/hot/diagnostic sets with instant explanations.
import { CH, QS, DOM, ROOM, PAPER_LIST } from "../room.js";
import { label } from "../room.js";
import { Store } from "../store.js";
import { Review } from "../review.js";
import { md, esc, shuffle } from "../util.js";

let QZ = null;
const inSel = (q, v) => v === "all" || v === "diag" || (v === "hot" ? !!q[5] : v[0] === "d" ? CH.find(x => x.n === q[0]).d.includes(v.slice(1)) : q[0] === +v);

// What to do after quizzing depends on the exam: multiple choice, hands-on, or no exam at all.
function quizIntro() {
  const fmt = ROOM?.exam?.format || "", papers = label("papers", "Practice papers");
  if (PAPER_LIST.some(p => p.kind === "mcq") || /multiple[- ]choice/i.test(fmt)) return `The exam is multiple choice: learn each topic here, then sit a timed exam under ${papers}.`;
  if (/hands-on|performance|practical|live (terminal|environment)/i.test(fmt)) return `The exam is hands-on: use this to lock in concepts, then work through ${papers}.`;
  return PAPER_LIST.length ? `Use this to lock in concepts, then work through ${papers}.` : "Use this to lock in concepts.";
}

export function renderQuiz(el, ctx, params = {}) {
  if (params.src) QZ = null;
  const box = document.createElement("div"); box.className = "quiz"; el.replaceChildren(box);
  const setup = pre => {
    const wrong = QS.filter(q => Store.s.quiz[q.id] === 0).length;
    box.innerHTML = `<h2>Practice quiz</h2><p class="mut">Instant feedback with the reason. ${esc(quizIntro())}</p>
     <div class="row"><select data-src aria-label="Question set"><option value="diag">Diagnostic: 20 mixed questions</option><option value="all">All chapters (mixed)</option><option value="hot">${esc(label("hot", "Emphasised topics"))} (${QS.filter(q => q[5]).length})</option>
      ${Object.entries(DOM).map(([k, [n]]) => `<option value="d${k}">Domain: ${esc(n)}</option>`).join("")}${CH.filter(c => QS.some(q => q[0] === c.n)).map(c => `<option value="${c.n}">Ch ${c.n}: ${esc(c.t)}</option>`).join("")}</select>
      <select data-n aria-label="Number of questions"><option>10</option><option>20</option><option value="999">All</option></select><button class="pri" data-start>Start</button>${wrong ? `<button data-wrong>Retry my ${wrong} missed</button>` : ""}</div>
     ${Store.s.diag ? `<p class="mut small">Last diagnostic: ${Store.s.diag.score}/${Store.s.diag.of}</p>` : ""}`;
    if (pre) box.querySelector("[data-src]").value = pre;
  };
  const start = (list, src) => { QZ = { l: list, i: 0, r: [], src }; show(); };
  const show = () => { const q = QZ.l[QZ.i];
    box.innerHTML = `<div class="bar thin"><i style="width:${QZ.i / QZ.l.length * 100}%"></i></div><p class="mut small">Question ${QZ.i + 1} of ${QZ.l.length} · Ch ${q[0]} ${esc(CH.find(c => c.n === q[0]).t)}${q[5] ? " · " + label("hotTag", "emphasised topic") : ""}</p>
     <h3 id="qq">${md(q[1])}</h3><div role="group" aria-labelledby="qq">${q[2].map((o, i) => `<button class="opt" data-o="${i}">${String.fromCharCode(65 + i)}. ${md(o)}</button>`).join("")}</div><div data-fb aria-live="polite"></div>`;
    box.querySelector(".opt").focus(); };
  const answer = i => { const q = QZ.l[QZ.i]; if (QZ.r.length > QZ.i) return; const ok = i === q[3]; QZ.r.push(ok); Store.s.quiz[q.id] = ok ? 1 : 0; Store.s.quizAt[q.id] = Date.now(); Store.markActiveDay(); Store.save();
    box.querySelectorAll(".opt").forEach(b => { const o = +b.dataset.o; b.disabled = true; if (o === q[3]) b.classList.add("ok"); else if (o === i) b.classList.add("no"); });
    box.querySelector("[data-fb]").innerHTML = `<div class="exp"><b>${ok ? "Correct." : "Not quite."}</b> ${md(q[4])}</div><div class="row mt"><button class="pri" data-next>${QZ.i + 1 < QZ.l.length ? "Next question →" : "See results"}</button></div>`;
    box.querySelector("[data-next]").focus(); };
  const end = () => { const n = QZ.r.filter(Boolean).length, tot = QZ.l.length, miss = QZ.l.filter((q, i) => !QZ.r[i]);
    if (QZ.src === "diag") Store.s.diag = { score: n, of: tot, at: Date.now() };
    if (/^\d+$/.test(QZ.src) && n / tot >= 0.8) Review.schedule(`quiz:${QZ.src}`, `Quiz Ch ${QZ.src}`);
    Store.save();
    box.innerHTML = `<p class="mut">Result</p><div class="big">${n}/${tot}</div><p>${n / tot >= .8 ? "Strong. Move on to hands-on practice for this area." : n / tot >= .6 ? "Close. Re-read the key points, then retry." : "Go back to the lessons and flashcards for these chapters first."}</p>
     ${miss.length ? `<h3>Review what you missed</h3>${miss.map(q => `<div class="panel"><b>${md(q[1])}</b><p>Answer: ${md(q[2][q[3]])}</p><p class="mut small">${md(q[4])}</p></div>`).join("")}` : ""}
     <div class="row"><button class="pri" data-again>New quiz</button><a href="#today">Back to today →</a></div>`; QZ = null; };
  box.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
    if ("start" in b.dataset) { const v = box.querySelector("[data-src]").value, n = v === "diag" ? 20 : +box.querySelector("[data-n]").value; const l = shuffle(QS.filter(q => inSel(q, v))).slice(0, n); if (l.length) start(l, v); }
    if ("wrong" in b.dataset) start(shuffle(QS.filter(q => Store.s.quiz[q.id] === 0)), "wrong");
    if (b.dataset.o !== undefined) answer(+b.dataset.o);
    if ("next" in b.dataset) { QZ.i++; QZ.i < QZ.l.length ? show() : end(); }
    if ("again" in b.dataset) setup(); });
  if (QZ) show(); else setup(params.src);
  if (params.src && params.autostart) box.querySelector("[data-start]").click();
}
