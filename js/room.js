// The open room. Exposes the room pack in the shapes the engine and views use, as live ES-module
// bindings: after loadRoom(pack) every importer sees the new values without re-importing.
export let ROOM = null;
export let DOM = {};        // domainId -> [name, weight]
export let COMP = {};       // domainId -> [competency]
export let CH = [];         // [{ n, t, d[], s, p[], c[] }]
export let CARDS = [];      // [chapter, front, back, hot] with .id
export let QS = [];         // [chapter, question, options[], answerIndex, explanation, hot] with .id
export let PAPERS = {};     // paperId -> [{ d, w, ctx, t, s }]
export let PAPER_LIST = []; // [{ id, title, description, durationMin, passPct, contextTemplate }]
export let CHEAT = [];      // [title, lines[]]
export let HOT_CH = [];
export let LAB_CH = [];
export let SETUP_CH = null, REVIEW_CH = null;

export function loadRoom(pack) {
  ROOM = pack;
  DOM = Object.fromEntries(pack.domains.map(d => [d.id, [d.name, d.weight]]));
  COMP = Object.fromEntries(pack.domains.map(d => [d.id, d.competencies || []]));
  CH = pack.chapters.map(c => ({ n: c.n, t: c.title, d: c.domains || [], s: c.summary || "", p: c.points || [], c: c.examples || [] }));
  CARDS = pack.cards.map(c => { const a = [c.chapter, c.front, c.back, c.hot ? 1 : 0]; a.id = c.id; return a; });
  QS = pack.questions.map(q => { const a = [q.chapter, q.question, q.options, q.answer, q.explanation || "", q.hot ? 1 : 0]; a.id = q.id; return a; });
  PAPER_LIST = (pack.papers || []).map(({ tasks, ...meta }) => meta);
  PAPERS = Object.fromEntries((pack.papers || []).map(p => [p.id, p.tasks.map(t => ({ d: t.domain, w: t.weight, ctx: t.context || "", t: t.prompt, s: t.solution || "" }))]));
  CHEAT = (pack.cheats || []).map(c => [c.title, c.lines]);
  HOT_CH = pack.plan?.hotChapters || [];
  LAB_CH = pack.plan?.labChapters || [];
  SETUP_CH = pack.plan?.setupChapter ?? null;
  REVIEW_CH = pack.plan?.reviewChapter ?? null;
  return pack;
}

// Room-specific wording with generic fallbacks.
export const label = (key, fallback) => ROOM?.labels?.[key] || fallback;
export const examName = () => ROOM?.exam?.shortName || ROOM?.exam?.name || "the exam";
export const isCoreChapter = n => n !== SETUP_CH && n !== REVIEW_CH;
