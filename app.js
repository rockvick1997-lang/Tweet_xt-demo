/* Entry point for the live build: the gate first, then the dashboard.
   Nothing renders until the passphrase has opened either the encrypted records or the
   passphrase check blob, and locking wipes the in-tab copy and returns to the gate. */

import { $, $$ } from "./js/dom.js";
import { state, VIEWS, setView, subscribe } from "./js/state.js";
import * as data from "./js/data.js";
import * as results from "./js/results.js";
import * as analytics from "./js/analytics.js";
import * as credentials from "./js/credentials.js";
import * as gate from "./js/gate.js";
import * as session from "./js/session.js";

const TITLES = {
  data: ["Data source", "Where these records come from and when they last landed."],
  results: ["Results", "Sort, filter and expand the loaded records."],
  analytics: ["Analytics", "What the loaded records add up to."],
  credentials: ["Credentials", "Build the X_ACCOUNTS secret value without storing it anywhere."],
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
  if (state.view === "data") data.paint();
}

function updateNavCount() {
  const badge = $("#nav-count");
  if (!badge) return;
  const count = state.records.length;
  badge.hidden = count === 0;
  badge.textContent = count > 9999 ? `${Math.round(count / 1000)}k` : String(count);
}

function unlock(payload, { shell = false } = {}) {
  data.setPayload(payload, { shell });
  updateNavCount();
  const initial = viewFromHash();
  if (initial) state.view = initial;
  document.body.classList.remove("locked");
  results.render();
  analytics.render();
  applyView();
}

async function lock() {
  session.clear();
  credentials.clearFields();
  data.reset();
  updateNavCount();
  state.view = "data";
  history.replaceState(null, "", "#/data");
  // Re-read the encrypted files so the gate states the truth after a lock, not a guess.
  await gate.refresh();
  const pass = $("#gate-pass");
  if (pass) pass.focus();
}

async function boot() {
  wireNav();
  results.init();
  analytics.init();
  credentials.init();

  subscribe((scope) => {
    if (scope === "records") {
      updateNavCount();
      data.renderJobStrip();
      if (state.view === "results") results.render();
      if (state.view === "analytics") analytics.render();
    }
    if (scope === "view") applyView();
  });

  const lockBtn = $("#lock-btn");
  if (lockBtn) lockBtn.addEventListener("click", lock);

  const checkBtn = $("#data-refresh");
  if (checkBtn) checkBtn.addEventListener("click", () => data.checkForNew());

  const restored = session.load();
  if (restored) {
    unlock(restored.payload, { shell: restored.shell });
    return;
  }

  await gate.init((payload, options) => {
    session.save(payload, options);
    unlock(payload, options);
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
