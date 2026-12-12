/* Analytics: compute everything in the browser from the loaded records.
   No chart library; charts.js draws bars, columns, heatmaps, donuts and scatters. */

import { h, clear, fmtInt, fmtCompact, fmtPct, median, parseLocal, shortDay, hostOf } from "./dom.js";
import { state } from "./state.js";
import * as charts from "./charts.js";

const TWEET_TABS = [
  { id: "activity", label: "Activity" },
  { id: "engagement", label: "Engagement" },
  { id: "entities", label: "Entities" },
  { id: "content", label: "Content" },
  { id: "geo", label: "Geo" },
];

const PROFILE_TABS = [
  { id: "audience", label: "Audience" },
  { id: "verification", label: "Verification" },
  { id: "age", label: "Account age" },
];

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const METRICS = [
  { key: "like_count", label: "Likes" },
  { key: "retweet_count", label: "Reposts" },
  { key: "reply_count", label: "Replies" },
  { key: "view_count", label: "Views" },
];

/* --------------------------------------------------------------- computing */
function bump(map, key, by = 1) {
  if (key === null || key === undefined || key === "") return;
  map.set(key, (map.get(key) || 0) + by);
}

function topEntries(map, limit = 12) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
    .slice(0, limit)
    .map(([label, value]) => ({ label: String(label), value }));
}

function snippet(text, max = 90) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function likeBucket(v) {
  const n = Number(v) || 0;
  if (n <= 0) return 0;
  if (n < 10) return 1;
  if (n < 50) return 2;
  if (n < 200) return 3;
  if (n < 1000) return 4;
  if (n < 5000) return 5;
  return 6;
}

const LIKE_BUCKETS = ["0", "1–9", "10–49", "50–199", "200–999", "1k–5k", "5k+"];

export function tweetStats(records) {
  const authors = new Set();
  const totals = { likes: 0, retweets: 0, replies: 0, views: 0, quotes: 0, bookmarks: 0 };
  const rates = [];
  const perDay = new Map();
  const heat = Array.from({ length: 7 }, () => new Array(24).fill(0));
  const langs = new Map();
  const tags = new Map();
  const cashtags = new Map();
  const mentions = new Map();
  const domains = new Map();
  const mix = { original: 0, retweet: 0, quote: 0, reply: 0 };
  const likeHist = new Array(LIKE_BUCKETS.length).fill(0);
  const geo = [];
  const places = new Map();
  const top = Object.fromEntries(METRICS.map((m) => [m.key, []]));
  let dated = 0;

  for (const rec of records) {
    if (rec.username) authors.add(String(rec.username).toLowerCase());

    const likes = Number(rec.like_count) || 0;
    const views = Number(rec.view_count) || 0;
    totals.likes += likes;
    totals.retweets += Number(rec.retweet_count) || 0;
    totals.replies += Number(rec.reply_count) || 0;
    totals.views += views;
    totals.quotes += Number(rec.quote_count) || 0;
    totals.bookmarks += Number(rec.bookmark_count) || 0;
    if (views > 0) rates.push((likes / views) * 100);

    likeHist[likeBucket(likes)] += 1;

    const when = parseLocal(rec.date);
    if (when) {
      dated += 1;
      bump(perDay, when.key);
      heat[when.weekday][when.hour] += 1;
    }

    bump(langs, rec.lang || "unknown");
    (rec.hashtags || []).forEach((t) => bump(tags, String(t).replace(/^#/, "").toLowerCase()));
    (rec.cashtags || []).forEach((t) => bump(cashtags, String(t).replace(/^\$/, "").toUpperCase()));
    (rec.mentions || []).forEach((m) => {
      if (m) bump(mentions, String(m).replace(/^@/, "").toLowerCase());
    });
    (rec.links || []).forEach((url) => {
      const host = hostOf(url);
      if (host) bump(domains, host);
    });

    if (rec.is_retweet) mix.retweet += 1;
    else if (rec.is_quote) mix.quote += 1;
    else if (rec.in_reply_to_tweet_id) mix.reply += 1;
    else mix.original += 1;

    const coords = Array.isArray(rec.coordinates) ? rec.coordinates : null;
    if (coords && Number.isFinite(Number(coords[0])) && Number.isFinite(Number(coords[1]))) {
      geo.push({ x: Number(coords[0]), y: Number(coords[1]), label: rec.place || "coordinates", username: rec.username });
    }
    if (rec.place) bump(places, rec.place);

    for (const metric of METRICS) {
      const value = Number(rec[metric.key]) || 0;
      if (!value) continue;
      top[metric.key].push({
        value,
        content: rec.content,
        username: rec.username,
        url: rec.url,
        date: rec.date,
      });
    }
  }

  for (const metric of METRICS) {
    top[metric.key].sort((a, b) => b.value - a.value);
    top[metric.key] = top[metric.key].slice(0, 10);
  }

  const dayKeys = [...perDay.keys()].sort();
  let dayPoints = dayKeys.map((key) => ({ label: key, short: shortDay(key), value: perDay.get(key) }));

  // fill gaps so the timeline reads as time, not as a ranked list
  if (dayKeys.length > 1) {
    const filled = [];
    const first = new Date(`${dayKeys[0]}T00:00:00Z`);
    const last = new Date(`${dayKeys[dayKeys.length - 1]}T00:00:00Z`);
    for (let d = new Date(first); d <= last; d.setUTCDate(d.getUTCDate() + 1)) {
      const key = d.toISOString().slice(0, 10);
      filled.push({ label: key, short: shortDay(key), value: perDay.get(key) || 0 });
    }
    dayPoints = filled;
  }

  return {
    kind: "tweet",
    total: records.length,
    dated,
    authors: authors.size,
    totals,
    medianRate: median(rates),
    dayPoints,
    heat,
    langs: topEntries(langs, 8),
    tags: topEntries(tags),
    cashtags: topEntries(cashtags),
    mentions: topEntries(mentions),
    domains: topEntries(domains),
    mix,
    likeHist,
    geo,
    places: topEntries(places, 10),
    top,
  };
}

export function profileStats(records) {
  const followers = [];
  const following = [];
  const tweets = [];
  const ages = [];
  const ageHist = new Array(7).fill(0);
  const AGE_LABELS = ["<1y", "1–2y", "2–3y", "3–5y", "5–8y", "8–12y", "12y+"];
  const blueTypes = new Map();
  const verified = { verified: 0, blue: 0, neither: 0, verifiedOnly: 0, blueOnly: 0, both: 0 };
  let protectedCount = 0;
  const points = [];
  const top = [];

  const now = Date.now();

  for (const rec of records) {
    const f = Number(rec.followers) || 0;
    const g = Number(rec.following) || 0;
    const t = Number(rec.tweets) || 0;
    followers.push(f);
    following.push(g);
    tweets.push(t);
    if (rec.protected) protectedCount += 1;

    if (rec.verified) verified.verified += 1;
    if (rec.blue) verified.blue += 1;
    if (rec.verified && rec.blue) verified.both += 1;
    else if (rec.verified) verified.verifiedOnly += 1;
    else if (rec.blue) verified.blueOnly += 1;
    else verified.neither += 1;
    if (rec.blue_type) bump(blueTypes, String(rec.blue_type));

    points.push({
      x: f, y: g,
      label: `@${rec.username || "?"}`,
      username: rec.username,
      followers: f,
      following: g,
    });

    const created = Date.parse(rec.created);
    if (Number.isFinite(created)) {
      const years = Math.max(0, (now - created) / (365.25 * 24 * 3600 * 1000));
      ages.push(years);
      const idx = years < 1 ? 0 : years < 2 ? 1 : years < 3 ? 2 : years < 5 ? 3 : years < 8 ? 4 : years < 12 ? 5 : 6;
      ageHist[idx] += 1;
    }

    top.push({ username: rec.username, displayname: rec.displayname, followers: f, verified: !!rec.verified, url: rec.url });
  }

  top.sort((a, b) => b.followers - a.followers);

  return {
    kind: "user",
    total: records.length,
    medianFollowers: median(followers),
    medianFollowing: median(following),
    medianTweets: median(tweets),
    totalFollowers: followers.reduce((a, b) => a + b, 0),
    verified,
    blueTypes: topEntries(blueTypes),
    protectedCount,
    points,
    ages,
    ageHist,
    ageLabels: AGE_LABELS,
    medianAge: median(ages),
    top: top.slice(0, 10),
  };
}

/* --------------------------------------------------------------- rendering */
export function init() {
  document.getElementById("an-tabs").addEventListener("click", (ev) => {
    const btn = ev.target.closest("[role='tab']");
    if (btn) selectTab(btn.dataset.tab);
  });
  document.getElementById("an-tabs").addEventListener("keydown", (ev) => {
    const tabs = [...document.querySelectorAll("#an-tabs [role='tab']")];
    const index = tabs.indexOf(document.activeElement);
    if (index === -1) return;
    let next = null;
    if (ev.key === "ArrowRight" || ev.key === "ArrowDown") next = (index + 1) % tabs.length;
    else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") next = (index - 1 + tabs.length) % tabs.length;
    else if (ev.key === "Home") next = 0;
    else if (ev.key === "End") next = tabs.length - 1;
    if (next === null) return;
    ev.preventDefault();
    tabs[next].focus();
    selectTab(tabs[next].dataset.tab);
  });
}

function selectTab(id) {
  state.analytics.tab = id;
  render();
}

function tabsFor(kind) {
  return kind === "user" ? PROFILE_TABS : TWEET_TABS;
}

export function render() {
  const kpiWrap = document.getElementById("kpis");
  const tabWrap = document.getElementById("an-tabs");
  const body = document.getElementById("an-body");
  if (!kpiWrap || !tabWrap || !body) return;

  clear(kpiWrap);
  clear(tabWrap);
  clear(body);

  const records = state.records || [];
  if (!records.length) {
    body.append(h("div", { class: "card" },
      h("div", { class: "empty-state" },
        h("p", { class: "empty-title", text: "No records to analyse" }),
        h("p", { text: "The encrypted file has no records in it yet. Analytics fill in after the next scheduled scrape." }))));
    return;
  }

  const isProfile = state.kind === "user";
  const stats = isProfile ? profileStats(records) : tweetStats(records);

  kpiWrap.append(...(isProfile ? profileKpis(stats) : tweetKpis(stats)));

  const tabs = tabsFor(state.kind);
  if (!tabs.some((t) => t.id === state.analytics.tab)) state.analytics.tab = tabs[0].id;

  tabs.forEach((tab, i) => {
    const selected = tab.id === state.analytics.tab;
    const btn = h("button", {
      type: "button", class: "tab", role: "tab", id: `an-tab-${tab.id}`,
      "data-tab": tab.id,
      "aria-selected": selected ? "true" : "false",
      "aria-controls": "an-body",
      tabindex: selected ? "0" : "-1",
      text: tab.label,
    });
    btn.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); selectTab(tab.id); }
    });
    tabWrap.append(btn);
  });

  const grid = h("div", { class: "an-grid" });
  body.append(grid);
  (isProfile ? renderProfileTab : renderTweetTab)(state.analytics.tab, stats, grid);
}

function kpi(label, value, sub) {
  return h("div", { class: "kpi" },
    h("div", { class: "kpi-label", text: label }),
    h("div", { class: "kpi-value", text: value }),
    sub ? h("div", { class: "kpi-sub", text: sub }) : null);
}

function tweetKpis(s) {
  const perPost = (v) => (s.total ? `avg ${fmtCompact(Math.round(v / s.total))} per post` : "");
  return [
    kpi("Records", fmtInt(s.total), `${fmtInt(s.authors)} unique authors`),
    kpi("Likes", fmtCompact(s.totals.likes), perPost(s.totals.likes)),
    kpi("Reposts", fmtCompact(s.totals.retweets), perPost(s.totals.retweets)),
    kpi("Replies", fmtCompact(s.totals.replies), perPost(s.totals.replies)),
    kpi("Views", fmtCompact(s.totals.views), perPost(s.totals.views)),
    kpi("Median engagement", s.medianRate === null ? "—" : fmtPct(s.medianRate, 2),
      "likes ÷ views, where views exist"),
  ];
}

function profileKpis(s) {
  const pct = s.total ? (s.verified.verified / s.total) * 100 : 0;
  return [
    kpi("Profiles", fmtInt(s.total), `${fmtCompact(s.totalFollowers)} followers combined`),
    kpi("Median followers", fmtCompact(s.medianFollowers), `median following ${fmtCompact(s.medianFollowing)}`),
    kpi("Median posts", fmtCompact(s.medianTweets), "statuses per account"),
    kpi("Verified", fmtInt(s.verified.verified), `${fmtPct(pct, 0)} of profiles`),
    kpi("Blue", fmtInt(s.verified.blue), "paid blue subscription"),
    kpi("Protected", fmtInt(s.protectedCount), "private accounts"),
    kpi("Median age", s.medianAge === null ? "—" : `${s.medianAge.toFixed(1)}y`, "since account creation"),
  ];
}

function figure({ title, sub, wide = false, summary = "" }) {
  const chart = h("div", { class: "chart" });
  const fig = h("figure", { class: `chart-card${wide ? " wide" : ""}` },
    h("figcaption", {},
      h("span", { class: "chart-title", text: title }),
      sub ? h("span", { class: "chart-sub", text: sub }) : null),
    chart,
    summary ? h("p", { class: "sr-only", text: summary }) : null);
  return { fig, chart };
}

function tableCard({ title, sub, columns, rows, wide = false, summary = "" }) {
  const wrap = h("div", { class: "table-wrap" });
  if (!rows.length) {
    wrap.append(h("div", { class: "empty-chart", text: "No records in this selection." }));
  } else {
    const table = h("table", { class: "data-table" },
      h("thead", {}, h("tr", {}, ...columns.map((c) => h("th", { scope: "col", text: c.label })))),
      h("tbody", {}, ...rows.map((row) => h("tr", {}, ...columns.map((c) => c.render(row))))));
    wrap.append(table);
  }
  return h("figure", { class: `chart-card${wide ? " wide" : ""}` },
    h("figcaption", {},
      h("span", { class: "chart-title", text: title }),
      sub ? h("span", { class: "chart-sub", text: sub }) : null),
    wrap,
    summary ? h("p", { class: "sr-only", text: summary }) : null);
}

function linkCell(record) {
  const href = record.url && /^https:\/\//i.test(String(record.url)) ? String(record.url) : null;
  const cell = h("td", { class: "cell-user" });
  if (href) {
    cell.append(h("a", { href, target: "_blank", rel: "noreferrer noopener", text: "open" }));
  } else {
    cell.append(h("span", { class: "meta", text: "—" }));
  }
  return cell;
}

function topPostTable(metric, rows) {
  const columns = [
    { label: "#", render: (row) => h("td", { class: "num", text: String(rows.indexOf(row) + 1) }) },
    { label: "Author", render: (row) => h("td", { class: "cell-user", text: row.username ? `@${row.username}` : "—" }) },
    { label: "Post", render: (row) => h("td", { class: "cell-text", text: snippet(row.content, 84) }) },
    { label: metric.label, render: (row) => h("td", { class: "num", text: fmtInt(row.value) }) },
    { label: "", render: (row) => linkCell(row) },
  ];
  return tableCard({
    title: `Top 10 by ${metric.label.toLowerCase()}`,
    sub: `${rows.length} posts with a non-zero ${metric.label.toLowerCase()} count`,
    columns,
    rows,
    wide: true,
  });
}

function renderTweetTab(tab, s, grid) {
  if (tab === "activity") {
    const toggle = h("div", { class: "dl", role: "group", "aria-label": "Activity chart" });
    const dayBtn = h("button", { type: "button", class: "btn ghost sm", text: "Per day", "aria-pressed": "true" });
    const hourBtn = h("button", { type: "button", class: "btn ghost sm", text: "Hour × weekday", "aria-pressed": "false" });
    const chartBox = h("div", { class: "chart" });

    const draw = (mode) => {
      dayBtn.setAttribute("aria-pressed", mode === "day" ? "true" : "false");
      hourBtn.setAttribute("aria-pressed", mode === "hour" ? "true" : "false");
      if (mode === "day") {
        charts.columns(chartBox, {
          points: s.dayPoints,
          empty: "No records carry a date.",
          format: fmtInt,
          unit: " posts",
          xLabelEvery: Math.max(1, Math.ceil(s.dayPoints.length / 8)),
        });
      } else {
        charts.heatmap(chartBox, {
          grid: s.heat,
          dayNames: DAY_NAMES,
          empty: "No dated records to place on the grid.",
        });
      }
    };
    dayBtn.addEventListener("click", () => draw("day"));
    hourBtn.addEventListener("click", () => draw("hour"));
    toggle.append(dayBtn, hourBtn);

    const fig = h("figure", { class: "chart-card wide" },
      h("figcaption", {},
        h("span", { class: "chart-title", text: "Posting activity" }),
        h("span", { class: "chart-sub", text: `${fmtInt(s.dated)} of ${fmtInt(s.total)} records carry a date` })),
      toggle,
      chartBox,
      h("p", { class: "sr-only", text: `Posts per day across ${s.dayPoints.length} days, peak ${fmtInt(Math.max(0, ...s.dayPoints.map((p) => p.value)))} posts in one day.` }));
    grid.append(fig);
    draw("day");

    const heat = figure({
      title: "Posting hour by weekday",
      sub: "wall-clock hour from each record's own timestamp",
      wide: true,
      summary: "A 7 by 24 grid of post counts; darker cells mean more posts in that weekday hour.",
    });
    charts.heatmap(heat.chart, { grid: s.heat, dayNames: DAY_NAMES, empty: "No dated records to place on the grid." });
    grid.append(heat.fig);
    return;
  }

  if (tab === "engagement") {
    const hist = figure({
      title: "Likes per post",
      sub: `${fmtInt(s.total)} records in ${s.likeHist.length} buckets`,
      summary: s.likeHist.map((v, i) => `${LIKE_BUCKETS[i]}: ${v}`).join("; "),
    });
    charts.columns(hist.chart, {
      points: s.likeHist.map((value, i) => ({ label: `${LIKE_BUCKETS[i]} likes`, short: LIKE_BUCKETS[i], value })),
      format: fmtInt,
      unit: " posts",
      height: 180,
    });
    grid.append(hist.fig);

    const summary = figure({
      title: "Engagement totals",
      sub: "sums across every loaded record",
      summary: `Likes ${fmtInt(s.totals.likes)}, reposts ${fmtInt(s.totals.retweets)}, replies ${fmtInt(s.totals.replies)}, views ${fmtInt(s.totals.views)}.`,
    });
    charts.hbars(summary.chart, {
      items: [
        { label: "Likes", value: s.totals.likes },
        { label: "Reposts", value: s.totals.retweets },
        { label: "Replies", value: s.totals.replies },
        { label: "Quotes", value: s.totals.quotes },
        { label: "Bookmarks", value: s.totals.bookmarks },
        { label: "Views", value: s.totals.views },
      ],
      format: fmtCompact,
    });
    grid.append(summary.fig);

    METRICS.forEach((metric) => grid.append(topPostTable(metric, s.top[metric.key])));
    return;
  }

  if (tab === "entities") {
    const blocks = [
      ["Top hashtags", s.tags, "No hashtags in these records."],
      ["Top cashtags", s.cashtags, "No cashtags in these records."],
      ["Top mentions", s.mentions, "No @mentions in these records."],
      ["Top link domains", s.domains, "No links in these records."],
    ];
    blocks.forEach(([title, items, empty]) => {
      const fig = figure({
        title,
        sub: items.length ? `${items.length} entries, most frequent first` : "none in these records",
        summary: items.length ? items.map((i) => `${i.label} ${i.value}`).join(", ") : empty,
      });
      charts.hbars(fig.chart, { items, empty, format: fmtInt, unit: " posts" });
      grid.append(fig.fig);
    });
    return;
  }

  if (tab === "content") {
    const mix = figure({
      title: "Content mix",
      sub: "originals, reposts, quotes and replies",
      summary: `Originals ${s.mix.original}, reposts ${s.mix.retweet}, quotes ${s.mix.quote}, replies ${s.mix.reply}.`,
    });
    charts.mixbar(mix.chart, {
      segments: [
        { label: "Originals", value: s.mix.original },
        { label: "Reposts", value: s.mix.retweet },
        { label: "Quotes", value: s.mix.quote },
        { label: "Replies", value: s.mix.reply },
      ],
      format: fmtInt,
    });
    grid.append(mix.fig);

    const lang = figure({
      title: "Language",
      sub: "top 8 languages, remainder hidden",
      summary: s.langs.map((l) => `${l.label}: ${l.value}`).join(", ") || "No language field on these records.",
    });
    charts.donut(lang.chart, {
      slices: s.langs.map((l) => ({ label: l.label, value: l.value })),
      centerLabel: "posts",
      empty: "No language field on these records.",
    });
    grid.append(lang.fig);
    return;
  }

  if (tab === "geo") {
    const hasGeo = s.geo.length > 0;
    const map = figure({
      title: "Geotagged posts",
      sub: hasGeo ? `${fmtInt(s.geo.length)} of ${fmtInt(s.total)} records carry coordinates` : "no coordinates in this selection",
      wide: true,
      summary: hasGeo
        ? `${s.geo.length} points plotted on a longitude/latitude scatter.`
        : "No record carries coordinates. X dropped precise geotagging in 2019 and place tags are opt-in, so this is usually empty.",
    });
    if (hasGeo) {
      charts.scatter(map.chart, {
        points: s.geo.map((p) => ({
          x: p.x, y: p.y, label: p.label,
          tipTitle: `${p.place || "coordinates"}`,
          tipValue: `${p.x.toFixed(2)}, ${p.y.toFixed(2)} · @${p.username || "?"}`,
        })),
        xDomain: [-180, 180],
        yDomain: [-90, 90],
        xTicks: [-180, -120, -60, 0, 60, 120, 180],
        yTicks: [-60, -30, 0, 30, 60],
        xLabel: "longitude",
        yLabel: "latitude",
        radius: 3.2,
      });
    } else {
      map.chart.append(charts.emptyChart(
        "No coordinates in these records. X removed precise geotagging from its apps in 2019; " +
        "place tags survive but are opt-in, so most timelines have none. The geo scrape mode keeps " +
        "the rare record that still carries one."));
    }
    grid.append(map.fig);

    const places = figure({
      title: "Top places",
      sub: "from the place field, when present",
      summary: s.places.length ? s.places.map((p) => `${p.label} ${p.value}`).join(", ") : "No place names in these records.",
    });
    charts.hbars(places.chart, { items: s.places, empty: "No place names in these records.", unit: " posts" });
    grid.append(places.fig);
  }
}

function renderProfileTab(tab, s, grid) {
  if (tab === "audience") {
    const scatter = figure({
      title: "Followers vs following",
      sub: `log scale · ${fmtInt(s.points.length)} profiles`,
      wide: true,
      summary: `Each dot is a profile. Median ${fmtCompact(s.medianFollowers)} followers and ${fmtCompact(s.medianFollowing)} following.`,
    });
    charts.scatter(scatter.chart, {
      points: s.points,
      xDomain: [1, Math.max(10, ...s.points.map((p) => p.x))],
      yDomain: [1, Math.max(10, ...s.points.map((p) => p.y))],
      xTicks: [1, 10, 100, 1000, 10000, 100000, 1000000],
      yTicks: [1, 10, 100, 1000, 10000, 100000],
      logX: true,
      logY: true,
      xLabel: "followers (log)",
      yLabel: "following (log)",
      tipTitle: (p) => `@${p.username || "?"}`,
      tipValue: (p) => `${fmtCompact(p.followers)} followers · ${fmtCompact(p.following)} following`,
    });
    grid.append(scatter.fig);

    const top = tableCard({
      title: "Top 10 by followers",
      sub: "from the loaded profiles",
      wide: true,
      columns: [
        { label: "Account", render: (r) => h("td", { class: "cell-user", text: r.username ? `@${r.username}` : "—" }) },
        { label: "Name", render: (r) => h("td", { text: r.displayname || "—" }) },
        { label: "Followers", render: (r) => h("td", { class: "num", text: fmtInt(r.followers) }) },
        { label: "Verified", render: (r) => h("td", { class: r.verified ? "yes" : "no", text: r.verified ? "yes" : "no" }) },
        { label: "", render: (r) => linkCell(r) },
      ],
      rows: s.top,
    });
    grid.append(top);
    return;
  }

  if (tab === "verification") {
    const donut = figure({
      title: "Verified and blue",
      sub: "each profile falls into exactly one slice",
      summary: `Verified ${s.verified.verifiedOnly}, verified and blue ${s.verified.both}, blue only ${s.verified.blueOnly}, neither ${s.verified.neither}.`,
    });
    charts.donut(donut.chart, {
      slices: [
        { label: "Verified", value: s.verified.verifiedOnly },
        { label: "Verified + blue", value: s.verified.both },
        { label: "Blue only", value: s.verified.blueOnly },
        { label: "Neither", value: s.verified.neither },
      ],
      centerLabel: "profiles",
      empty: "No profiles in this selection.",
    });
    grid.append(donut.fig);

    const types = figure({
      title: "Blue type",
      sub: "blue_type, when the API returns one",
      summary: s.blueTypes.length ? s.blueTypes.map((t) => `${t.label} ${t.value}`).join(", ") : "No blue_type values in these profiles.",
    });
    charts.hbars(types.chart, { items: s.blueTypes, empty: "No blue_type values in these profiles.", unit: " profiles" });
    grid.append(types.fig);
    return;
  }

  if (tab === "age") {
    const age = figure({
      title: "Account age",
      sub: s.medianAge === null ? "no created dates" : `median ${s.medianAge.toFixed(1)} years`,
      wide: true,
      summary: s.ageHist.map((v, i) => `${s.ageLabels[i]}: ${v}`).join("; "),
    });
    charts.columns(age.chart, {
      points: s.ageHist.map((value, i) => ({ label: s.ageLabels[i], short: s.ageLabels[i], value })),
      format: fmtInt,
      unit: " profiles",
      height: 200,
    });
    grid.append(age.fig);
  }
}
