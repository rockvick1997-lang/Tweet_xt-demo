/* Data view for the live build. There is no scrape form and no job here: this page shows
   what the last scheduled run published, and where it came from. The payload arrives
   already decrypted from the gate, so nothing in this module touches the network. */

import { $, fmtInt, setStatus } from "./dom.js";
import { state, setRecords } from "./state.js";

let current = null;

export function meta() {
  return current;
}

/** Hand the decrypted payload to the dashboard. */
export function setPayload(payload) {
  current = payload && typeof payload === "object" ? payload : null;
  const rows = current && Array.isArray(current.records) ? current.records : [];
  setRecords(rows, "tweet");
  paint();
}

export function reset() {
  current = null;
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
  if (updated) updated.textContent = current ? stamp(current.generated_at) : "never";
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
  if (!count) {
    setStatus(status, "The encrypted file opened but holds no records. The next run should fill it.", "warn");
  } else {
    setStatus(status, `${fmtInt(count)} records published ${stamp(current && current.generated_at)}.`, "ok");
  }

  renderJobStrip();
}

/** The top bar states what is loaded and when it landed; nothing here can run a job. */
export function renderJobStrip() {
  const dot = $("#job-dot");
  const label = $("#job-label");
  const count = state.records.length;
  if (dot) dot.className = `dot ${count ? "done" : "idle"}`;
  if (!label) return;
  if (!count) {
    label.textContent = "Unlocked · no records in this file";
    return;
  }
  label.textContent = `Unlocked · ${fmtInt(count)} records · ${shortStamp(current && current.generated_at)}`;
}
