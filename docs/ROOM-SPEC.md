# Room pack specification — `studyroom/1`

A **study room** is one exam or subject. Everything the app needs for a room lives in **one JSON file**, a *room pack*. The app's engine (learnwith paths, flashcards with spaced repetition, quizzes, practice papers, reviews, timers, progress, sync) is the same for every room; only the pack changes.

- Machine-readable schema: [`rooms/room.schema.json`](../rooms/room.schema.json)
- Validator used by the app and the generator: `js/roomspec.js` (`validateRoom`, `normalizeRoom`)
- Full worked example: [`rooms/cka/room.json`](../rooms/cka/room.json)
- The exact text given to an AI when it generates a room: `SPEC_TEXT` in `js/roomspec.js` (also shown in Room Studio → Specification)

## Shape

```jsonc
{
  "spec": "studyroom/1",
  "id": "togaf-10",                       // lowercase slug, unique across all rooms
  "title": "TOGAF 10 Study Room",
  "subtitle": "Foundation and Practitioner",
  "description": "…",
  "language": "en",
  "theme": { "color": "#7a2e8e" },        // header colour; too-light colours fall back to blue for contrast
  "exam":   { "name": "TOGAF 10 Foundation", "shortName": "TOGAF F", "provider": "The Open Group",
              "format": "40 multiple-choice questions", "durationMin": 60, "passPct": 60, "url": "https://…", "notes": "…" },
  "course": { "name": "…", "url": "https://…" },            // optional: the course the room follows
  "labels": { "lab": "Scenario exercise", "examples": "Worked examples", "cheats": "ADM at a glance", "cheatsShort": "the ADM summary",
              "cheatsIntro": "…", "papers": "Practice exams", "papersIntro": "…", "hot": "new in v10", "hotTag": "new in v10" },
  "domains":  [{ "id": "ADM", "name": "Architecture Development Method", "weight": 60, "competencies": ["…"] }],
  "chapters": [{ "n": 1, "title": "…", "domains": ["ADM"], "summary": "…", "points": ["…"], "examples": ["…"] }],
  "cards":     [{ "id": "c1-1", "chapter": 1, "front": "…", "back": "…", "hot": true }],
  "questions": [{ "id": "q1-1", "chapter": 1, "question": "…", "options": ["…","…","…","…"], "answer": 2, "explanation": "…", "hot": false },
                { "id": "xa-1", "chapter": 3, "domain": "ADM", "form": "A", "question": "…", "options": ["…","…","…","…"], "answer": 0, "explanation": "…" }],
                                          // form: held back for timed exam form A (never in quizzes); domain: what it is scored under
  "papers": [{ "id": "A", "title": "Practice exam A", "description": "…", "durationMin": 60, "passPct": 60,
               "contextTemplate": "kubectl config use-context {context}",      // optional, hands-on rooms
               "tasks": [{ "domain": "ADM", "weight": 10, "context": "k8s-c1", "prompt": "…", "solution": "…" }] },
             { "id": "exam-a", "kind": "mcq", "title": "Timed exam A", "description": "…", "durationMin": 60, "passPct": 60,
               "form": "A" }],                // or "count": 40 to draw 40 practice questions spread by domain weight
  "cheats": [{ "title": "…", "lines": ["…"] }],
  "hotTopics": { "title": "Emphasised topics", "note": "…", "items": [{ "topic": "…", "ableTo": "…", "signal": "High", "chapters": "2, 5" }] },
  "plan": { "setupChapter": 1, "reviewChapter": 12, "briefingAudio": "a00", "hotChapters": [2, 5], "labChapters": [3, 4] },
  "audio": [{ "id": "a01", "title": "…", "file": "audio/01-x.mp3", "durationSec": 151, "kind": "lesson", "domain": "ADM", "chapters": [2], "transcript": "…" }],
  "resources": [{ "id": "r-x", "title": "…", "provider": "…", "type": "docs", "url": "https://…", "domains": ["ALL"], "chapters": [], "free": true, "level": "all", "notes": "…" }],
  "source": { "type": "generated", "reviewed": false, "generatedBy": { "provider": "…", "model": "…", "at": "2026-12-03T…" } }
}
```

## Lifelong-learning sections (optional)

Rooms built for lifelong learning add these fields; rooms without them render as before. The reasoning, the writing checklist and the exam lens are in [LIFELONG-LEARNING.md](LIFELONG-LEARNING.md).

```jsonc
{
  "examLens": "optional",                 // exam weights, emphasised topics and practice exams only for learners going for the exam
  "currentAsOf": "2026-12-09",            // when the dated sections were last checked
  "chapters": [{
    "n": 14, "title": "Processes", "domains": ["OPS"], "summary": "…", "points": ["…"], "examples": ["…"],
    "concepts": ["linux.processes", "linux.signals"],      // ids from rooms/concepts.json this chapter teaches
    "principles": ["…"],                                    // 2–4 first principles
    "underTheHood": ["…"],                                  // 2–4 short paragraphs on the mechanism
    "practice": [{ "title": "…", "predict": "…", "steps": "…", "explain": "…" }],   // predict, then check
    "challenges": [{ "title": "…", "body": "…", "sources": [{ "title": "…", "url": "https://…" }] }],
    "developments": [{ "title": "…", "date": "2026-05", "body": "…", "sources": [{ "title": "…", "url": "https://…" }] }],
    "ai": { "summary": "…", "points": [{ "kind": "risk", "title": "…", "body": "…", "sources": [{ "title": "…", "url": "https://…" }] }],
            "try": { "title": "…", "ask": "…", "check": "…" } },   // How AI changes this: kinds use, risk, check, workload
    "transfer": ["…"],                                      // where the same idea applies elsewhere
    "deeper": [{ "title": "…", "url": "https://…", "note": "…" }],  // primary sources
    "figures": [{ "id": "f14-1", "kind": "flow", "title": "…", "nodes": [{ "label": "…", "note": "…" }] }],      // drawn diagrams
    "activities": [{ "id": "a14-1", "type": "dragwords", "title": "…", "text": "… [[answer]] …" }],               // H5P activities
    "scenarios": [{ "id": "s14-1", "title": "…", "brief": "…", "start": "a", "nodes": { "a": { "text": "…", "choices": [] } } }]   // incidents
  }],
  "questions": [{ "id": "q14-n1", "chapter": 14, "kind": "predict", "question": "…", "options": ["…"], "answer": 1, "explanation": "…" }]
}
```

Figures, activities and incidents, with every kind and rule: [ENGAGEMENT.md](ENGAGEMENT.md). The validator checks that concept ids are well formed, that every development has a date and a source, that `ai` points have a known kind (risks and workloads without a source get a warning), and that sources and deeper links use https. The site build also checks `rooms/concepts.json` (unique ids, known prerequisites, no cycles).

## Rules the validator enforces

| Errors (must fix before saving) | Warnings (saved, shown to admins) |
|---|---|
| `id` is a lowercase slug; `title` present | `spec` missing or different |
| `domains`, `chapters` non-empty; `cards`, `questions` are lists | Domain weights don't sum to 100 (scaled automatically) |
| Unique domain ids, chapter numbers, card and question ids | A chapter has no key points, or no cards/questions |
| Cards and questions point to an existing chapter | A question has duplicate options or no explanation |
| Chapters reference existing domains | A paper's task weights don't sum to 100 (scores are scaled) |
| Questions have ≥2 options and `answer` is a valid index | A task has no model solution |
| Paper tasks have a known domain, a prompt and a weight > 0 | `plan` refers to missing chapters; resource URLs not `https://` |
| A question's `domain`, if given, exists | Questions held back for a form that no timed exam uses |
| A paper's `kind` is `tasks` (default) or `mcq` | A `count` exam asks for more questions than the practice bank holds |
| A timed exam has a `form` with at least one question, or a `count` | |
| | Generated content not yet reviewed |

## How the engine uses each part

| Field | Used for |
|---|---|
| `domains[].weight` | Readiness score, exam-weighted plan ordering, practice-paper spread |
| `chapters` | Learn screen, read-aloud, plan steps; `setupChapter`/`reviewChapter` are excluded from mastery |
| `cards`, `questions` | Flashcards (Leitner 1/3/7-day boxes), quizzes, diagnostic, mastery; `hot` builds the emphasised-topics deck and quiz |
| `papers` | Practice papers with a timer: task papers are self-graded; `kind: "mcq"` papers are timed multiple-choice exams, scored automatically by domain with a full review at the end. The first paper is the plan's mid-point check, the second the final one, so list timed exams first in multiple-choice rooms |
| `questions[].form` | Holds a question back for that timed exam form: it never appears in quizzes, the diagnostic or mastery, so the exam stays new. Size a form like the real exam and spread it by domain weight |
| `questions[].domain` | The domain a question is scored under in a timed exam (default: its chapter's first domain) |
| `plan.hotChapters` | Boosted ×1.3 in the "Pass the exam" ordering |
| `plan.labChapters` | "Practise hands-on" objective adds a lab step and tick-box |
| `audio` | Listen screen, resume position, completion → spaced review; `briefingAudio` starts every plan |
| `labels` | Wording throughout, so a TOGAF room doesn't talk about kubectl |
| `source` | "AI-generated, not yet reviewed" badges until an admin marks it reviewed |

**IDs are progress keys.** Learners' progress refers to card and question `id`s. When you edit a room, keep existing ids; give new items new ids.

## Content quality checklist (for people and AIs)

- Follow the official, current syllabus; set weights from the official blueprint.
- One correct option per question; plausible distractors; vary the correct position; explain why.
- Write original practice material: no real exam questions ("dumps") and no copied copyrighted text.
- Only include URLs you're sure exist (official pages); otherwise leave `url` out.
- Mark newly added or heavily tested topics with `hot: true` and list their chapters in `plan.hotChapters`.
