/* Data view for the live build. There is no scrape form and no job here: this page shows
   what the last scheduled run published, and where it came from. The payload arrives
   already decrypted from the gate, so the only network call in this module is the
   "is there newer data?" check, which reads the file and compares a stamp. */

import { $, fmtInt, setStatus } from "./dom.js";
import { state, setRecords } from "./state.js";
import { getLatest, stampOf } from "./api.js";

let current = null;
let shellOnly = false;

export function meta() {
  return current;
}

/** Hand the decrypted payload to the dashboard. shell = opened with the check blob only. */
export function setPayload(payload, { shell = false } = {}) {
  current = payload && typeof payload === "object" ? payload : null;
  shellOnly = !!shell;
  const rows = current && Array.isArray(current.records) ? current.records : [];
  setRecords(rows, "tweet");
  paint();
}

export function reset() {
  current = null;
  shellOnly = false;
  setRecords([], "tweet");
  paint();
}

function shortStamp(iso) {
  if (!iso) return "never";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return String(iso);
  return d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function stamp(iso) {
  if (!iso) return "never";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return String(iso);
  return d.toLocaleString(undefined, {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", timeZoneName: "short",
  });
}

export function paint() {
  const count = state.records.length;

  const updated = $("#data-updated");
  if (updated) updated.textContent = current && current.generated_at ? stamp(current.generated_at) : "never";
  const countCell = $("#data-count");
  if (countCell) countCell.textContent = `${fmtInt(count)} record${count === 1 ? "" : "s"}`;
  const queryCell = $("#data-query");
  if (queryCell) queryCell.textContent = (current && current.query) || "—";

  const runCell = $("#data-run");
  if (runCell) {
    runCell.textContent = "";
    if (current && current.run_url && /^https:\/\//.test(current.run_url)) {
      const a = document.createElement("a");
      a.href = current.run_url;
      a.target = "_blank";
      a.rel = "noreferrer noopener";
      a.textContent = "the Actions run that wrote this file";
      runCell.append(a);
    } else {
      runCell.textContent = "—";
    }
  }

  const status = $("#data-status");
  if (shellOnly) {
    setStatus(
      status,
      "No scrape has published records yet. This dashboard is unlocked so you can use Credentials; Results and Analytics fill in after the first run.",
      "warn",
    );
  } else if (!count) {
    setStatus(status, "The encrypted file opened but holds no records. The next run should fill it.", "warn");
  } else {
    setStatus(status, `${fmtInt(count)} records published ${stamp(current && current.generated_at)}.`, "ok");
  }

  renderJobStrip();
}

/** Ask whether a newer encrypted file has been published since this tab unlocked. */
export async function checkForNew() {
  const status = $("#data-status");
  setStatus(status, "Checking data/latest.enc.json…");
  let fresh;
  try {
    fresh = await getLatest();
  } catch (err) {
    setStatus(status, `Could not read data/latest.enc.json: ${err.message}`, "err");
    return;
  }
  const freshStamp = stampOf(fresh);
  const loadedStamp = current && current.stamp ? current.stamp : null;
  if (!freshStamp) {
    setStatus(status, "No encrypted records have been published yet. This tab is unlocked with the passphrase check only.", "warn");
    return;
  }
  if (freshStamp === loadedStamp) {
    setStatus(status, `Already showing the newest published file (${fmtInt(state.records.length)} records).`, "ok");
    return;
  }
  setStatus(status, "A newer run has been published. Press Lock, then unlock again to load it in this tab.", "warn");
}

/** The top bar states what is loaded and when it landed; nothing here can run a job. */
export function renderJobStrip() {
  const dot = $("#job-dot");
  const label = $("#job-label");
  const count = state.records.length;
  if (dot) dot.className = `dot ${count ? "done" : "idle"}`;
  if (!label) return;
  if (!count) {
    label.textContent = shellOnly ? "Unlocked · no records published yet" : "Unlocked · no records in this file";
    return;
  }
  label.textContent = `Unlocked · ${fmtInt(count)} records · ${shortStamp(current && current.generated_at)}`;
}
