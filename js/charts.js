/* Hand-rolled charts. No library, no build step: DOM bars, inline SVG, one tooltip.
   Every renderer takes an empty-data branch and returns a readable empty state. */

import { h, svgEl, clear, fmtInt, fmtPct } from "./dom.js";

const COLORS = ["#4b9fff", "#46c08a", "#e7b84b", "#e5725f", "#7cc4ff", "#8ad7b3", "#f0cf83", "#f09b8b", "#9aa7bd", "#5a6a85"];

export function colorAt(i) {
  return COLORS[i % COLORS.length];
}

/* ------------------------------------------------------------------ tooltip */
let tipEl = null;
let tipHideTimer = null;

function tipNode() {
  if (!tipEl) tipEl = document.getElementById("chart-tip");
  return tipEl;
}

export function showTip(title, value, x, y) {
  const node = tipNode();
  if (!node) return;
  clearTimeout(tipHideTimer);
  clear(node);
  node.append(h("div", { class: "tip-title", text: title }));
  if (value) node.append(h("div", { class: "tip-value", text: value }));
  node.hidden = false;
  const pad = 12;
  const rect = node.getBoundingClientRect();
  let left = x + pad;
  let top = y + pad;
  if (left + rect.width > window.innerWidth - 8) left = x - rect.width - pad;
  if (top + rect.height > window.innerHeight - 8) top = y - rect.height - pad;
  node.style.left = `${Math.max(8, left)}px`;
  node.style.top = `${Math.max(8, top)}px`;
}

export function hideTip() {
  tipHideTimer = setTimeout(() => {
    const node = tipNode();
    if (node) node.hidden = true;
  }, 40);
}

/** Attach hover + keyboard tooltip behaviour to any element. */
export function bindTip(node, title, value) {
  node.addEventListener("mouseenter", (ev) => showTip(title, value, ev.clientX, ev.clientY));
  node.addEventListener("mousemove", (ev) => showTip(title, value, ev.clientX, ev.clientY));
  node.addEventListener("mouseleave", hideTip);
  node.addEventListener("focus", () => {
    const r = node.getBoundingClientRect();
    showTip(title, value, r.left + r.width / 2, r.bottom);
  });
  node.addEventListener("blur", hideTip);
  if (!node.hasAttribute("aria-label")) node.setAttribute("aria-label", value ? `${title}: ${value}` : title);
}

export function emptyChart(message) {
  return h("div", { class: "empty-chart", text: message });
}

/* ------------------------------------------------------------- horizontal */
export function hbars(container, { items, empty, format = fmtInt, unit = "" }) {
  clear(container);
  if (!items || !items.length) {
    container.append(emptyChart(empty || "No data in this selection."));
    return;
  }
  const max = Math.max(...items.map((i) => i.value), 1);
  const list = h("div", { class: "bars", role: "list" });
  items.forEach((item) => {
    const pct = Math.max(1.5, (item.value / max) * 100);
    const row = h("div", { class: "bar-row", role: "listitem", tabindex: "0" },
      h("span", { class: "bar-label", text: item.label, title: item.label }),
      h("span", { class: "bar-track" }, h("i", { class: "bar-fill", style: { width: `${pct}%` } })),
      h("span", { class: "bar-value", text: format(item.value) }),
    );
    bindTip(row, item.label, `${format(item.value)}${unit}`);
    list.append(row);
  });
  container.append(list);
}

/* ------------------------------------------------------------------ columns */
export function columns(container, { points, empty, height = 170, format = fmtInt, xLabelEvery, unit = "" }) {
  clear(container);
  if (!points || !points.length) {
    container.append(emptyChart(empty || "No data in this selection."));
    return;
  }
  const W = 640;
  const H = height;
  const padL = 34;
  const padB = 22;
  const padT = 8;
  const plotW = W - padL - 8;
  const plotH = H - padB - padT;
  const max = Math.max(...points.map((p) => p.value), 1);
  const step = plotW / points.length;
  const barW = Math.max(1.5, Math.min(26, step * 0.68));

  const svg = svgEl("svg", {
    viewBox: `0 0 ${W} ${H}`,
    role: "img",
    "aria-label": `${points.length} columns, highest ${format(max)}`,
  });

  // y grid (0, half, max)
  [0, 0.5, 1].forEach((f) => {
    const y = padT + plotH - f * plotH;
    svg.append(svgEl("line", { class: "col-axis", x1: padL, x2: W - 8, y1: y, y2: y, opacity: f === 0 ? 1 : 0.5 }));
    svg.append(svgEl("text", { class: "col-tick", x: padL - 6, y: y + 3, "text-anchor": "end" },
      f === 1 ? format(max) : f === 0.5 ? format(Math.round(max / 2)) : "0"));
  });

  const every = xLabelEvery || Math.max(1, Math.ceil(points.length / 9));

  points.forEach((p, i) => {
    const x = padL + i * step + (step - barW) / 2;
    const barH = max ? (p.value / max) * plotH : 0;
    const y = padT + plotH - barH;
    const bar = svgEl("rect", {
      class: "col-bar",
      x, y: Math.max(y, padT),
      width: barW,
      height: Math.max(barH, p.value > 0 ? 1.5 : 0),
      rx: Math.min(2, barW / 2),
      tabindex: "0",
      "aria-label": `${p.label}: ${format(p.value)}${unit}`,
    });
    bindTip(bar, p.label, `${format(p.value)}${unit}`);
    svg.append(bar);
    if (i % every === 0) {
      svg.append(svgEl("text", {
        class: "col-tick", x: x + barW / 2, y: H - 6, "text-anchor": "middle",
      }, p.short || p.label));
    }
  });

  container.append(svg);
}

/* ----------------------------------------------------------------- heatmap */
export function heatmap(container, { grid, empty, dayNames, format = fmtInt }) {
  clear(container);
  const total = grid.flat().reduce((a, b) => a + b, 0);
  if (!total) {
    container.append(emptyChart(empty || "No dated records to place on the grid."));
    return;
  }
  const max = Math.max(...grid.flat(), 1);
  const days = dayNames || ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const wrap = h("div", { class: "heat" });

  wrap.append(h("div", { class: "heat-hours" },
    h("span", {}),
    ...Array.from({ length: 24 }, (_, hr) =>
      h("span", { text: hr % 3 === 0 ? String(hr).padStart(2, "0") : "" }))));

  days.forEach((day, d) => {
    const row = h("div", { class: "heat-row" }, h("span", { class: "heat-day", text: day }));
    for (let hr = 0; hr < 24; hr += 1) {
      const value = grid[d][hr];
      const alpha = value ? 0.18 + 0.82 * (value / max) : 0;
      const cell = h("div", {
        class: "heat-cell",
        tabindex: "0",
        style: { background: value ? `rgba(75,159,255,${alpha.toFixed(3)})` : "" },
      });
      bindTip(cell, `${day} ${String(hr).padStart(2, "0")}:00`, `${format(value)} posts`);
      row.append(cell);
    }
    wrap.append(row);
  });

  wrap.append(h("div", { class: "heat-legend" },
    h("span", { text: "0" }),
    ...[0.15, 0.35, 0.55, 0.75, 1].map((a) => h("i", { style: { background: `rgba(75,159,255,${a})` } })),
    h("span", { text: `${format(max)} posts` })));

  container.append(wrap);
}

/* ------------------------------------------------------------------- donut */
export function donut(container, { slices, empty, centerLabel, format = fmtInt }) {
  clear(container);
  const items = (slices || []).filter((s) => s.value > 0);
  if (!items.length) {
    container.append(emptyChart(empty || "No data in this selection."));
    return;
  }
  const total = items.reduce((a, s) => a + s.value, 0);
  const size = 168;
  const r = 62;
  const cx = size / 2;
  const cy = size / 2;
  const C = 2 * Math.PI * r;

  const svg = svgEl("svg", {
    class: "donut", width: size, height: size, viewBox: `0 0 ${size} ${size}`,
    role: "img", "aria-label": `${items.length} slices, ${format(total)} total`,
  });
  svg.append(svgEl("circle", { cx, cy, r, fill: "none", stroke: "#10131a", "stroke-width": 20 }));

  let offset = 0;
  items.forEach((slice, i) => {
    const len = (slice.value / total) * C;
    const arc = svgEl("circle", {
      cx, cy, r, fill: "none",
      stroke: colorAt(i),
      "stroke-width": 20,
      "stroke-dasharray": `${Math.max(len - 1.5, 0.5)} ${C - Math.max(len - 1.5, 0.5)}`,
      "stroke-dashoffset": -offset,
      transform: `rotate(-90 ${cx} ${cy})`,
      tabindex: "0",
      "aria-label": `${slice.label}: ${format(slice.value)} (${fmtPct((slice.value / total) * 100)})`,
    });
    bindTip(arc, slice.label, `${format(slice.value)} · ${fmtPct((slice.value / total) * 100)}`);
    svg.append(arc);
    offset += len;
  });

  if (centerLabel) {
    svg.append(svgEl("text", {
      x: cx, y: cy - 2, "text-anchor": "middle",
      fill: "#e6e9ef", "font-size": "15", "font-weight": "600",
    }, format(total)));
    svg.append(svgEl("text", {
      x: cx, y: cy + 14, "text-anchor": "middle", fill: "#98a1b3", "font-size": "9",
      "letter-spacing": "0.6",
    }, String(centerLabel).toUpperCase()));
  }

  const legend = h("div", { class: "donut-legend" });
  items.forEach((slice, i) => {
    legend.append(h("div", { class: "legend-row" },
      h("span", { class: "legend-swatch", style: { background: colorAt(i) } }),
      h("span", { class: "legend-name", text: slice.label, title: slice.label }),
      h("span", { class: "legend-val", text: `${format(slice.value)} · ${fmtPct((slice.value / total) * 100, 0)}` })));
  });

  container.append(h("div", { class: "donut-wrap" }, svg, legend));
}

/* ---------------------------------------------------------------- mix bar */
export function mixbar(container, { segments, empty, format = fmtInt }) {
  clear(container);
  const items = (segments || []).filter((s) => s.value > 0);
  const total = items.reduce((a, s) => a + s.value, 0);
  if (!items.length || !total) {
    container.append(emptyChart(empty || "No data in this selection."));
    return;
  }
  const bar = h("div", { class: "mix", role: "img", "aria-label": items.map((s) => `${s.label} ${fmtPct((s.value / total) * 100, 0)}`).join(", ") });
  const legend = h("div", { class: "mix-legend" });
  items.forEach((seg, i) => {
    const pct = (seg.value / total) * 100;
    const part = h("span", {
      class: "mix-seg", tabindex: "0",
      style: { width: `${pct}%`, background: colorAt(i) },
    });
    bindTip(part, seg.label, `${format(seg.value)} · ${fmtPct(pct, 1)}`);
    bar.append(part);
    legend.append(h("div", { class: "legend-row" },
      h("span", { class: "legend-swatch", style: { background: colorAt(i) } }),
      h("span", { class: "legend-name", text: seg.label }),
      h("span", { class: "legend-val", text: `${format(seg.value)} · ${fmtPct(pct, 0)}` })));
  });
  container.append(bar, legend);
}

/* ---------------------------------------------------------------- scatter */
export function scatter(container, {
  points, empty, xDomain, yDomain, xTicks, yTicks, xLabel, yLabel,
  logX = false, logY = false, radius = 3.4, tipTitle = (p) => p.label, tipValue = (p) => p.value,
}) {
  clear(container);
  const pts = (points || []).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!pts.length) {
    container.append(emptyChart(empty || "No data in this selection."));
    return;
  }
  const W = 640;
  const H = 320;
  const padL = 54;
  const padR = 14;
  const padT = 12;
  const padB = 40;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xd = xDomain || [Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.x))];
  const yd = yDomain || [Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.y))];
  if (xd[0] === xd[1]) { xd[0] -= 1; xd[1] += 1; }
  if (yd[0] === yd[1]) { yd[0] -= 1; yd[1] += 1; }

  const tx = (v) => (logX ? Math.log10(Math.max(v, 1)) : v);
  const ty = (v) => (logY ? Math.log10(Math.max(v, 1)) : v);
  const [x0, x1] = [tx(xd[0]), tx(xd[1])];
  const [y0, y1] = [ty(yd[0]), ty(yd[1])];
  const sx = (v) => padL + ((tx(v) - x0) / (x1 - x0 || 1)) * plotW;
  const sy = (v) => padT + plotH - ((ty(v) - y0) / (y1 - y0 || 1)) * plotH;

  const svg = svgEl("svg", {
    viewBox: `0 0 ${W} ${H}`, role: "img",
    "aria-label": `${pts.length} points, ${xLabel} against ${yLabel}`,
  });

  (yTicks || []).forEach((t) => {
    const y = sy(t);
    svg.append(svgEl("line", { class: "sc-grid", x1: padL, x2: W - padR, y1: y, y2: y }));
    svg.append(svgEl("text", { class: "sc-tick", x: padL - 7, y: y + 3, "text-anchor": "end" }, fmtTick(t)));
  });
  (xTicks || []).forEach((t) => {
    const x = sx(t);
    svg.append(svgEl("line", { class: "sc-grid", x1: x, x2: x, y1: padT, y2: padT + plotH }));
    svg.append(svgEl("text", { class: "sc-tick", x, y: H - padB + 14, "text-anchor": "middle" }, fmtTick(t)));
  });

  svg.append(svgEl("line", { class: "sc-axis", x1: padL, x2: W - padR, y1: padT + plotH, y2: padT + plotH }));
  svg.append(svgEl("line", { class: "sc-axis", x1: padL, x2: padL, y1: padT, y2: padT + plotH }));
  svg.append(svgEl("text", { class: "sc-label", x: padL + plotW / 2, y: H - 6, "text-anchor": "middle" }, xLabel));
  svg.append(svgEl("text", {
    class: "sc-label", x: 14, y: padT + plotH / 2, "text-anchor": "middle",
    transform: `rotate(-90 14 ${padT + plotH / 2})`,
  }, yLabel));

  pts.forEach((p) => {
    const dot = svgEl("circle", {
      class: "sc-dot", cx: sx(p.x), cy: sy(p.y), r: radius, tabindex: "0",
      "aria-label": `${tipTitle(p)}: ${tipValue(p)}`,
    });
    bindTip(dot, tipTitle(p), tipValue(p));
    svg.append(dot);
  });

  container.append(svg);
}

function fmtTick(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return String(v);
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}k`;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
