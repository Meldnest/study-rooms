# Acceptance criteria and test checklist

Automated: `npm test` (31 unit tests: room spec and validator, generator end to end via OpenAI-, Anthropic- and Gemini-style stand-ins including a retry, key storage, 12 for two-device merging, and 10 covering content intact, plan rules for each level/objective, session fit, completion, 1/3/7-day review, review mode, Leitner). The GitHub Pages workflow runs them before every deploy.

Manual (run on the deployed URL, desktop and phone). All passed in a headless Chromium run before handover (sync checks 21–24 against a stand-in for Firebase; repeat them once on the real project).

| # | Requirement | How to verify | Expected |
|---|---|---|---|
| 1 | Onboarding collects level/objectives/session | Open in a private window | Dialog appears; can't submit without an objective; *Build my plan* closes it |
| 2 | Plan reflects choices | Choose Experienced + Pass | Today shows *Exam briefing*, then *Diagnostic quiz*; full plan includes hot topics and mock A and B. New + Fundamentals → Ch 1, then chapters in course order, no mocks |
| 3 | Session length timeboxing | Choose 25 min | "Today's 25-minute session" totals ≈ 23–27 min |
| 4 | Audio plays with native controls | Listen → play a lesson | Plays; seek bar, −15s/+30s and speed work |
| 5 | Playback position persists per track | Play 1 min, pause, reload | Same track resumes at the same second; other tracks unaffected |
| 6 | Audio completion | Seek to the last 10% and play to the end | Track shows ✓; Review → "Coming up: Listen again … tomorrow" |
| 7 | Download | Click Download (on the hosted site) | MP3 downloads |
| 8 | Resources grouped, filtered, searched | Resources → type "podcast"; toggle *Books*; set *Free only* | Results update; groups by type; empty state when nothing matches |
| 9 | Timer presets | Click 15 → Start | Counts down from 15:00 in the timer menu; header readout matches; ring shrinks |
| 10 | Pomodoro | Tick Pomodoro → Start → Skip | 25:00 Focus 1/4 → 5:00 Short break (green ring) |
| 11 | Timer survives reload | Start, reload | Still running with correct time |
| 12 | Focus mode hides non-essentials | Timer menu → Focus mode | Sidebar and phone tabs hidden; focus bar with task + timer; Today shows only next step + session |
| 13 | Practice / Review modes | Switch | Practice: session only cards/quiz/lab/mock; Review: jumps to Review queue |
| 14 | Progress saved across reloads | Mark a chapter complete, answer quiz questions, reload | Ticks, readiness %, plan bar, Progress stats unchanged |
| 15 | Streak | Complete anything today | Today and Progress show "1 day" streak; tomorrow's activity makes it 2 |
| 16 | Spaced review 1/3/7 | Complete Ch 3; in DevTools set `reviews["ch:3"].due` to the past | Appears in Review; *Remembered* moves it to +3 days, then +7, then retired |
| 17 | Recommended next updates | Finish the top item | Today's next step and session advance |
| 18 | Offline | Hosted site → Save offline on a track → DevTools Network: Offline → reload | App loads; saved track plays and seeks |
| 19 | Accessibility | Tab through header, sidebar, timer menu, player; screen reader on page changes and timer | Visible focus everywhere; labelled controls; phase changes announced |
| 20 | HTTPS public URL | Open the Pages URL on a phone | Loads over HTTPS; layout stacks; installable |
| 21 | Sync: first device | Sign in with Google | Account shows "Synced across devices"; the dot on Account turns green; Firestore shows `users/<uid>` |
| 22 | Sync: new device | Open the site on your phone → *Sign in to sync* on the first screen | Setup questions skipped; same path, chapters, flashcards and streak as the laptop |
| 23 | Sync: live updates | Mark a flashcard on the phone, wait ~5 s | Laptop's flashcard count and Today update without reloading |
| 24 | Sync: both devices changed | Complete Ch 4 on the laptop and Ch 5 on the phone | Both devices end with both chapters complete |
| 25 | Sync: locked to you | Sign in with another Google account | Refused with "isn't the account this study room syncs with"; database rules also refuse |

## v3: rooms, users, authoring

Checks 26–40 passed in headless Chromium against a stand-in Firebase and a stand-in LLM. Repeat 26–34 once on the real Firebase project and 35–37 with your real provider. Firestore rules: `npm run test:rules`.

| # | Requirement | How to verify | Expected |
|---|---|---|---|
| 26 | Invite-only gate | Open the site signed out | Only "Sign in to your study rooms"; no menu or content |
| 27 | Not invited | Sign in with an address not in Members | "You're not on the invite list yet", signed out |
| 28 | First admin | Sign in with the address you added in the console | Account shows "Admin"; Room Studio and Members under Manage |
| 29 | Invite + roles | Members → invite a colleague as Member; change a role | Row appears; your own role can't be changed or removed |
| 30 | Member view | Colleague signs in | No Room Studio or Members; only published team rooms + built-in rooms |
| 31 | Drafts | Admin saves a room as a draft | Visible to admins only until *Publish to team* |
| 32 | Private progress | Two people complete different chapters in the same room | Each sees only their own progress; Firestore has one doc per user per room |
| 33 | Second device | Same person signs in on a phone | Their path and progress in each room arrive; no setup questions |
| 34 | Room switching | Open CKA, then another room, then CKA | Header colour and wording change; progress per room unchanged |
| 35 | Generate with AI | Room Studio → connect provider → Load models → Test → Generate a 3-chapter room | Progress bar per step; result shows counts, no errors; preview |
| 36 | Save targets | Save on device / team draft / publish / Download JSON | Room appears in Rooms with the right badge; JSON file downloads |
| 37 | Key handling | Generate without *Remember*; close the tab; reopen | Key gone (session only); with *Remember* it persists; *Forget keys* clears |
| 38 | Chatbot route | *Copy a prompt for any chatbot* → paste reply into Import JSON → Check | Validator accepts a good pack; broken packs list exact problems |
| 39 | Generated room works | Open it → onboarding → Today/Learn/Listen (Read aloud)/Flashcards/Quiz/Practice exams/Resources | Wording comes from the room; read-aloud speaks the chapter |
| 40 | Review flag | Edit → *Mark as reviewed* | "AI-generated, not yet reviewed" badge disappears |


## Publishing (41–46)

41. Room Studio → Publishing → *Create a token* opens GitHub with Contents/Pull requests write and Actions read pre-filled.
42. *Test connection* with a valid token reports write access; with a bad token shows "GitHub refused the token (401)".
43. Import a valid room → *Publish to site (pull request)* opens a PR with one commit containing `rooms/<id>/room.json` (and any attached MP3s).
44. The PR shows a passing *build* check; *Merge and deploy* merges it and the room appears on the site within about a minute.
45. Edit a room → CKA (on the site) shows *Publish changes to site* and *Remove from site* when connected; a removal PR deletes the whole folder.
46. After a deploy, an open copy of the app shows *Study Rooms was updated. Reload*.

## Timed multiple-choice exams (47–52)

47. In a room whose papers include `"kind": "mcq"`, Practice papers lists each timed exam with its question count, minutes and pass mark, above any hands-on papers.
48. Start a timed exam: no feedback while answering; the question map marks answered questions and flagged ones (orange dot); keys A–E or 1–5 choose, ← → move, F flags.
49. Reload mid-exam: the clock keeps running and your answers and flags are still there.
50. *Finish and score* asks again and says how many are unanswered; when the clock reaches 0 the exam is scored by itself.
51. The result shows the score against the pass mark, correct/total by domain, and a review filtered to *Wrong or unanswered*, *Flagged* or *All*, each with the correct answer and explanation. *Retake* draws a new question and option order.
52. Questions held back for a form (`"form": "A"`) never appear in quizzes, the diagnostic or chapter mastery; the quiz screen says the exam is multiple choice.

## Navigation and journeys (browser checks)

Run against a local single-user build (`npm run build`, then serve `_site/` with `js/firebase-config.js` set to `null`) at 1280×800, 820×1180 and 390×844:

| # | Check | Expected |
|---|---|---|
| N1 | Every sidebar link (desktop, tablet) and every bottom tab + group tab (phone) | Right page, one `h1`, the link marked current, page starts at the top, no console errors |
| N2 | Header room switcher and Account | Rooms and Account open, marked current |
| N3 | `#learn/7`, Next chapter, Back, Forward, Refresh | The address follows the chapter; Back/Forward/Refresh keep it |
| N4 | `#cards/hot` and the deck picker; `#resources/focus` | Deck and tab survive a refresh |
| N5 | `#cheats`, `#profile` | Open Resources → Cheat sheet, and Account |
| N6 | New room | Welcome page with contents; Set up my plan (Escape closes it), or Use the standard plan |
| N7 | Returning | Today in the last room; pick up the last chapter or a part-played track; path summary folds and unfolds, and stays as left |
| N8 | Session filter Reviews only; timer menu; Focus mode; Start in Focus mode | Only reviews; presets work; menus hide and come back |
| N9 | Start a practice exam, go to Today | Banner with the exam's running clock; Back to the exam returns to it |
| N10 | Quiz in one room, switch rooms, open Quiz | A fresh quiz set-up, no error; library filters reset |
| N11 | Keyboard | First Tab reaches Skip to content and it focuses the page heading without changing page; flashcards: Space/Enter flip, Space on a button presses the button |
| N12 | Phone | One-row header; group tabs stick under it; bottom tabs fixed; no sideways scrolling |
