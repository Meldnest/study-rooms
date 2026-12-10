// Chapter activities (docs/ENGAGEMENT.md): short interactive exercises that check the learner's mental model.
// A room stores each activity in its own small format; this module checks it, compiles it into the parameters of an
// H5P content type (played by js/h5p.js from vendor/h5p) and, when H5P can't load, gives a plain-text version.
// Pure functions: no DOM, so the build and the tests can use them.
//
// Gaps and marked words are written [[answer]]. Blanks may list alternatives [[answer|other]]; gaps may carry a hint
// [[answer::hint]]. Backticks mark `code` in tasks, steps and statements.

export const ACTIVITY_TYPES = {
  dragwords: { library: "H5P.DragText 1.10", label: "Drag the words", task: "Drag the words into the gaps." },
  blanks: { library: "H5P.Blanks 1.14", label: "Fill in the blanks", task: "Type the missing words. Spelling and case count." },
  markwords: { library: "H5P.MarkTheWords 1.11", label: "Mark the words", task: "" },
  sequence: { library: "H5P.SortParagraphs 0.11", label: "Put in order", task: "Put these steps in the right order." },
  summary: { library: "H5P.Summary 1.10", label: "Build the summary", task: "Pick the true statement each time." },
};
export const ACTIVITY_ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
const MARK = /\[\[(.+?)\]\]/g;
const isStr = v => typeof v === "string" && v.trim().length > 0;

// Text and gaps, in order: [{ text }, { answers: [..], hint }]
export function parseMarked(s) {
  const out = []; let last = 0;
  for (const m of String(s).matchAll(MARK)) {
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    const [body, hint] = splitOnce(m[1], "::");
    out.push({ answers: body.split("|").map(x => x.trim()), hint: hint?.trim() || "" });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}
const splitOnce = (s, sep) => { const i = s.indexOf(sep); return i < 0 ? [s, null] : [s.slice(0, i), s.slice(i + sep.length)]; };
export const gapsOf = a => a.type === "blanks" ? (a.lines || []).flatMap(l => parseMarked(l).filter(p => p.answers)) : parseMarked(a.text || "").filter(p => p.answers);

// ---- checks ----
// Called by roomspec.js for each chapter. ids: a Set of ids already used in the room (activities, figures, scenarios).
export function checkActivity(a, at, err, warn, ids) {
  const where = `${at}: activity ${a?.id ? `"${a.id}"` : "(no id)"}`;
  if (!a || typeof a !== "object") return err(`${at}: each activity must be an object.`);
  if (!ACTIVITY_ID.test(a.id || "")) err(`${where}: id must be 2-41 characters of a-z, 0-9 and -.`);
  else if (ids.has(a.id)) err(`${where}: id is used twice in this room.`); else ids.add(a.id);
  if (!ACTIVITY_TYPES[a.type]) return err(`${where}: type must be one of ${Object.keys(ACTIVITY_TYPES).join(", ")}.`);
  if (!isStr(a.title) || a.title.length > 80) err(`${where}: needs a title of up to 80 characters.`);
  if (a.task != null && (!isStr(a.task) || a.task.length > 300)) err(`${where}: task must be text of up to 300 characters.`);
  if (a.explain != null && (!isStr(a.explain) || a.explain.length > 700)) err(`${where}: explain must be text of up to 700 characters.`);
  const strayBrackets = s => s.replace(MARK, "").includes("[[") || s.replace(MARK, "").includes("]]");
  const gapRules = (g, label, { alts, hint }) => {
    if (g.answers.some(x => !x)) err(`${where}: ${label} has an empty answer.`);
    if (!alts && g.answers.length > 1) err(`${where}: ${label}: alternatives (a|b) are only for blanks.`);
    if (!hint && g.hint) err(`${where}: ${label}: hints are not used here.`);
    if (g.answers.some(x => x.length > 60)) err(`${where}: ${label} has an answer over 60 characters.`);
  };
  switch (a.type) {
    case "dragwords": case "markwords": {
      if (!isStr(a.text) || a.text.length < 40 || a.text.length > 1500) return err(`${where}: text must be 40-1500 characters.`);
      if (strayBrackets(a.text)) err(`${where}: text has unmatched [[ or ]].`);
      const gaps = gapsOf(a), max = a.type === "dragwords" ? 10 : 8;
      if (gaps.length < (a.type === "dragwords" ? 2 : 1) || gaps.length > max) err(`${where}: needs ${a.type === "dragwords" ? 2 : 1}-${max} [[marked]] words.`);
      gaps.forEach((g, j) => gapRules(g, `[[${g.answers.join("|")}]] (${j + 1})`, { alts: false, hint: a.type === "dragwords" }));
      if (a.type === "markwords") {
        if (!isStr(a.task)) err(`${where}: say what to mark in task, e.g. "Mark every word that shows the real cause."`);
        if (a.text.replace(MARK, "").includes("*")) err(`${where}: Mark the Words can't show a literal * in its text.`);
        // each marked word must stand alone: H5P splits the text on spaces
        for (const m of a.text.matchAll(MARK)) {
          const before = a.text[m.index - 1], after = a.text[m.index + m[0].length];
          if (/\s|\*/.test(m[1])) err(`${where}: [[${m[1]}]] must be a single word with no spaces.`);
          if (before && !/[\s[({⟨¿¡“"«„]/.test(before) || after && !/[\s",….:;?!\])}⟩»”]/.test(after)) err(`${where}: [[${m[1]}]] must be a word on its own, not part of a longer word or path.`);
        }
      }
      if (a.type === "dragwords" && a.distractors != null) {
        if (!Array.isArray(a.distractors) || a.distractors.length > 6 || a.distractors.some(d => !isStr(d) || d.length > 60)) err(`${where}: distractors must be up to 6 short words or phrases.`);
      }
      break;
    }
    case "blanks": {
      if (!Array.isArray(a.lines) || a.lines.length < 1 || a.lines.length > 8) return err(`${where}: lines must hold 1-8 sentences.`);
      let n = 0;
      a.lines.forEach((l, j) => {
        if (!isStr(l) || l.length > 400) return err(`${where}: line ${j + 1} must be text of up to 400 characters.`);
        if (strayBrackets(l)) err(`${where}: line ${j + 1} has unmatched [[ or ]].`);
        const gaps = parseMarked(l).filter(p => p.answers); n += gaps.length;
        if (!gaps.length) err(`${where}: line ${j + 1} has no [[blank]].`);
        gaps.forEach(g => gapRules(g, `line ${j + 1}`, { alts: true, hint: true }));
      });
      if (n > 12) err(`${where}: at most 12 blanks.`);
      break;
    }
    case "sequence": {
      const s = a.steps;
      if (!Array.isArray(s) || s.length < 3 || s.length > 8) return err(`${where}: steps must hold 3-8 items in the right order.`);
      if (s.some(x => !isStr(x) || x.length > 220)) err(`${where}: each step must be text of up to 220 characters.`);
      if (new Set(s).size !== s.length) err(`${where}: steps must all differ.`);
      break;
    }
    case "summary": {
      const sets = a.sets;
      if (!Array.isArray(sets) || sets.length < 2 || sets.length > 6) return err(`${where}: sets must hold 2-6 groups of statements.`);
      sets.forEach((set, j) => {
        if (!Array.isArray(set) || set.length < 2 || set.length > 4 || set.some(x => !isStr(x) || x.length > 220)) err(`${where}: set ${j + 1} needs 2-4 statements of up to 220 characters, the true one first.`);
        else if (new Set(set).size !== set.length) err(`${where}: set ${j + 1} repeats a statement.`);
      });
      break;
    }
  }
  if (a.concepts != null && !Array.isArray(a.concepts)) err(`${where}: concepts must be a list of concept ids.`);
}

// ---- compile to H5P parameters ----
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escHTML = s => String(s ?? "").replace(/[&<>"']/g, c => ESC[c]);
const inline = s => escHTML(s).replace(/`([^`]+)`/g, "<code>$1</code>");
// Inside H5P's own markup * / : \ have meaning, so they go in as numeric references. H5P splits on the raw
// characters first and the browser decodes the references when the text is shown.
const escMark = s => escHTML(s).replace(/[*/:\\]/g, c => `&#${c.charCodeAt(0)};`);
const escStar = s => escHTML(s).replace(/\*/g, "&#42;");
const plain = s => String(s ?? "").replace(/`([^`]+)`/g, "$1");
const para = s => `<p>${inline(s)}</p>`;
// A line with gaps, where a `code span` may contain a gap: escape the text, draw each gap, then turn `…` into <code>.
const withCode = (s, gap, text = escHTML) => parseMarked(s).map(p => p.answers ? gap(p) : text(p.text)).join("").replace(/`([^`]+)`/g, "<code>$1</code>");

export function compileActivity(a) {
  const T = ACTIVITY_TYPES[a.type], task = a.task || T.task;
  switch (a.type) {
    case "dragwords":
      return { library: T.library, params: {
        taskDescription: para(task),
        textField: parseMarked(plain(a.text)).map(p => p.answers ? `*${escMark(p.answers[0])}${p.hint ? ":" + escMark(p.hint) : ""}*` : escStar(p.text)).join(""),
        distractors: (a.distractors || []).map(d => `*${escMark(plain(d))}*`).join(" "),
        behaviour: { enableRetry: true, enableSolutionsButton: true, enableCheckButton: true, instantFeedback: false },
      } };
    case "blanks":
      return { library: T.library, params: {
        text: para(task),
        questions: a.lines.map(l => `<p>${withCode(l, p => `*${p.answers.map(x => escMark(x).replace(/`/g, "&#96;")).join("/")}${p.hint ? ":" + escMark(p.hint).replace(/`/g, "&#96;") : ""}*`, t => escHTML(t).replace(/\*/g, "&#42;"))}</p>`),
        behaviour: { enableRetry: true, enableSolutionsButton: true, enableCheckButton: true, autoCheck: false, caseSensitive: true, showSolutionsRequiresInput: true, separateLines: false, confirmCheckDialog: false, confirmRetryDialog: false, acceptSpellingErrors: false },
      } };
    case "markwords":
      return { library: T.library, params: {
        taskDescription: para(task),
        textField: plain(a.text).split(/\n{2,}/).map(chunk => `<p>${parseMarked(chunk).map(p => p.answers ? `*${escHTML(p.answers[0])}*` : escHTML(p.text)).join("").replace(/\n/g, "<br>")}</p>`).join(""),
        behaviour: { enableRetry: true, enableSolutionsButton: true, enableCheckButton: true, showScorePoints: true },
      } };
    case "sequence":
      return { library: T.library, params: {
        taskDescription: para(task),
        paragraphs: a.steps.map(para),
        behaviour: { scoringMode: "transitions", applyPenalties: false, duplicatesInterchangeable: true, addButtonsForMovement: true, enableRetry: true, enableSolutionsButton: true },
      } };
    case "summary":
      return { library: T.library, params: {
        intro: para(task),
        summaries: a.sets.map(set => ({ summary: set.map(para), tip: "" })),
      } };
  }
  throw new Error(`unknown activity type ${a.type}`);
}

// h5p.json for one activity
export function h5pPackage(a) {
  const [machineName, v] = ACTIVITY_TYPES[a.type].library.split(" "), [major, minor] = v.split(".").map(Number);
  return { title: plain(a.title), language: "en", mainLibrary: machineName, embedTypes: ["iframe"], license: "U", defaultLanguage: "en",
    preloadedDependencies: [{ machineName, majorVersion: major, minorVersion: minor }] };
}

// ---- plain-text version (offline before H5P was ever loaded, printing, screen readers that struggle with drag) ----
// Order is shuffled with a seed from the id so it stays the same between visits.
function seeded(arr, seed) {
  let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; const j = h % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a.join("\u0000") === arr.join("\u0000") && a.length > 1 ? [...a.slice(1), a[0]] : a;
}
export function fallbackHTML(a) {
  const task = `<p class="small"><b>${escHTML(ACTIVITY_TYPES[a.type].label)}.</b> ${inline(a.task || ACTIVITY_TYPES[a.type].task)}</p>`;
  const reveal = (what, body) => `<details><summary>${escHTML(what)}</summary>${body}</details>`;
  const count = { n: 0 };
  const gapText = s => withCode(s, () => `<span class="gap">(${++count.n})&nbsp;______</span>`);
  switch (a.type) {
    case "dragwords": {
      const g = gapsOf(a), bank = seeded([...g.map(x => x.answers[0]), ...(a.distractors || [])], a.id);
      return `${task}<p>${gapText(a.text).replace(/\n/g, "<br>")}</p><p class="small"><span class="mut">Words:</span> ${bank.map(w => `<code>${escHTML(plain(w))}</code>`).join(" ")}</p>${reveal("Show answers", `<ol>${g.map(x => `<li>${escHTML(x.answers[0])}</li>`).join("")}</ol>`)}`;
    }
    case "blanks": {
      const all = a.lines.flatMap(l => parseMarked(l).filter(p => p.answers));
      return `${task}${a.lines.map(l => `<p>${gapText(l)}</p>`).join("")}${reveal("Show answers", `<ol>${all.map(x => `<li>${x.answers.map(escHTML).join(" or ")}</li>`).join("")}</ol>`)}`;
    }
    case "markwords":
      return `${task}<p>${parseMarked(plain(a.text)).map(p => p.answers ? escHTML(p.answers[0]) : escHTML(p.text)).join("").replace(/\n/g, "<br>")}</p>${reveal("Show the words to mark", `<p>${gapsOf(a).map(x => `<code>${escHTML(x.answers[0])}</code>`).join(" ")}</p>`)}`;
    case "sequence":
      return `${task}<ul>${seeded(a.steps, a.id).map(s => `<li>${inline(s)}</li>`).join("")}</ul>${reveal("Show the order", `<ol>${a.steps.map(s => `<li>${inline(s)}</li>`).join("")}</ol>`)}`;
    case "summary":
      return `${task}${a.sets.map((set, j) => `<p class="small mut">Set ${j + 1}</p><ul>${seeded(set, a.id + j).map(s => `<li>${inline(s)}</li>`).join("")}</ul>`).join("")}${reveal("Show the true statements", `<ol>${a.sets.map(set => `<li>${inline(set[0])}</li>`).join("")}</ol>`)}`;
  }
  return task;
}

// Readable text of an activity (search, read-aloud, export).
export function activityText(a) {
  const strip = s => parseMarked(plain(s)).map(p => p.answers ? p.answers[0] : p.text).join("");
  const body = a.type === "blanks" ? a.lines.map(strip) : a.type === "sequence" ? a.steps.map(plain) : a.type === "summary" ? a.sets.map(s => plain(s[0])) : [strip(a.text)];
  return [plain(a.title), plain(a.task || ""), ...body, plain(a.explain || "")].filter(Boolean).join("\n");
}
