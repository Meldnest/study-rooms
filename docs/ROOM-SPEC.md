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
  "questions": [{ "id": "q1-1", "chapter": 1, "question": "…", "options": ["…","…","…","…"], "answer": 2, "explanation": "…", "hot": false }],
  "papers": [{ "id": "A", "title": "Practice exam A", "description": "…", "durationMin": 60, "passPct": 60,
               "contextTemplate": "kubectl config use-context {context}",      // optional, hands-on rooms
               "tasks": [{ "domain": "ADM", "weight": 10, "context": "k8s-c1", "prompt": "…", "solution": "…" }] }],
  "cheats": [{ "title": "…", "lines": ["…"] }],
  "hotTopics": { "title": "Emphasised topics", "note": "…", "items": [{ "topic": "…", "ableTo": "…", "signal": "High", "chapters": "2, 5" }] },
  "plan": { "setupChapter": 1, "reviewChapter": 12, "briefingAudio": "a00", "hotChapters": [2, 5], "labChapters": [3, 4] },
  "audio": [{ "id": "a01", "title": "…", "file": "audio/01-x.mp3", "durationSec": 151, "kind": "lesson", "domain": "ADM", "chapters": [2], "transcript": "…" }],
  "resources": [{ "id": "r-x", "title": "…", "provider": "…", "type": "docs", "url": "https://…", "domains": ["ALL"], "chapters": [], "free": true, "level": "all", "notes": "…" }],
  "source": { "type": "generated", "reviewed": false, "generatedBy": { "provider": "…", "model": "…", "at": "2026-12-03T…" } }
}
```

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
| | Generated content not yet reviewed |

## How the engine uses each part

| Field | Used for |
|---|---|
| `domains[].weight` | Readiness score, exam-weighted plan ordering, practice-paper spread |
| `chapters` | Learn screen, read-aloud, plan steps; `setupChapter`/`reviewChapter` are excluded from mastery |
| `cards`, `questions` | Flashcards (Leitner 1/3/7-day boxes), quizzes, diagnostic, mastery; `hot` builds the emphasised-topics deck and quiz |
| `papers` | Practice papers with a timer and self-grading; first paper is the mid-plan check, second the final |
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
