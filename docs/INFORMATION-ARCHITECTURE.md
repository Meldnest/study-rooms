# Information architecture

How Study Rooms is organised, why, and how to add to it without undoing it. The model lives in `js/nav.js`; the shell that draws it is `js/main.js`.

## Sitemap

```
Header (every page)
├── Room switcher → Rooms (#rooms)                every room, your progress in each, Create a room (admins)
├── Timer and focus (menu)                         timer presets, Pomodoro, Focus mode
└── Account (#account)                             sign-in and sync, appearance, this room's data, Manage links

Room pages (need an open room; sidebar on desktop and tablet, bottom tabs on phones)
├── Today (#today)                                 your path (summary that expands), next step, pick up where you left off, today's session
├── Progress (#progress)                           readiness by domain, practice exam results, study plan and its settings, chapter map
├── Study
│   ├── Learn (#learn/<chapter>)                   one chapter: summary, key points, examples, audio, links, lab, then flashcards/quiz/next
│   ├── Listen (#listen)                           recorded tracks, read aloud, reading voice
│   └── Resources (#resources/<tab>)               cheats · focus (exam, emphasised topics, domains) · library
└── Practice
    ├── Flashcards (#cards/<deck>)                 all · hot · d<domain> · <chapter>
    ├── Quiz (#quiz)
    ├── Practice exams (#mock)                     the nav label is the room's labels.papers (Mock exam, Practical check…)
    └── Review (#review)

Manage (admins; single-user mode shows Room Studio)
├── Room Studio (#studio)                          generate, import, edit, publish, specification
└── Members (#members)                             invite list and roles

Old addresses: #cheats → #resources/cheats · #profile → #account · #home, #path → #today
```

## The rules behind it

1. **Header = the app; sidebar = this room.** Rooms and Account are app-level, so they sit in the header on every page. The sidebar only lists what you can do in the open room.
2. **Today answers "what now?"; Progress answers "how am I doing?".** Anything that is a report (domain readiness, plan list, chapter map, results) belongs on Progress, not Today.
3. **One meaning per word.** *Path* is the person's plan across rooms and exams (`js/path.js`). *Plan* is one room's study plan from the four set-up questions (`js/learnwith.js`). Don't call either by the other's name.
4. **Places are pages, ways of working are not.** Focus mode and the session filter (Everything / Practice only / Reviews only) change how you work, so they are a toggle and a filter, never navigation.
5. **The address is the place.** Anything a person would want after a refresh, Back or a bookmark goes in the hash (`argFor` / `paramsFor` in `nav.js`); one-off actions (start a quiz now, autoplay a track) travel as `pending` params instead.
6. **Every page starts the same way.** `pageHead()` (components/page.js): an eyebrow (where you are), the page's only `h1` (what it is) and a lead (what you can do here). Sections inside are `h2`, then `h3`.
7. **A room keeps its own wording, the structure doesn't change.** Room labels rename things (`labels.papers`, `labels.cheats`), but the pages and groups are the same in every room.
8. **Page state belongs to a room.** Module-level state in a page (a quiz in progress, a deck, library filters) records `Store.roomId` and resets in another room.

## Adding a page

1. Add it to `ROOM_PAGES` or `APP_PAGES` in `js/nav.js`, with an icon (a `<symbol id="i-…">` in `index.html`), and to one group in `GROUPS` (room pages also to one of `TABS`).
2. Write `js/views/<page>.js` exporting `render<Page>(el, ctx, params)`; start it with `pageHead()`; add it to `VIEWS` or `APP` in `main.js` (admin pages load lazily).
3. If the page has a place worth keeping, extend `argFor` / `paramsFor`.
4. Add the file to `FILES` in `sw.js` (`tests/nav.test.js` fails if you forget), then run `npm test` and the browser checks in docs/TESTING.md.

## Responsive behaviour

| Width | Navigation |
| --- | --- |
| over 1100 px | header, 236 px sidebar, content |
| 761 to 1100 px | header, narrower sidebar; pages go single-column under 900 px; Learn's chapter list becomes a picker |
| up to 760 px | one-row header (room, timer, account), bottom tabs (Today, Study, Practice, Progress) and tabs for the pages in the current group |

Focus mode hides the sidebar, bottom tabs and group tabs everywhere and shows the focus bar with the timer.
