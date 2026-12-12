/* Results view: sortable, filterable, paginated table that adapts to the record
   type, with a column picker, row expansion and JSONL/CSV/JSON downloads.

   Static build: every download is assembled in the browser from state.records, so
   there is no server-side download path to fall back to. */

import {
  $, h, clear, fmtInt, fmtDate, fmtDateTime, safeHttps, downloadBlob, debounce, toast,
} from "./dom.js";
import { state } from "./state.js";

const BASE_TWEET_COLUMNS = [
  { key: "date", label: "Date", type: "date" },
  { key: "username", label: "User", type: "text" },
  { key: "displayname", label: "Name", type: "text" },
  { key: "content", label: "Text", type: "text" },
  { key: "lang", label: "Lang", type: "text" },
  { key: "like_count", label: "Likes", type: "num" },
  { key: "retweet_count", label: "Reposts", type: "num" },
  { key: "reply_count", label: "Replies", type: "num" },
  { key: "quote_count", label: "Quotes", type: "num" },
  { key: "bookmark_count", label: "Bookmarks", type: "num" },
  { key: "view_count", label: "Views", type: "num" },
  { key: "is_retweet", label: "Repost", type: "bool" },
  { key: "is_quote", label: "Quote", type: "bool" },
  { key: "in_reply_to_username", label: "Reply to", type: "text" },
  { key: "hashtags", label: "Hashtags", type: "list" },
  { key: "cashtags", label: "Cashtags", type: "list" },
  { key: "mentions", label: "Mentions", type: "list" },
  { key: "links", label: "Links", type: "list" },
  { key: "media", label: "Media", type: "list" },
  { key: "place", label: "Place", type: "text" },
  { key: "coordinates", label: "Coordinates", type: "coords" },
  { key: "url", label: "Link", type: "link" },
  { key: "conversation_id", label: "Conversation", type: "text" },
  { key: "retweeted_tweet_id", label: "Repost of", type: "text" },
  { key: "quoted_tweet_id", label: "Quotes", type: "text" },
  { key: "in_reply_to_tweet_id", label: "Reply to id", type: "text" },
  { key: "user_id", label: "User id", type: "text" },
  { key: "source", label: "Source", type: "text" },
];

const GEO_COLUMNS = [
  ...BASE_TWEET_COLUMNS,
  { key: "place_full_name", label: "Place (full)", type: "text" },
  { key: "place_country", label: "Country", type: "text" },
  { key: "place_type", label: "Place type", type: "text" },
  { key: "latitude", label: "Lat", type: "num" },
  { key: "longitude", label: "Lon", type: "num" },
];

const PROFILE_COLUMNS = [
  { key: "username", label: "Handle", type: "text" },
  { key: "displayname", label: "Name", type: "text" },
  { key: "description", label: "Bio", type: "text" },
  { key: "followers", label: "Followers", type: "num" },
  { key: "following", label: "Following", type: "num" },
  { key: "tweets", label: "Posts", type: "num" },
  { key: "likes", label: "Likes", type: "num" },
  { key: "listed", label: "Listed", type: "num" },
  { key: "media", label: "Media", type: "num" },
  { key: "created", label: "Created", type: "date" },
  { key: "location", label: "Location", type: "text" },
  { key: "verified", label: "Verified", type: "bool" },
  { key: "blue", label: "Blue", type: "bool" },
  { key: "blue_type", label: "Blue type", type: "text" },
  { key: "protected", label: "Protected", type: "bool" },
  { key: "url", label: "Link", type: "link" },
  { key: "id", label: "Id", type: "text" },
  { key: "profile_image", label: "Avatar", type: "link" },
  { key: "profile_banner", label: "Banner", type: "link" },
  { key: "pinned_tweet_ids", label: "Pinned", type: "list" },
  { key: "description_links", label: "Bio links", type: "list" },
];

const DEFAULTS = {
  tweet: ["date", "username", "content", "like_count", "retweet_count", "reply_count", "view_count", "url"],
  geo: ["date", "username", "content", "place_full_name", "place_country", "latitude", "longitude", "url"],
  user: ["username", "displayname", "followers", "following", "tweets", "verified", "created", "url"],
};

let pickerKind = null;
const haystackCache = new WeakMap();

export function columnsFor(kind) {
  if (kind === "user") return PROFILE_COLUMNS;
  if (kind === "geo") return GEO_COLUMNS;
  return BASE_TWEET_COLUMNS;
}

export function init() {
  $("#res-search").addEventListener("input", debounce((ev) => {
    state.results.query = ev.target.value.trim();
    state.results.page = 1;
    render();
  }, 160));

  $("#res-per").addEventListener("change", (ev) => {
    state.results.per = Number(ev.target.value) || 25;
    state.results.page = 1;
    render();
  });

  $("#page-prev").addEventListener("click", () => {
    state.results.page = Math.max(1, state.results.page - 1);
    render();
  });
  $("#page-next").addEventListener("click", () => {
    state.results.page += 1;
    render();
  });

  document.querySelectorAll("[data-format]").forEach((btn) => {
    btn.addEventListener("click", () => download(btn.dataset.format));
  });

  document.addEventListener("click", (ev) => {
    const picker = $("#col-picker");
    if (picker && picker.open && !picker.contains(ev.target)) picker.open = false;
  });
}

function rowKey(rec, index) {
  return String(rec.id ?? rec.url ?? rec.username ?? index);
}

function haystack(rec) {
  let cached = haystackCache.get(rec);
  if (!cached) {
    cached = Object.values(rec)
      .map((v) => (Array.isArray(v) ? v.join(" ") : v === null || v === undefined ? "" : String(v)))
      .join(" ")
      .toLowerCase();
    haystackCache.set(rec, cached);
  }
  return cached;
}

function sortValue(rec, col) {
  const value = rec[col.key];
  if (col.type === "num") return Number(value) || 0;
  if (col.type === "bool") return value ? 1 : 0;
  if (col.type === "list") return Array.isArray(value) ? value.length : 0;
  return value === null || value === undefined ? "" : String(value);
}

function visibleColumns(kind) {
  const cols = columnsFor(kind);
  return cols.filter((c) => !state.results.hiddenCols.has(c.key));
}

function filteredRows() {
  const { query, sortKey, sortDir } = state.results;
  const cols = columnsFor(state.kind);
  const col = cols.find((c) => c.key === sortKey) || cols[0];
  const needle = query.toLowerCase();
  let rows = state.records.map((rec, index) => ({ rec, index }));
  if (needle) rows = rows.filter(({ rec }) => haystack(rec).includes(needle));
  const dir = sortDir === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    const av = sortValue(a.rec, col);
    const bv = sortValue(b.rec, col);
    if (av === bv) return a.index - b.index;
    if (av === "" || av === null) return 1;
    if (bv === "" || bv === null) return -1;
    return av > bv ? dir : -dir;
  });
  return { rows, col };
}

function cellFor(col, rec) {
  const value = rec[col.key];
  const td = h("td", {});
  switch (col.type) {
    case "num":
      td.className = "num";
      td.textContent = value === null || value === undefined ? "—" : fmtInt(value);
      break;
    case "bool":
      td.className = value ? "yes" : "no";
      td.textContent = value ? "yes" : "no";
      break;
    case "date":
      td.textContent = value ? fmtDateTime(value) : "—";
      td.title = value ? String(value) : "";
      td.style.whiteSpace = "nowrap";
      break;
    case "list": {
      const items = Array.isArray(value) ? value : [];
      td.textContent = items.length ? items.join(", ") : "—";
      td.className = "cell-text";
      break;
    }
    case "link": {
      const href = safeHttps(value);
      if (href) {
        td.append(h("a", { href, target: "_blank", rel: "noreferrer noopener", text: "open" }));
      } else {
        td.textContent = value ? String(value) : "—";
      }
      break;
    }
    case "coords": {
      const pair = Array.isArray(value) ? value : null;
      td.className = "num";
      td.textContent = pair ? `${Number(pair[0]).toFixed(3)}, ${Number(pair[1]).toFixed(3)}` : "—";
      break;
    }
    default: {
      const text = value === null || value === undefined || value === "" ? "—" : String(value);
      td.textContent = text.length > 220 ? `${text.slice(0, 219)}…` : text;
      if (col.key === "content" || col.key === "description") td.className = "cell-text";
      if (col.key === "username") td.className = "cell-user";
      break;
    }
  }
  return td;
}

function detailRow(colSpan, rec, key) {
  const all = columnsFor(state.kind);
  const dl = h("dl", { class: "detail-grid" });
  all.forEach((col) => {
    const value = rec[col.key];
    let shown;
    if (value === null || value === undefined || value === "") shown = "—";
    else if (Array.isArray(value)) shown = value.length ? value.join(", ") : "—";
    else if (typeof value === "boolean") shown = value ? "yes" : "no";
    else shown = String(value);
    dl.append(h("dt", { text: col.label }), h("dd", { text: shown }));
  });

  const full = h("div", { class: "detail-full", text: String(rec.content || rec.description || "(no text)") });

  const thumbs = h("div", { class: "thumbs" });
  const media = Array.isArray(rec.media) ? rec.media : [];
  let skipped = 0;
  media.forEach((url, i) => {
    const href = safeHttps(url);
    if (!href) { skipped += 1; return; }
    thumbs.append(h("a", { href, target: "_blank", rel: "noreferrer noopener" },
      h("img", { src: href, alt: `Media ${i + 1}`, loading: "lazy", referrerpolicy: "no-referrer" })));
  });
  if (skipped) {
    thumbs.append(h("span", { class: "thumb-missing", text: `${skipped} non-https media URL(s) not shown` }));
  }

  const body = h("div", {},
    h("div", { class: "detail-full", text: "" }),
    full,
    dl,
    media.length ? h("div", {}, h("h3", { text: "Media" }), thumbs) : null);

  const tr = h("tr", { class: "row-detail", id: `detail-${key}` },
    h("td", { colspan: String(colSpan) }, body));
  return tr;
}

export function render() {
  const table = $("#results-table");
  const empty = $("#res-empty");
  const meta = $("#res-meta");
  const pager = $("#res-pager");
  if (!table || !meta) return;

  const kind = state.kind;
  const cols = columnsFor(kind);
  if (state.results.kind !== kind) {
    state.results.kind = kind;
    const keep = new Set(DEFAULTS[kind] || []);
    state.results.hiddenCols = new Set(cols.filter((c) => !keep.has(c.key)).map((c) => c.key));
    state.results.sortKey = kind === "user" ? "followers" : "date";
    state.results.sortDir = "desc";
    state.results.page = 1;
    pickerKind = null;
  }

  buildPicker(cols);

  if (!state.records.length) {
    table.hidden = true;
    empty.hidden = false;
    pager.hidden = true;
    meta.textContent = "No records loaded.";
    toggleDownloads(false);
    return;
  }

  const { rows, col } = filteredRows();
  const per = state.results.per;
  const pageCount = Math.max(1, Math.ceil(rows.length / per));
  state.results.page = Math.min(Math.max(1, state.results.page), pageCount);
  const start = (state.results.page - 1) * per;
  const slice = rows.slice(start, start + per);

  const shownCols = visibleColumns(kind);
  const thead = table.tHead;
  clear(thead);
  const headRow = h("tr", {}, h("th", { scope: "col" }, h("span", { class: "sr-only", text: "Details" })));
  shownCols.forEach((column) => {
    const active = column.key === col.key;
    const ariaSort = active ? (state.results.sortDir === "asc" ? "ascending" : "descending") : "none";
    const th = h("th", { scope: "col", "aria-sort": ariaSort });
    const button = h("button", { type: "button", "data-key": column.key },
      column.label,
      active ? h("span", { class: "sort-mark", text: state.results.sortDir === "asc" ? "▲" : "▼" }) : null);
    button.addEventListener("click", () => {
      if (state.results.sortKey === column.key) {
        state.results.sortDir = state.results.sortDir === "asc" ? "desc" : "asc";
      } else {
        state.results.sortKey = column.key;
        state.results.sortDir = column.type === "num" || column.type === "date" ? "desc" : "asc";
      }
      state.results.page = 1;
      render();
    });
    th.append(button);
    headRow.append(th);
  });
  thead.append(headRow);

  const tbody = table.tBodies[0];
  clear(tbody);
  const fragment = document.createDocumentFragment();

  slice.forEach(({ rec, index }) => {
    const key = rowKey(rec, index);
    const expanded = state.results.expanded.has(key);
    const tr = h("tr", { class: "row-main", "data-key": key });

    const toggleCell = h("td", {});
    const toggle = h("button", {
      type: "button", class: "btn ghost sm", "aria-expanded": expanded ? "true" : "false",
      "aria-controls": `detail-${key}`, "aria-label": `Show all fields for record ${index + 1}`,
      text: expanded ? "−" : "+",
    });
    toggle.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleRow(key);
    });
    toggleCell.append(toggle);
    tr.append(toggleCell);

    shownCols.forEach((column) => tr.append(cellFor(column, rec)));
    tr.addEventListener("click", (ev) => {
      if (ev.target.closest("a, button, input, select")) return;
      toggleRow(key);
    });
    fragment.append(tr);
    if (expanded) fragment.append(detailRow(shownCols.length + 1, rec, key));
  });

  tbody.append(fragment);
  table.hidden = false;
  empty.hidden = true;

  pager.hidden = false;
  $("#page-info").textContent = `Page ${state.results.page} of ${pageCount} · ${fmtInt(rows.length)} matching`;
  $("#page-prev").disabled = state.results.page <= 1;
  $("#page-next").disabled = state.results.page >= pageCount;

  const kindLabel = kind === "user" ? "profiles" : kind === "geo" ? "geotagged tweets" : "tweets";
  const filterNote = state.results.query ? ` · filtered by "${state.results.query}"` : "";
  meta.textContent = `${fmtInt(state.records.length)} ${kindLabel} loaded · showing ${fmtInt(start + 1)}–${fmtInt(Math.min(start + per, rows.length))}${filterNote}`;
  toggleDownloads(true);
}

function toggleRow(key) {
  if (state.results.expanded.has(key)) state.results.expanded.delete(key);
  else state.results.expanded.add(key);
  render();
}

function buildPicker(cols) {
  const menu = $("#col-menu");
  if (!menu) return;
  if (pickerKind === state.kind) {
    menu.querySelectorAll("input[data-key]").forEach((input) => {
      input.checked = !state.results.hiddenCols.has(input.dataset.key);
    });
    return;
  }
  pickerKind = state.kind;
  clear(menu);
  cols.forEach((col) => {
    const input = h("input", { type: "checkbox", "data-key": col.key });
    input.checked = !state.results.hiddenCols.has(col.key);
    input.addEventListener("change", () => {
      if (input.checked) state.results.hiddenCols.delete(col.key);
      else state.results.hiddenCols.add(col.key);
      if (state.results.hiddenCols.size >= cols.length) {
        state.results.hiddenCols.delete(col.key);
        input.checked = true;
        toast("Keep at least one column visible.", "warn");
        return;
      }
      render();
    });
    menu.append(h("label", {}, input, h("span", { text: col.label })));
  });
}

function toggleDownloads(enabled) {
  document.querySelectorAll("[data-format]").forEach((btn) => { btn.disabled = !enabled; });
}

/* --------------------------------------------------------------- downloads */
function csvCell(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value) || typeof value === "object") {
    return `"${JSON.stringify(value).replace(/"/g, '""')}"`;
  }
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function download(format) {
  if (!state.records.length) return;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const base = `tweet_xt-${state.kind}-${stamp}`;

  if (format === "csv") {
    const keys = [...new Set(state.records.flatMap((r) => Object.keys(r)))];
    const lines = [keys.join(",")];
    state.records.forEach((rec) => lines.push(keys.map((k) => csvCell(rec[k])).join(",")));
    downloadBlob(`${base}.csv`, "text/csv;charset=utf-8", lines.join("\n"));
  } else if (format === "json") {
    downloadBlob(`${base}.json`, "application/json", JSON.stringify(state.records, null, 2));
  } else {
    downloadBlob(`${base}.jsonl`, "application/x-ndjson",
      state.records.map((r) => JSON.stringify(r)).join("\n") + "\n");
  }
}
