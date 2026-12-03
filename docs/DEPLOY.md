# Deploy

The app is static: any free static host works. Built-in room audio is 26 MB, well inside every free tier. Team rooms and progress live in Firebase (docs/MULTI-USER.md).

## A. GitHub Pages in the Meldnest organisation (recommended, free, HTTPS)

Prerequisites: `git`, the GitHub CLI `gh` (https://cli.github.com), `gh auth login` done once, and permission to create repositories in the organisation (org owner, or *Settings → Member privileges → Repository creation* allowed). On a free organisation plan, GitHub Pages needs a **public** repository.

### One command

```bash
unzip study-rooms.zip && cd study-rooms
./deploy.sh <meldnest-org-name>          # optional 2nd argument: repo name (default study-rooms)
```

`deploy.sh` creates the **public** repo `<org>/study-rooms`, pushes `main`, turns on Pages with the GitHub Actions source and starts the workflow. Your site will be at:

```
https://<org>.github.io/study-rooms/
```

Then turn on multi-user sign-in and sync: follow `docs/MULTI-USER.md` (add `<org>.github.io` as an authorised domain in Firebase).

### The same steps by hand

```bash
cd study-rooms
git init && git checkout -B main
git add -A && git commit -m "CKA Study Room v2"
gh repo create <org>/study-rooms --public --source=. --remote=origin --push
gh api -X POST repos/<org>/study-rooms/pages -f build_type=workflow
gh run watch            # wait for "Deploy to GitHub Pages"
```

Or in the browser: create the repo at https://github.com/organizations/<org>/repositories/new, push, then **Settings → Pages → Build and deployment → Source: GitHub Actions**, then push to `main`.

The workflow (`.github/workflows/pipeline.yml`) runs `npm test`, builds and validates the site with `scripts/build.mjs` into `_site/`, and deploys it with `actions/deploy-pages@v4`. Pull requests are checked but not deployed; every push to `main` redeploys. See [PUBLISHING.md](PUBLISHING.md) for publishing rooms from the app, Firebase repository variables and rollback.

> Using the legacy `gh-pages` branch instead: `git subtree push --prefix . origin gh-pages` is not needed here; keep the Actions source. If you must use a branch, set **Source: Deploy from a branch → main / (root)**. The `.nojekyll` file is already present.

## B. Netlify (alternative)

```bash
cd study-rooms
npx netlify-cli login
npx netlify-cli deploy --prod --dir=.       # first run asks to create/link a site
```

`netlify.toml` publishes the root with no build, sets `sw.js` to `no-cache` and caches audio for a week. Or drag the folder onto https://app.netlify.com/drop.

## C. Run locally

```bash
npm start        # npx serve on http://localhost:5173 (supports audio seeking)
npm test         # unit tests, Node 18+
```

Open over `http://`/`https://`, not `file://` (ES modules and `fetch` need a server). `python3 -m http.server` works but cannot seek audio (no Range support).

## Service worker registration (already in `js/main.js`)

```js
try {
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol))
    navigator.serviceWorker.register("./sw.js").catch(() => {});
} catch (e) {}
```

After a content update, bump `SHELL` in `sw.js` (e.g. `cka-shell-v2`) so returning visitors get the new files.
