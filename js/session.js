/* The unlocked state, for this tab only.
   sessionStorage dies with the tab and is cleared by Lock. The passphrase and the derived
   key are never written here, or anywhere else: only the decrypted payload, which the
   page has to hold in memory to render anyway. */

const KEY = "tweet_xt.session";

export function save(payload) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), payload }));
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
    return parsed && parsed.payload && Array.isArray(parsed.payload.records) ? parsed.payload : null;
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
