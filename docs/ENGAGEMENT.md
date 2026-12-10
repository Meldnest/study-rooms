# Interactive chapters: activities, figures and incidents

Lifelong rooms ([LIFELONG-LEARNING.md](LIFELONG-LEARNING.md)) teach from first principles. Three optional chapter
fields make that understanding active:

| Field | Shown in | What the learner does | Played by |
| --- | --- | --- | --- |
| `figures` | How it works underneath | Looks at a diagram, taps any box marked **i** for an explanation, or steps through the notes in order | the app (`js/figures.js`) |
| `activities` | Check your mental model | Drags words into an explanation, types blanks, marks words in a log, orders steps or builds a summary | [H5P](https://h5p.org) (`js/h5p.js`, `vendor/h5p`) |
| `scenarios` | Work the incident | Works a short, branching incident: each choice leads somewhere, every path ends with a debrief | the app (`js/scenarios.js`) |

Every activity and scenario result is saved to the learner's progress (`acts`), synced between devices and counted
on the Progress page. All three are optional and backward compatible: a room without them renders as before.
Ids must be unique across the whole room (lowercase letters, digits and hyphens).

## Why these, and when to use which

- **Figures** carry structure that prose can't: order (flow, sequence), feedback (cycle), layering (stack),
  hierarchy (tree), proportions (segments) and contrast (compare). Put the mechanism in the picture and the
  reasoning in the notes.
- **Activities** check the mental model at the moment it is formed. Use them for causal chains (drag the words),
  exact recall that matters in practice (blanks), reading real output (mark the words), process order (sequence) and
  consolidating principles (summary). One or two per chapter is plenty.
- **Incidents** apply the chapter under pressure. Write them from real operational failure modes, with at least one
  tempting wrong turn and a debrief that names the principle.

## Activities

```jsonc
"activities": [
  { "id": "a14-1", "type": "dragwords", "title": "Where the bytes wait",
    "text": "A call to `write()` copies data into the [[page cache]] and returns. Flusher threads later write [[dirty pages]] to disk. Only [[fsync]] waits for the device.",
    "distractors": ["swap", "inode"],
    "explain": "Knowing where data waits tells you what a crash can lose." },          // optional; shown after an attempt
  { "id": "a14-2", "type": "blanks", "title": "Name the file",
    "lines": ["Mounts that return at boot are listed in [[/etc/fstab]].",
              "The SSH daemon's unit is [[sshd.service|ssh.service::Debian calls it ssh]]."] },
  { "id": "a14-3", "type": "markwords", "title": "Find the cause", "task": "Mark the words that show why the database stopped.",
    "text": "kernel: Out of memory: [[Killed]] process 4121 (postgres)\nsystemd[1]: postgresql.service: Main process exited, signal [[KILL]]" },
  { "id": "a14-4", "type": "sequence", "title": "Order the write path",
    "steps": ["The program calls `write()`", "The kernel copies the bytes into the page cache", "A flusher thread writes the page", "The device confirms"] },
  { "id": "a14-5", "type": "summary", "title": "Sum up durability",
    "sets": [["`write()` returning does not mean the data is on disk", "`write()` returns only after the disk confirms"],
             ["`fsync` waits for stable storage", "`fsync` empties the stdio buffer"]] }
]
```

| Type | H5P content type | Rules |
| --- | --- | --- |
| `dragwords` | Drag the Words 1.10 | `text` 40–1500 characters with 2–10 `[[gaps]]`; a gap may carry a hint `[[answer::hint]]`; `distractors` up to 6 wrong words |
| `blanks` | Fill in the Blanks 1.14 | `lines`: 1–8 sentences, each with at least one `[[blank]]`, at most 12 in all. Alternatives `[[a\|b]]`, hint `[[a::hint]]`. Case and spelling count, so keep answers short and exact |
| `markwords` | Mark the Words 1.11 | `task` says what to mark; `text` with 1–8 `[[words]]`, each a single word standing on its own (H5P splits on spaces). No literal `*` in the text. New lines are kept; a blank line starts a paragraph |
| `sequence` | Sort the Paragraphs 0.11 | `steps`: 3–8 items in the right order (the player shuffles them). Scored by correct neighbours, so one slip costs one point |
| `summary` | Summary 1.10 | `sets`: 2–6 lists of 2–4 statements, the true one first (the player shuffles them) |

All types take `title` (up to 80 characters), an optional `task` (a default is used otherwise) and an optional
`explain`. Backticks mark `code`. Paths, colons, slashes and asterisks inside answers are safe: `js/activities.js`
escapes them before H5P sees the text. Every activity also has a **Text version** (answers hidden behind a
disclosure) for printing, for learners who prefer it, and for when the player can't load.

## Figures

Every figure has `id`, `kind`, `title` and an optional `caption`. Boxes are objects with `label`, and optionally
`sub` (a second, smaller line), `note` (tap to explain) and `tone` (`accent`, `ok`, `warn`, `bad` or `muted`).
Figures with two or more notes get step-through buttons.

| Kind | Fields | Good for |
| --- | --- | --- |
| `flow` | `nodes` 2–8, `edges` (labels between them), `loop` (a label for "back to the start") | pipelines, request paths, boot |
| `cycle` | `nodes` 3–6 (labels up to 28 characters), `edges`, `center` | control loops, reconciliation, PDCA |
| `stack` | `layers` 2–9 top to bottom, `boundary: { after, label }`, `side: { top, bottom }` | software layers, privilege boundaries |
| `tree` | `root: { label, children: [...] }`, up to 4 levels and 24 nodes | file systems, cgroups, object ownership |
| `sequence` | `actors` 2–5, `messages`: `{ from, to, label, reply?, note? }` (actor name or 0-based number) | protocols, API calls, handshakes |
| `segments` | `segments`: `{ label, size }` 2–10, `scale: { start, end }` | disk layouts, headers, budgets |
| `compare` | `columns` 2–3: `{ title, items: [...] }` | two designs side by side |

```jsonc
"figures": [{ "id": "f14-1", "kind": "flow", "title": "One write, step by step", "caption": "Each arrow is a place where data can wait.",
  "nodes": [{ "label": "write()", "sub": "system call", "note": "The program hands the kernel a buffer." },
            { "label": "page cache", "tone": "accent", "note": "The kernel copies the bytes and marks the page dirty." },
            { "label": "device", "tone": "ok", "note": "Only now does a power cut no longer lose the data." }],
  "edges": ["copy", "writeback"] }]
```

Figures are drawn from the theme's colours, so they work in light and dark mode, and they lay themselves out for the
width they get: flows turn vertical on a phone, segments stack, sequences scroll sideways. Screen readers get the
boxes as lists, or a text description for the drawn kinds (cycle, sequence).

## Incidents (scenarios)

```jsonc
"scenarios": [{ "id": "s14-1", "title": "Disk full at 02:00",
  "brief": "PagerDuty fires: `/var` on db-03 is at 100% and writes are failing.",
  "start": "a",
  "nodes": {
    "a": { "text": "What do you do first?", "choices": [
      { "label": "Find what grew with `du -xh /var | sort -h | tail`", "to": "b", "feedback": "Measure first." },
      { "label": "Delete everything in `/var/log`", "to": "bad" } ] },
    "b": { "text": "`du` shows far less than `df`.", "choices": [
      { "label": "Find deleted-but-open files with `lsof +L1`", "to": "good" }, { "label": "Reboot", "to": "ok" } ] },
    "good": { "text": "Space comes back.", "end": "good", "debrief": "A deleted file uses space while a process holds it open." },
    "ok":   { "text": "It works.", "end": "ok", "debrief": "You lost the evidence; it will recur." },
    "bad":  { "text": "Still full, logs gone.", "end": "bad", "debrief": "Deleting open files frees nothing." } } }]
```

3–16 steps; every step either offers 2–4 choices or ends (`good`, `ok` or `bad`) with a debrief. The validator
rejects loops and scenarios without a good ending, and warns about steps that can't be reached. A good ending scores
2, an acceptable one 1 and a bad one 0; the learner's best result is kept.

## H5P in this app

The player ([h5p-standalone](https://github.com/tunapanda/h5p-standalone)) and the five content types are hosted with
the site in `vendor/h5p` (versions, licences and how to update them: [vendor/h5p/README.md](../vendor/h5p/README.md)).
Nothing loads until a learner presses **Start**, nothing is fetched from other sites, and the service worker keeps the
files for offline use once loaded. A room never contains H5P files: `js/activities.js` compiles each activity into
H5P's parameters in the browser, so the room format stays simple, checkable and engine-independent. Scores come from
H5P's xAPI statements. The H5P core is GPL-3.0 and the content types MIT; see the licensing note in the vendor README.

## Writing checklist

- One figure where structure matters; notes explain *why*, not just *what*.
- One or two activities per chapter, each aimed at a misconception the chapter corrects.
- Distractors and wrong statements are plausible: things people really believe.
- Incidents come from real failure modes; the tempting wrong turn is the one people take at 02:00.
- Original wording, British English, `code` in backticks. No course text, no exam questions.
