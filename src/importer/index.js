// Excel report-card importer.
//
//   listSheets(buffer)                         -> which sheets look like a report card
//   importWorkbook(buffer, { sheetName, schoolName })
//        -> { sheetName, layout, warnings, notes, report, images }
//
// The uploaded file is only a blueprint: it is read once, its look is copied into a layout JSON
// (the shape the frontend's layout engine draws) and the pictures are returned separately.
// Formulas and macros are never executed. Supported: .xlsx and .xlsm.

import ExcelJS from "exceljs";
import { openPackage } from "./ooxml.js";
import { readSheet, colLetter } from "./sheetModel.js";
import { buildLayout } from "./buildLayout.js";
import { matchLabel, matchColumn } from "./bindings.js";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MARGIN_MM = 8;
const IMAGE_TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

async function loadWorkbook(buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw fail("The workbook could not be read. Save it again from Excel as .xlsx and retry.");
  }
  return wb;
}

function scoreSheet(ws) {
  let score = 0;
  const lastRow = Math.min(ws.rowCount, 150);
  for (let r = 1; r <= lastRow; r++) {
    ws.getRow(r).eachCell({ includeEmpty: false }, (cell, c) => {
      if (c > 60) return;
      const v = cell.value;
      const text = typeof v === "string" ? v : v && typeof v === "object" && Array.isArray(v.richText) ? v.richText.map((x) => x.text).join("") : null;
      if (!text) return;
      if (matchLabel(text)) score += 1;
      if (matchColumn(text)) score += 2;
    });
  }
  if (ws.pageSetup?.printArea) score += 4;
  if (/report|card|bulletin|bilan|progress/i.test(ws.name)) score += 8;
  if (/database|statist|stat\b|data|sheet\d/i.test(ws.name)) score -= 12;
  return score;
}

export async function listSheets(buffer) {
  const pkg = await openPackage(buffer);
  const wb = await loadWorkbook(buffer);
  const meta = await pkg.sheets();
  const out = [];
  for (const ws of wb.worksheets) {
    const info = meta.find((m) => m.name === ws.name);
    const { shapes } = await pkg.drawingShapes(ws.name);
    out.push({
      name: ws.name,
      state: ws.state || info?.state || "visible",
      hasPrintArea: !!ws.pageSetup?.printArea,
      shapes: shapes.length,
      score: scoreSheet(ws),
    });
  }
  const visible = out.filter((s) => s.state === "visible");
  const top = Math.max(0, ...visible.map((s) => s.score));
  // the first sheet that scores nearly as high as the best one (term sheets are usually near-identical)
  const pick = top > 0 ? visible.find((s) => s.score >= top * 0.9) : null;
  return out.map((s) => ({ ...s, suggested: !!pick && s.name === pick.name }));
}

export async function importWorkbook(buffer, { sheetName, schoolName } = {}) {
  const pkg = await openPackage(buffer);
  const wb = await loadWorkbook(buffer);
  const sheets = await listSheets(buffer);
  const chosen = sheetName || sheets.find((s) => s.suggested)?.name || sheets.find((s) => s.state === "visible")?.name;
  const ws = chosen ? wb.getWorksheet(chosen) : null;
  if (!ws) throw fail(sheetName ? `There is no sheet called "${sheetName}" in this workbook.` : "The workbook has no sheets.");

  const theme = await pkg.theme();
  const model = readSheet(ws, { theme });
  if (model.empty) throw fail(`The sheet "${ws.name}" is empty. Choose the sheet that holds the report card.`);
  const { shapes, skipped } = await pkg.drawingShapes(ws.name);

  const mediaRefs = new Map();
  const ctx = {
    warnings: [], notes: [], bound: {}, unbound: [], shapeCount: {}, schoolName, table: null,
    imageRef(path) {
      const ext = String(path).split(".").pop().toLowerCase();
      if (!IMAGE_TYPES[ext]) return null;
      if (!mediaRefs.has(path)) mediaRefs.set(path, `img${mediaRefs.size + 1}`);
      return mediaRefs.get(path);
    },
  };
  if (skipped) ctx.notes.push(`${skipped} drawing object(s) (grouped shapes or fixed-position objects) are not supported and were left out.`);

  const blocks = buildLayout(model, shapes, ctx);
  if (!blocks.length) throw fail("Nothing could be read from this sheet.");

  const pageWidthMm = model.orientation === "landscape" ? 297 : 210;
  const printablePt = ((pageWidthMm - 2 * MARGIN_MM) / 25.4) * 72;
  const sheetWidthPt = model.totalWidthPx * 0.75;
  const scale = Math.round((printablePt / sheetWidthPt) * 1000) / 1000;
  const font = model.font;
  const layout = {
    version: 1,
    name: ws.name,
    page: {
      size: "A4",
      orientation: model.orientation,
      marginMm: MARGIN_MM,
      fontFamily: `"${font}", Calibri, Carlito, Arial, Helvetica, sans-serif`,
      fontSize: 11,
      scale,
      printScale: scale,
      fit: { rowPx: 14.7, offsetPx: 0 },
    },
    blocks,
  };

  if (model.font && !/^(calibri|arial|helvetica|times new roman|verdana|tahoma|georgia|cambria|carlito)$/i.test(model.font)) {
    ctx.notes.push(`The sheet uses the font "${model.font}". Computers that do not have it will show a similar font.`);
  }
  if (ctx.unbound.length) {
    ctx.warnings.push(`${ctx.unbound.length} formula cell(s) were not recognised and print blank: ${ctx.unbound.slice(0, 12).join(", ")}${ctx.unbound.length > 12 ? " ..." : ""}.`);
  }

  const images = [];
  for (const [path, ref] of mediaRefs) {
    const buf = await pkg.buffer(path);
    if (!buf) continue;
    const ext = path.split(".").pop().toLowerCase();
    images.push({ ref, mime: IMAGE_TYPES[ext], ext, name: path.split("/").pop(), buffer: buf });
  }

  const report = {
    sheetName: ws.name,
    region: `${colLetter(model.region.c0)}${model.region.r0}:${colLetter(model.region.c1)}${model.region.r1}`,
    regionSource: model.regionSource,
    columns: model.cols.length,
    rows: model.rows.length,
    table: ctx.table,
    boundFields: ctx.bound,
    shapes: ctx.shapeCount,
    images: images.length,
    scale,
  };
  return { sheetName: ws.name, layout, warnings: ctx.warnings, notes: ctx.notes, report, images, sheets };
}
