/* Scrape view in the static build. There is no form, no job and no polling: the view
   explains what the build is, and offers the one thing that does work here, switching
   between the two fixtures that were loaded at startup. */

import { $, fmtInt, setStatus } from "./dom.js";
import { state, setRecords } from "./state.js";
import { getFixture } from "./api.js";

const DATASETS = [
  { id: "tweets", name: "Sample tweets", fixture: "sample_tweets.json", kind: "tweet", button: "#load-demo" },
  { id: "profiles", name: "Sample profiles", fixture: "sample_profiles.json", kind: "user", button: "#load-demo-profiles" },
];

const loaded = new Map();

export async function init() {
  DATASETS.forEach((dataset) => {
    const btn = $(dataset.button);
    if (btn) btn.addEventListener("click", () => apply(dataset));
  });

  await Promise.all(DATASETS.map(async (dataset) => {
    try {
      const rows = await getFixture(dataset.fixture);
      loaded.set(dataset.id, Array.isArray(rows) ? rows : []);
    } catch (err) {
      loaded.set(dataset.id, []);
      console.error(`static demo: ${err.message}`);
    }
    const btn = $(dataset.button);
    const count = (loaded.get(dataset.id) || []).length;
    if (btn) btn.textContent = count ? `${dataset.name} (${fmtInt(count)})` : dataset.name;
  }));

  const first = DATASETS.find((dataset) => (loaded.get(dataset.id) || []).length);
  if (first) apply(first);
  else setStatus($("#demo-status"), "The sample fixtures did not load — check that fixtures/ sits next to index.html.", "err");
  renderJobStrip();
}

function apply(dataset) {
  const rows = loaded.get(dataset.id) || [];
  setRecords(rows, dataset.kind);
  DATASETS.forEach((other) => {
    const btn = $(other.button);
    if (!btn) return;
    const active = other.id === dataset.id;
    btn.className = active ? "btn" : "btn ghost";
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
  setStatus($("#demo-status"),
    `Showing ${fmtInt(rows.length)} ${dataset.kind === "user" ? "sample profiles" : "sample tweets"} — open Results or Analytics.`, "ok");
  renderJobStrip();
}

/** The top bar states what is loaded; nothing here can run, so it never claims a job. */
export function renderJobStrip() {
  const dot = $("#job-dot");
  if (dot) dot.className = "dot idle";
  const label = $("#job-label");
  if (!label) return;
  if (!state.records.length) {
    label.textContent = "Static demo · loading sample data…";
    return;
  }
  const what = state.kind === "user" ? "sample profiles" : "sample tweets";
  label.textContent = `Static demo · ${fmtInt(state.records.length)} ${what}`;
}
