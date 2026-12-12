/* Build the X_ACCOUNTS secret value from a handle and two cookies.
   This page is public, so it is the one place a cookie must never be persisted: the
   fields live in the DOM, are never written to storage, never logged and never sent
   anywhere. The value is produced for a human to copy into GitHub by hand. */

import { $, setStatus } from "./dom.js";

const FIELDS = ["#cred-user", "#cred-auth", "#cred-ct0"];

export function init() {
  const build = $("#cred-build");
  const copy = $("#cred-copy");
  const clear = $("#cred-clear");
  if (build) build.addEventListener("click", buildSecret);
  if (copy) copy.addEventListener("click", copySecret);
  if (clear) clear.addEventListener("click", () => reset("Fields cleared. Nothing was stored."));
}

function value(sel) {
  const node = $(sel);
  return node ? node.value.trim() : "";
}

function buildSecret() {
  const username = value("#cred-user").replace(/^@/, "");
  const auth = value("#cred-auth");
  const ct0 = value("#cred-ct0");
  const status = $("#cred-status");
  const out = $("#cred-out");
  const copy = $("#cred-copy");

  if (!username) return setStatus(status, "Add the handle the cookies belong to.", "err");
  if (!auth) return setStatus(status, "The auth_token cookie is missing.", "err");
  if (!ct0) return setStatus(status, "The ct0 cookie is missing.", "err");

  const secret = JSON.stringify([
    { username, cookies: `auth_token=${auth}; ct0=${ct0}` },
  ]);
  if (out) {
    out.value = secret;
    out.hidden = false;
  }
  if (copy) copy.disabled = false;
  setStatus(status, "Secret value built. Copy it, then paste it into the X_ACCOUNTS secret.", "ok");
}

async function copySecret() {
  const out = $("#cred-out");
  const status = $("#cred-status");
  if (!out || !out.value) return;
  out.focus();
  out.select();
  try {
    await navigator.clipboard.writeText(out.value);
    setStatus(status, "Copied. Paste it into the X_ACCOUNTS secret on GitHub.", "ok");
    return;
  } catch {
    /* fall through to the older path, which some browsers still allow on a click */
  }
  try {
    if (document.execCommand("copy")) {
      setStatus(status, "Copied. Paste it into the X_ACCOUNTS secret on GitHub.", "ok");
      return;
    }
  } catch {
    /* nothing else to try */
  }
  setStatus(status, "Copy was blocked. The value is selected: press Ctrl/Cmd+C.", "warn");
}

/** Wipe every field and the built value. Called by Lock and by Clear. */
export function clearFields() {
  FIELDS.forEach((sel) => {
    const node = $(sel);
    if (node) node.value = "";
  });
  const out = $("#cred-out");
  if (out) {
    out.value = "";
    out.hidden = true;
  }
  const copy = $("#cred-copy");
  if (copy) copy.disabled = true;
}

function reset(message) {
  clearFields();
  setStatus($("#cred-status"), message || "", "");
}
