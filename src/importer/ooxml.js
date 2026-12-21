// Reads the parts of an .xlsx/.xlsm package that ExcelJS does not expose: the drawing layer
// (text boxes, lines, pictures that float over the cells) and the theme colours.
// Nothing here executes anything: macros (vbaProject.bin) are never opened.

import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { parseTheme, resolveDrawingColor } from "./colors.js";

const MAX_ENTRIES = 600;
const MAX_UNCOMPRESSED = 150 * 1024 * 1024;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseTagValue: false,
  trimValues: false,
  isArray: (name) => ["twoCellAnchor", "oneCellAnchor", "absoluteAnchor", "p", "r", "br", "Relationship", "sheet", "AlternateContent", "sp", "pic", "cxnSp"].includes(name),
});

const arr = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const num = (v, d = 0) => (v === undefined || v === null || v === "" || Number.isNaN(Number(v)) ? d : Number(v));

export async function openPackage(buffer) {
  if (!buffer || buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    const err = new Error("This is not an Excel .xlsx or .xlsm file. Open it in Excel and use Save As to save it as .xlsx.");
    err.statusCode = 400;
    throw err;
  }
  let zip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    const err = new Error("The file could not be opened. It may be damaged or password protected.");
    err.statusCode = 400;
    throw err;
  }
  const names = Object.keys(zip.files);
  if (names.length > MAX_ENTRIES) {
    const err = new Error("The workbook contains too many parts.");
    err.statusCode = 400;
    throw err;
  }
  let total = 0;
  for (const n of names) total += zip.files[n]?._data?.uncompressedSize || 0;
  if (total > MAX_UNCOMPRESSED) {
    const err = new Error("The workbook is too large once unpacked.");
    err.statusCode = 400;
    throw err;
  }
  return new Package(zip);
}

const join = (base, target) => {
  if (target.startsWith("/")) return target.slice(1);
  const parts = base.split("/");
  parts.pop();
  for (const seg of target.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== ".") parts.push(seg);
  }
  return parts.join("/");
};

class Package {
  constructor(zip) {
    this.zip = zip;
    this._sheets = null;
    this._theme = null;
  }

  async text(path) {
    const f = this.zip.file(path);
    return f ? f.async("string") : null;
  }

  async buffer(path) {
    const f = this.zip.file(path);
    return f ? f.async("nodebuffer") : null;
  }

  async rels(partPath) {
    const dir = partPath.split("/").slice(0, -1).join("/");
    const file = partPath.split("/").pop();
    const xml = await this.text(`${dir}/_rels/${file}.rels`);
    const map = new Map();
    if (!xml) return map;
    const doc = parser.parse(xml);
    for (const r of arr(doc.Relationships?.Relationship)) map.set(r["@_Id"], { type: r["@_Type"], target: join(partPath, r["@_Target"]) });
    return map;
  }

  async theme() {
    if (!this._theme) this._theme = parseTheme(await this.text("xl/theme/theme1.xml"));
    return this._theme;
  }

  // [{ name, state, path }] in workbook order
  async sheets() {
    if (this._sheets) return this._sheets;
    const wbXml = await this.text("xl/workbook.xml");
    if (!wbXml) return (this._sheets = []);
    const doc = parser.parse(wbXml);
    const rels = await this.rels("xl/workbook.xml");
    this._sheets = arr(doc.workbook?.sheets?.sheet).map((s) => ({
      name: s["@_name"],
      state: s["@_state"] || "visible",
      path: rels.get(s["@_id"])?.target || null,
    }));
    return this._sheets;
  }

  // Shapes that float over one worksheet: text boxes, lines, rectangles and pictures.
  // Coordinates are anchors (column/row plus offset in EMU) and sizes in EMU.
  async drawingShapes(sheetName) {
    const sheet = (await this.sheets()).find((s) => s.name === sheetName);
    if (!sheet?.path) return { shapes: [], skipped: 0 };
    const sheetRels = await this.rels(sheet.path);
    const drawing = [...sheetRels.values()].find((r) => /\/drawing$/.test(r.type));
    if (!drawing) return { shapes: [], skipped: 0 };
    const xml = await this.text(drawing.target);
    if (!xml) return { shapes: [], skipped: 0 };
    const drels = await this.rels(drawing.target);
    const theme = await this.theme();
    const doc = parser.parse(xml);
    const root = doc.wsDr || {};
    const shapes = [];
    let skipped = 0;

    const anchors = [...arr(root.twoCellAnchor), ...arr(root.oneCellAnchor)];
    skipped += arr(root.absoluteAnchor).length;
    for (const anchor of anchors) {
      let holder = anchor;
      // newer Excel wraps text boxes in mc:AlternateContent -> Choice -> sp
      const alt = arr(anchor.AlternateContent)[0];
      if (alt) holder = alt.Choice || alt.Fallback || anchor;
      const nodes = [
        ...arr(holder.sp).map((n) => ["sp", n]),
        ...arr(holder.pic).map((n) => ["pic", n]),
        ...arr(holder.cxnSp).map((n) => ["cxnSp", n]),
      ];
      if (!nodes.length) { if (holder.grpSp) skipped++; continue; }
      const [kind, node] = nodes[0];
      const shape = this._readShape(kind, node, anchor, drels, theme);
      if (shape) shapes.push(shape); // an empty, invisible box is simply ignored
    }
    return { shapes, skipped };
  }

  _readShape(kind, node, anchor, drels, theme) {
    const pos = (p) => (p ? { col: num(p.col), colOff: num(p.colOff), row: num(p.row), rowOff: num(p.rowOff) } : null);
    const from = pos(anchor.from);
    if (!from) return null;
    const to = pos(anchor.to);
    const spPr = node.spPr || {};
    const xfrm = spPr.xfrm || {};
    const ext = xfrm.ext ? { cx: num(xfrm.ext["@_cx"]), cy: num(xfrm.ext["@_cy"]) } : anchor.ext ? { cx: num(anchor.ext["@_cx"]), cy: num(anchor.ext["@_cy"]) } : null;
    const meta = {
      from, to, ext,
      rot: num(xfrm["@_rot"]) / 60000,
      flipH: xfrm["@_flipH"] === "1" || xfrm["@_flipH"] === "true",
      flipV: xfrm["@_flipV"] === "1" || xfrm["@_flipV"] === "true",
      name: (node.nvSpPr || node.nvPicPr || node.nvCxnSpPr || {}).cNvPr?.["@_name"] || kind,
    };
    const has = (o, k) => !!o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k);
    const ln = spPr.ln;
    // an explicit <a:ln> wins; without one the shape style's line reference decides (idx 0 = no line)
    const styleLine = num(node.style?.lnRef?.["@_idx"]) > 0;
    const lineOn = ln ? !has(ln, "noFill") : styleLine;
    const lineColor = (ln && resolveDrawingColor(ln.solidFill, theme)) || resolveDrawingColor(node.style?.lnRef, theme) || "#000000";
    const line = lineOn ? { color: lineColor, width: ln?.["@_w"] ? num(ln["@_w"]) / 12700 : 0.75 } : null;
    const fill = has(spPr, "noFill") ? null : spPr.solidFill ? resolveDrawingColor(spPr.solidFill, theme) : null;
    const geometry = spPr.prstGeom?.["@_prst"] || "rect";

    if (kind === "pic") {
      const rid = node.blipFill?.blip?.["@_embed"];
      const media = rid ? drels.get(rid)?.target : null;
      if (!media) return null;
      return { ...meta, kind: "image", media, grayscale: has(node.blipFill?.blip, "grayscl") };
    }
    if (kind === "cxnSp") return { ...meta, kind: "line", line: line || { color: "#000000", width: 0.75 } };

    const paragraphs = [];
    const body = node.txBody;
    for (const p of arr(body?.p)) {
      const runs = [];
      for (const r of arr(p.r)) {
        const text = r.t === undefined || r.t === null ? "" : typeof r.t === "object" ? r.t["#text"] || "" : String(r.t);
        if (!text) continue;
        const rp = r.rPr || {};
        runs.push({
          text,
          size: rp["@_sz"] ? num(rp["@_sz"]) / 100 : null,
          bold: rp["@_b"] === "1" || rp["@_b"] === "true",
          italic: rp["@_i"] === "1" || rp["@_i"] === "true",
          color: resolveDrawingColor(rp.solidFill, theme),
        });
      }
      const algn = p.pPr?.["@_algn"];
      if (runs.length) paragraphs.push({ align: algn === "ctr" ? "center" : algn === "r" ? "right" : "left", runs });
    }
    const anchorY = body?.bodyPr?.["@_anchor"];
    const hasText = paragraphs.length > 0;
    if (!hasText && !fill && !line) return null;
    return {
      ...meta,
      kind: hasText ? "text" : "box",
      geometry,
      paragraphs,
      valign: anchorY === "ctr" ? "middle" : anchorY === "b" ? "bottom" : "top",
      fill,
      line,
    };
  }
}
