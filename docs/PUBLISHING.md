# Publishing: how rooms and code reach people

One rule: **everything that is on the site is in Git, and Git `main` is what is live.** A pipeline sits between the two, so nothing broken gets deployed and every change can be undone.

## Three places a room can live

| Where | Who sees it | How fast | Review | Use it for |
|---|---|---|---|---|
| **This device** | Only you, in this browser | Instant | None | Drafts, experiments, a generated room you haven't read yet |
| **Team** (needs multi-user, see MULTI-USER.md) | Invited members once you publish it to the team | Instant | Admins only | Confidential or internal rooms, quick fixes for your group |
| **Site** (the Git repository) | Everyone who opens the site | About 1 minute after merge | Pull request plus automatic checks | Curated rooms you want versioned, public, and in the offline cache |

The repository `Meldnest/study-rooms` is **public**, so anything published to the site is public. Use Team for anything confidential.

A room usually moves left to right: generate it in Room Studio → save on this device → read it, fix it, mark it as reviewed → **Publish to site**.

## Publishing from the app (no Git knowledge needed)

1. **Room Studio → Publishing → Create a token with those settings.** This opens GitHub with a fine-grained token already filled in (name, 90-day expiry, *Contents: Read and write*, *Pull requests: Read and write*, *Actions: Read*). Choose **Only select repositories → study-rooms**, generate it, copy it.
2. Paste the token, click **Test connection**. The token stays in this browser tab (or on this device if you tick *Remember*) and is only ever sent to `api.github.com`.
3. Pick a mode:
   - **Pull request (recommended):** each publish opens a pull request on a `room/<id>-<time>` branch. The pipeline checks it; a green **passed** label appears under *Status*, and **Merge and deploy** makes it live.
   - **Direct:** commits straight to `main`; the pipeline still tests and validates before deploying, and a failing commit is never deployed.
4. Use **Publish to site** wherever a room can be saved (Generate, Import, Edit). For a room already on the site, **Edit a room** shows **Publish changes to site** and **Remove from site**.
5. Optional: attach MP3 files with *Add recorded audio*. They are committed under `rooms/<id>/audio/` in the same commit and added to the room's audio list.

Every publish is **one commit** containing the room JSON and its audio, made through GitHub's Git Data API, so a half-published room can't happen.

## Publishing by hand (Git)

```
rooms/<id>/room.json     # must follow docs/ROOM-SPEC.md; the folder name must equal "id"
rooms/<id>/audio/*.mp3   # every file listed in "audio" must exist
```

Run `npm run check` locally to validate before pushing. You don't need to edit `rooms/index.json`: the build generates it.

## The pipeline (`.github/workflows/pipeline.yml`)

On every pull request and every push to `main`:

1. `npm test`: unit tests for the plan engine, merge, rooms registry and publisher.
2. `node scripts/build.mjs`: validates **every** room against the spec, checks that every listed audio file exists, generates `rooms/index.json`, copies the app into `_site/`, stamps the commit into the service-worker cache name, writes `version.json`, and writes `js/firebase-config.js` from repository variables.
3. On `main` only: uploads `_site/` and deploys it to GitHub Pages.

Pull requests run steps 1–2 only, so a broken room shows a red check and can't be merged by mistake.

**Updates reach people automatically.** Because each deploy changes the service-worker file, open copies of the app notice the new version (on start, when the tab regains focus, and every 30 minutes) and show *"Study Rooms was updated. Reload"*. Progress is saved before reloading.

## One-time setup

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. (Multi-user only) **Settings → Secrets and variables → Actions → Variables**: add `FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_AUTH_DOMAIN` (optional, defaults to `<project>.firebaseapp.com`) and `FIREBASE_APP_ID`. These are public client identifiers, not secrets; access is enforced by `firestore.rules`. Leave them unset for single-user, device-only mode.
3. (Recommended) **Settings → Branches → add a rule for `main`**: require the *build* check to pass before merging.

## Rolling back

- A bad room: **Edit a room → Remove from site**, or revert the pull request on GitHub (*Revert* button).
- A bad release: on GitHub, open the previous successful run of *Pipeline* under **Actions** and click **Re-run all jobs**, or `git revert <sha> && git push`.
- `version.json` on the live site shows the commit that is deployed.

## Tokens and safety

- Fine-grained, one repository, 90-day expiry, the minimum three permissions. Revoke at https://github.com/settings/personal-access-tokens.
- The token never goes to Firebase, to an LLM provider or into the repository. *Forget token* removes it from the browser.
- Room Studio checks a room against the spec before it offers to publish it, and the pipeline checks it again on GitHub.
- Generated rooms are labelled *not yet reviewed* in the pull request until someone marks them as reviewed.
