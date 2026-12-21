// Turns one ExcelJS worksheet into a plain model the layout builder can work with:
// the printed region, visible columns and rows, merged cells, cell values and engine styles.
// Formulas are never executed: a formula cell only records its text (used as a hint).

import { resolveColor, isWhite } from "./colors.js";
import { decimalsOf } from "./bindings.js";

const MAX_ROWS = 400;
const MAX_COLS = 80;

export const colLetter = (n) => {
  let s = "";
  let x = n;
  while (x > 0) {
    const m = (x - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    x = Math.floor((x - 1) / 26);
  }
  return s;
};

export const colNumber = (letters) => [...letters.toUpperCase()].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);

export function parseRange(text) {
  const m = /^\$?([A-Za-z]+)\$?(\d+)(?::\$?([A-Za-z]+)\$?(\d+))?$/.exec(String(text).trim());
  if (!m) return null;
  const c0 = colNumber(m[1]);
  const r0 = Number(m[2]);
  return { c0, r0, c1: m[3] ? colNumber(m[3]) : c0, r1: m[4] ? Number(m[4]) : r0 };
}

const pxOfWidth = (w) => Math.floor(w * 7 + 0.5);

const BORDER_CSS = {
  thin: "1px solid", hair: "1px solid", medium: "2px solid", thick: "3px solid", double: "3px double",
  dotted: "1px dotted", dashed: "1px dashed", mediumDashed: "2px dashed", dashDot: "1px dashed", dashDotDot: "1px dashed",
  slantDashDot: "1px dashed", mediumDashDot: "2px dashed", mediumDashDotDot: "2px dashed",
};

function cellValue(cell) {
  const raw = cell.value;
  if (raw === null || raw === undefined || raw === "") return { kind: "empty" };
  if (raw instanceof Date) return { kind: "text", text: raw.toISOString().slice(0, 10) };
  if (typeof raw === "number") return { kind: "number", number: raw, text: String(raw) };
  if (typeof raw === "boolean") return { kind: "text", text: raw ? "TRUE" : "FALSE" };
  if (typeof raw === "string") return raw.trim() === "" ? { kind: "empty" } : { kind: "text", text: raw };
  if (typeof raw === "object") {
    if (raw.formula !== undefined || raw.sharedFormula !== undefined) return { kind: "formula", formula: String(raw.formula ?? raw.sharedFormula ?? "") };
    if (Array.isArray(raw.richText)) {
      const text = raw.richText.map((r) => r.text).join("");
      return text.trim() === "" ? { kind: "empty" } : { kind: "text", text };
    }
    if (raw.text !== undefined) return { kind: "text", text: String(raw.text) };
    if (raw.error) return { kind: "empty" };
  }
  return { kind: "empty" };
}

function borderCss(side, theme) {
  if (!side || !side.style) return null;
  const css = BORDER_CSS[side.style] || "1px solid";
  const color = resolveColor(side.color, theme) || "#000000";
  return `${css} ${color}`;
}

function styleOf(cell, theme, kind) {
  const st = {};
  const f = cell.font || {};
  if (f.size) st.size = f.size;
  if (f.bold) st.bold = true;
  if (f.italic) st.italic = true;
  const color = resolveColor(f.color, theme);
  if (color && color !== "#000000") st.color = color;
  const fill = cell.fill;
  if (fill && fill.type === "pattern" && fill.pattern === "solid") {
    const bg = resolveColor(fill.fgColor, theme);
    if (bg && !isWhite(bg)) st.fill = bg;
  }
  const a = cell.alignment || {};
  if (a.horizontal && a.horizontal !== "general") st.align = a.horizontal === "centerContinuous" ? "center" : a.horizontal === "justify" || a.horizontal === "fill" ? "left" : a.horizontal;
  else if (kind === "number" || kind === "formula") st.align = "right";
  if (a.vertical) st.valign = a.vertical === "center" ? "middle" : a.vertical;
  return { style: st, font: f.name || null };
}

export function readSheet(ws, { theme, regionText } = {}) {
  const defaultColW = Number(ws.properties?.defaultColWidth) || 8.43;
  const defaultRowH = Number(ws.properties?.defaultRowHeight) || 15;

  const colHidden = (c) => !!ws.getColumn(c).hidden;
  const colWidth = (c) => {
    const w = ws.getColumn(c).width;
    return pxOfWidth(w === undefined || w === null ? defaultColW : w);
  };
  const rowHidden = (r) => !!ws.getRow(r).hidden;
  const rowHeight = (r) => {
    const h = ws.getRow(r).height;
    return h === undefined || h === null ? defaultRowH : h;
  };

  // ----- the merged ranges -----
  const merges = (ws.model.merges || []).map(parseRange).filter(Boolean);

  // ----- region: the print area, else the used range trimmed to what holds content -----
  let region = null;
  const area = regionText || ws.pageSetup?.printArea;
  if (area) {
    const first = String(area).split(",")[0].split("!").pop();
    region = parseRange(first);
  }
  let regionSource = "print area";
  if (!region) {
    regionSource = "used range";
    let r0 = Infinity; let r1 = 0; let c0 = Infinity; let c1 = 0;
    const lastRow = Math.min(ws.rowCount, MAX_ROWS);
    for (let r = 1; r <= lastRow; r++) {
      const row = ws.getRow(r);
      row.eachCell({ includeEmpty: false }, (cell, c) => {
        if (c > 200) return;
        const v = cellValue(cell);
        const hasBorder = cell.border && Object.values(cell.border).some((b) => b && b.style);
        if (v.kind === "empty" && !hasBorder) return;
        r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c);
      });
    }
    if (r1 === 0) return { empty: true };
    region = { r0, r1, c0, c1 };
  }
  if (region.r1 - region.r0 + 1 > MAX_ROWS) region.r1 = region.r0 + MAX_ROWS - 1;
  if (region.c1 - region.c0 + 1 > MAX_COLS) region.c1 = region.c0 + MAX_COLS - 1;

  const rows = [];
  for (let r = region.r0; r <= region.r1; r++) if (!rowHidden(r)) rows.push({ r, heightPt: rowHeight(r) });
  const cols = [];
  for (let c = region.c0; c <= region.c1; c++) if (!colHidden(c)) cols.push({ c, px: colWidth(c) });
  const rowIndex = new Map(rows.map((x, i) => [x.r, i]));
  const colIndex = new Map(cols.map((x, j) => [x.c, j]));

  // ----- cells -----
  const grid = rows.map((row, i) => cols.map((col, j) => ({
    i, j, r: row.r, c: col.c, address: `${colLetter(col.c)}${row.r}`,
    covered: false, rowSpan: 1, colSpan: 1, kind: "empty", style: {}, font: null, numFmt: null, decimals: null,
  })));
  const fonts = new Map();

  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < cols.length; j++) {
      const target = grid[i][j];
      const cell = ws.getCell(target.r, target.c);
      const v = cellValue(cell);
      Object.assign(target, v);
      const s = styleOf(cell, theme, v.kind);
      target.style = s.style;
      target.font = s.font;
      target.numFmt = cell.numFmt || null;
      target.decimals = decimalsOf(cell.numFmt);
      target.rawBorder = cell.border || {};
      if (s.font) fonts.set(s.font, (fonts.get(s.font) || 0) + 1);
    }
  }

  // ----- merges (only visible rows/columns count towards a span) -----
  for (const m of merges) {
    const rs = []; const cs = [];
    for (let r = m.r0; r <= m.r1; r++) if (rowIndex.has(r)) rs.push(rowIndex.get(r));
    for (let c = m.c0; c <= m.c1; c++) if (colIndex.has(c)) cs.push(colIndex.get(c));
    if (!rs.length || !cs.length) continue;
    const master = grid[rs[0]][cs[0]];
    // a merge that starts above/left of the region keeps the part inside it; its value is read from the true master
    if (m.r0 < region.r0 || m.c0 < region.c0) {
      const real = ws.getCell(m.r0, m.c0);
      const v = cellValue(real);
      Object.assign(master, { kind: "empty", text: undefined, number: undefined, formula: undefined }, v);
      const s = styleOf(real, theme, v.kind);
      master.style = s.style; master.font = s.font;
    }
    master.rowSpan = rs.length;
    master.colSpan = cs.length;
    for (const i of rs) for (const j of cs) {
      if (i === rs[0] && j === cs[0]) continue;
      const slave = grid[i][j];
      slave.covered = true;
      slave.master = master;
    }
    // borders of a merged cell: top/left from the first cell, bottom/right from the last
    const last = grid[rs[rs.length - 1]][cs[cs.length - 1]];
    master.rawBorder = {
      top: master.rawBorder.top, left: master.rawBorder.left,
      bottom: last.rawBorder.bottom, right: last.rawBorder.right,
    };
  }

  for (const row of grid) for (const cell of row) {
    if (cell.covered) continue;
    const b = {};
    for (const side of ["top", "right", "bottom", "left"]) {
      const css = borderCss(cell.rawBorder?.[side], theme);
      if (css) b[side] = css;
    }
    if (Object.keys(b).length) cell.style = { ...cell.style, borders: b };
    delete cell.rawBorder;
  }
  for (const row of grid) for (const cell of row) delete cell.rawBorder;

  const colLeftPx = (colZeroBased) => {
    let x = 0;
    for (let c = 1; c <= colZeroBased; c++) x += colHidden(c) ? 0 : colWidth(c);
    return x;
  };
  const rowTopPt = (rowZeroBased) => {
    let y = 0;
    for (let r = 1; r <= rowZeroBased; r++) y += rowHidden(r) ? 0 : rowHeight(r);
    return y;
  };

  const pageSetup = ws.pageSetup || {};
  const font = [...fonts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "Calibri";
  return {
    region, regionSource, rows, cols, grid, font,
    orientation: pageSetup.orientation === "landscape" ? "landscape" : "portrait",
    colLeftPx, rowTopPt,
    totalWidthPx: cols.reduce((a, x) => a + x.px, 0),
    totalHeightPt: rows.reduce((a, x) => a + x.heightPt, 0),
  };
}
