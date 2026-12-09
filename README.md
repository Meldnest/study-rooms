# Study Rooms

A study platform with one **room per exam or subject**. It starts with the **CKA** room (LFS258 → Certified Kubernetes Administrator). Admins add more rooms by **generating them with their own AI provider**, importing JSON, or committing them to this repo. Every room gets the same engine: a *learnwith* path from four onboarding questions, audio and read-aloud, flashcards with spaced repetition, quizzes, timed practice papers, a Pomodoro timer, study modes, streaks and progress.

**Users:** invite-only. Admins invite people by email; each person signs in with Google, and their progress is private and synced across their devices. Without Firebase it runs for one person in one browser.

Static site, no build step, installable and works offline.

## Quick start

```bash
npm start                 # http://localhost:5173 (single-user mode)
npm test                  # 31 unit tests: plan rules, review, merge, room spec, generator (stand-in LLM)
npm run test:rules        # Firestore rules against Google's emulator (needs Java; run npm install first)
./deploy.sh <github-org>  # public repo + GitHub Pages → https://<org>.github.io/study-rooms/
```

Then turn on multi-user: [docs/MULTI-USER.md](docs/MULTI-USER.md).

## Docs

| Doc | What's in it |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Components, data model, flows, learnwith rules, security, accessibility |
| [docs/ROOM-SPEC.md](docs/ROOM-SPEC.md) | The room pack specification (`studyroom/1`) every room follows |
| [docs/LIFELONG-LEARNING.md](docs/LIFELONG-LEARNING.md) | Rooms for lifelong learning: first principles, the shared concept map, the optional exam lens, reviews for life |
| [docs/ENGAGEMENT.md](docs/ENGAGEMENT.md) | Interactive chapters: H5P activities, tap-to-explain figures and branching incidents |
| [docs/AUTHORING.md](docs/AUTHORING.md) | Adding rooms: generate with your LLM, import JSON, or commit to the repo |
| [docs/MULTI-USER.md](docs/MULTI-USER.md) | Firebase set-up, first admin, invites, roles, rules |
| [docs/DEPLOY.md](docs/DEPLOY.md) | GitHub Pages under an organisation, Netlify, local |
| [docs/PUBLISHING.md](docs/PUBLISHING.md) | Device → Team → Site; publishing rooms from Room Studio; the pipeline; rollback |
| [docs/USER-GUIDE.md](docs/USER-GUIDE.md) | For learners: finding your way, study plan, Today, Progress, timer and focus, audio |
| [docs/INFORMATION-ARCHITECTURE.md](docs/INFORMATION-ARCHITECTURE.md) | Sitemap, navigation model, addresses, the rules behind them, adding a page |
| [docs/PATH.md](docs/PATH.md) | A personal path across rooms on Today: exam countdowns, steps, course status, plan-doc sync |
| [docs/TESTING.md](docs/TESTING.md) | Acceptance criteria and checklist |
| [docs/IMPLEMENTATION-PLAN.md](docs/IMPLEMENTATION-PLAN.md) · [docs/ROADMAP.md](docs/ROADMAP.md) | What was built, in what order; what's next |

## Layout

```
index.html  css/app.css  sw.js  manifest.webmanifest  icon.svg
rooms/index.json  rooms/room.schema.json  rooms/cka/room.json  rooms/cka/audio/*.mp3
js/main.js  room.js  roomspec.js  rooms.js  store.js  merge.js  sync.js  firebase-config.js
js/llm.js  generator.js  learnwith.js  mastery.js  review.js  util.js
js/components/  onboarding  timer  audio-player  speech  resource-list
js/views/       today progress learn listen resources cards quiz mock review rooms account studio members
tests/  learnwith  merge  rooms  rules.emulator
firestore.rules  firebase.json  .github/workflows/pipeline.yml  scripts/build.mjs  netlify.toml  deploy.sh
```

Notes: CKA audio is synthetic narration written for the room. Practice tasks are original, not exam questions. AI-generated rooms are marked until an admin reviews them.
