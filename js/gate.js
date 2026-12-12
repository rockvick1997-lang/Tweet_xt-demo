/* The login gate. The page shell is public; the records are not.

   Two encrypted files can be published:
     data/latest.enc.json  the records themselves
     data/check.enc.json   a fixed marker, encrypted the same way, so a passphrase can be
                           verified and the dashboard opened before any scrape has run
                           (which is what makes the Credentials tab reachable at all).

   A wrong passphrase fails the AES-GCM tag check and the page says so, plainly. Nothing
   here keeps the passphrase or the key. */

import { $ } from "./dom.js";
import { getLatest, getCheck, stampOf } from "./api.js";
import { decryptPayload, hasData } from "./crypto.js";

const MARKER = "tweet_xt-passphrase-check";

let payloadEnv = null;
let checkEnv = null;
let loadError = null;
let onUnlock = null;
let busy = false;

export function stamp() {
  return stampOf(payloadEnv);
}

function mode() {
  if (hasData(payloadEnv)) return "payload";
  if (hasData(checkEnv)) return "check";
  return "none";
}

export async function init(handler) {
  onUnlock = handler;
  const form = $("#gate-form");
  if (form) form.addEventListener("submit", onSubmit);
  await fetchEnvelopes();
  show();
}

async function fetchEnvelopes() {
  const [payload, check] = await Promise.allSettled([getLatest(), getCheck()]);
  payloadEnv = payload.status === "fulfilled" ? payload.value : null;
  checkEnv = check.status === "fulfilled" ? check.value : null;
  loadError = payload.status === "rejected" && check.status === "rejected" ? payload.reason : null;
}

function setBusy(state) {
  busy = state;
  const submit = $("#gate-submit");
  const input = $("#gate-pass");
  if (submit) {
    submit.disabled = state;
    submit.textContent = state ? "Checking..." : "Unlock";
  }
  if (input) input.disabled = state;
}

function setError(message) {
  const node = $("#gate-error");
  if (!node) return;
  node.textContent = message || "";
  node.hidden = !message;
}

async function onSubmit(ev) {
  ev.preventDefault();
  if (busy) return;
  const input = $("#gate-pass");
  const passphrase = input ? input.value : "";
  if (!passphrase) {
    setError("Enter the passphrase first.");
    return;
  }
  setError("");
  setBusy(true);

  try {
    if (mode() === "payload") {
      const payload = await decryptPayload(payloadEnv, passphrase);
      payload.stamp = stampOf(payloadEnv);
      if (input) input.value = "";
      setBusy(false);
      onUnlock(payload, { shell: false });
      return;
    }

    const check = await decryptPayload(checkEnv, passphrase);
    if (!check || check.marker !== MARKER) throw new Error("bad-check");
    if (input) input.value = "";
    setBusy(false);
    onUnlock({ records: [], generated_at: null, query: null, run_url: null, stamp: null }, { shell: true });
  } catch (err) {
    setBusy(false);
    if (input) {
      input.value = "";
      input.focus();
    }
    if (err.message === "wrong-passphrase") {
      setError("That passphrase did not decrypt the file. Nothing was unlocked. Check it and try again.");
    } else if (err.message === "bad-check") {
      setError("That passphrase opened the file, but it is not this site's check file. Re-run the passphrase check workflow.");
    } else if (err.message === "no-data") {
      setError("There is no encrypted file to open yet.");
    } else {
      setError("Could not decrypt the file: " + err.message);
    }
  }
}

/** Show the gate, in whichever state applies. */
export function show() {
  document.body.classList.add("locked");
  setError("");
  setBusy(false);
  const input = $("#gate-pass");
  if (input) input.value = "";

  const form = $("#gate-form");
  const title = $("#gate-title");
  const text = $("#gate-text");
  const note = $("#gate-nodata");
  const current = mode();

  if (loadError) {
    if (form) form.hidden = true;
    if (title) title.textContent = "The encrypted file is not there";
    if (text) text.textContent = loadError.message;
    if (note) {
      note.hidden = false;
      note.textContent =
        "The scheduled job writes data/latest.enc.json and data/check.enc.json into this repository. Until they exist there is nothing to unlock.";
    }
    return;
  }

  if (current === "none") {
    if (form) form.hidden = true;
    if (title) title.textContent = "Nothing to unlock yet";
    if (text) {
      text.textContent = "The page is up, but no passphrase check has been published yet, so there is nothing to verify against.";
    }
    if (note) {
      note.hidden = false;
      note.textContent =
        "Set X_DATA_PASSPHRASE and DEMO_PUSH_TOKEN in the private repository, then run the Publish passphrase check workflow. It publishes data/check.enc.json, which lets this page verify your passphrase and open the dashboard so you can read the setup steps.";
    }
    return;
  }

  if (form) form.hidden = false;
  if (note) note.hidden = true;
  if (title) title.textContent = "Unlock the dashboard";

  if (current === "check") {
    if (text) {
      text.textContent =
        "No records have been published yet. Your passphrase opens the dashboard now so you can read the setup steps and the exact secret format; Results and Analytics fill in after the first scrape.";
    }
    if (note) {
      note.hidden = false;
      note.textContent = "The passphrase is checked against data/check.enc.json, a fixed marker encrypted the same way as the data.";
    }
  } else if (text) {
    text.textContent =
      "This page is public and anyone can read its HTML. The records are not: they are encrypted with your passphrase, and the decryption happens in this tab.";
  }
  if (input) input.focus();
}

export async function refresh() {
  await fetchEnvelopes();
  show();
}
