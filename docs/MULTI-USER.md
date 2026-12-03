# Multi-user, invite-only set-up (Firebase, free tier)

Without this, the app runs for **one person**, with rooms and progress in that browser. With it:

- Only people an admin has **invited** (by email) can sign in, with Google.
- **Admins** create, edit, publish and delete team rooms, and manage members. **Members** study.
- Each person's **progress is private** (not even admins can read it) and syncs across their devices.
- Team rooms are stored in Firestore; built-in rooms ship with the site.

Everything fits Firebase's free **Spark** plan for a team of this size.

## Data layout

| Firestore path | Contents | Who can read / write (`firestore.rules`) |
|---|---|---|
| `members/{email}` | `{ role: "admin" \| "member", invitedBy, invitedAt }` | Each person can read their own entry; admins read all and write (no self-demotion or self-removal) |
| `users/{uid}/progress/{roomId}` | `{ state: "<progress JSON>", updatedAt, device, email }` | Only that user |
| `rooms/{roomId}` | `{ pack: "<room JSON>", title, published, updatedAt, updatedBy }` | Members read published rooms; admins read all and write |

The app signs in with Google, then looks up `members/<email>`. No entry means "You're not on the invite list yet" and an immediate sign-out; the rules also refuse every read, so the check can't be bypassed from the browser.

## Set-up (about 15 minutes, once)

1. **Project.** https://console.firebase.google.com → *Add project* → `study-rooms` → Analytics off → *Create*.
2. **Google sign-in.** *Build → Authentication → Get started → Sign-in method → Google → Enable → Save*.
3. **Your site's address.** *Authentication → Settings → Authorized domains → Add domain*: `<org>.github.io` (e.g. the Meldnest org's Pages domain). `localhost` is there already.
4. **Database.** *Build → Firestore Database → Create database → Production mode* → region near your users (e.g. `europe-west1`) → *Enable*.
5. **Rules.** *Firestore → Rules* → paste `firestore.rules` → *Publish*. (Or `npm run deploy:rules` after `npx firebase-tools login` and `npx firebase-tools use --add`.)
6. **First admin (you).** *Firestore → Data → Start collection* `members` → Document ID: your Google address **in lower case** → field `role` (string) = `admin` → *Save*. The console bypasses the rules, which is how the first admin is created; after this, invite everyone from the app.
7. **Web app settings.** *Project settings → General → Your apps → Web (`</>`)* → register `Study Rooms` (no Hosting) → copy `firebaseConfig` into `js/firebase-config.js`:
   ```js
   export default { firebase: { apiKey: "AIza…", authDomain: "study-rooms-xxxx.firebaseapp.com", projectId: "study-rooms-xxxx", appId: "1:…:web:…" } };
   ```
   These identify the project and are safe in a public repo; access is enforced by the rules.
8. **Deploy.** Commit and push (`git commit -am "Turn on multi-user" && git push`). Bump `SHELL` in `sw.js` so installed copies refresh.

## Day to day

- **Invite:** *Members* → email + role → *Invite*, then send the invitation text shown on that page (there's no email service). They sign in with the Google account for that address.
- **Remove:** *Members* → *Remove* (they're refused on their next request; their progress stays until you delete `users/{uid}` in the console).
- **Make someone an admin:** change their role in *Members*.
- **Publish a room:** Room Studio → save as draft → check it → *Publish to team* (or *Save and publish*).

## Testing the rules

`npm install && npm run test:rules` runs `tests/rules.emulator.test.js` against Google's Firestore emulator (needs Java 11+). It checks that strangers see nothing, members see only their own progress and published rooms, and admins manage members and rooms but can't lock themselves out or read other people's progress.

## Existing single-user progress

Progress already in a browser (including from the earlier single-room CKA app) is kept: when that person signs in, it is merged with their cloud copy room by room (newest change per item wins; study time, streak days and practice results add up).
