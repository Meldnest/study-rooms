// Quiz: chapter, domain, emphasised-topic and diagnostic sets with instant explanations.
// A quiz in progress belongs to its room: switching rooms starts a new one.
import { CH, QS, CARDS, DOM, ROOM, PAPER_LIST } from "../room.js";
import { examLensOn } from "../lens.js";
import { label } from "../room.js";
import { Store } from "../store.js";
import { Review } from "../review.js";
import { nextItems } from "../learnwith.js";
import { pageHead } from "../components/page.js";
import { md, esc, shuffle } from "../util.js";

let QZ = null;
const inSel = (q, v) => v === "all" || v === "diag" || (v === "hot" ? !!q[5] : v[0] === "d" ? !!CH.find(x => x.n === q[0])?.d.includes(v.slice(1)) : q[0] === +v);
const chName = n => CH.find(c => c.n === n)?.t || "";

// What to do after quizzing depends on the exam: multiple choice, hands-on, or no exam at all.
// Question kinds (docs/LIFELONG-LEARNING.md): recall is untagged; the others say what the question asks of you.
const KIND_TAG = { explain: "Explain why", predict: "Predict", diagnose: "Diagnose", design: "Design" };
function quizIntro() {
  if (!examLensOn()) return "Questions test understanding as well as recall: some ask you to explain, predict, diagnose or design.";
  const fmt = ROOM?.exam?.format || "", papers = label("papers", "Practice exams");
  if (PAPER_LIST.some(p => p.kind === "mcq") || /multiple[- ]choice/i.test(fmt)) return `The exam is multiple choice: learn each topic here, then sit a timed exam under ${papers}.`;
  if (/hands-on|performance|practical|live (terminal|environment)/i.test(fmt)) return `The exam is hands-on: use this to lock in concepts, then work through ${papers}.`;
  return PAPER_LIST.length ? `Use this to lock in concepts, then work through ${papers}.` : "Use this to lock in concepts.";
}

export function renderQuiz(el, ctx, params = {}) {
  if (QZ && QZ.room !== Store.roomId) QZ = null;
  if (params.src) QZ = null;
  el.innerHTML = `${pageHead({ title: "Quiz", eyebrow: "Practice", lead: `Instant feedback with the reason for every answer. ${quizIntro()}` })}<div class="quiz" data-box></div>`;
  const box = el.querySelector("[data-box]");
  const setup = pre => {
    const wrong = QS.filter(q => Store.s.quiz[q.id] === 0).length;
    box.innerHTML = `<div class="row"><label class="inl"><span>Questions</span><select data-src><option value="diag">Diagnostic: 20 mixed questions</option><option value="all">All chapters (mixed)</option>${examLensOn() && QS.some(q => q[5]) ? `<option value="hot">${esc(label("hot", "Emphasised topics"))} (${QS.filter(q => q[5]).length})</option>` : ""}
      ${Object.entries(DOM).map(([k, [n]]) => `<option value="d${k}">${examLensOn() ? "Domain" : "Area"}: ${esc(n)}</option>`).join("")}${CH.filter(c => QS.some(q => q[0] === c.n)).map(c => `<option value="${c.n}">Ch ${c.n}: ${esc(c.t)}</option>`).join("")}</select></label>
      <label class="inl"><span>How many</span><select data-n><option>10</option><option>20</option><option value="999">All</option></select></label><button class="pri" data-start>Start</button>${wrong ? `<button data-wrong>Retry my ${wrong} missed</button>` : ""}</div>
     ${Store.s.diag ? `<p class="mut small">Last diagnostic: ${Store.s.diag.score}/${Store.s.diag.of}</p>` : ""}`;
    if (pre) box.querySelector("[data-src]").value = pre;
  };
  // Each question's options are shuffled once per quiz, as in timed exams, so where the right answer sits teaches nothing.
  const start = (list, src) => { QZ = { room: Store.roomId, l: list, i: 0, r: [], src, p: list.map(q => shuffle(q[2].map((_, i) => i))) }; show(); };
  const show = () => { const q = QZ.l[QZ.i], order = QZ.p?.[QZ.i] || q[2].map((_, i) => i);
    box.innerHTML = `<div class="bar thin" aria-hidden="true"><i style="width:${QZ.i / QZ.l.length * 100}%"></i></div><p class="mut small">Question ${QZ.i + 1} of ${QZ.l.length} · Ch ${q[0]} ${esc(chName(q[0]))}${q[5] && examLensOn() ? " · " + label("hotTag", "emphasised topic") : ""}${KIND_TAG[q.kind] ? ` · <span class="tag">${KIND_TAG[q.kind]}</span>` : ""}</p>
     <h2 id="qq">${md(q[1])}</h2><div role="group" aria-labelledby="qq">${order.map((o, k) => `<button class="opt" data-o="${o}">${String.fromCharCode(65 + k)}. ${md(q[2][o])}</button>`).join("")}</div><div data-fb aria-live="polite"></div>
     <p class="small mt"><button class="linkbtn" data-quit>Stop this quiz</button></p>`;
    box.querySelector(".opt").focus(); };
  const answer = i => { const q = QZ.l[QZ.i]; if (QZ.r.length > QZ.i) return; const ok = i === q[3]; QZ.r.push(ok); Store.s.quiz[q.id] = ok ? 1 : 0; Store.s.quizAt[q.id] = Date.now(); Store.markActiveDay(); Store.save();
    box.querySelectorAll(".opt").forEach(b => { const o = +b.dataset.o; b.disabled = true; if (o === q[3]) b.classList.add("ok"); else if (o === i) b.classList.add("no"); });
    box.querySelector("[data-fb]").innerHTML = `<div class="exp"><b>${ok ? "Correct." : "Not quite."}</b> ${md(q[4])}</div><div class="row mt"><button class="pri" data-next>${QZ.i + 1 < QZ.l.length ? "Next question →" : "See results"}</button></div>`;
    box.querySelector("[data-next]").focus(); };
  const end = () => { const n = QZ.r.filter(Boolean).length, tot = QZ.l.length, miss = QZ.l.filter((q, i) => !QZ.r[i]), src = QZ.src, chN = /^\d+$/.test(src) ? +src : null;
    if (src === "diag") Store.s.diag = { score: n, of: tot, at: Date.now() };
    if (chN && n / tot >= 0.8) Review.schedule(`quiz:${src}`, `Quiz Ch ${src}`);
    Store.save();
    const nx = nextItems(ctx.plan(), { mode: "mixed", n: 1 })[0];
    box.innerHTML = `<p class="mut">Result</p><div class="big">${n}/${tot}</div><p>${n / tot >= .8 ? "Strong. Move on to hands-on practice for this area." : n / tot >= .6 ? "Close. Re-read the key points, then retry." : "Go back to the lessons and flashcards for these chapters first."}</p>
     <div class="row"><button class="pri" data-again>New quiz</button>${chN ? `<a class="btn" href="#learn/${chN}">Back to chapter ${chN}</a>${CARDS.some(c => c[0] === chN) ? `<a class="btn" href="#cards/${chN}">Chapter ${chN} flashcards</a>` : ""}` : ""}</div>
     ${nx ? `<div class="nextup"><p class="small mut">Next in your plan</p><div class="row between"><b>${esc(nx.title)}</b><button data-go="${esc(nx.id)}">Open</button></div></div>` : ""}
     ${miss.length ? `<h2 class="mt">Review what you missed</h2>${miss.map(q => `<div class="panel"><b>${md(q[1])}</b><p>Answer: ${md(q[2][q[3]])}</p><p class="mut small">${md(q[4])}</p></div>`).join("")}` : ""}`;
    QZ = null; box.querySelector("[data-again]").focus(); };
  box.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
    if ("start" in b.dataset) { const v = box.querySelector("[data-src]").value, n = v === "diag" ? 20 : +box.querySelector("[data-n]").value; const l = shuffle(QS.filter(q => inSel(q, v))).slice(0, n); if (l.length) start(l, v); }
    if ("wrong" in b.dataset) start(shuffle(QS.filter(q => Store.s.quiz[q.id] === 0)), "wrong");
    if (b.dataset.o !== undefined) answer(+b.dataset.o);
    if ("next" in b.dataset) { QZ.i++; QZ.i < QZ.l.length ? show() : end(); }
    if ("quit" in b.dataset) { QZ = null; setup(); box.querySelector("[data-src]").focus(); }
    if ("again" in b.dataset) setup();
    if (b.dataset.go) ctx.open(b.dataset.go); });
  if (QZ) show(); else setup(params.src);
  if (params.src && params.autostart) box.querySelector("[data-start]")?.click();
}
