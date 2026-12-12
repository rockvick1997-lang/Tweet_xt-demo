# Tweet_xt static demo

This folder is the Tweet_xt dashboard rebuilt as a plain static site: `index.html`,
one stylesheet, seven ES modules plus an entry script, two JSON fixtures and the escaping test. No Flask,
no Python, no server-side route, no build step and no npm. It is the same frontend as
the Flask app with the `/api/*` calls removed, so it can be published on a free
static host such as GitHub Pages.

The Flask app, the scraper, the watcher and the account pool in the repo are
untouched by this build. This folder is an addition, not a replacement.

## Run it locally

```bash
cd site
python3 -m http.server 8000
# open http://127.0.0.1:8000/
```

Open it over HTTP, not with `file://`. The browser refuses `fetch()` for local files,
so the two fixtures would not load and Results would stay empty.

## What works

| Area | Behaviour |
| --- | --- |
| Results | Sortable, filterable, paginated table, column picker, row expansion with every field, media strip. 300 sample tweets or 120 sample profiles. |
| Downloads | JSONL, CSV and JSON, built in the browser from the loaded records. No server call. |
| Analytics | Every tab, computed from the loaded records: activity (per day, weekday by hour), engagement, entities, content, geo for tweets; audience, verification and account age for profiles. |
| Navigation | Sidebar, hash routing (`#/results`, `#/analytics`), keyboard support, mobile layout. |
| Data | Both fixtures are fetched once when the page opens and the tweets are shown immediately. The two buttons on the Scrape view switch between the fixtures. |
| Assets | Every path is relative (`app.css`, `app.js`, `js/*.js`, `fixtures/*.json`), so the site works from `https://<user>.github.io/<repo>/` as well as from a domain root. |

## What is intentionally unavailable

There is no backend, so three views cannot do their job. They render a notice saying
so instead of controls that look live:

| View | Why |
| --- | --- |
| Scrape | Needs `app.py`'s job runner and a twscrape account pool. No form, no progress bar, no job states. |
| Accounts | Needs `accounts.db` on the machine running the app. No pool cards, no doctor report, nothing that could touch a cookie. |
| Watch | Needs the watcher thread inside the Flask process plus SMTP settings. No Start, Check now, test email or live log. |

Nothing in this build contacts x.com, sends mail, or reads a credential. The top bar
says `Static demo` and never shows a job state.

## Publish it free on GitHub Pages

GitHub Pages on a private repository needs a paid plan, so the demo needs its own
public repository. Keep `Tweet_xt` private and publish this folder separately.

1. Create a public repository, for example `Tweet_xt-demo`. No template, no README,
   no license, no `.gitignore`, so the files land at the root.
2. Upload the contents of this folder (not the folder itself) to the root of `main`:
   `index.html`, `app.css`, `app.js`, `js/`, `fixtures/`, `tests/`, `.nojekyll`.
3. Repository Settings, then Pages. Source: **Deploy from a branch**, branch `main`,
   folder `/ (root)`. Save.
4. The site appears at `https://<user>.github.io/Tweet_xt-demo/` within a minute or
   two. The first deploy sometimes takes longer.

If you would rather keep everything in one place, the same folder also works as a
`docs/` directory: copy it to `docs/` in the public repo and set Pages to
`main` / `/docs`. `.nojekyll` is included so Pages serves the files as they are
instead of running them through Jekyll.

What gets published: the dashboard, its CSS and JS, the two synthetic fixtures and the
escaping test. No credentials, no `accounts.db`, no `.env`, no `watch.json`, no
cookies. The fixtures are generated sample data, not scraped posts.

## Notes

- **Sample media.** Expanded tweet rows show media placeholders hosted on
  `picsum.photos`, which is what the fixture URLs point at. Those thumbnails need a
  network connection; nothing else on the page does. Everything is local apart from
  them: no CDN, no fonts, no analytics.
- **The data is fixed.** The fixtures ship with the page, so the numbers are the same
  for every visitor. There is no way to load your own records here; that is what the
  Flask app is for.
- **Charts** are hand-rolled SVG in `js/charts.js`, unchanged from the Flask build.

## Verification (12 Dec 2026)

Served with `python3 -m http.server` from a parent folder, so the page loaded at
`/Tweet_xt-pages/` the way a GitHub Pages project site is served, in Chrome 157.

- Zero console errors, zero exceptions, zero failed requests, zero HTTP 4xx/5xx while
  loading and driving every view.
- 11 requests total, all same-origin: 1 stylesheet, 8 scripts, 2 fixtures. No external
  requests until a row is expanded, which fetches the picsum placeholder for its media.
- Fixtures load on startup: 300 sample tweets, then 120 sample profiles after the
  switch. Nav badge and top bar follow the loaded set.
- Results: 25 rows per page over 12 pages, sorting, filtering (`climate` narrows the
  set and clears back), column picker hides and restores a column, row expansion shows
  every field, downloads produced 69 KB JSONL, 38 KB CSV and 87 KB JSON.
- Analytics: all five tweet tabs and all three profile tabs render with no empty
  charts. Weekday by hour heatmap draws 168 cells.
- Accounts and Watch: notice only, zero buttons, zero inputs.
- Mobile 390x844: no horizontal page overflow on Scrape, Results or Analytics.
- `node tests/escape_test.mjs` passes all 6 checks, and a record whose text is
  `<img src=x onerror=alert(1)>` renders as literal text in the table: 0 `img`
  elements, 0 `[onerror]` elements in the document.

## Files

```
index.html                 the shell, with the Accounts and Watch notices inline
app.css                    unchanged from the Flask build
app.js                     entry point, hash routing, loads the fixtures at boot
js/api.js                  static adapter: reads fixtures/, no /api/* anywhere
js/scrape.js               the static notice plus the sample-data switcher
js/state.js                the shared state object
js/dom.js                  esc(), element builders, formatters, dates, downloads
js/charts.js               bars, columns, heatmap, donut, stacked bar, SVG scatter
js/results.js              table, column picker, row expansion, JSONL/CSV/JSON
js/analytics.js            every metric and chart
fixtures/sample_tweets.json   300 synthetic tweet records
fixtures/sample_profiles.json 120 synthetic profile records
tests/escape_test.mjs      escaping check, plain Node, no dependencies
.nojekyll                  serve the files as they are on GitHub Pages
```
