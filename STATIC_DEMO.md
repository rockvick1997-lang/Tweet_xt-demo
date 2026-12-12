# Tweet_xt dashboard, published on GitHub Pages

A plain static site: `index.html`, one stylesheet, eight ES modules and an entry script, plus one
encrypted data file. No Flask, no Python, no server-side route, no build step, no npm, no CDN.

It exists because GitHub Pages can serve files but cannot run the Flask app. The Flask app, the
scraper, the watcher and the account pool live in the private `Tweet_xt` repository and are
untouched by this build.

## How data gets here

1. The **Publish passphrase check** workflow in the private `Tweet_xt` repo encrypts a fixed marker
   with the `X_DATA_PASSPHRASE` secret and publishes it as `data/check.enc.json`. That is what lets
   the site verify a passphrase and open the dashboard before any records exist, so the Credentials
   panel is reachable on a fresh install.
2. The **Scrape to demo site** workflow runs on a schedule (every six hours) and on demand. It
   builds an `accounts.db` from the `X_ACCOUNTS` secret, runs `xscrape.py` with the query in
   `scrape_config.json`, and turns the output into the record shape this dashboard reads.
3. It encrypts that JSON with the same `X_DATA_PASSPHRASE` secret: AES-256-GCM, key derived by
   PBKDF2-HMAC-SHA256 at 600,000 iterations with a fresh random salt and nonce per file.
4. It commits only the ciphertext to this repository as `data/latest.enc.json`, using a
   fine-grained token limited to this repo. The plaintext is deleted on the runner.
5. Pages redeploys, and the site serves the new ciphertext.

Setup steps: `SETUP_ACTIONS.md`.

## The login page

The shell of this site is public. The records are not.

- The page asks for the passphrase, derives the key with WebCrypto and decrypts
  `data/latest.enc.json` in the browser. Nothing about the passphrase is sent anywhere.
- A wrong passphrase fails the AES-GCM tag check and the page says so. There is no partial output
  and no hint beyond "that did not decrypt".
- The unlocked records live in this tab's `sessionStorage` until **Lock** or until the tab closes.
  The passphrase and the derived key are never written to storage, and nothing is written to
  `localStorage`.
- If the file is missing or still the empty placeholder, the login page says so and names the
  workflow that publishes it, instead of showing a broken dashboard.
- If only `data/check.enc.json` exists, the passphrase is verified against that marker and the
  dashboard opens with empty views, so Credentials can be used before the first scrape.

## What works

| Area | Behaviour |
| --- | --- |
| Login | Passphrase gate with a plain error on failure, and a Lock control in the top bar. |
| Results | Sortable, filterable, paginated table, column picker, row expansion with every field, media strip. |
| Downloads | JSONL, CSV and JSON, built in the browser from the loaded records. |
| Analytics | Every tab, computed from the loaded records: activity, engagement, entities, content, geo. |
| Data source | Last updated, record count, the query, a link to the Actions run that wrote the file, and how the pipeline works. |
| Credentials | Behind the login: formats a handle plus `auth_token` and `ct0` into the exact `X_ACCOUNTS` value, with a copy button and a link to the repo's secret settings. Stores nothing, sends nothing. |
| Assets | Every path is relative, so the site works from `https://<user>.github.io/<repo>/`. |

## What is intentionally unavailable

| View | Why |
| --- | --- |
| Scrape | Needs `app.py`'s job runner and a twscrape account pool. No form, no progress bar. |
| Accounts | Needs `accounts.db` on the machine running the app. No pool cards, no doctor report. |
| Watch | Needs the watcher thread plus SMTP settings. No Start, no check-now, no live log. |

Nothing in this build contacts x.com, sends mail, or reads a credential from the page. The only
network request it makes is for `data/latest.enc.json`; expanding a row may fetch that tweet's media
from x.com's CDN.

## What the encryption does and does not cover

Covered: the record contents, the X cookies, and the passphrase.

Not covered: the fact and timing of each run (the commit history here is public), anyone you give
the passphrase to, and a device that is already compromised while the page is unlocked. The page
shell is public and auditable by design.

## Run it locally

```bash
cd Tweet_xt-demo
python3 -m http.server 8000
# open http://127.0.0.1:8000/
```

Use HTTP, not `file://`: the browser refuses `fetch()` for local files. To see a populated
dashboard, put a real encrypted file at `data/latest.enc.json` (produced by
`scripts/encrypt_payload.py` in the private repo) and unlock it with the passphrase it was encrypted
with.

## Files

```
index.html                 the shell, the login gate, the Accounts and Watch notices
app.css                    the dashboard styles, plus the gate and credentials panel
app.js                     entry point: gate first, then navigation and hash routing
js/api.js                  reads data/latest.enc.json, relative to the page
js/crypto.js               PBKDF2 + AES-GCM decryption with WebCrypto
js/session.js              the unlocked payload, in sessionStorage only
js/gate.js                 the login screen: no-data, wrong-passphrase and unlock states
js/data.js                 the Data source view and the top-bar status
js/credentials.js          formats the X_ACCOUNTS value, stores nothing
js/state.js                the shared state object
js/dom.js                  esc(), element builders, formatters, dates, downloads
js/charts.js               bars, columns, heatmap, donut, stacked bar, SVG scatter
js/results.js              table, column picker, row expansion, JSONL/CSV/JSON
js/analytics.js            every metric and chart
data/latest.enc.json       the encrypted payload, or the empty placeholder
data/check.enc.json        the encrypted passphrase marker, or the empty placeholder
tests/escape_test.mjs      escaping check, plain Node, no dependencies
.nojekyll                  serve the files as they are on GitHub Pages
```
