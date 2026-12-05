# Dogeminer 2 — Self-Host

A complete, offline-capable mirror of Dogeminer 2 (game version **2.16.0**, per
`public/play/version.json`), mirrored from the official second address
**play.dogeminer3.com** (dogeminer2.com itself returns a Cloudflare bot
challenge — 403 `Cf-Mitigated: challenge` — to automated clients).
Reworked so it runs with **no dependency on either origin domain**, sign-in is
**optional**, and cloud saves are handled by a small self-hosted
username/password system instead of the original Google Drive sign-in.

> This is the developer's game (by rkn). This project is a personal self-host
> mirror; all game code/assets belong to their respective owners.

## Run locally (zero dependencies)

```bash
node server.js          # Node >= 18, built-ins only
# open http://localhost:8080        (landing)
# open http://localhost:8080/play/ (the game)
```

Do **not** open the files via `file://` — the game needs HTTP (fetch,
localStorage per-origin, module scripts).

## Structure

```
public/                 Static site root (= EdgeOne output directory)
  index.html            Landing (account section injected at the bottom)
  play/index.html       The game (account section below the game window)
  privacy/index.html
  assets/               Hashed JS/CSS/audio/font bundles (Vite output, preserved)
  play/img/...          Backgrounds incl. seasonal (easter/halloween/xmas/winter/titan/moon/jupiter)
  play/img/sprites/     Sprite atlases (.webp + .webp.json) incl. xmas/easter/halloween
  manifest.json, icons, feed.xml (local stub), dm2-sync.js (account/cloud-save client)
server.js               Local server: static + API (same contract as EdgeOne functions)
api-core.js             Local auth core (scrypt passwords, sessions, file JSON DB)
node-functions/api/     EdgeOne Node Functions (onRequest handlers, ESM)
  auth/signup.js  auth/login.js  auth/logout.js  auth/me.js  save.js  patreon.js (stub)  _lib.js
edgeone.json            EdgeOne Pages config (outputDirectory: public)
tools/mirror.py, mirror2.py, offlineify.py   The mirroring / rewriting scripts used
mirror-log.json         Every URL tried, status and bytes
data/db.json            Local user DB (created at runtime; NOT in the zip)
```

## Deploy to EdgeOne yourself (not done for you)

1. Create an EdgeOne Pages project (direct-upload type) for this folder, or use
   the CLI: `npm i -g edgeone && edgeone login && edgeone pages deploy . -n dogeminer2-selfhost`
   (build output = `public`, functions are picked up from `node-functions/`).
2. **Storage on EdgeOne:** the functions store the whole user DB through the
   adapter in `node-functions/api/_lib.js`. By default it falls back to a
   `/tmp` file, which is **ephemeral** — fine for a smoke test, accounts/saves
   can vanish on cold start. For durable storage, EITHER:
   (a) **EdgeOne KV (recommended):** in the console create a KV namespace, then
       in the project go to KV Storage > Bind Namespace and set the variable
       name to exactly `dm2_kv`. No env vars needed — `_lib.js` detects the
       binding and stores the DB under key `dm2_db`. OR
   (b) set env vars `DM2_KV_REST_URL` / `DM2_KV_REST_TOKEN` pointing at any
       REST KV store (GET/PUT of one JSON document at `$DM2_KV_REST_URL/dm2-db`).
3. No other secrets/OAuth are needed.

## Auth + cloud save — how it works

- API (identical locally and on EdgeOne):
  `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`,
  `GET /api/auth/me`, `GET /api/save`, `PUT /api/save` (body `{keys, updatedAt}`).
- Passwords: `crypto.scrypt` with per-user random salt. Session: random token
  in an `httpOnly` cookie (`dm2sess`, 30 days).
- **Playing never requires sign-in.** The account section is injected *below*
  the game window on `/play/` (scroll down) and at the bottom of the landing.
- **Save keys found in the game bundles** (`assets/play-*.js`, `assets/main-*.js`,
  `assets/download-save-*.js`):
  - `dogeminer2020` — current full-game save (LZString-compressed JSON string)
  - `dogeminer2017` — legacy key (read as fallback)
  - `dogeminer_demo2020`, `dogeminer_demo_full2020` — demo slots
  - `dm2SteamSaveSlot` — slot selector (Steam builds)
  - (Original cloud files were Google Drive appData: `dogeminer_save.dat`,
    `dogeminer_settings.dat` — replaced by this system.)
  `public/dm2-sync.js` syncs those keys verbatim.
- **Conflict rule:** after sign-in, if a local save and a *different* cloud save
  both exist, the UI shows two explicit choices — *Keep my current (local)
  save — overwrite cloud* / *Keep the cloud save — overwrite local & reload*.
  Nothing is ever auto-overwritten. Only-cloud → offer load; only-local → offer upload.

## Offline-ification — what was changed

- All `https://play.dogeminer3.com/...` asset/page/icon/canonical URLs in the
  HTML → local root-relative paths. `/discord` (a redirect on their domain) →
  the real invite `https://discord.gg/dogeminer` found in the game bundle.
- Google sign-in `<meta>` tags removed.
- Both HTML entry points now force the game's own built-in **"unblocked host"
  mode** (`window.dogeIsUnblocked = true` for any host): the game's own code
  then skips Google Analytics, AdSense/ad breaks, Funding Choices and Google
  sign-in entirely. The game also disables its Google Drive cloud saves itself
  on non-official hosts.
- Landing blog feed `https://blog.dogeminer2.com/feed.xml` → local `/feed.xml`
  (empty RSS stub; the game/landing treats a missing feed as "no news").
- Patreon chunk's fallback backend `https://dogeminer2.com/api/patreon` →
  local `/api/patreon` stub (returns `{error:"patreon_unavailable_offline"}`;
  Patreon login/bonuses therefore don't work offline — everything else does).

### Remaining origin-domain references (all justified, none are game dependencies)

- `blog.dogeminer2.com` — outbound *links* to the dev blog, and a base-URL
  string in the bundle used only to build those links.
- `dogeminer2.com` (3 strings in the play bundle) — a console-logo message and
  two user-facing dialog texts telling players save-download only works on the
  original site; plus hostname-comparison strings (`dogeminer2.com`,
  `test.dogeminer2.com`) used for environment detection. No fetches.
- `dogeminer.se` — outbound link to Dogeminer 1 and its CTA page.
- Outbound community/store links left as-is: Steam, Patreon, Discord, Reddit,
  Twitter/X, YouTube.
- Google/Cloudflare script URLs still exist as *strings* inside the gated
  code paths described above; with unblocked mode forced they are never loaded.
  Cloudflare Web Analytics is additionally hard-skipped on localhost, but on a
  public EdgeOne domain it may load with the site's own beacon token — delete
  that `<script>` block in the HTML files if you want it gone.

## Mirror summary

- Source: `https://play.dogeminer3.com/` — pages `/`, `/play/`, `/privacy/`,
  `manifest.json`, `sitemap.xml`, `robots.txt`, all icons.
- 4 crawl/extraction passes (HTML/CSS refs → bundle string extraction →
  sprite-atlas `meta.image` targets → `new URL(...)` bundle assets).
  Log: 492 URLs tried, 131 returned 200 in the logged passes, plus targeted
  fetches (8 sprite `.webp` atlases, `safari-pinned-tab.svg`).
- **Final: 141 files, ~52 MB in `public/`.** Every asset referenced by the
  bundles via `new URL(...)` (all mp3/webm audio incl. xmas sprites, font)
  verified present; every local `src`/`href` in the 3 HTML pages and every
  CSS `url()` verified to resolve (one inert exception: a
  `<%= htmlWebpackPlugin... %>` placeholder inside an HTML comment on the landing).
- Genuine upstream 404s (documented, not mirror bugs): legacy `/snd/*.mp3|webm`
  filenames (the current build serves audio as hashed `/assets/*` files, which
  are all mirrored), `/play/updates.json` and `/updates.json` (the game
  fetches `updates.json` optionally and handles its absence), root
  `/version.json` (exists at `/play/version.json`).

## Verified tests (local server, curl)

- 200 for `/`, `/play/`, `/privacy/`, main JS/CSS, a background jpg, a sprite
  webp, mp3 + webm audio, woff2 font, manifest, dm2-sync.js, feed.xml.
- Auth flow: signup → `me` → save PUT → logout (save GET then 401) →
  wrong-password login 401 → login → save GET returned the identical data.
- Signed-out save GET → 401. Patreon stub responds.
- Account section present in `/play/` at line ~1295, game container at ~1148
  (i.e. below the game, scroll to see it).

## Known limitations

- Not deployed to EdgeOne (per your instruction) — config and functions are
  ready; the storage caveat above applies.
- Browser-level play-testing (actually clicking through gameplay in a real
  browser) was not done here — verification was HTTP-level plus bundle/ref
  analysis. First load in a browser is the final check.
- Patreon bonuses/login and the original Google Drive cloud saves do not work
  in the self-host (by design — replaced by the local account system).
- Anything that exists *only* on dogeminer2.com and differs from the
  play.dogeminer3.com build could not be compared — that domain bot-challenges
  automated access. The mirrored build reports version 2.16.0.
- Seasonal content found in the bundles (xmas/easter/halloween backgrounds and
  sprite atlases, winter/moon/jupiter/titan backgrounds) is included; events
  are triggered by the game's own date logic.

## Deploy the origin on Render (for the EdgeOne proxy setup)

1. Push this folder to a GitHub repo (private is fine).
2. In Render: **New + → Blueprint**, select the repo — `render.yaml` in this
   folder configures everything (free web service, `node server.js`).
   (Or: New Web Service → connect the repo → it reads the start command from
   package.json automatically.)
3. When it's live you'll get a URL like `https://dogeminer2.onrender.com`.
   Test it directly first — the game should load and play.
4. On the EdgeOne proxy project, set the environment variable
   `ORIGIN_URL` to that Render URL (no trailing slash) and redeploy.
   At school, use the EdgeOne URL.

Notes: Render's free tier sleeps after ~15 min idle (first visit takes ~a
minute to wake), and its filesystem is ephemeral — accounts/cloud saves
stored on the origin reset when the service restarts. The game still plays
fine signed-out, and progress also lives in the browser's local storage.
