# Lifelong learning in Study Rooms

Study Rooms began as exam crammers: chapters ordered by exam weight, flashcards that retire after a week, readiness measured against a blueprint. This document describes the structure that replaces that framing. Rooms now teach concepts from first principles and keep them alive for years. They also show how each idea behaves in today's operations and where else it applies. Exams remain, as an optional lens.

The Linux rooms (LFCS and LFS203) were the pilot; the other rooms are moving over one area at a time (see Rollout).

## Principles

1. **Concepts lead, exams follow.** A room is organised around ideas worth mastering. Exam weights, emphasised topics and practice exams appear only for learners who choose to pass the exam.
2. **Learn it once, use it everywhere.** One concept map spans every room. A concept mastered in one room counts in every room that builds on it, and each chapter shows what it builds on and what it leads to.
3. **From first principles to practice.** Every chapter answers the same questions in order: what must be true (principles), how it works underneath, what you do with it, what is hard about it in real operations today, what is changing, and where else the same idea shows up.
4. **Current, dated and sourced.** Anything that describes the world as it is now (a release, a default, an incident, a deadline) carries a date and a source. Rooms record when they were last checked, and the app flags sections that are more than a year old.
5. **Reviews for life, not for a week.** Spaced review keeps going: 1, 3, 7, 21, 60, 180 and 365 days, then yearly.
6. **Understanding over recall.** Questions are tagged by what they ask of the learner (recall, explain, predict, diagnose, design), and each chapter has predict-then-check experiments that build a working mental model.
7. **AI changes the work, not the fundamentals.** Where AI really changes how a topic is practised, the chapter says how: what people use it for, the new risks, what a person must still check, and how AI workloads change the technology. The fundamentals are what let a learner check an assistant's answer.

## Chapter sections

All new fields are optional and backward compatible: a room without them renders as before. The Learn page shows them in this order.

| Field | Section | What to write | Quality bar |
| --- | --- | --- | --- |
| `summary` | (top) | 2–4 sentences: what the chapter is about and why it matters. | No jargon left unexplained. |
| `concepts` | Builds on / Leads to | Ids from the concept map that this chapter teaches. | 1–5 ids; the map supplies prerequisites. |
| `principles` | First principles | 2–4 statements everything else follows from. | Each one should still be true in ten years. |
| `underTheHood` | How it works underneath | 2–4 short paragraphs on the mechanism. | Explain why commands behave as they do, not which flags exist. |
| `points` | Key points | The facts to have at your fingertips. | As before. |
| `practice` | Try it: predict, then check | Experiments: `{ title, predict, steps, explain }`. | The learner commits to a prediction before running anything; `explain` says what they should see and why. |
| `examples` | Work scenarios | Ticket, on-call, change and audit scenarios, then the commands. | A realistic situation line, then commands that run. |
| `challenges` | Operational challenges today | `{ title, body, sources? }`: what makes this hard at scale or in production now. | Current practice, not textbook history. |
| `developments` | What's changing | `{ title, date, body, sources }`: releases, defaults and deadlines. | Every item dated (YYYY-MM) with at least one primary source. |
| `ai` | How AI changes this | `{ summary?, points: [{ kind, title, body, sources? }], try?: { title, ask, check } }`. Kinds: `use` (where AI helps), `risk` (new risks), `check` (what a person must still check), `workload` (how AI workloads change the technology). `try` is something to ask an assistant and how to verify the answer. | Only in chapters where AI really changes the work. 2–4 points; risks and workloads name real tools or incidents with a source. No hype, no predictions. |
| `transfer` | Apply it elsewhere | Where the same idea appears in other systems (cloud, Kubernetes, networks, other OSes). | Name the shared principle, not just the tool. |
| `deeper` | Go deeper | `{ title, url, note? }`: primary sources (man pages, specifications, upstream docs, papers). | Primary over secondary; https only. |
| `figures` | How it works underneath | Diagrams drawn by the app, with tap-to-explain notes. | See [ENGAGEMENT.md](ENGAGEMENT.md). |
| `activities` | Check your mental model | Short H5P activities: drag the words, blanks, mark the words, sequence, summary. | Aimed at a real misconception; see [ENGAGEMENT.md](ENGAGEMENT.md). |
| `scenarios` | Work the incident | Branching incidents with good, acceptable and bad endings. | From real failure modes; see [ENGAGEMENT.md](ENGAGEMENT.md). |

Room-level fields:

- `examLens: "optional"` marks a lifelong room: exam material is hidden until the learner picks the goal "Pass the exam".
- `currentAsOf: "YYYY-MM-DD"` is when the dated sections were last checked.

Questions may carry `kind`: `recall`, `explain`, `predict`, `diagnose` or `design`. Quizzes show the kind; untagged questions count as recall.

## The concept map

`rooms/concepts.json` holds the shared registry. It is public: it defines ideas, not course material.

```jsonc
{
  "spec": "concepts/1",
  "updated": "2026-12-09",
  "areas": [{ "id": "linux", "title": "Linux foundations", "summary": "…" }],
  "concepts": [
    { "id": "linux.processes", "area": "linux", "group": "Processes and the kernel",
      "title": "Processes: fork, exec and the process tree",
      "summary": "One-sentence first-principles definition.",
      "requires": ["linux.kernel-syscalls"] }
  ]
}
```

- **Ids** are `area.name` in lowercase with hyphens; they never change once published (progress points at them).
- **requires** lists direct prerequisites only. The graph must have no cycles; the build fails if it does or if an id is unknown.
- **Where a concept is taught** comes from the rooms: every chapter lists the concepts it teaches. A concept no room teaches yet appears on the map as "coming in a later room".
- **Mastery carries across rooms.** A concept's mastery is the best mastery of any chapter, in any room, that teaches it. Chapter mastery is unchanged: half flashcards known, half quiz questions last answered correctly.
- **Next up** on the map lists concepts whose prerequisites are mastered (70% or more) but which are not yet mastered themselves.

## The exam lens

A room with an `exam` and `examLens: "optional"` starts with the lens off. The learner turns it on by choosing the goal "Pass the exam" in their plan settings, and off by clearing it.

| | Lens off | Lens on |
| --- | --- | --- |
| Learn | Areas and concepts | Exam domains with their weights |
| Today and Progress | Mastery (unweighted) | Exam-weighted readiness |
| Plan | Concept order, no exam papers | Exam-weighted order, emphasised topics, timed papers |
| Practice exams, emphasised-topic decks, Exam focus | Hidden | Shown |

Rooms without `examLens` behave as before (lens always on).

## Lifelong review

Chapter reviews and flashcards share one schedule: 1, 3, 7, 21, 60, 180 and 365 days, then every 365 days. A wrong answer sends a card back to the start. Nothing retires: the point is to still know it in five years.

## Writing a lifelong chapter: checklist

- Principles first: if a learner forgot every command, what understanding would let them rebuild it?
- The mechanism, in plain words, with one concrete example (a file, a packet, a process).
- At least one predict-then-check experiment that a learner can run on a throw-away VM.
- Operational challenges from current practice: scale, security, reliability, cost, automation and AI-assisted operations where relevant.
- How AI changes this, where it does: one point each on use, risk and what to check is usually enough. Prefer named incidents and studies with sources over general claims, and end with something the learner can verify from first principles.
- Developments with a month, a source and why it matters to an operator.
- Transfer: name the same principle in at least one other system.
- A figure where structure matters, one or two activities, and an incident where the chapter meets production ([ENGAGEMENT.md](ENGAGEMENT.md)).
- Original wording. No course text, no exam questions.
- British English, short sentences, no unexplained acronyms.

## Rollout

1. **Pilot: Linux foundations.** LFCS and LFS203, plus the Linux and operating-principles areas of the concept map. Done.
2. **Containers** (LFS253): builds on namespaces, control groups and filesystems. Done (team room, 10 December 2026).
3. **Kubernetes** (CKA): builds on containers, networking and declarative desired state. Done: 21 Kubernetes concepts, all 17 chapters, with figures, activities and incidents.
4. **Delivery** (LFS261, LFS267, LFS268): builds on version control, automation and change safety. Done (team rooms, 10 December 2026).
5. **GitOps** (CAPA, CGOA): builds on Kubernetes controllers and desired state. Done (team rooms, 10 December 2026).
6. **Kernel development** (LFD103): builds on the kernel, system calls and modules. Done (team room, 10 December 2026).

Each step adds its area to the concept map, then rebuilds the room in this format, with figures, activities and incidents ([ENGAGEMENT.md](ENGAGEMENT.md)).

## AI across the rooms

From December 2026 the rooms are reviewed for relevance and given a "How AI changes this" section in the chapters where AI matters, plus AI items in Operational challenges and What's changing where they are operational facts. The CKA room was the first (seven chapters). The concept map gained an **AI in operations** area (`ai.*`: assistants, checking AI output, what you share with a model, agents and excessive agency, prompt injection, AI and the supply chain, AI workloads, models as artefacts), so the same ideas link up across Linux, containers, Kubernetes, delivery, GitOps and kernel rooms.
