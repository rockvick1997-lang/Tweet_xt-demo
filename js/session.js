/* The unlocked state, for this tab only.
   sessionStorage dies with the tab and is cleared by Lock. The passphrase and the derived
   key are never written here, or anywhere else: only the decrypted payload (which the page
   has to hold in memory to render anyway) and whether the shell was opened with the
   passphrase check rather than a real payload. */

const KEY = "tweet_xt.session";

export function save(payload, { shell = false } = {}) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), shell: !!shell, payload }));
    return true;
  } catch {
    return false;
  }
}

export function load() {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.payload || !Array.isArray(parsed.payload.records)) return null;
    return { payload: parsed.payload, shell: !!parsed.shell };
  } catch {
    return null;
  }
}

export function clear() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage disabled: nothing to clear */
  }
}
