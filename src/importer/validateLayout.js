// Server-side shape check for a layout saved from the editor. The frontend's layout engine does the
// detailed field checks; here we only make sure that what is stored is a well-formed, reasonably small
// layout that cannot break the renderer or fill the database.

const BLOCKS = new Set(["grid", "canvas", "text", "rule"]);
const ITEMS = new Set(["text", "box", "line", "image"]);
const MAX_BYTES = 1.5 * 1024 * 1024;
const MAX_TEXT = 2000;
const IMAGE_FIELD = /^images\.[A-Za-z0-9_]{1,30}$/;

export function checkLayout(layout) {
  const problems = [];
  if (!layout || typeof layout !== "object" || Array.isArray(layout)) return ["The layout must be an object."];
  if (layout.version !== 1) problems.push("The layout version must be 1.");
  if (!Array.isArray(layout.blocks) || layout.blocks.length === 0) return [...problems, "The layout needs at least one block."];
  if (layout.blocks.length > 60) problems.push("Too many blocks.");
  if (Buffer.byteLength(JSON.stringify(layout)) > MAX_BYTES) problems.push("The layout is too large.");

  const text = (v, where) => { if (v !== undefined && (typeof v !== "string" || v.length > MAX_TEXT)) problems.push(`${where}: text must be a string of at most ${MAX_TEXT} characters.`); };
  const rows = (list, where, depth = 0) => {
    if (!Array.isArray(list)) { problems.push(`${where}: rows must be a list.`); return; }
    if (depth > 3) { problems.push(`${where}: rows are nested too deeply.`); return; }
    list.forEach((row, i) => {
      const w = `${where}, row ${i + 1}`;
      if (!row || typeof row !== "object") { problems.push(`${w}: not a row.`); return; }
      if (row.repeat) {
        if (!["groups", "subjects"].includes(row.repeat)) problems.push(`${w}: unknown repeat "${row.repeat}".`);
        rows(row.rows, w, depth + 1);
        return;
      }
      if (!Array.isArray(row.cells)) { problems.push(`${w}: a row needs cells.`); return; }
      row.cells.forEach((c, k) => {
        const cw = `${w}, cell ${k + 1}`;
        if (!c || typeof c !== "object") { problems.push(`${cw}: not a cell.`); return; }
        text(c.text, cw);
        (c.parts || []).forEach((p) => text(p?.text, cw));
        if (c.legend !== undefined && !["subject", "overall"].includes(c.legend)) problems.push(`${cw}: unknown legend.`);
        if (c.image !== undefined && !/^images\.[A-Za-z0-9_]+$/.test(c.image)) problems.push(`${cw}: unknown picture field.`);
      });
    });
  };

  layout.blocks.forEach((b, i) => {
    const where = `Block ${i + 1}`;
    if (!b || !BLOCKS.has(b.type)) { problems.push(`${where}: unknown block type.`); return; }
    if (b.type === "grid") {
      if (!Array.isArray(b.cols) || b.cols.length === 0 || b.cols.length > 40) problems.push(`${where}: a grid needs 1 to 40 columns.`);
      rows(b.rows, where);
    } else if (b.type === "canvas") {
      if (!Array.isArray(b.items) || b.items.length > 80) { problems.push(`${where}: a canvas holds at most 80 items.`); return; }
      b.items.forEach((item, k) => {
        const w = `${where}, item ${k + 1}`;
        if (!item || !ITEMS.has(item.kind)) { problems.push(`${w}: unknown kind.`); return; }
        if (item.image !== undefined && !IMAGE_FIELD.test(item.image)) problems.push(`${w}: unknown picture field.`);
        for (const p of item.paragraphs || []) for (const r of p.runs || []) text(r?.text, w);
      });
    } else if (b.type === "text") text(b.text, where);
  });
  return problems.slice(0, 8);
}
