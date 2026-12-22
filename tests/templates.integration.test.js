// Integration checks for /templates and /assets. Needs a running API on a test database and an Excel
// report card (any .xlsx/.xlsm with a subject table):
//
//   API_URL=http://localhost:3000/api/v1 SUPER_EMAIL=... SUPER_PASSWORD=... CARD_FILE=path/to/card.xlsm \
//     node --test tests/templates.integration.test.js
//
// Without API_URL every test is skipped. Without CARD_FILE a small workbook is built in memory.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ExcelJS from "exceljs";

const API = process.env.API_URL;
const skip = !API;
const run = (Date.now() + 13).toString(36);
const ctx = {};

async function call(method, path, token, body, headers = {}) {
  const isBuf = Buffer.isBuffer(body);
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { ...(body && !isBuf ? { "Content-Type": "application/json" } : {}), ...(isBuf ? { "Content-Type": "application/octet-stream" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? (isBuf ? body : JSON.stringify(body)) : undefined,
  });
  const type = res.headers.get("content-type") || "";
  return { status: res.status, type, body: type.includes("json") ? await res.json().catch(() => ({})) : Buffer.from(await res.arrayBuffer()) };
}
const login = async (email, password) => (await call("POST", "/auth/login", null, { email, password })).body.data.token;

async function sampleWorkbook() {
  if (process.env.CARD_FILE) return fs.readFileSync(process.env.CARD_FILE);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Card");
  ws.getCell("A1").value = "FULL NAMES:"; ws.getCell("B1").value = "Sample";
  ["Subjects", "SEQ1", "SEQ2", "AV", "Coef", "Total"].forEach((h, i) => { ws.getCell(3, i + 1).value = h; });
  ws.getCell("A4").value = "ENGLISH"; ws.getCell("B4").value = 10; ws.getCell("C4").value = 12; ws.getCell("E4").value = 5;
  ws.getCell("A5").value = "TOTAL"; ws.getCell("E5").value = { formula: "SUM(E4:E4)" }; ws.getCell("F5").value = { formula: "SUM(F4:F4)" };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// a 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==", "base64");

test("setup: two schools", { skip }, async () => {
  const superToken = await login(process.env.SUPER_EMAIL, process.env.SUPER_PASSWORD);
  const mk = async (tag) => {
    const r = await call("POST", "/super/schools", superToken, {
      name: `Tpl School ${tag} ${run}`, code: `P${tag}${run}`.toUpperCase().slice(0, 18), address: "Mutengene", phone: "670000000",
      admin: { firstName: "Ada", lastName: "Admin", email: `admin-${tag}-${run}@tp.test`, password: "AdminPass12345" },
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return login(`admin-${tag}-${run}@tp.test`, "AdminPass12345");
  };
  ctx.admin = await mk("a");
  ctx.other = await mk("b");
  ctx.file = await sampleWorkbook();
});

test("upload is admin only and validated", { skip }, async () => {
  assert.equal((await call("POST", "/templates?fileName=a.xlsx", null, ctx.file)).status, 401);
  assert.equal((await call("POST", "/templates?fileName=a.xlsx", ctx.admin, Buffer.from("not a zip file at all"))).status, 400);
  assert.equal((await call("POST", "/templates?fileName=a.pdf", ctx.admin, ctx.file)).status, 400);
  assert.equal((await call("POST", "/templates?fileName=a.xlsx", ctx.admin, Buffer.alloc(0))).status, 400);
});

test("inspect lists sheets and suggests one", { skip }, async () => {
  const r = await call("POST", "/templates/inspect?fileName=card.xlsx", ctx.admin, ctx.file);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.data.length >= 1);
  assert.ok(r.body.data.some((s) => s.suggested));
});

test("import creates an inactive template with a layout and its pictures", { skip }, async () => {
  const r = await call("POST", `/templates?fileName=${encodeURIComponent("card.xlsx")}&name=My%20card`, ctx.admin, ctx.file);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const t = r.body.data;
  ctx.tpl = t;
  assert.equal(t.name, "My card");
  assert.equal(t.isActive, false);
  assert.equal(t.layout.version, 1);
  assert.ok(t.layout.blocks.length >= 1);
  assert.ok(t.report.table, "a subject table was found");
  for (const im of t.images) {
    const c = await call("GET", `/assets/${im.assetId}/content`, ctx.admin);
    assert.equal(c.status, 200);
    assert.ok(c.type.startsWith("image/"));
  }
  const list = await call("GET", "/templates", ctx.admin);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].layout, undefined);
});

test("activate: one active template; everyone of the school can read it", { skip }, async () => {
  assert.equal((await call("GET", "/templates/active", ctx.admin)).body.data, null);
  const a = await call("POST", `/templates/${ctx.tpl.id}/activate`, ctx.admin);
  assert.equal(a.status, 200);
  assert.equal(a.body.data.isActive, true);
  const second = await call("POST", "/templates?fileName=again.xlsx", ctx.admin, ctx.file);
  await call("POST", `/templates/${second.body.data.id}/activate`, ctx.admin);
  const list = await call("GET", "/templates", ctx.admin);
  assert.equal(list.body.data.filter((x) => x.isActive).length, 1);
  assert.equal((await call("GET", "/templates/active", ctx.admin)).body.data.id, second.body.data.id);
  assert.equal((await call("POST", "/templates/deactivate", ctx.admin)).status, 200);
  assert.equal((await call("GET", "/templates/active", ctx.admin)).body.data, null);
  ctx.second = second.body.data;
});

test("reimport, rename, bad sheet", { skip }, async () => {
  const sheets = await call("GET", `/templates/${ctx.tpl.id}/sheets`, ctx.admin);
  assert.equal(sheets.status, 200);
  const again = await call("POST", `/templates/${ctx.tpl.id}/reimport`, ctx.admin, { sheetName: sheets.body.data[0].name });
  assert.equal(again.status, 200, JSON.stringify(again.body));
  assert.equal((await call("POST", `/templates/${ctx.tpl.id}/reimport`, ctx.admin, { sheetName: "No such sheet" })).status, 400);
  assert.equal((await call("PUT", `/templates/${ctx.tpl.id}`, ctx.admin, { name: "Renamed" })).body.data.name, "Renamed");
  assert.equal((await call("PUT", `/templates/${ctx.tpl.id}`, ctx.admin, { name: " " })).status, 400);
  assert.equal((await call("GET", "/templates/not-a-uuid", ctx.admin)).status, 400);
});

test("saving an edited layout: validated, stored, marked as edited", { skip }, async () => {
  const t = await call("GET", `/templates/${ctx.tpl.id}`, ctx.admin);
  const layout = t.body.data.layout;
  const edited = JSON.parse(JSON.stringify(layout));
  edited.blocks.push({ type: "text", gap: 4, text: "Edited footer {{school.name}}" });
  const ok = await call("PUT", `/templates/${ctx.tpl.id}/layout`, ctx.admin, { layout: edited });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const back = (await call("GET", `/templates/${ctx.tpl.id}`, ctx.admin)).body.data;
  assert.equal(back.layout.blocks.length, layout.blocks.length + 1);
  assert.equal(back.report.edited, true);
  assert.equal((await call("PUT", `/templates/${ctx.tpl.id}/layout`, ctx.admin, { layout: { version: 1, blocks: [{ type: "evil" }] } })).status, 400);
  assert.equal((await call("PUT", `/templates/${ctx.tpl.id}/layout`, ctx.admin, { layout: { version: 2, blocks: [] } })).status, 400);
  assert.equal((await call("PUT", `/templates/${ctx.tpl.id}/layout`, ctx.admin, {})).status, 400);
  assert.equal((await call("PUT", `/templates/${ctx.tpl.id}/layout`, ctx.other, { layout: edited })).status, 404);
  // a big but valid layout (over the old 100 KB default) still saves
  const big = JSON.parse(JSON.stringify(layout));
  for (let i = 0; i < 40; i++) big.blocks.push({ type: "text", gap: 1, text: "x".repeat(1500) });
  big.blocks.length = Math.min(big.blocks.length, 60);
  assert.equal((await call("PUT", `/templates/${ctx.tpl.id}/layout`, ctx.admin, { layout: big })).status, 200);
  // reimport restores the imported design and clears the edited mark
  const re = await call("POST", `/templates/${ctx.tpl.id}/reimport`, ctx.admin, { sheetName: back.sheetName });
  assert.equal(re.status, 200);
  assert.equal(re.body.data.report.edited, undefined);
  assert.equal(re.body.data.layout.blocks.length, layout.blocks.length);
});

test("another school sees nothing and cannot touch templates or pictures", { skip }, async () => {
  assert.equal((await call("GET", "/templates", ctx.other)).body.data.length, 0);
  assert.equal((await call("GET", `/templates/${ctx.tpl.id}`, ctx.other)).status, 404);
  assert.equal((await call("DELETE", `/templates/${ctx.tpl.id}`, ctx.other)).status, 404);
  assert.equal((await call("POST", `/templates/${ctx.tpl.id}/activate`, ctx.other)).status, 404);
  if (ctx.tpl.images.length) assert.equal((await call("GET", `/assets/${ctx.tpl.images[0].assetId}/content`, ctx.other)).status, 404);
});

test("logo upload: images only, replaced by a new one, template pictures protected", { skip }, async () => {
  assert.equal((await call("POST", "/assets?kind=logo", ctx.admin, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).status, 400);
  assert.equal((await call("POST", "/assets?kind=banana", ctx.admin, PNG)).status, 400);
  const a = await call("POST", "/assets?kind=logo&name=logo.png", ctx.admin, PNG);
  assert.equal(a.status, 201, JSON.stringify(a.body));
  const b = await call("POST", "/assets?kind=logo", ctx.admin, PNG);
  const list = await call("GET", "/assets", ctx.admin);
  assert.equal(list.body.data.filter((x) => x.kind === "logo").length, 1);
  assert.equal(list.body.data.find((x) => x.kind === "logo").id, b.body.data.id);
  const c = await call("GET", `/assets/${b.body.data.id}/content`, ctx.admin);
  assert.equal(c.type.split(";")[0], "image/png");
  assert.equal((await call("GET", "/assets", ctx.other)).body.data.length, 0);
  const owned = list.body.data.find((x) => x.templateId);
  if (owned) assert.equal((await call("DELETE", `/assets/${owned.id}`, ctx.admin)).status, 400);
  assert.equal((await call("DELETE", `/assets/${b.body.data.id}`, ctx.admin)).status, 200);
});

test("delete removes the template and its pictures", { skip }, async () => {
  assert.equal((await call("DELETE", `/templates/${ctx.tpl.id}`, ctx.admin)).status, 200);
  assert.equal((await call("GET", `/templates/${ctx.tpl.id}`, ctx.admin)).status, 404);
  const left = (await call("GET", "/assets", ctx.admin)).body.data.filter((x) => x.templateId === ctx.tpl.id);
  assert.equal(left.length, 0);
});
