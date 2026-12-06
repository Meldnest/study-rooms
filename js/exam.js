// Timed multiple-choice exams: pick the questions for one attempt, shuffle each question's options,
// and score by domain. Pure functions over room-pack data ({ questions, chapters, domains }), so they
// run the same in the browser and in Node tests. Used by js/views/mock.js for papers with kind "mcq".

// The domain a question counts towards: its own `domain`, else its chapter's first domain.
export const questionDomain = (q, chapters) => q.domain || chapters.find(c => c.n === q.chapter)?.domains?.[0] || null;

// Split n places between weighted items with the largest-remainder method: [{ id, weight }] -> { id: count }.
export function apportion(n, weights) {
  const tot = weights.reduce((s, w) => s + Math.max(0, +w.weight || 0), 0);
  if (!tot) return Object.fromEntries(weights.map(w => [w.id, 0]));
  const raw = weights.map(w => ({ id: w.id, x: n * Math.max(0, +w.weight || 0) / tot }));
  const out = Object.fromEntries(raw.map(r => [r.id, Math.floor(r.x)]));
  let left = n - Object.values(out).reduce((s, v) => s + v, 0);
  for (const r of raw.slice().sort((a, b) => (b.x % 1) - (a.x % 1))) { if (left <= 0) break; out[r.id]++; left--; }
  return out;
}

const shuffled = (a, rnd) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Questions an attempt at this paper can contain. A paper with `form` uses every question held back for that
// form; a paper with `count` draws from the practice questions (those with no form).
export const examPool = (paper, questions) => paper.form != null ? questions.filter(q => q.form != null && String(q.form) === String(paper.form)) : questions.filter(q => q.form == null);
export const examSize = (paper, questions) => paper.form != null ? examPool(paper, questions).length : Math.min(paper.count || 0, examPool(paper, questions).length);

// One attempt: { order: [question ids], perm: { id: [option indexes in the order shown] } }.
// A count-based paper is spread across domains by weight, then topped up from what is left.
export function drawExam(paper, { questions, chapters, domains }, rnd = Math.random) {
  const pool = examPool(paper, questions);
  let picked = pool;
  if (paper.form == null) {
    const n = examSize(paper, questions), want = apportion(n, domains.map(d => ({ id: d.id, weight: d.weight })));
    picked = [];
    for (const d of domains) picked.push(...shuffled(pool.filter(q => questionDomain(q, chapters) === d.id), rnd).slice(0, want[d.id] || 0));
    const rest = shuffled(pool.filter(q => !picked.includes(q)), rnd);
    while (picked.length < n && rest.length) picked.push(rest.shift());
  }
  return { order: shuffled(picked, rnd).map(q => q.id), perm: Object.fromEntries(picked.map(q => [q.id, shuffled(q.options.map((_, i) => i), rnd)])) };
}

// Score an attempt. answers: { questionId: index of the chosen option in the question's own order }.
// Unanswered questions count as wrong. Questions no longer in the room are skipped.
export function scoreExam(order, answers, { questions, chapters, domains }) {
  const byId = new Map(questions.map(q => [q.id, q]));
  const byDomain = Object.fromEntries(domains.map(d => [d.id, { correct: 0, total: 0 }]));
  let correct = 0, total = 0;
  for (const id of order) {
    const q = byId.get(id); if (!q) continue;
    const ok = answers[id] === q.answer;
    total++; if (ok) correct++;
    const d = byDomain[questionDomain(q, chapters)]; if (d) { d.total++; if (ok) d.correct++; }
  }
  return { correct, total, pct: total ? correct * 100 / total : 0, byDomain };
}
