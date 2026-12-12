/* Data adapter for the live build. Two files, both relative to the page, both written by
   the scheduled GitHub Actions job in the private Tweet_xt repo:
     data/latest.enc.json  the encrypted records (what the dashboard shows)
     data/check.enc.json   a tiny encrypted marker, so the page can verify a passphrase
                           before any records exist
   There is no backend, no job polling and no /api/* path anywhere in the site, and
   nothing here reads or stores a credential. */

const LATEST = "data/latest.enc.json";
const CHECK = "data/check.enc.json";

async function read(path) {
  const response = await fetch(`${path}?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`${path} could not be read (HTTP ${response.status})`);
  }
  return response.json();
}

/** The encrypted records. */
export function getLatest() {
  return read(LATEST);
}

/** The passphrase check blob: same format, a fixed marker inside. */
export function getCheck() {
  return read(CHECK);
}

/** A value that changes when a different file is published, for "is there newer data?". */
export function stampOf(envelope) {
  if (!envelope || !envelope.ciphertext) return null;
  return `${envelope.encrypted_at || ""}|${String(envelope.ciphertext).length}`;
}
