# Architecture (v3: multi-room, multi-user)

## In one picture

```
                          ┌──────────────────────── Browser (static site, PWA) ────────────────────────┐
  rooms/index.json ──────▶│ RoomRegistry ──▶ room.js (open room, live bindings) ──▶ engine + views       │
  rooms/<id>/room.json    │   built-in │ team │ device            learnwith · mastery · review · timer   │
  rooms/<id>/audio/*.mp3  │       ▲        ▲       ▲               today · learn · listen · cards · quiz  │
                          │       │        │       └ localStorage   exams · review · resources · progress │
                          │       │        │                                                            │
                          │  Room Studio ──┘  generate (llm.js ──▶ YOUR provider: Anthropic/OpenAI/     │
                          │  import · edit · spec                 Gemini/OpenRouter/OpenAI-compatible)   │
                          │                                                                             │
                          │ ProgressStore (per room, localStorage) ◀─merge.js─▶ Sync (sync.js)          │
                          └───────────────────────────────────────────────────────────┬─────────────────┘
                                                                                      │ Google sign-in
                                              Firebase (free) ◀───────────────────────┘
                                              members/{email}  users/{uid}/progress/{room}  rooms/{room}
                                              firestore.rules: invite-only, private progress, admin-only writes
```

- **Static site** (GitHub Pages / Netlify), no build step, native ES modules.
- **No server of our own.** Identity and shared data use Firebase Auth + Firestore; AI generation calls the user's own provider directly from the browser.
- **Optional by design:** with `js/firebase-config.js` left as `null`, the app is a single-user, offline-capable study tool; rooms can still be generated and kept on the device.

## Concepts

| Concept | What it is |
|---|---|
| **Room** | One exam or subject: a JSON *room pack* (`studyroom/1`, see ROOM-SPEC.md) plus optional audio |
| **Room source** | *built-in* (repo), *team* (Firestore, created in Room Studio, draft or published), *device* (this browser only) |
| **Member** | An invited email with role `admin` or `member` |
| **Progress** | Per user, per room; stored locally and (when signed in) at `users/{uid}/progress/{room}` |
| **Engine** | Room-agnostic: learnwith plan, mastery, spaced review, timer, session filter and focus mode, practice papers. It reads the open room through live ES-module bindings in `js/room.js` |

## Modules

| File | Responsibility |
|---|---|
| `js/main.js` | Boot, sign-in gate, room switching (`activate`), hash router (room pages + app pages, addresses with arguments), header, sidebar, phone tabs, session filter, focus mode, timer menu, exam banner |
| `js/nav.js` | Navigation model: pages, groups, phone tabs, old-address aliases, `parseHash` / `hashFor` / `argFor` / `paramsFor` (see INFORMATION-ARCHITECTURE.md) |
| `js/color.js` | Room accent colours kept readable under white text (WCAG AA) |
| `js/room.js` | The open room: `loadRoom(pack)` exposes `DOM, CH, CARDS, QS, PAPERS, PAPER_LIST, CHEAT, HOT_CH, LAB_CH…` as live bindings, plus `label()` wording |
| `js/roomspec.js` | Spec text (also used in AI prompts), `validateRoom`, `normalizeRoom`, `roomStats` |
| `js/rooms.js` | RoomRegistry: lists and loads built-in, team and device rooms; edit permissions |
| `js/store.js` | ProgressStore per room (`sr3:p:<roomId>`), migration from v1/v2 CKA keys, streak days, per-device time; `Prefs` |
| `js/merge.js` | Conflict-free merge of two copies of progress (newest per item; additive time/days/mocks) |
| `js/sync.js` | Firebase: sign-in, invite check, roles, team rooms (watch/save/publish/delete), members (invite/role/remove), per-room progress sync |
| `js/llm.js` | Bring-your-own LLM: providers, model lists, completion, OpenRouter OAuth PKCE, JSON extraction; keys stay on the device |
| `js/generator.js` | Step-wise room generation with validation and retries; chatbot prompt export |
| `js/learnwith.js` | Onboarding answers → ordered plan; next items; timeboxed sessions (room-agnostic) |
| `js/mastery.js`, `js/review.js` | Mastery/readiness; 1/3/7-day reviews and Leitner flashcards |
| `js/components/*` | page (page head, icons, plan item rows), Onboarding (study plan set-up), Timer (Pomodoro), AudioPlayer, Speech (read aloud), Voice, ResourceList |
| `js/views/*` | Room pages: today (with path), progress, learn, listen, resources (cheats, exam focus, library), cards, quiz, mock (practice exams), review. App pages: rooms, account, and the admin pages studio and members (loaded on first use) |
| `sw.js` | Offline shell; audio cache with Range support |

## Request flows

**Sign-in (multi-user):** Google popup → `members/<email>` read → no doc: sign out + "not invited" · doc: role → watch `rooms` (admins: all; members: `published == true`) → admins also watch `members` → open last room → watch `users/{uid}/progress/{room}` and merge.

**Open a room:** RoomRegistry loads the pack (built-in: fetch `room.json` and resolve audio paths) → `loadRoom` → `Store.load(roomId)` → `Sync.setRoom` → theme colour, timer, nav (hide papers/cheats if the room has none) → onboarding if this user has no path in this room.

**Generate a room:** brief + provider → outline (1 call) → chapters (N calls, 3 in parallel) → papers (1 per paper) → extras (1) → normalise → validate → preview → save to team (draft/publish) or device, or download for the repo.

## learnwith mapping (per room)

Inputs: level (new/experienced/expert), objectives (pass/fundamentals/labs/weak), session length, mode. Room inputs: domain weights, `plan.hotChapters`, `plan.labChapters`, `plan.setupChapter`/`reviewChapter`, `plan.briefingAudio`, papers, cheats, audio.

1. Start: briefing audio (if any); New → setup chapter; Experienced → 20-question diagnostic; Expert → second practice paper cold (pass/labs) else diagnostic; Labs → cheat-sheet drill (if any).
2. Weak → quiz + cards for the 3 lowest-mastery chapters.
3. Order: New or fundamentals → course order; else exam weight × (1 − mastery) × 1.3 for hot chapters when passing.
4. Per chapter: lesson (New/fundamentals; Experienced for hot chapters or proven gaps; Expert for proven gaps) → related audio → cards → quiz → lab (labs objective and lab chapter).
5. Drills once their chapters are in; emphasised-topic deck/quiz after the first third (pass); first paper after the first third (labs) or two thirds (pass); review chapter; both papers at the end.
6. Recommendations: up to 2 due reviews, then incomplete steps (Practice mode: practice items only; Review mode: reviews only). Sessions fill ~90–110% of the chosen length.

## Security and privacy

- Invite-only enforced by **Firestore rules**, not just the UI (`tests/rules.emulator.test.js`).
- Progress is readable only by its owner; admins can't read members' progress.
- Room JSON and AI output are always rendered as text (escaped), never as HTML.
- LLM keys live only in the browser (session by default; localStorage if "remember" is ticked), are sent only to the chosen provider, and are never synced. OpenRouter sign-in uses PKCE with a per-attempt verifier in sessionStorage.
- Firebase web config is public by design; protection is in the rules.

## Accessibility

Landmarks, skip link, `aria-current` nav, radio-group mode switch, tablist in Room Studio, native audio controls plus labelled skip/speed, read-aloud buttons, `role="timer"` with live announcements, progress bars with values, form labels and error messages with `role="alert"`, 44 px targets, visible focus, reduced motion, light/dark themes; room colours that are too light for white text fall back to the default.

## Publishing pipeline

Site rooms and code ship the same way: Git `main` → `.github/workflows/pipeline.yml` (tests, `scripts/build.mjs` validates rooms, generates `rooms/index.json`, stamps the cache, injects Firebase config) → GitHub Pages. Room Studio's Publishing tab (`js/publisher.js`) writes a room and its audio as one commit through the GitHub Git Data API, as a pull request or directly. A changed `sw.js` per deploy drives the in-app *updated, reload* notice. Details: [PUBLISHING.md](PUBLISHING.md).
