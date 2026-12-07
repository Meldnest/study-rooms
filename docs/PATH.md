# Your path: a personal plan across rooms

A path is one person's end-to-end plan: their exams, steps grouped by day or week, and every course's status on the
Linux Foundation training portal and on this site. It shows at the top of **Today** in every room, for the person it
belongs to only. Nobody else can read it, admins included.

The panel opens as a summary: the countdowns and the next step (with its tick box). **Show every step and course**
unfolds the rest, and the panel stays unfolded or folded as you leave it (per browser).

What the panel shows:

- **Time to each exam**: a countdown that switches to "Check in now" 30 minutes before the start, then "Under way",
  then "Sat" once the exam's check-in step is ticked.
- **Steps by stage**: today's stage open, the others folded. Tick a step by hand, or let it tick itself when a
  room shows the evidence (see below). An untick made after the evidence arrived is respected.
- **Course work**: for each course, its status on the training portal (set from the panel, because this site can't
  read the portal), when its access closes, chapters done and best practice-paper scores in its room, and whether its
  lab PDFs are saved.

## Where it is stored

`users/{uid}/progress/_path`, beside the person's room progress and under the same Firestore rules, with the path
as a JSON string in `state`. Writes go through a transaction (`Sync.updatePath`), so ticks from two devices, or from
the plan-doc sync, can't overwrite each other. Without Firebase the path lives in this browser (`localStorage`
key `sr3:path`).

## Shape

```json
{
  "kind": "path", "v": 1, "title": "Five-day course plan", "tz": "Africa/Nairobi", "docUrl": "https://…",
  "exams":   [{ "id": "capa", "name": "CAPA", "at": "2026-12-07T17:00:00+03:00", "minutes": 90, "regEnds": "2026-12-13", "room": "capa", "step": "mon-capa-exam" }],
  "courses": [{ "code": "LFS256", "name": "…", "room": "capa", "portal": "In progress", "checkedAt": 0, "endsAt": "2026-12-11T00:24:00+03:00", "labsStep": "wed-save", "labsNote": "…" }],
  "stages":  [{ "id": "mon", "title": "Monday 7 December", "date": "2026-12-07", "until": "2026-12-07", "note": "…",
                "steps": [{ "id": "mon-capa-a", "title": "…", "room": "capa", "at": "…", "doc": "<plan-doc list item id>",
                            "auto": { "room": "capa", "papers": ["exam-a"], "minScore": 0, "chapters": "all" } }] }],
  "done":    { "mon-capa-a": { "at": 0, "by": "site | auto | doc", "score": 84 } },
  "undone":  { "mon-capa-b": 0 },
  "defAt": 0, "docSyncedAt": 0
}
```

- A step is done when its latest tick is newer than its latest untick (`js/path.js`, `isDone`).
- `auto` ticks a step once the room's progress shows every listed paper sat (at `minScore` or above, if given) and,
  with `"chapters": "all"`, every chapter except the room's setup and review chapters.
- `portal` is one of `Not started`, `In progress`, `Completed`, or `null` for a room with no course.
- Dates and times are shown in the path's time zone (`tz`), whatever the device is set to.

## Loading or changing a path

From a signed-in browser tab on the site:

```js
const m = await import(new URL("js/views/path.js", location.href).href);
await m.savePath(definition);   // keeps every tick already made; the newer definition wins
```

## Keeping a plan doc in step

The site can't write to the plan doc, so a sync run (Claude, from the person's signed-in browser) carries ticks both
ways: steps done on the site are ticked in the doc, and doc items ticked by hand are marked done on the site.

```js
const m = await import(new URL("js/views/path.js", location.href).href);
const snap = await m.pathSnapshot();   // { steps: [{ id, doc, done, by, title }], courses: [...], docSyncedAt }
await m.markFromDoc(["sun-lfs258"]);   // doc items ticked by hand
await m.setCourse("LFS267", "In progress");
await m.noteDocSync();                 // shows "last synced with the doc" on the panel
```
