/* Static data adapter. There is no backend in this build, so there is no request
   helper, no job polling and no /api/* path anywhere in the site: the only source
   of data is the two JSON fixtures that ship in ./fixtures/. */

/** Read one fixture, relative to the page, so the folder works from any sub-path. */
export async function getFixture(name) {
  const response = await fetch(`fixtures/${encodeURIComponent(name)}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`fixtures/${name} could not be read (HTTP ${response.status})`);
  }
  return response.json();
}
