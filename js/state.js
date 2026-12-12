/* One state object for the whole dashboard, plus a tiny subscription bus.
   Render functions read from here; nothing writes to the DOM outside a render. */

export const VIEWS = ["data", "results", "analytics", "credentials", "accounts", "watch"];

export const state = {
  view: "data",
  kind: "tweet",          // tweet | user | geo
  records: [],
  results: {
    query: "",
    page: 1,
    per: 25,
    sortKey: "date",
    sortDir: "desc",
    expanded: new Set(),
    hiddenCols: new Set(),
  },
  analytics: { tab: "activity" },
};

const subscribers = new Set();

export function subscribe(fn) {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
}

export function notify(scope = "all") {
  for (const fn of subscribers) {
    try {
      fn(scope);
    } catch (err) {
      console.error("render failed", err);
    }
  }
}

export function setView(view, { silent = false } = {}) {
  if (!VIEWS.includes(view) || view === state.view) return;
  state.view = view;
  if (!silent) notify("view");
}

export function detectKind(rows) {
  const first = (rows || []).find((r) => r && typeof r === "object");
  if (!first) return "tweet";
  if ("followers" in first || "following" in first) return "user";
  if ("place_full_name" in first || "latitude" in first) return "geo";
  return "tweet";
}

export function setRecords(rows, kind = null) {
  state.records = Array.isArray(rows) ? rows.slice() : [];
  state.kind = kind || detectKind(state.records);
  state.results.page = 1;
  state.results.query = "";
  state.results.expanded = new Set();
  state.results.sortKey = state.kind === "user" ? "followers" : "date";
  state.results.sortDir = "desc";
  state.results.hiddenCols = new Set();
  state.results.kind = null;   // forces results.js to re-apply the default columns
  notify("records");
}

export function appendRecords(rows, kind = null) {
  if (!Array.isArray(rows) || !rows.length) return;
  if (!state.records.length) state.kind = kind || detectKind(rows);
  state.records.push(...rows);
  notify("records");
}

export function recordCount() {
  return state.records.length;
}
