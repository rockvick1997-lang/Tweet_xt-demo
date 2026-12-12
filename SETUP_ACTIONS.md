# Turn the live demo into real data

The site at <https://rockvick1997-lang.github.io/Tweet_xt-demo/> ships no sample records and no
plaintext data. It shows a login page. A scheduled GitHub Actions job in the private `Tweet_xt`
repository scrapes X, encrypts the result with your passphrase, and commits only the ciphertext
here. The page decrypts it in your browser.

The order below matters: the passphrase check comes first, because it is what opens the dashboard so
you can read the setup steps inside it.

## 1. `X_DATA_PASSPHRASE`: the passphrase that encrypts everything

In the **private** `Tweet_xt` repository: **Settings → Secrets and variables → Actions → New
repository secret**. Name: `X_DATA_PASSPHRASE`. Value: a long passphrase, at least 12 characters;
a line of several random words is better and easier to type. You will type the same passphrase into
the site.

- It is the only thing that can decrypt what gets published.
- Anyone who has it can read your scraped data, and nobody can recover it if you lose it. Losing it
  costs one thing: set a new secret, re-run the passphrase check, and the next scrape re-encrypts.
- Do not reuse a password from anywhere else, and do not paste it into chat.

## 2. `DEMO_PUSH_TOKEN`: permission to write to the public repo

The job runs in the private repo but has to commit files to the public one.

1. GitHub → your avatar → **Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → Generate new token**.
2. **Repository access:** Only select repositories → `Tweet_xt-demo`.
3. **Permissions → Repository permissions → Contents: Read and write.** Nothing else.
4. **Expiration:** 90 days is sensible; you will make a new one when it lapses.
5. In the **private** `Tweet_xt` repo, add a secret named `DEMO_PUSH_TOKEN` with that value.

## 3. Publish the passphrase check, then unlock the site

**Actions → Publish passphrase check → Run workflow.** It takes under a minute and publishes
`data/check.enc.json`: a fixed marker encrypted with your passphrase, in the same format as the data.
It needs only the two secrets above.

Then open <https://rockvick1997-lang.github.io/Tweet_xt-demo/>, type the passphrase and press
**Unlock**. The dashboard opens with empty views, which is expected: no scrape has run yet.

## 4. `X_ACCOUNTS`: your X cookies

The dashboard does not take cookies, and it should not: `auth_token` plus `ct0` is full access to
the X account, and a public page is not a safe place to type them. Build the value yourself in a
text editor on your own machine. The Credentials tab in the dashboard shows the exact shape:

```json
[{"username": "your_handle", "cookies": "auth_token=...; ct0=..."}]
```

The cookies are the ones from a browser where you are signed in to x.com: DevTools → Application →
Cookies → `https://x.com` → copy the values of `auth_token` and `ct0`. Keep the `name=value;
name=value` form, separated by `; `. Save the file somewhere private.

More than one account is fine, and more is better for rate limits: add another object to the list.

Back in the **private** `Tweet_xt` repo: **Settings → Secrets and variables → Actions → New
repository secret**. Name it `X_ACCOUNTS` and paste the value.

Treat those two cookies as your password. Anyone holding them is signed in as you, and signing out
of x.com invalidates them. They belong in the repository secret and nowhere else: not in the demo
page, not in chat, not in a file in either repository.

## 5. Check what gets scraped (optional)

`scrape_config.json` in the private repo decides it:

```json
{
  "mode": "search",
  "query": "AI lang:en -filter:replies",
  "users": [],
  "product": "Latest",
  "limit": 100,
  "since_days": 3
}
```

- `mode` is `search` (uses `query`) or `tweets` (uses `users`, a list of handles).
- `limit` caps how many records get published.
- `since_days` limits a search to the last N days.

Edit it on GitHub and commit, or change it locally and push.

## 6. Run the scrape

**Actions → Scrape to demo site → Run workflow → Run workflow.** Leave the two inputs blank to use
`scrape_config.json`. The run takes a couple of minutes.

## 7. Reload and unlock

Reload the site and unlock it again. Results and Analytics now have records, and the Data view shows
when they landed. After that the job runs on its own every six hours.

## If the first run fails

- **`X_DATA_PASSPHRASE` missing or too short:** the encrypt step stops before publishing anything.
- **`X_ACCOUNTS` missing or unreadable:** the step names the problem without printing the value.
  Re-paste the JSON; it must be valid JSON with `username` and `cookies`.
- **The scrape returns nothing, or logs 401/403:** X often refuses datacenter IPs, and GitHub's
  runners are datacenter IPs. That is the main risk here. Try later, add a second account, or run
  the same command from your own machine:
  `python xscrape.py search "..." --limit 100 --out out/records.jsonl`.
- **`twscrape` import or API error:** the runner installs the newest `twscrape` matching
  `requirements.txt`. Pin the version you use locally (`pip show twscrape`) into `requirements.txt`.
- **Scheduled runs stop after two months:** GitHub disables a schedule on a repository with no
  activity for 60 days. Any commit re-enables it; the manual run always works.
- **You changed the passphrase:** run **Publish passphrase check** again so the site can verify the
  new one, then let the next scrape publish re-encrypted data.

## What this design protects, and what it does not

Protected:

- The scraped records. AES-256-GCM with a key derived from your passphrase by PBKDF2-HMAC-SHA256
  (600,000 iterations, random salt and nonce per file). The ciphertext is public; without the
  passphrase it is not readable, and a wrong passphrase is rejected by the GCM tag, not guessed at.
- The X cookies. They exist only in the repository secret, are used on the runner, and are never
  written into the repository, the published site or any log.
- The passphrase. It is never sent to a server. The page derives the key locally with WebCrypto and
  keeps only the decrypted records, in this tab's sessionStorage, until you lock.

Not protected:

- The fact that a run happened, and roughly when. The commit history of the public repo is public,
  so the timing of each published file is visible even though its contents are not.
- Anyone you give the passphrase to.
- A compromised device: if malware can read your browser, it can read the decrypted page while it is
  unlocked.
- The page shell itself. HTML, CSS, JavaScript and the login screen are public and auditable by
  anyone. That is the point of encrypting the data instead of hiding the page.
