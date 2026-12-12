/* Data adapter for the live build. The only source of data is ./data/latest.enc.json,
   the encrypted file the scheduled GitHub Actions job in the private Tweet_xt repo
   commits here. There is no backend, no job polling and no /api/* path anywhere in the
   site, and nothing here reads or stores a credential. */

const LATEST = "data/latest.enc.json";

/** Read data/latest.enc.json relative to the page, so the site works from any sub-path. */
export async function getEncrypted() {
  const response = await fetch(`${LATEST}?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`data/latest.enc.json could not be read (HTTP ${response.status})`);
  }
  return response.json();
}
