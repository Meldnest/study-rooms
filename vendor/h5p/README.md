# H5P player and content types (vendored)

Chapter activities (see [docs/ENGAGEMENT.md](../../docs/ENGAGEMENT.md)) are played with [H5P](https://h5p.org). These files are
hosted with the site so that activities work without any third-party requests and keep working offline once used.
Nothing here loads until a learner presses **Start** on an activity.

| Folder | What | Version | Licence |
| --- | --- | --- | --- |
| `player/` | [h5p-standalone](https://github.com/tunapanda/h5p-standalone) (`dist/` of the npm package) | 3.8.2 | MIT (`player/LICENSE`) |
| `player/frame.bundle.js`, `player/main.bundle.js` | also contain the H5P core JavaScript from [h5p-php-library](https://github.com/h5p/h5p-php-library) and jQuery 3.5.1 | as bundled by h5p-standalone 3.8.2 | H5P core: **GPL-3.0** (`player/LICENSE-H5P-CORE-GPL-3.0.txt`); jQuery: MIT |
| `player/fonts/` | Open Sans, Inter and H5P icon fonts | as bundled | SIL OFL 1.1 (see the licence files beside them) |
| `libraries/` | H5P content types and their dependencies | see `libraries/VERSIONS.txt` | MIT (each `library.json`); Font Awesome fonts SIL OFL 1.1 |
| `content-defaults.json` | default settings and English labels of each content type, read from its `semantics.json` | generated | as the libraries |
| `study-rooms.css` | small style changes loaded inside each activity's frame | ours | as this repository |

The content types used are Drag the Words (H5P.DragText 1.10), Fill in the Blanks (H5P.Blanks 1.14), Mark the Words
(H5P.MarkTheWords 1.11), Sort the Paragraphs (H5P.SortParagraphs 0.11) and Summary (H5P.Summary 1.10). The library
builds are the H5P Hub releases, copied from the `assets/h5p/libraries` folder of
[Lumi](https://github.com/Lumieducation/Lumi); the source of each is in the `h5p/h5p-<name>` repositories on GitHub.

**Licensing note.** The H5P core is GPL-3.0, so the player files are distributed under that licence, with their
source at the links above. The content types are MIT. Study Rooms talks to the player only through its public
options and xAPI events, inside a separate frame. If Study Rooms is ever distributed as closed-source software, get
advice on the GPL first; the activities' own format (docs/ENGAGEMENT.md) does not depend on H5P and could be played
by another engine.

## How it is wired

- `js/activities.js` turns an activity from the room into the parameters of its content type and an `h5p.json`.
- `js/h5p.js` loads `player/main.bundle.js`, serves those two files from a virtual path (`h5p-virtual/…`) through a
  small `fetch` hook, merges `content-defaults.json` underneath, and reports scores from H5P's xAPI "answered" and
  "completed" statements.
- The service worker caches these files the first time they are used.

## Updating

```sh
npm pack h5p-standalone@<version> && tar -xzf h5p-standalone-<version>.tgz   # gives package/dist
git clone --depth 1 --filter=blob:none --sparse https://github.com/Lumieducation/Lumi
(cd Lumi && git sparse-checkout set assets/h5p/libraries)
node scripts/vendor-h5p.mjs --libraries Lumi/assets/h5p/libraries --player package/dist
npm test   # checks every content type, its dependencies and default labels are present
```

To pin different content-type versions, edit `CONTENT_TYPES` in `scripts/vendor-h5p.mjs` and `ACTIVITY_TYPES` in
`js/activities.js` together.
