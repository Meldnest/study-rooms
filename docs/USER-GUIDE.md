# User guide

**Signing in.** Open the link from your invitation and choose *Sign in with Google* with the invited address. (If the site runs in single-user mode there's no sign-in.)

## Finding your way

The **header** is the same on every page. On the left, the room you are in: select it to see **Rooms**, every room with your progress in each. On the right, the **timer** (time left, or the session length) and **Account**.

Inside a room, the **sidebar** (bottom tabs on a phone) lists what you can do there:

| Group | Pages |
| --- | --- |
| Start here | **Today** (what to do now) and **Progress** (how you're doing, and your study plan) |
| Study | **Learn** (chapters), **Listen** (audio and read aloud), **Resources** (cheat sheet, exam focus, library) |
| Practice | **Flashcards**, **Quiz**, **Practice exams** (each room uses its own name, for example *Mock exam* in CKA), **Review** |
| Manage (admins) | **Room Studio** (create, import, edit and publish rooms) and **Members** (invite people, change roles) |

On a phone the four bottom tabs are Today, Study, Practice and Progress; Study and Practice open the page you last used there, with tabs at the top for the others.

Every page starts with where you are (the small line above the title) and what the page is for. Addresses keep your place: `#learn/7` is chapter 7, `#cards/hot` the emphasised-topics deck, `#resources/cheats` the cheat sheet, so refresh, Back and bookmarks work.

Your progress, plan and timer are separate per room. Rooms marked *AI-generated, not yet reviewed* are new; treat their facts with care until an admin reviews them.

## Studying

**A new room.** The welcome page shows what's inside. **Set up my plan** asks four things: your level (New, Experienced, Expert), what you want (pass the exam, learn fundamentals A–Z, practise labs, review weak topics; pick any), your usual session length (15/25/45/90 min) and how you like to study. **Use the standard plan** skips the questions. Change your answers any time with **Change plan settings** on Progress.

**Today.** At the top, **Your path** (if you have one): the time left to each exam and your next step, which you can tick; **Show every step and course** opens the whole path and course status, and stays open until you close it. Then your next step in this room: press **Start**, or **Start in Focus mode**. Underneath, links pick up where you left off (the chapter you last opened, a track you stopped part-way through). *Today's session* fills your chosen length from your plan; choose **Everything**, **Practice only** or **Reviews only** to change what it includes.

**Progress.** Readiness overall and by exam domain (biggest domains first), your practice exam results, streak and study time, your study plan with every step in order, and the chapter map with mastery.

**Focus mode and the timer.** Select the timer in the header: presets 15/25/45/90 min, a custom length, **Pomodoro** (25-minute focus blocks with 5-minute breaks, 15 after every fourth; **Skip** jumps to the next phase), and **Focus mode**, which hides the menus and shows your current task and the timer. The timer keeps running if you reload, chimes at the end and counts focus time toward your progress; while it runs, the time left shows in the browser tab.

**Learn.** One chapter at a time with key points, commands (Copy buttons), related audio and links. Tick the lab when you've done it, then **Mark chapter complete**; the next chapter is then the main button. Each chapter links to its own flashcards and quiz.

**Listen.** Rooms with recorded audio (CKA has 14 tracks: 8 lessons, 6 spoken flashcard drills). Use the player's play/pause and seek bar, **−15s / +30s**, speed (0.8× to 2×, remembered on this device, pitch kept natural), **Download**, and **Save offline**. Your place is saved; 90% listened counts as complete. Every room also has **Read aloud** for any chapter; it's on each Learn page too.

**Reading voice** (on Listen) sets how Read aloud sounds, on this device:
- **This device's voices** (free): the most natural installed voice is picked for you, and voices marked *natural* sound best. On a Mac, add Premium or Enhanced voices in System Settings → Accessibility → Spoken Content → System voice → Manage voices; Microsoft Edge has free "Natural" online voices.
- **Gemini studio voices**: Google's speech voices with your own Gemini API key (from Google AI Studio). Audio is kept on the device, so each chapter is generated once; the key stays in your browser.
- **Speed** from 0.8× to 2×, **natural pauses** between sentences and sections, and **Preview** to check you can follow at that speed. Tech terms are said the way people say them (kubectl as "kube control", etcd as "et-see-dee").

**Resources.** Three tabs: **Cheat sheet** (the essentials to know cold, with Copy buttons), **Exam focus** (the exam's format, length and pass mark, where the marks are, and what each domain tests) and **Library** (courses, videos, books, docs, labs and audio transcripts; search and filter by type, domain, level and free-only; add your own links, for example your lab PDFs).

**Flashcards.** Space (or Enter on the card) flips; **1** still learning; **2** I know it; arrow keys move. Known cards come back after 1, 3 and 7 days.

**Quiz.** Diagnostic (20 mixed), all, emphasised topics, by domain or chapter, plus *Retry my missed*. Results link back to the chapter, its flashcards and your next plan step.

**Practice exams.** Each room's papers have their own clock that survives reloads. If you leave a timed paper, every other page shows a banner with its clock and **Back to the exam**. Hands-on papers: reveal the model solution, grade yourself, finish for a weighted score by domain. Timed multiple-choice exams (CAPA, CGOA): no feedback until you finish; flag questions, jump around with the question map, then see a score by domain with every question explained. Their questions are held back from the quizzes; *Retake* shuffles questions and options.

**Review.** Anything you complete returns after 1, 3 and 7 days. Choose **Open** to redo it, then **Remembered** or **Need again**.

## Your account

**Account** (header) has your sign-in and sync status (**Sync now**, **Sign out**), **Appearance** (match the device, light or dark), and the open room's progress: **Download progress**, **Copy progress as text**, **Import progress** and **Reset progress**. Admins also find Room Studio and Members there.

**Sync across devices.** Sign in on each device; progress in every room follows you within seconds, and work done offline merges when you reconnect. The dot on the Account button shows the sync state (green synced, amber syncing or offline, red error).

**Install as an app.** In Chrome/Edge use *Install app*; on iPhone, *Share → Add to Home Screen*.
