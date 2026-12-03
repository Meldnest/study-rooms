# Adding a study room

Three ways, all producing the same kind of [room pack](ROOM-SPEC.md). Pick by who maintains the room.

| Way | Best for | Where it's stored | Who sees it |
|---|---|---|---|
| **A. Generate with AI** in Room Studio | A new subject in minutes, using your own LLM account | Team (Firestore) or this device | Draft: admins · Published: all members |
| **B. Import JSON** in Room Studio | Packs written in any chatbot, or shared by a colleague | Team or this device | Same as A |
| **C. Built-in room in the repo** | Curated rooms you version, review in pull requests, and ship with audio | `rooms/<id>/` in Git | Everyone who can sign in |

Admins create rooms. In single-user mode (no Firebase) you are the admin of your own device.

## A. Generate with your own AI provider

Room Studio → **Generate with AI**.

1. **Connect a provider.** The call goes straight from your browser to the provider and is billed to your account; the key never reaches the site or other members.

   | Provider | How you sign in | Notes |
   |---|---|---|
   | Anthropic (Claude) | API key from console.anthropic.com | Uses Anthropic's browser access header |
   | OpenAI | API key from platform.openai.com | JSON mode used where supported |
   | Google Gemini | API key from aistudio.google.com | JSON response mode |
   | **OpenRouter** | **"Sign in with OpenRouter"** (no key copying, OAuth PKCE) or a key | Hundreds of models from many vendors through one account |
   | OpenAI-compatible | Base URL + key (Azure OpenAI-compatible endpoints, Groq, Mistral, Together, local Ollama/LM Studio) | Local servers must allow the site's origin (CORS) |

   *Load models* lists the models your account can use; pick a strong, recent one. Tick *Remember on this device* only on your own computer; otherwise the key lasts until the tab closes. *Forget keys* clears them.
2. **Describe the room.** Exam name, awarding body, learners, number of chapters, cards and questions per chapter, practice papers, hands-on or not. **Paste the official syllabus/blueprint**: it is the biggest single quality boost.
3. **Generate.** The generator works in validated steps so it fits any model's output limit:
   outline (domains, weights, chapters) → each chapter (key points, examples, flashcards, questions; 3 in parallel) → practice papers → cheat sheets and resources.
   Every reply is parsed and checked; if a reply is malformed (bad JSON, wrong answer index, unknown domain) the model is told exactly what was wrong and retries (up to 3 times). A 10-chapter room is roughly 12–15 requests.
4. **Check and save.** The result shows counts, errors (must be fixed) and warnings, plus a preview. Save as a **team draft** (admins only), **publish** to members, keep it **on this device**, or **download** the JSON.
5. **Review.** Generated rooms carry an "AI-generated, not yet reviewed" badge. Check facts, answers and links against official sources, fix anything in **Edit a room**, then click **Mark as reviewed**.

**No API account?** *Copy a prompt for any chatbot* puts the full specification and your brief on the clipboard. Paste it into ChatGPT, Claude, Gemini or any other chatbot, then paste its JSON reply into **Import JSON**. For big rooms, ask for fewer chapters per reply.

## B. Import JSON

Room Studio → **Import JSON**: paste or choose a `.room.json` file → **Check** → save. The same validator runs; nothing invalid can be saved.

## C. Built-in room in the repository

```
rooms/
  index.json                 ← list of built-in rooms
  room.schema.json
  cka/room.json, cka/audio/*.mp3
  togaf-10/room.json         ← your new room
```

1. Create or download the pack (A or B, then *Download JSON*), save it as `rooms/<id>/room.json`.
2. Optional audio: put MP3s in `rooms/<id>/audio/` and list them in `"audio"` with `file` paths relative to the room folder.
3. Add the room to `rooms/index.json`:
   ```json
   { "id": "togaf-10", "path": "rooms/togaf-10/", "title": "TOGAF 10 Study Room", "subtitle": "Foundation", "exam": "TOGAF F", "color": "#7a2e8e" }
   ```
4. Validate before committing: `npm test` checks the CKA room; to check yours, run
   `node -e 'import("./js/roomspec.js").then(m=>console.log(m.validateRoom(JSON.parse(require("fs").readFileSync("rooms/togaf-10/room.json")))))'`
5. Commit and push; the site redeploys. Bump `SHELL` in `sw.js` so installed copies refresh.

## Editing rooms safely

- Card and question **ids are progress keys**: keep them when editing; new items need new ids.
- Changing a room's `id` creates a different room (learners start over in it).
- Team rooms: **Edit a room** saves for everyone immediately; *Unpublish* hides a room from members without deleting progress.

## Publishing

From Room Studio you can publish any valid room to the site (Git, reviewed via pull request, public) or to your team (Firestore, private, instant). See [PUBLISHING.md](PUBLISHING.md).
