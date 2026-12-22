// Builds a report-card layout (the JSON the frontend's layout engine draws) from a sheet model.
//
//  * rows above and below the subject table become plain "grid" blocks;
//  * the subject table becomes one grid block with a repeating subject row (and, when the sheet has
//    them, repeating group rows); the sequence columns (SEQ1, SEQ2 ...) become one column that is
//    repeated once per assessment of the term;
//  * text boxes, lines and pictures that float over empty rows become "canvas" blocks;
//  * typed names, subjects, marks and totals are replaced by fields ({{student.fullName}} ...).
//    Formulas are never run; they only hint which field a cell stands for.

import { matchLabel, matchColumn, matchFormula, rewriteStaticText, escapeStatic, normalise } from "./bindings.js";

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const keyOf = (i, j) => `${i}:${j}`;
const isMaster = (c) => !c.covered;
const nonEmpty = (c) => c.kind !== "empty";

// ---------------------------------------------------------------------------------------------
// label -> value pairs
// ---------------------------------------------------------------------------------------------
function findValueCell(model, label, def) {
  const { grid } = model;
  const J = model.cols.length;
  const I = model.rows.length;
  const right = () => {
    let firstEmpty = null;
    for (let jj = label.j + label.colSpan; jj < J; jj++) {
      let c = grid[label.i][jj];
      if (c.covered) continue;
      if (c.kind === "empty") { if (!firstEmpty) firstEmpty = c; continue; }
      if (c.kind === "formula" || c.kind === "number") return c;
      if (matchLabel(c.text)) return firstEmpty;
      // a plain text right next to the label is its value; further away it belongs to something else
      return jj === label.j + label.colSpan ? c : firstEmpty;
    }
    return firstEmpty;
  };
  const below = () => {
    const ii = label.i + label.rowSpan;
    if (ii >= I) return null;
    let c = grid[ii][label.j];
    if (c.covered && c.master) c = c.master;
    if (c === label) return null;
    return c.kind === "text" && matchLabel(c.text) ? null : c;
  };
  return def.below ? below() || right() : right() || null;
}

function collectLabelBindings(model, ctx) {
  const bind = new Map();
  for (const row of model.grid) {
    for (const cell of row) {
      if (!isMaster(cell) || cell.kind !== "text") continue;
      const def = matchLabel(cell.text);
      if (!def) continue;
      const value = findValueCell(model, cell, def);
      if (def.none) {
        ctx.notes.push(`"${cell.text.trim()}" (${cell.address}) has no data in PandaEdu yet, so its value prints blank.`);
        continue;
      }
      if (!value || bind.has(keyOf(value.i, value.j))) continue;
      let tpl = def.tpl;
      if (def.upper) tpl = tpl.replace("}}", "|upper}}");
      if (value.decimals !== null && value.decimals !== undefined) tpl = tpl.replace(/fixed:\d/, `fixed:${value.decimals}`);
      bind.set(keyOf(value.i, value.j), { tpl, from: cell.address });
      if (def.suffix) {
        const next = (() => {
          for (let jj = value.j + value.colSpan; jj < model.cols.length; jj++) {
            const c = model.grid[value.i][jj];
            if (!c.covered) return c;
          }
          return null;
        })();
        if (next && next.kind === "text" && /^\s*\/\s*\d+(\.\d+)?\s*$/.test(next.text)) {
          bind.set(keyOf(next.i, next.j), { tpl: `/ {{${def.suffix}}}`, from: cell.address });
        }
      }
    }
  }
  return bind;
}

// ---------------------------------------------------------------------------------------------
// the subject table
// ---------------------------------------------------------------------------------------------
function detectHeader(model) {
  for (const row of model.grid) {
    const kinds = new Map();
    for (const cell of row) {
      if (!isMaster(cell) || cell.kind !== "text") continue;
      const kind = matchColumn(cell.text);
      if (!kind) continue;
      for (let k = 0; k < cell.colSpan; k++) kinds.set(cell.j + k, kind);
    }
    const set = new Set(kinds.values());
    if (set.has("subject") && set.size >= 3 && ["assessment", "total", "coefficient", "average"].some((k) => set.has(k))) {
      return { h: row[0].i, kinds };
    }
  }
  return null;
}

const GRAND = /^(grand total|total general|overall total|general total|total global)/;
const TOTAL = /^(sub ?total|total)\b/;

function classifyRows(model, header) {
  const { grid } = model;
  const dataKinds = new Set(["average", "coefficient", "total", "assessment", "rank", "remark"]);
  const out = [];
  for (let i = header.h + 1; i < grid.length; i++) {
    const cells = grid[i].filter((c) => isMaster(c) && nonEmpty(c));
    if (!cells.length) { out.push({ i, role: "blank" }); continue; }
    const texts = cells.filter((c) => c.kind === "text");
    const label = normalise(texts[0]?.text || "");
    const dataCells = cells.filter((c) => dataKinds.has(header.kinds.get(c.j)) && (c.kind === "formula" || c.kind === "number"));
    if (GRAND.test(label)) { out.push({ i, role: "grand" }); continue; }
    if (TOTAL.test(label)) { out.push({ i, role: "total" }); continue; }
    if (cells.length === 1 && cells[0].kind === "text") { out.push({ i, role: "heading" }); continue; }
    const subjectCell = cells.find((c) => header.kinds.get(c.j) === "subject");
    if (dataCells.length || (subjectCell && cells.length > 1)) { out.push({ i, role: "subject" }); continue; }
    out.push({ i, role: "other" });
  }
  return out;
}

// splits the classified rows into groups; returns the pieces the template is made of
function planTable(model, header, classes, ctx) {
  // the table ends at the grand total, else after the last row that still belongs to it
  let end = -1;
  let seenSubject = false;
  for (const c of classes) {
    if (c.role === "subject") seenSubject = true;
    if (c.role === "grand") { end = c.i; break; }
    if (c.role === "other" && seenSubject) break;
    if (c.role !== "blank") end = c.i;
  }
  if (end < 0) return null;
  const rows = classes.filter((c) => c.i <= end);

  const groups = [];
  let cur = null;
  let grand = null;
  const lead = []; // rows between the header and the first heading/subject
  for (const c of rows) {
    if (c.role === "heading") { cur = { heading: c, subjects: [], total: null, trailing: [] }; groups.push(cur); continue; }
    if (c.role === "subject") {
      if (!cur) { cur = { heading: null, subjects: [], total: null, trailing: [] }; groups.push(cur); }
      if (cur.total) { cur = { heading: null, subjects: [], total: null, trailing: [] }; groups.push(cur); }
      cur.subjects.push(c);
      continue;
    }
    if (c.role === "grand") { grand = c; continue; }
    if (c.role === "total") {
      if (cur && cur.subjects.length && !cur.total) cur.total = c;
      else grand = c;
      continue;
    }
    if (cur) cur.trailing.push(c);
    else lead.push(c);
  }
  const headed = groups.filter((g) => g.heading);
  const flat = headed.length === 0;
  // without headings the single total row is the grand total
  if (flat && groups.length === 1 && groups[0].total && !grand) { grand = groups[0].total; groups[0].total = null; }
  if (!groups.length) return null;
  return { groups, grand, flat, lead, endRow: end, headed: headed.length };
}

// ---------------------------------------------------------------------------------------------
// building rows
// ---------------------------------------------------------------------------------------------
const tplWithDecimals = (tpl, decimals) => (decimals === null || decimals === undefined ? tpl : tpl.replace(/fixed:\d/, `fixed:${decimals}`));

function cellStyle(cell, ctx) {
  const st = { ...cell.style };
  if (cell.font && cell.font !== ctx.pageFont) st.font = cell.font;
  return st;
}

function staticContent(cell, ctx) {
  if (cell.kind === "empty") return { text: "" };
  if (cell.kind === "formula") {
    const hint = matchFormula(cell.formula);
    if (hint) { ctx.countBound(hint.tpl); return { text: hint.tpl, tone: hint.tone }; }
    ctx.unbound.push(cell.address);
    return { text: "", unmapped: cell.address };
  }
  const raw = cell.kind === "number" ? String(cell.number) : cell.text;
  const label = cell.kind === "text" ? matchLabel(raw) : null;
  if (!label) {
    const rewritten = rewriteStaticText(raw, { schoolName: ctx.schoolName });
    if (rewritten.changed) {
      if (rewritten.parts) return { parts: rewritten.parts };
      ctx.countBound(rewritten.text);
      return { text: rewritten.text };
    }
  }
  return { text: escapeStatic(raw) };
}

function tableContent(cell, role, kind, ctx, header) {
  const dec = (d) => (cell.decimals !== null && cell.decimals !== undefined ? cell.decimals : d);
  const numeric = cell.kind === "formula" || cell.kind === "number";
  const upper = (t) => t && t === t.toUpperCase() && /[A-Z]/.test(t);

  if (role === "header") {
    if (kind === "assessment" && cell.kind === "text") { ctx.countBound("{{assessment.label}}"); return { text: "{{assessment.label}}" }; }
    return staticContent(cell, ctx);
  }
  if (role === "heading") {
    if (cell.kind === "text") { ctx.countBound("{{group.title}}"); return { text: "{{group.title}}" }; }
    return { text: "" };
  }
  if (role === "subject") {
    switch (kind) {
      case "subject": return { text: upper(cell.text) ? "{{subject.name|upper}}" : "{{subject.name}}" };
      case "teacher": return { text: upper(cell.text) ? "{{subject.teacher|upper}}" : "{{subject.teacher}}" };
      case "assessment": return { text: cell.decimals !== null && cell.decimals !== undefined ? `{{score|fixed:${cell.decimals}}}` : "{{score|trim:2}}" };
      case "average": return { text: `{{subject.average|fixed:${dec(2)}}}` };
      case "coefficient": return { text: "{{subject.coefficient}}" };
      case "total": return { text: `{{subject.total|fixed:${dec(2)}}}` };
      case "rank": return { text: "{{subject.rank|ordinal}}" };
      case "remark": return { text: "{{subject.remark}}" };
      default: return numeric ? { text: "" } : staticContent(cell, ctx);
    }
  }
  // total rows (group or grand)
  const g = role === "groupTotal";
  if (numeric || cell.kind === "empty") {
    if (kind === "coefficient" && numeric) return { text: g ? "{{group.totalCoef}}" : "{{summary.totalCoef}}" };
    if (kind === "total" && numeric) return { text: g ? `{{group.totalMarks|fixed:${dec(2)}}}` : `{{summary.grandTotal|fixed:${dec(2)}|dash}}` };
  }
  if (cell.kind === "formula" || cell.kind === "number") {
    const prev = ctx.leftText(cell);
    if (/^average|^moyenne/.test(normalise(prev))) return { text: g ? `{{group.average|fixed:${dec(2)}|dash}}` : `{{summary.average|fixed:${dec(2)}|dash}}` };
    ctx.unbound.push(cell.address);
    return { text: "", unmapped: cell.address };
  }
  return staticContent(cell, ctx);
}

export function buildLayout(model, shapes, ctx) {
  const { grid } = model;
  const I = model.rows.length;
  const J = model.cols.length;
  ctx.pageFont = model.font;
  ctx.countBound = (tpl) => {
    for (const m of String(tpl).matchAll(/\{\{\s*([^|}]+)/g)) ctx.bound[m[1].trim()] = (ctx.bound[m[1].trim()] || 0) + 1;
  };
  ctx.leftText = (cell) => {
    for (let jj = cell.j - 1; jj >= 0; jj--) {
      const c = grid[cell.i][jj];
      const m = c.covered ? c.master : c;
      if (m && m.kind === "text") return m.text;
      if (m && m.kind !== "empty") return "";
    }
    return "";
  };

  const bind = collectLabelBindings(model, ctx);

  // ----- table -----
  let table = null;
  const header = detectHeader(model);
  if (header) {
    const classes = classifyRows(model, header);
    const plan = planTable(model, header, classes, ctx);
    if (plan) {
      const assessJs = [...header.kinds.entries()].filter(([, k]) => k === "assessment").map(([j]) => j).sort((a, b) => a - b);
      // first contiguous run of assessment columns
      const run = [];
      for (const j of assessJs) {
        if (!run.length || j === run[run.length - 1] + 1) run.push(j);
        else break;
      }
      if (assessJs.length > run.length) ctx.warnings.push("Some sequence columns are not next to each other. Only the first group of sequence columns follows the school's assessments.");
      table = { header, plan, a0: run.length ? run[0] : -1, a1: run.length ? run[run.length - 1] : -1, startRow: header.h, endRow: plan.endRow };
    }
  }
  if (!table) ctx.warnings.push("No subject table was found (a row with Subjects, a mark column and Total or Coef). The card will have no marks.");

  // ----- row building -----
  const A0 = table?.a0 ?? -1;
  const A1 = table?.a1 ?? -1;
  const inGroup = (j) => A0 >= 0 && j >= A0 && j <= A1;

  function rawCells(i, role, tableRow) {
    const cells = [];
    for (let j = 0; j < J; j++) {
      const cell = grid[i][j];
      if (!isMaster(cell)) continue;
      const colEnd = j + cell.colSpan - 1;
      let rowSpan = cell.rowSpan;
      cells.push({ cell, j, colEnd, rowSpan });
    }
    return cells.map(({ cell, j, colEnd, rowSpan }) => {
      let content;
      const bound = bind.get(keyOf(cell.i, cell.j));
      if (tableRow) {
        const kind = table.header.kinds.get(j);
        content = tableContent(cell, role, kind, ctx, table.header);
      } else if (bound) {
        ctx.countBound(bound.tpl);
        content = { text: bound.tpl };
        const hint = cell.kind === "formula" ? matchFormula(cell.formula) : null;
        if (hint?.tone) content.tone = hint.tone;
      } else content = staticContent(cell, ctx);
      return { cell, j, colEnd, rowSpan, content };
    });
  }

  const toEngineRow = (i, role, tableRow) => {
    const raw = rawCells(i, role, tableRow);
    const out = [];
    for (const r of raw) {
      const { cell, j, colEnd, content } = r;
      let span = colEnd - j + 1;
      let each = false;
      if (tableRow && A0 >= 0) {
        let inter = 0;
        for (let x = j; x <= colEnd; x++) if (inGroup(x)) inter++;
        if (inter > 0) {
          if (span === 1) {
            if (j !== A0) continue; // the other sequence columns are generated
            each = true;
          } else {
            if (inter < A1 - A0 + 1 || j > A0) ctx.warnings.push(`Row ${cell.r}: a merged cell covers only some of the sequence columns; it now covers all of them.`);
            span = `${span - inter}+A`;
          }
        }
      }
      let rowSpan = r.rowSpan;
      if (tableRow && rowSpan > 1) { ctx.warnings.push(`Row ${cell.r}: a cell spanning several rows inside the subject table was shortened to one row.`); rowSpan = 1; }
      const out1 = {};
      if (content.parts) out1.parts = content.parts; else out1.text = content.text ?? "";
      if (each) out1.eachAssessment = true;
      if (span !== 1) out1.span = span;
      if (rowSpan > 1) out1.rowSpan = rowSpan;
      const st = cellStyle(cell, ctx);
      if (Object.keys(st).length) out1.style = st;
      if (content.tone) out1.tone = content.tone;
      if (content.unmapped) out1.unmapped = content.unmapped; // the editor lists these: a formula whose field is unknown
      out.push(out1);
    }
    // adjacent blank cells with the same look become one wider cell
    const merged = [];
    for (const c of out) {
      const prev = merged[merged.length - 1];
      const blank = (x) => x.text === "" && !x.parts && !x.rowSpan && !x.eachAssessment && typeof (x.span ?? 1) === "number" && !x.tone && !x.unmapped;
      if (prev && blank(prev) && blank(c) && JSON.stringify(prev.style || {}) === JSON.stringify(c.style || {})) prev.span = (prev.span ?? 1) + (c.span ?? 1);
      else merged.push({ ...c });
    }
    return { height: round(model.rows[i].heightPt, 2), cells: merged };
  };

  // ----- blocks -----
  const blocks = [];
  const plainCols = model.cols.map((c) => ({ w: c.px }));

  const bands = canvasBands(model, shapes, ctx, table);

  const pushPlain = (a, b) => {
    // rows a..b (inclusive) split around canvas bands
    let start = a;
    const flush = (to) => {
      if (to >= start) {
        const rows = [];
        for (let i = start; i <= to; i++) rows.push(toEngineRow(i, "static", false));
        // a row span must not leave the block
        rows.forEach((row, k) => {
          for (const c of row.cells) if (c.rowSpan && k + c.rowSpan > rows.length) { c.rowSpan = rows.length - k; if (c.rowSpan <= 1) delete c.rowSpan; }
        });
        blocks.push({ type: "grid", gap: 0, cols: plainCols, rows });
      }
    };
    for (let i = a; i <= b; i++) {
      const band = bands.find((x) => x.from === i);
      if (band) { flush(i - 1); blocks.push(band.block); i = band.to; start = i + 1; }
    }
    flush(b);
  };

  if (table) {
    if (table.startRow > 0) pushPlain(0, table.startRow - 1);
    blocks.push(buildTableBlock(table));
    if (table.endRow < I - 1) pushPlain(table.endRow + 1, I - 1);
  } else pushPlain(0, I - 1);

  function buildTableBlock(t) {
    const cols = [];
    for (let j = 0; j < J; j++) {
      if (t.a0 >= 0 && j === t.a0) {
        const group = model.cols.slice(t.a0, t.a1 + 1);
        cols.push({ w: Math.round(group.reduce((a, c) => a + c.px, 0) / group.length), eachAssessment: true });
        j = t.a1;
      } else cols.push({ w: model.cols[j].px });
    }
    const rows = [];
    rows.push(toEngineRow(t.startRow, "header", true));
    const { plan } = t;
    for (const r of plan.lead) rows.push(toEngineRow(r.i, "static", true));

    const first = plan.groups[0];
    const rowsOfGroup = (g, forTemplate) => {
      const inner = [];
      if (g.heading) inner.push(toEngineRow(g.heading.i, "heading", true));
      inner.push({ repeat: "subjects", rows: [toEngineRow(g.subjects[0].i, "subject", true)] });
      if (g.total) inner.push(toEngineRow(g.total.i, "groupTotal", true));
      return inner;
    };
    if (plan.flat) {
      rows.push({ repeat: "subjects", rows: [toEngineRow(first.subjects[0].i, "subject", true)] });
      for (const g of plan.groups) {
        if (g.total) rows.push(toEngineRow(g.total.i, "groupTotal", true));
        for (const r of g.trailing) rows.push(toEngineRow(r.i, "static", true));
      }
    } else {
      const inner = rowsOfGroup(first, true);
      // spacer rows after the first group's total belong to the repeated group when another group follows
      const spacers = plan.groups.length > 1 ? first.trailing : [];
      for (const r of spacers) inner.push(toEngineRow(r.i, "static", true));
      rows.push({ repeat: "groups", rows: inner });
      const last = plan.groups[plan.groups.length - 1];
      const extra = last.trailing.slice(plan.groups.length > 1 ? spacers.length : 0);
      for (const r of extra) rows.push(toEngineRow(r.i, "static", true));
    }
    if (plan.grand) rows.push(toEngineRow(plan.grand.i, "grandTotal", true));
    ctx.table = {
      headerRow: model.rows[t.startRow].r,
      groups: plan.headed,
      subjectRowsInSheet: plan.groups.reduce((a, g) => a + g.subjects.length, 0),
      assessmentColumns: t.a0 >= 0 ? t.a1 - t.a0 + 1 : 0,
      grandTotal: !!plan.grand,
    };
    return { type: "grid", gap: 0, cols, rows };
  }

  return blocks;
}

// ---------------------------------------------------------------------------------------------
// floating shapes -> canvas blocks over empty rows
// ---------------------------------------------------------------------------------------------
function canvasBands(model, shapes, ctx, table) {
  if (!shapes.length) return [];
  const { grid, rows } = model;
  const I = rows.length;
  const left0 = model.colLeftPx(model.region.c0 - 1);
  const top0 = model.rowTopPt(model.region.r0 - 1);
  const W = model.totalWidthPx;
  const H = model.totalHeightPt;
  const tops = [];
  let y = 0;
  for (const r of rows) { tops.push(y); y += r.heightPt; }

  const rect = (s) => {
    const x = model.colLeftPx(s.from.col) + s.from.colOff / 9525 - left0;
    const yy = model.rowTopPt(s.from.row) + s.from.rowOff / 12700 - top0;
    const w = s.ext ? s.ext.cx / 9525 : model.colLeftPx(s.to.col) + s.to.colOff / 9525 - left0 - x;
    const h = s.ext ? s.ext.cy / 12700 : model.rowTopPt(s.to.row) + s.to.rowOff / 12700 - top0 - yy;
    return { x, y: yy, w, h };
  };

  const rowEmpty = (i) => grid[i].every((c) => c.kind === "empty" && !Object.keys(c.style).some((k) => k === "fill" || k === "borders"));
  const rowAt = (yy) => {
    for (let i = 0; i < I; i++) if (yy >= tops[i] && yy < tops[i] + rows[i].heightPt) return i;
    return -1;
  };

  // maximal runs of empty rows
  const runs = [];
  for (let i = 0; i < I; i++) {
    if (!rowEmpty(i)) continue;
    if (table && i >= table.startRow && i <= table.endRow) continue;
    const last = runs[runs.length - 1];
    if (last && last.to === i - 1) last.to = i; else runs.push({ from: i, to: i, items: [] });
  }

  const dropped = [];
  for (const s of shapes) {
    const r = rect(s);
    // outside the printed region: not printed in Excel either
    if (r.x + r.w <= 0 || r.x >= W || r.y + r.h <= 0 || r.y >= H) { dropped.push(`${s.name} (outside the print area)`); continue; }
    // an empty frame that encloses the whole printed area has its border outside the page
    if ((s.kind === "box") && !s.fill && r.x <= 0 && r.y <= 0 && r.x + r.w >= W && r.y + r.h >= H) { dropped.push(`${s.name} (frame outside the print area)`); continue; }
    const i = rowAt(Math.max(0, r.y));
    const run = runs.find((x) => i >= x.from && i <= x.to);
    if (!run) { ctx.warnings.push(`"${s.name}" floats over cells that hold data, so it was left out.`); continue; }
    run.items.push({ s, r });
  }
  if (dropped.length) ctx.notes.push(`Left out because they are outside the print area: ${dropped.join(", ")}.`);

  const out = [];
  for (const run of runs) {
    if (!run.items.length) continue;
    const runTop = tops[run.from];
    const runH = tops[run.to] + rows[run.to].heightPt - runTop;
    const items = [];
    for (const { s, r } of run.items) {
      const item = {
        kind: s.kind === "text" || s.kind === "box" || s.kind === "line" || s.kind === "image" ? s.kind : "box",
        x: round((r.x / W) * 100, 3), y: round(r.y - runTop, 2), w: round((r.w / W) * 100, 3), h: round(r.h, 2),
      };
      if (s.rot) item.rotate = round(s.rot, 2);
      if (s.flipH) item.flipH = true;
      if (s.kind === "image") {
        const ref = ctx.imageRef(s.media);
        if (!ref) { ctx.warnings.push(`"${s.name}": this picture format is not supported and was left out. Use PNG or JPEG.`); continue; }
        item.image = `images.${ref}`;
        if (s.grayscale) item.grayscale = true;
      } else if (s.kind === "line") {
        item.line = s.line;
      } else {
        if (s.fill) item.fill = s.fill;
        if (s.line) item.line = s.line;
        if (s.kind === "text") {
          item.valign = s.valign;
          item.paragraphs = s.paragraphs.map((p) => ({
            align: p.align,
            runs: p.runs.flatMap((run) => {
              const style = {};
              if (run.size) style.size = run.size;
              if (run.bold) style.bold = true;
              if (run.italic) style.italic = true;
              if (run.color && run.color !== "#000000") style.color = run.color;
              const rewritten = rewriteStaticText(run.text, { schoolName: ctx.schoolName });
              if (rewritten.parts) return rewritten.parts.map((x) => ({ ...x, style }));
              if (rewritten.changed) ctx.countBound(rewritten.text);
              return [{ text: rewritten.changed ? rewritten.text : escapeStatic(run.text), style }];
            }),
          }));
        }
      }
      items.push(item);
      ctx.shapeCount[item.kind] = (ctx.shapeCount[item.kind] || 0) + 1;
    }
    if (items.length) out.push({ from: run.from, to: run.to, block: { type: "canvas", gap: 0, height: round(runH, 2), items } });
  }
  return out;
}
