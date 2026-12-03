# Implementation plan, timeline and conversion checklist

## Plan (as executed)

| # | Step | Estimate | Status |
|---|---|---|---|
| 1 | Extract original study-room content into a module; build `catalog.json` (14 audio tracks with transcripts, 21 resources) | 1 h | Done |
| 2 | Core modules: ProgressStore (+migration), SpacedReview, Mastery, LearnWith plan engine | 2–3 h | Done |
| 3 | Components (Onboarding, Timer/Pomodoro, AudioPlayer, ResourceList) and views (10), new layout with rail and modes | 4–6 h | Done |
| 4 | PWA (manifest, service worker with audio Range support), GitHub Pages workflow, Netlify config, deploy script, unit + browser tests | 1–2 h | Done |
| 5 | Sync across devices: timestamps on every change, per-device time, conflict-free merge, Google sign-in + Firestore, single-user rules | 2–3 h | Done |
| 6 | **v3 multi-room:** room pack spec + validator + JSON Schema; CKA converted to `rooms/cka`; engine made room-agnostic (live bindings in `room.js`); per-room progress with migration; room picker; read-aloud for any room | 4 h | Done |
| 7 | **v3 multi-user:** invite-only Firebase (members, roles), private per-user per-room progress, team rooms (draft/publish), Members screen, sign-in gate, Firestore rules + emulator tests | 3 h | Done (rules test runs on your machine) |
| 8 | **v3 authoring:** Room Studio: generate with your own LLM (Anthropic, OpenAI, Gemini, OpenRouter sign-in, OpenAI-compatible), step-wise validated generation with retries, chatbot prompt, import, edit, publish, review | 3 h | Done |
| 9 | Deploy to the Meldnest org and set up Firebase | 30 min | Needs your GitHub and Google logins (DEPLOY.md, MULTI-USER.md) |

## Conversion checklist (single HTML file → app)

| Original (single `index.html`) | New | Why |
|---|---|---|
| Inline `<style>` | `css/app.css` | Shared layout grid (nav · main · rail), modes, focus bar, timer ring, dialog |
| Inline data arrays `DOM, COMP, CH, CARDS, QS, PAPER_A/B, CHEAT` | `js/data/content.js` (text unchanged, exported) | Content separate from logic; testable in Node |
| `S = {k,q,done,mock,lastMock}` in `localStorage["cka-room"]` | `js/store.js`, key `cka-room-v2`, auto-migration | Richer progress (audio, time, streak, reviews, profile) without losing old progress |
| "Only cards still learning" | `js/review.js` Leitner boxes (due in 1/3/7 days) | Real spaced repetition |
| Dashboard tab + priority list | `js/views/today.js` + `js/learnwith.js` | Plan driven by onboarding; "Start here", "Recommended next", timeboxed session |
| Learn tab | `js/views/learn.js` | Adds related audio, "go deeper" links, lab tick-box, review scheduling |
| Flashcards tab | `js/views/cards.js` | Due-based decks, keyboard, Leitner |
| Quiz tab | `js/views/quiz.js` | Adds diagnostic, review scheduling at ≥80% |
| Mock exam tab | `js/views/mock.js` | Same papers; results stored with per-domain scores |
| Cheat sheet tab | `js/views/cheats.js` | Unchanged content; marks plan item done |
| — | `js/views/listen.js`, `components/audio-player.js` | The 14 MP3s: play/pause, seek, ±15/30 s, speed, download, offline, transcript, resume |
| — | `js/components/resource-list.js` (routed as the Resources view) | Grouped, searchable, filterable resources + your own links/PDFs |
| — | `js/views/review.js` | 1/3/7-day queue with Remembered / Need again |
| — | `js/views/profile.js` | Edit path, stats, export/import/reset progress |
| — | `js/components/onboarding.js` | learnwith selector |
| — | `js/components/timer.js` | Presets 15/25/45/90, custom, Pomodoro 25/5×4, ring, survives reload |
| Hash tabs `#home…` | Hash router in `js/main.js` | Adds `#today #listen #review #resources #profile`; `#home` replaced by `#today` |
| — | `sw.js`, `manifest.webmanifest`, `icon.svg` | Installable, offline shell and audio |
| — | `.github/workflows/pages.yml`, `netlify.toml`, `deploy.sh`, `package.json` | Free hosting, one-command deploy, `npm test` |
| — | `tests/learnwith.test.js`, `tests/merge.test.js` | 22 unit tests: plan rules, review intervals, Leitner, two-device merging |
| — | `js/merge.js`, `js/sync.js`, `js/firebase-config.js`, `firestore.rules`, `firebase.json` | Sync across devices; v3: invite-only multi-user |
| `js/data/content.js` + `content/catalog.json` (v2) | `rooms/cka/room.json` + `rooms/index.json` + `js/room.js` | v3: CKA becomes the first room pack; any room loads the same way |
| Hard-coded CKA wording in views | `labels`, `exam`, `hotTopics`, `plan` in the room pack | v3: views read wording from the open room |
| — | `js/rooms.js`, `js/views/rooms.js`, `js/views/studio.js`, `js/views/members.js` | v3: room registry, picker, Room Studio, member admin |
| — | `js/roomspec.js`, `rooms/room.schema.json`, `docs/ROOM-SPEC.md` | v3: the room specification |
| — | `js/llm.js`, `js/generator.js`, `docs/AUTHORING.md` | v3: generate rooms with your own LLM |
| — | `js/components/speech.js` | v3: read-aloud for rooms without recorded audio |
