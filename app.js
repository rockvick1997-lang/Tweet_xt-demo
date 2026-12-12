/* Entry point for the static build: boots the views, owns navigation and hash routing.
   Two differences from the Flask frontend: the fixtures are loaded at startup rather
   than behind a button, and there is no Accounts or Watch view to load because both
   need a server. Their notices are plain markup in index.html. */

import { $, $$ } from "./js/dom.js";
import { state, VIEWS, setView, subscribe } from "./js/state.js";
import * as scrape from "./js/scrape.js";
import * as results from "./js/results.js";
import * as analytics from "./js/analytics.js";

const TITLES = {
  scrape: ["Scrape", "What this static build is, and which sample data it shows."],
  results: ["Results", "Sort, filter and expand the loaded records."],
  analytics: ["Analytics", "What the loaded records add up to."],
  accounts: ["Accounts", "Account pool health, without exposing cookies."],
  watch: ["Watch", "Poll handles on an interval and email new posts."],
};

function viewFromHash() {
  const raw = (window.location.hash || "").replace(/^#\/?/, "");
  return VIEWS.includes(raw) ? raw : null;
}

function wireNav() {
  const nav = $("#nav");
  nav.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-view]");
    if (btn) setView(btn.dataset.view);
  });
  nav.addEventListener("keydown", (ev) => {
    const buttons = $$("#nav [data-view]");
    const index = buttons.indexOf(document.activeElement);
    if (index === -1) return;
    let next = null;
    if (ev.key === "ArrowDown" || ev.key === "ArrowRight") next = (index + 1) % buttons.length;
    else if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") next = (index - 1 + buttons.length) % buttons.length;
    else if (ev.key === "Home") next = 0;
    else if (ev.key === "End") next = buttons.length - 1;
    if (next === null) return;
    ev.preventDefault();
    buttons[next].focus();
    setView(buttons[next].dataset.view);
  });
  window.addEventListener("hashchange", () => {
    const view = viewFromHash();
    if (view) setView(view);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      const picker = $("#col-picker");
      if (picker && picker.open) picker.open = false;
    }
  });
}

function applyView() {
  VIEWS.forEach((view) => {
    const section = document.getElementById(`view-${view}`);
    if (section) section.hidden = view !== state.view;
  });
  $$("#nav [data-view]").forEach((btn) => {
    const active = btn.dataset.view === state.view;
    btn.setAttribute("aria-selected", active ? "true" : "false");
    btn.tabIndex = active ? 0 : -1;
  });
  const [title, sub] = TITLES[state.view];
  $("#view-title").textContent = title;
  $("#view-sub").textContent = sub;
  if (viewFromHash() !== state.view) history.replaceState(null, "", `#/${state.view}`);
  if (state.view === "results") results.render();
  if (state.view === "analytics") analytics.render();
}

function updateNavCount() {
  const badge = $("#nav-count");
  if (!badge) return;
  const count = state.records.length;
  badge.hidden = count === 0;
  badge.textContent = count > 9999 ? `${Math.round(count / 1000)}k` : String(count);
}

async function boot() {
  wireNav();

  results.init();
  analytics.init();

  subscribe((scope) => {
    if (scope === "records") {
      updateNavCount();
      scrape.renderJobStrip();
      if (state.view === "results") results.render();
      if (state.view === "analytics") analytics.render();
    }
    if (scope === "view") applyView();
  });

  const initial = viewFromHash();
  if (initial) state.view = initial;

  results.render();
  analytics.render();
  applyView();

  // Loads both fixtures from ./fixtures/ and shows the tweets straight away.
  await scrape.init();
  updateNavCount();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
