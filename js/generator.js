// Room generator: builds a complete room pack with the user's own LLM, in small validated steps
// (outline → each chapter → practice papers → extras) so it fits any model's output limit.
// Every step's reply is parsed and checked; on a bad reply the model gets the error and retries.
import { SPEC_TEXT, SPEC, normalizeRoom, validateRoom } from "./roomspec.js";
import { LLM, parseJSON, PROVIDERS } from "./llm.js";

export const DEFAULT_BRIEF = { title: "", examName: "", examProvider: "", examUrl: "", syllabus: "", audience: "Working professionals preparing for the exam", language: "en", chapters: 10, cardsPer: 8, questionsPer: 6, papers: 1, tasksPer: 12, handsOn: false, notes: "" };

const SYSTEM = `You are an expert instructional designer and subject-matter expert who writes accurate, current, exam-focused study material.
You always reply with ONE JSON object and nothing else: no prose, no Markdown fences.
${SPEC_TEXT}`;

const briefText = b => `SUBJECT / EXAM: ${b.examName || b.title}
Provider: ${b.examProvider || "unknown"}${b.examUrl ? `\nOfficial page: ${b.examUrl}` : ""}
Learners: ${b.audience}
Language: ${b.language}
Practical style: ${b.handsOn ? "hands-on, performance-based (tasks are done in a real environment)" : "knowledge and scenario based"}
${b.syllabus ? `OFFICIAL SYLLABUS / OUTLINE PROVIDED BY THE ADMIN (follow it closely):\n${b.syllabus}\n` : "No syllabus was provided: use the current official syllabus you know; if unsure, say so in exam.notes."}
${b.notes ? `EXTRA INSTRUCTIONS:\n${b.notes}` : ""}`;

const outlineShape = b => `Return the room OUTLINE as JSON with exactly these keys:
{ "id": slug, "title": "<Exam> Study Room", "subtitle", "description", "language": "${b.language}", "theme": { "color": "#RRGGBB" },
  "exam": { "name", "shortName", "provider", "format", "durationMin", "passPct", "url" (official only, omit if unsure), "notes" },
  "labels": { "lab": what hands-on practice is called, "examples": heading for worked examples/commands, "cheats": cheat-sheet title, "cheatsShort": 3-5 words, "cheatsIntro", "papers": what practice exams are called, "papersIntro" },
  "domains": [{ "id": short code, "name", "weight": % of exam, "competencies": [strings] }],
  "chapters": [{ "n": 1..${b.chapters}, "title", "domains": [domain ids], "summary": 2-4 sentences }],
  "plan": { "hotChapters": [chapters covering newly added or heavily tested topics], "labChapters": [chapters with hands-on practice] },
  "hotTopics": { "title": "Emphasised topics", "note": one line on where this comes from, "items": [{ "topic", "ableTo", "signal": "High"|"Medium", "chapters": "n, n" }] } }
Exactly ${b.chapters} chapters in a sensible learning order covering every domain. Domain weights must follow the official exam blueprint and sum to 100.`;

const chapterShape = (b, o, c) => `ROOM: ${o.title}. Domains: ${o.domains.map(d => `${d.id}=${d.name} (${d.weight}%)`).join("; ")}.
All chapters: ${o.chapters.map(x => `${x.n}. ${x.title}`).join(" | ")}.
Write the content for chapter ${c.n} "${c.title}" (domains ${(c.domains || []).join(", ") || "general"}). Summary: ${c.summary}
Return JSON: { "points": [4-8 key exam facts, each one sentence], "examples": [${b.handsOn ? "2-6 commands or code snippets to practise, plain text" : "0-4 short worked examples, plain text"}],
 "cards": [exactly ${b.cardsPer} { "front", "back", "hot": true only for newly added/emphasised topics }],
 "questions": [exactly ${b.questionsPer} { "question", "options": [4 strings], "answer": 0-based index of the ONE correct option, "explanation": why it is right and why the others are wrong, "hot": boolean }] }
Vary which option index is correct. Make distractors plausible. Stay within this chapter's topic.`;

const paperShape = (b, o, i, prev) => `ROOM: ${o.title}. Domains and weights: ${o.domains.map(d => `${d.id}=${d.name} ${d.weight}%`).join("; ")}.
Write practice paper ${String.fromCharCode(65 + i)} with exactly ${b.tasksPer} tasks.
Return JSON: { "id": "${String.fromCharCode(65 + i)}", "title", "description": one line, "durationMin": ${o.exam?.durationMin || 90}, "passPct": ${o.exam?.passPct || 70},
 "tasks": [{ "domain": domain id, "weight": % of this paper (all weights sum to 100, spread like the domain weights), "prompt": ${b.handsOn ? "a realistic hands-on task with all names/values needed" : "a realistic scenario question answered in a paragraph"}, "solution": a complete model answer ${b.handsOn ? "(commands/config, then how to verify)" : "(the key points a marker would expect)"} }] }
${prev.length ? `Do not repeat these earlier tasks: ${prev.join(" | ").slice(0, 3000)}` : ""}`;

const extrasShape = (b, o) => `ROOM: ${o.title} (${o.exam?.name || ""}).
Return JSON: { "cheats": [${b.handsOn ? "4-8" : "2-5"} { "title", "lines": [5-10 short lines to know cold] }],
 "resources": [5-12 { "id": slug, "title", "provider", "type": course|video|book|podcast|docs|lab, "url": ONLY official or widely known pages you are certain exist; omit url otherwise, "domains": ["ALL" or ids], "chapters": [], "free": boolean, "level": new|experienced|expert|all, "notes": one line }] }`;

async function ask(name, prompt, check, { signal, log, tries = 3 }) {
  let p = prompt, last;
  for (let t = 1; t <= tries; t++) {
    if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
    try {
      const out = parseJSON(await LLM.complete({ system: SYSTEM, prompt: p, signal }));
      const problems = check(out);
      if (!problems.length) return out;
      last = problems.join(" ");
    } catch (e) { if (e.name === "AbortError" || /refused the key|Rate limit|Choose a model|Couldn't reach|ran out of output space/.test(e.message)) throw e; last = e.message; }
    log?.(`${name}: attempt ${t} needs fixing (${last.slice(0, 160)})`);
    p = `${prompt}\n\nYour previous reply had problems: ${last}\nReply again with ONLY the corrected JSON object.`;
  }
  throw new Error(`${name} failed after ${tries} attempts: ${last}`);
}

const need = (cond, msg, list) => { if (!cond) list.push(msg); };
export async function generateRoom(brief, { signal, onProgress = () => {}, log = () => {} } = {}) {
  const b = { ...DEFAULT_BRIEF, ...brief };
  const total = 1 + +b.chapters + +b.papers + 1; let done = 0;
  const step = msg => onProgress({ done, total, message: msg });

  step("Planning the outline: domains, weights and chapters");
  const o = await ask("Outline", `${briefText(b)}\n\n${outlineShape(b)}`, x => {
    const e = []; need(Array.isArray(x.domains) && x.domains.length >= 1, "domains missing.", e); need(Array.isArray(x.chapters) && x.chapters.length >= 2, "chapters missing.", e);
    const ids = new Set((x.domains || []).map(d => d.id)); (x.chapters || []).forEach(c => (c.domains || []).forEach(d => need(ids.has(d), `chapter ${c.n} uses unknown domain ${d}.`, e))); return e;
  }, { signal, log });
  o.chapters = o.chapters.map((c, i) => ({ ...c, n: i + 1 }));
  done++;

  const chapters = new Array(o.chapters.length);
  let next = 0;
  const worker = async () => {
    while (next < o.chapters.length) {
      const i = next++, c = o.chapters[i];
      step(`Writing chapter ${c.n}: ${c.title}`);
      const x = await ask(`Chapter ${c.n}`, chapterShape(b, o, c), y => {
        const e = []; need(Array.isArray(y.cards) && y.cards.length, "cards missing.", e); need(Array.isArray(y.questions) && y.questions.length, "questions missing.", e);
        (y.questions || []).forEach((q, j) => need(Array.isArray(q.options) && Number.isInteger(+q.answer) && +q.answer >= 0 && +q.answer < q.options.length, `question ${j + 1}: answer must be a valid option index.`, e));
        return e;
      }, { signal, log });
      chapters[i] = x; done++; step(`Chapter ${c.n} done`);
    }
  };
  await Promise.all([worker(), worker(), worker()]);   // three chapters at a time

  const papers = [], prev = [];
  const domIds = new Set(o.domains.map(d => d.id));
  for (let i = 0; i < +b.papers; i++) {
    step(`Writing practice paper ${String.fromCharCode(65 + i)}`);
    const pp = await ask(`Paper ${String.fromCharCode(65 + i)}`, paperShape(b, o, i, prev), y => {
      const e = []; need(Array.isArray(y.tasks) && y.tasks.length, "tasks missing.", e);
      (y.tasks || []).forEach((t, j) => { need(domIds.has(t.domain), `task ${j + 1}: unknown domain ${t.domain}.`, e); need(!!t.prompt && !!t.solution, `task ${j + 1}: prompt and solution required.`, e); });
      return e;
    }, { signal, log });
    pp.id = String.fromCharCode(65 + i); papers.push(pp); prev.push(...pp.tasks.map(t => String(t.prompt).slice(0, 80))); done++;
  }

  step("Adding cheat sheets and resources");
  const ex = await ask("Extras", extrasShape(b, o), y => [], { signal, log }).catch(e => { if (e.name === "AbortError") throw e; log("Extras skipped: " + e.message); return { cheats: [], resources: [] }; });
  done++;

  const s = LLM.settings;
  const pack = normalizeRoom({
    ...o, spec: SPEC,
    source: { type: "generated", reviewed: false, generatedBy: { provider: PROVIDERS[s.provider]?.name || s.provider, model: s.model, at: new Date().toISOString() } },
    chapters: o.chapters.map((c, i) => ({ ...c, points: chapters[i].points || [], examples: chapters[i].examples || [] })),
    cards: o.chapters.flatMap((c, i) => (chapters[i].cards || []).map((k, j) => ({ id: `c${c.n}-${j + 1}`, chapter: c.n, front: k.front, back: k.back, ...(k.hot ? { hot: true } : {}) }))),
    questions: o.chapters.flatMap((c, i) => (chapters[i].questions || []).map((q, j) => ({ id: `q${c.n}-${j + 1}`, chapter: c.n, question: q.question, options: q.options, answer: +q.answer, explanation: q.explanation || "", ...(q.hot ? { hot: true } : {}) }))),
    papers, cheats: ex.cheats || [], resources: (ex.resources || []).map((r, i) => ({ ...r, id: r.id || `r${i + 1}`, domains: r.domains?.length ? r.domains : ["ALL"], chapters: r.chapters || [], level: r.level || "all" })),
    audio: [],
  });
  onProgress({ done: total, total, message: "Checking the finished room" });
  return { pack, check: validateRoom(pack) };
}

// For people who'd rather paste into a chatbot (ChatGPT, Claude, Gemini…) than connect an API.
export function chatbotPrompt(brief) {
  const b = { ...DEFAULT_BRIEF, ...brief };
  return `${SYSTEM}

${briefText(b)}

Produce the COMPLETE room pack as one JSON object following the specification above, with:
- "spec": "${SPEC}", "source": { "type": "generated", "reviewed": false }
- exactly ${b.chapters} chapters, each with points and examples
- ${b.cardsPer} flashcards and ${b.questionsPer} multiple-choice questions per chapter (ids like "c3-1", "q3-1")
- ${b.papers} practice paper(s) of ${b.tasksPer} tasks each${b.papers ? "" : " (omit papers)"}
- cheats and resources as described
Reply with the JSON only. If that is too long for one reply, use fewer chapters or items rather than stopping part-way.`;
}
