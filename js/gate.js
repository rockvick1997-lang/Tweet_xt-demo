/* The login gate. The page shell is public; the records are not. This screen asks for the
   passphrase, decrypts data/latest.enc.json in the browser and hands the payload to the
   dashboard. A wrong passphrase fails the AES-GCM tag check and says so, plainly. */

import { $ } from "./dom.js";
import { getEncrypted } from "./api.js";
import { decryptPayload, hasData } from "./crypto.js";

let envelope = null;
let loadError = null;
let onUnlock = null;
let busy = false;

export async function init(handler) {
  onUnlock = handler;
  const form = $("#gate-form");
  if (form) form.addEventListener("submit", onSubmit);
  await fetchEnvelope();
  show();
}

async function fetchEnvelope() {
  try {
    envelope = await getEncrypted();
    loadError = null;
  } catch (err) {
    envelope = null;
    loadError = err;
  }
}

function setBusy(state) {
  busy = state;
  const submit = $("#gate-submit");
  const input = $("#gate-pass");
  if (submit) {
    submit.disabled = state;
    submit.textContent = state ? "Decrypting…" : "Unlock";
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
    const payload = await decryptPayload(envelope, passphrase);
    if (input) input.value = "";
    setBusy(false);
    if (onUnlock) onUnlock(payload);
  } catch (err) {
    setBusy(false);
    if (input) {
      input.value = "";
      input.focus();
    }
    if (err.message === "wrong-passphrase") {
      setError("That passphrase did not decrypt the file. Nothing was unlocked. Check it and try again.");
    } else if (err.message === "no-data") {
      setError("There is no encrypted data to open yet.");
    } else {
      setError(`Could not decrypt the file: ${err.message}`);
    }
  }
}

/** Show the gate, in whichever of its three states applies. */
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

  if (loadError) {
    if (form) form.hidden = true;
    if (title) title.textContent = "The encrypted file is not there";
    if (text) text.textContent = loadError.message;
    if (note) {
      note.hidden = false;
      note.textContent = "The scheduled job writes data/latest.enc.json into this repository. Until that file exists there is nothing to unlock.";
    }
    return;
  }

  if (!hasData(envelope)) {
    if (form) form.hidden = true;
    if (title) title.textContent = "Nothing to unlock yet";
    if (text) text.textContent = "The page is up, but the scheduled scrape has not published an encrypted file yet.";
    if (note) {
      note.hidden = false;
      note.textContent = "The GitHub Actions job in the private repository encrypts its results with your passphrase and commits them here as data/latest.enc.json. Once that run finishes, reload this page and unlock it.";
    }
    return;
  }

  if (form) form.hidden = false;
  if (note) note.hidden = true;
  if (title) title.textContent = "Unlock the dashboard";
  if (text) {
    text.textContent = "This page is public and anyone can read its HTML. The records are not: they are encrypted with your passphrase, and the decryption happens in this tab.";
  }
  if (input) input.focus();
}

export async function refresh() {
  await fetchEnvelope();
  show();
}
